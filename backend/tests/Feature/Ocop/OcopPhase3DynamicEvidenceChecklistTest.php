<?php

namespace Tests\Feature\Ocop;

use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Criteria\Application\DTOs\UpdateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Application\Services\CriteriaDocumentImportService;
use Modules\Ocop\Criteria\Application\Services\CriteriaVersionService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use Tests\TestCase;

class OcopPhase3DynamicEvidenceChecklistTest extends TestCase
{
    public function test_custom_evidence_checklist_schema_overrides_14_items_in_readiness(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P3_'.Str::random(4),
            'legal_name' => 'HTX Minh chứng Động',
            'status' => 'ACTIVE',
        ]);
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD_P3_'.Str::random(4),
            'product_name' => 'Cà phê Carbon Thấp',
            'category' => 'BEVERAGE',
            'status' => 'ACTIVE',
        ]);
        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'V-P3-CHK-'.Str::random(4),
            'name' => 'Phiên bản có Checklist ESG tùy biến',
            'effective_from' => '2027-01-01',
            'status' => 'DRAFT',
        ]);
        $g = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $version->id, 'code' => 'P1', 'name' => 'Trụ cột 1', 'display_order' => 1]);
        $c = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $g->id, 'code' => 'TC-1.1', 'name' => 'Tiêu chí 1', 'max_score' => 100, 'display_order' => 1]);
        IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c->id, 'code' => 'TC-1.1.1', 'name' => 'Chỉ tiêu 1', 'max_score' => 100, 'display_order' => 1]);

        $customChecklist = [
            ['stt' => 1, 'code' => 'MC_01_BUSINESS_REG', 'label' => 'Giấy đăng ký HTX', 'mandatory_level' => 'REQUIRED', 'keywords' => ['đăng ký']],
            ['stt' => 2, 'code' => 'MC_15_CARBON_REPORT', 'label' => 'Báo cáo kiểm kê phát thải Carbon', 'mandatory_level' => 'REQUIRED', 'keywords' => ['carbon']],
            ['stt' => 3, 'code' => 'MC_16_EXPORT_CERT', 'label' => 'Chứng nhận xuất khẩu (nếu có)', 'mandatory_level' => 'OPTIONAL', 'keywords' => ['xuất khẩu']],
        ];

        $updated = app(CriteriaVersionService::class)->updateVersion(
            $version->id,
            UpdateCriteriaVersionDTO::fromArray(['evidence_checklist_schema' => $customChecklist])
        );

        $this->assertCount(3, $updated->evidence_checklist_schema);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'application_number' => 'HS-P3-'.Str::random(4),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'target_star' => 4,
            'status' => 'DRAFT',
        ]);

        $readiness = app(OcopReadinessService::class)->evaluate($app);
        $this->assertSame(3, $readiness['checklist']['total_count']);
        $codes = array_column($readiness['checklist']['items'], 'code');
        $this->assertSame(['MC_01_BUSINESS_REG', 'MC_15_CARBON_REPORT', 'MC_16_EXPORT_CERT'], $codes);
    }

    public function test_docx_parser_extracts_secondary_evidence_checklist_table_without_warning(): void
    {
        $prevEscaping = Settings::isOutputEscapingEnabled();
        Settings::setOutputEscapingEnabled(true);
        $tmpPath = tempnam(sys_get_temp_dir(), 'ocop_p3_').'.docx';

        try {
            $phpWord = new PhpWord;
            $section = $phpWord->addSection();

            $t1 = $section->addTable();
            $r = $t1->addRow();
            $r->addCell()->addText('Mã số');
            $r->addCell()->addText('Nội dung tiêu chí');
            $r->addCell()->addText('Điểm tối đa');

            $r = $t1->addRow();
            $r->addCell()->addText('P1');
            $r->addCell()->addText('Trụ cột 1');
            $r->addCell()->addText('100');

            $r = $t1->addRow();
            $r->addCell()->addText('TC-1.1');
            $r->addCell()->addText('Tiêu chí 1');
            $r->addCell()->addText('100');

            $r = $t1->addRow();
            $r->addCell()->addText('TC-1.1.1');
            $r->addCell()->addText('Chỉ tiêu tổng hợp');
            $r->addCell()->addText('100');

            $t2 = $section->addTable();
            $r = $t2->addRow();
            $r->addCell()->addText('Mã minh chứng');
            $r->addCell()->addText('Tên minh chứng');
            $r->addCell()->addText('Mức bắt buộc');
            $r->addCell()->addText('Yêu cầu');

            $r = $t2->addRow();
            $r->addCell()->addText('MC_15_CARBON');
            $r->addCell()->addText('Báo cáo kiểm kê Carbon');
            $r->addCell()->addText('Nhóm A (Bắt buộc)');
            $r->addCell()->addText('Báo cáo phát thải theo vụ');

            $r = $t2->addRow();
            $r->addCell()->addText('MC_16_AWARD');
            $r->addCell()->addText('Giải thưởng Xanh');
            $r->addCell()->addText('Nhóm B (Khuyến khích)');
            $r->addCell()->addText('Nếu có');

            IOFactory::createWriter($phpWord, 'Word2007')->save($tmpPath);

            $parsed = app(CriteriaDocumentImportService::class)->parse($tmpPath);
            $this->assertCount(0, $parsed['warnings']);
            $this->assertCount(2, $parsed['evidence_checklist_schema']);
            $this->assertSame('MC_15_CARBON', $parsed['evidence_checklist_schema'][0]['code']);
            $this->assertSame('REQUIRED', $parsed['evidence_checklist_schema'][0]['mandatory_level']);
            $this->assertSame('OPTIONAL', $parsed['evidence_checklist_schema'][1]['mandatory_level']);
        } finally {
            Settings::setOutputEscapingEnabled($prevEscaping);
            if (is_file($tmpPath)) {
                unlink($tmpPath);
            }
        }
    }
}
