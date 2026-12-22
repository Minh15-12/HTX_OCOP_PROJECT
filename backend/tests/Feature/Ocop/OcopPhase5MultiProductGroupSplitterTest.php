<?php

namespace Tests\Feature\Ocop;

use Illuminate\Http\UploadedFile;
use Modules\Ocop\Criteria\Application\Services\CriteriaDocumentImportService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use Tests\TestCase;

class OcopPhase5MultiProductGroupSplitterTest extends TestCase
{
    public function test_multi_set_docx_preview_and_batch_import_splits_into_independent_draft_versions(): void
    {
        $prevEscaping = Settings::isOutputEscapingEnabled();
        Settings::setOutputEscapingEnabled(true);
        $tmpPath = tempnam(sys_get_temp_dir(), 'ocop_multi_').'.docx';

        try {
            $phpWord = new PhpWord;
            $sec = $phpWord->addSection();

            $sets = [
                ['Bộ sản phẩm 01: Rau, củ, quả, hạt tươi', [['GA', 'Phần A', 'TC-A.1', 'TC-A.1.1', 40], ['GB', 'Phần B', 'TC-B.1', 'TC-B.1.1', 25], ['GC', 'Phần C', 'TC-C.1', 'TC-C.1.1', 35]]],
                ['Bộ sản phẩm 02: Đồ uống không cồn (Trà, Cà phê)', [['GA', 'Phần A', 'TC-A.1', 'TC-A.1.1', 35], ['GB', 'Phần B', 'TC-B.1', 'TC-B.1.1', 30], ['GC', 'Phần C', 'TC-C.1', 'TC-C.1.1', 35]]],
                ['Bộ sản phẩm 03: Thảo dược & Dược liệu', [['GA', 'Phần A', 'TC-A.1', 'TC-A.1.1', 30], ['GB', 'Phần B', 'TC-B.1', 'TC-B.1.1', 20], ['GC', 'Phần C', 'TC-C.1', 'TC-C.1.1', 50]]],
            ];

            foreach ($sets as [$heading, $rows]) {
                $sec->addText($heading, ['bold' => true]);
                $tbl = $sec->addTable();
                $hdr = $tbl->addRow();
                $hdr->addCell()->addText('Mã số');
                $hdr->addCell()->addText('Tên nhóm / Tiêu chí / Chỉ tiêu');
                $hdr->addCell()->addText('Điểm tối đa');

                foreach ($rows as [$gCode, $gName, $cCode, $iCode, $score]) {
                    $r1 = $tbl->addRow();
                    $r1->addCell()->addText($gCode);
                    $r1->addCell()->addText($gName);
                    $r1->addCell()->addText((string) $score);

                    $r2 = $tbl->addRow();
                    $r2->addCell()->addText($cCode);
                    $r2->addCell()->addText("Tiêu chí {$cCode}");
                    $r2->addCell()->addText((string) $score);

                    $r3 = $tbl->addRow();
                    $r3->addCell()->addText($iCode);
                    $r3->addCell()->addText("Chỉ tiêu {$iCode}");
                    $r3->addCell()->addText((string) $score);
                }
            }

            IOFactory::createWriter($phpWord, 'Word2007')->save($tmpPath);

            $uploaded = new UploadedFile($tmpPath, 'phu_luc_3_bo_sp_ocop.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', null, true);
            $service = app(CriteriaDocumentImportService::class);

            $preview = $service->previewMultiDocx($uploaded);
            $this->assertTrue($preview['is_multi_set']);
            $this->assertSame(3, $preview['set_count']);
            $this->assertSame(['SP01', 'SP02', 'SP03'], array_column($preview['detected_sets'], 'suggested_product_group_code'));
            $this->assertSame([100.0, 100.0, 100.0], array_column($preview['detected_sets'], 'total_score'));

            // Chọn tách bộ 1 và bộ 3 thành 2 bản nháp độc lập
            $created = $service->importBatchDocx(
                file: $uploaded,
                versionCodePrefix: 'QD1489-BATCH-2026',
                selectedIndexes: [1, 3]
            );

            $this->assertCount(2, $created);
            $this->assertSame('QD1489-BATCH-2026-SP01', $created[0]['version']->version_code);
            $this->assertSame('SP01', $created[0]['version']->product_group_code);
            $this->assertSame('QD1489-BATCH-2026-SP03', $created[1]['version']->version_code);
            $this->assertSame('SP03', $created[1]['version']->product_group_code);

            $this->assertTrue(CriteriaVersionModel::where('version_code', 'QD1489-BATCH-2026-SP01')->exists());
            $this->assertFalse(CriteriaVersionModel::where('version_code', 'QD1489-BATCH-2026-SP02')->exists());
            $this->assertTrue(CriteriaVersionModel::where('version_code', 'QD1489-BATCH-2026-SP03')->exists());
        } finally {
            Settings::setOutputEscapingEnabled($prevEscaping);
            @unlink($tmpPath);
        }
    }
}
