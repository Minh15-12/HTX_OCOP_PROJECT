<?php

namespace Tests\Unit\Ocop;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Application\Services\CriteriaDocumentImportService;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PHPUnit\Framework\TestCase;

/**
 * BE-05: kiểm tra bóc tách bảng .docx thành cây nhóm -> tiêu chí -> chỉ tiêu (không cần cơ sở dữ liệu).
 */
class CriteriaDocumentImportServiceTest extends TestCase
{
    /** @var array<int, string> */
    private array $tmpFiles = [];

    protected function tearDown(): void
    {
        foreach ($this->tmpFiles as $f) {
            @unlink($f);
        }
        parent::tearDown();
    }

    private function service(): CriteriaDocumentImportService
    {
        return new CriteriaDocumentImportService(
            $this->createMock(MalwareScanGuard::class),
            $this->createMock(AuditService::class)
        );
    }

    /**
     * @param  array<int, array<int, string>>  $rows
     */
    private function makeDocx(array $rows, bool $withHeader = true): string
    {
        $phpWord = new PhpWord;
        $section = $phpWord->addSection();
        $table = $section->addTable();
        if ($withHeader) {
            $table->addRow();
            foreach (['Mã', 'Tên tiêu chí / chỉ tiêu', 'Mô tả minh chứng', 'Điểm tối đa'] as $h) {
                $table->addCell(2000)->addText($h);
            }
        }
        foreach ($rows as $row) {
            $table->addRow();
            foreach ($row as $cell) {
                $table->addCell(2000)->addText($cell);
            }
        }
        $path = tempnam(sys_get_temp_dir(), 'crit').'.docx';
        IOFactory::createWriter($phpWord, 'Word2007')->save($path);
        $this->tmpFiles[] = $path;

        return $path;
    }

    public function test_parses_groups_criteria_indicators_and_mandatory_flag(): void
    {
        $path = $this->makeDocx([
            ['PHẦN A', 'Sản phẩm và sức mạnh cộng đồng', '', '40'],
            ['TC-A.1', 'Nguồn nguyên liệu', '', '20'],
            ['TC-A.1.1 (*)', 'Tỷ lệ nguyên liệu địa phương', 'Hợp đồng thu mua', '10'],
            ['TC-A.1.2', 'Liên kết chuỗi', '', '10,0'],
            ['PHẦN B', 'Khả năng tiếp thị', '', '60'],
            ['TC-B.1', 'Bao bì', '', '60'],
            ['TC-B.1.1', 'Nhãn mác', '', '60'],
        ]);

        $result = $this->service()->parse($path);

        $this->assertCount(2, $result['groups']);
        $groupA = $result['groups'][0];
        $this->assertSame('A', $groupA['code']);
        $this->assertCount(1, $groupA['criteria']);
        $indicators = $groupA['criteria'][0]['indicators'];
        $this->assertCount(2, $indicators);
        $this->assertSame('TC-A.1.1', $indicators[0]['code']);
        $this->assertTrue($indicators[0]['mandatory']);
        $this->assertSame('Hợp đồng thu mua', $indicators[0]['evidence']);
        $this->assertFalse($indicators[1]['mandatory']);
        $this->assertSame(10.0, $indicators[1]['max_score']);

        // Điểm từng nhóm chỉ cộng từ chỉ tiêu: A = 20 (nhóm ghi 40 nên phải có cảnh báo), B = 60.
        $this->assertSame(20.0, $groupA['sum']);
        $messages = array_column($result['warnings'], 'message');
        $this->assertNotEmpty(array_filter($messages, fn ($m) => str_contains($m, 'nhóm [A]')));
        // Tổng 80 khác 100 -> cảnh báo tổng điểm.
        $this->assertNotEmpty(array_filter($messages, fn ($m) => str_contains($m, 'khác 100.0')));
    }

    public function test_total_of_100_gives_no_total_warning_and_supports_four_groups(): void
    {
        $rows = [];
        foreach (['A', 'B', 'C', 'D'] as $g) {
            $rows[] = ["PHẦN {$g}", "Nhóm {$g}", '', '25'];
            $rows[] = ["TC-{$g}.1", "Tiêu chí {$g}", '', '25'];
            $rows[] = ["TC-{$g}.1.1", "Chỉ tiêu {$g}", '', '25'];
        }

        $result = $this->service()->parse($this->makeDocx($rows));

        $this->assertCount(4, $result['groups']);
        $this->assertSame([], array_filter(array_column($result['warnings'], 'message'), fn ($m) => str_contains($m, 'khác 100.0')));
    }

    public function test_parent_row_scores_are_not_added(): void
    {
        $result = $this->service()->parse($this->makeDocx([
            ['PHẦN A', 'Nhóm A', '', '100'],
            ['TC-A.1', 'Tiêu chí A1', '', '100'],
            ['TC-A.1.1', 'Chỉ tiêu', '', '30'],
        ]));

        $this->assertSame(30.0, $result['groups'][0]['sum']);
    }

    public function test_criterion_without_children_becomes_single_indicator_with_warning(): void
    {
        $result = $this->service()->parse($this->makeDocx([
            ['PHẦN A', 'Nhóm A', '', '10'],
            ['TC-A.1', 'Tiêu chí không có chỉ tiêu con', '', '10'],
        ]));

        $indicators = $result['groups'][0]['criteria'][0]['indicators'];
        $this->assertCount(1, $indicators);
        $this->assertSame(10.0, $indicators[0]['max_score']);
        $this->assertNotEmpty(array_filter(array_column($result['warnings'], 'message'), fn ($m) => str_contains($m, 'không có chỉ tiêu con')));
    }

    public function test_duplicate_codes_are_renamed_with_warning(): void
    {
        $result = $this->service()->parse($this->makeDocx([
            ['PHẦN A', 'Nhóm A', '', '20'],
            ['TC-A.1', 'Tiêu chí', '', '20'],
            ['TC-A.1.1', 'Chỉ tiêu 1', '', '10'],
            ['TC-A.1.1', 'Chỉ tiêu trùng mã', '', '10'],
        ]));

        $codes = array_column($result['groups'][0]['criteria'][0]['indicators'], 'code');
        $this->assertSame(['TC-A.1.1', 'TC-A.1.1-2'], $codes);
    }

    public function test_document_without_recognizable_table_is_rejected(): void
    {
        $phpWord = new PhpWord;
        $phpWord->addSection()->addText('Chỉ có đoạn văn, không có bảng tiêu chí.');
        $path = tempnam(sys_get_temp_dir(), 'crit').'.docx';
        IOFactory::createWriter($phpWord, 'Word2007')->save($path);
        $this->tmpFiles[] = $path;

        $this->expectException(DomainException::class);
        $this->service()->parse($path);
    }

    public function test_table_without_header_is_skipped_and_rejected(): void
    {
        $this->expectException(DomainException::class);
        $this->service()->parse($this->makeDocx([['PHẦN A', 'Nhóm A', '', '100']], false));
    }

    public function test_xml_entities_in_cells_are_decoded_cleanly(): void
    {
        $result = $this->service()->parse($this->makeDocx([
            ['PHẦN A', 'Sản phẩm &amp; Cộng đồng', '', '100'],
            ['TC-A.1', 'Vùng nguyên liệu', '', '100'],
            ['TC-A.1.1', 'Liên kết chuỗi', 'Hồ sơ WebGIS &amp; bảng kê', '100'],
        ]));

        $this->assertSame('Sản phẩm & Cộng đồng', $result['groups'][0]['name']);
        $this->assertSame('Hồ sơ WebGIS & bảng kê', $result['groups'][0]['criteria'][0]['indicators'][0]['evidence']);
    }
}
