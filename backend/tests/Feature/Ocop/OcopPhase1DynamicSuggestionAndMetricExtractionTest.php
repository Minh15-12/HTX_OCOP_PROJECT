<?php

namespace Tests\Feature\Ocop;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Application\Services\OcopEvidenceAutoExtractionService;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceLinkModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Services\OcopScoreSuggestionService;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class OcopPhase1DynamicSuggestionAndMetricExtractionTest extends TestCase
{
    public function test_score_suggestions_scale_proportionally_when_indicator_max_score_increases_or_decreases(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P1_'.Str::random(4),
            'legal_name' => 'HTX Nông nghiệp Kiểm thử GĐ1',
            'contact_information' => ['address' => 'Đà Lạt, Lâm Đồng'],
            'status' => 'ACTIVE',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-P1-'.Str::random(4),
            'name' => 'Vùng trồng Rau Đà Lạt',
            'crop' => 'Ớt chuông',
            'area' => 12.5,
            'location' => ['province' => 'Lâm Đồng'],
            'status' => 'ACTIVE',
        ]);

        FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'THUA-P1-01',
            'name' => 'Thửa 01',
            'area' => 12.5,
            'status' => 'ACTIVE',
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD_P1_'.Str::random(4),
            'product_name' => 'Ớt chuông Sweet Palermo',
            'category' => 'FRESH',
            'gtin_barcode' => '8938501234567',
            'specification' => ['packaging' => 'Hộp giấy thân thiện môi trường'],
            'status' => 'ACTIVE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'V-P1-SCALE-'.Str::random(4),
            'name' => 'Phiên bản điều chỉnh trọng số BVMT 17đ & QR 9đ',
            'effective_from' => '2026-07-01',
            'status' => 'PUBLISHED',
        ]);

        $groupA = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'GA',
            'name' => 'Phần A',
            'display_order' => 1,
        ]);

        $cEnv = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $groupA->id,
            'code' => 'TC-A.4',
            'name' => 'Bảo vệ môi trường',
            'max_score' => 17.0,
            'mandatory' => true,
            'display_order' => 1,
        ]);
        IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $cEnv->id,
            'code' => 'TC-A.4.1',
            'name' => 'Hồ sơ BVMT',
            'max_score' => 17.0,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $cQr = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $groupA->id,
            'code' => 'TC-B.1',
            'name' => 'Bao bì QR',
            'max_score' => 9.0,
            'mandatory' => true,
            'display_order' => 2,
        ]);
        IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $cQr->id,
            'code' => 'TC-B.1.2',
            'name' => 'Bao bì & Tem QR',
            'max_score' => 9.0,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $cRaw = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $groupA->id,
            'code' => 'TC-A.1',
            'name' => 'Nguyên liệu',
            'max_score' => 8.0,
            'mandatory' => true,
            'display_order' => 3,
        ]);
        IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $cRaw->id,
            'code' => 'TC-A.1.1',
            'name' => 'Nguyên liệu địa phương (giảm từ 10 xuống 8)',
            'max_score' => 8.0,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'application_number' => 'HS-P1-'.Str::random(5),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'target_star' => 4,
            'status' => 'DRAFT',
        ]);

        EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'application_id' => $app->id,
            'title' => 'Hồ sơ cam kết bảo vệ môi trường HTX',
            'evidence_type' => 'MC_08_ENVIRONMENT',
            'status' => 'ACTIVE',
        ]);

        $result = app(OcopScoreSuggestionService::class)->getScoreSuggestions($app->id);

        $this->assertSame(17.0, (float) $result['suggestions']['TC-A.4.1']['suggested_score']);
        $this->assertSame(9.0, (float) $result['suggestions']['TC-B.1.2']['suggested_score']);
        $this->assertSame(8.0, (float) $result['suggestions']['TC-A.1.1']['suggested_score']);
        $this->assertSame(34.0, (float) $result['total_suggested_score']);
    }

    public function test_auto_extraction_links_evidence_by_metric_key_on_custom_5_pillar_version(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_ESG_'.Str::random(4),
            'legal_name' => 'HTX Nông sản ESG',
            'contact_information' => ['address' => 'Lâm Đồng'],
            'status' => 'ACTIVE',
        ]);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'owner_esg_'.Str::random(4),
            'email' => 'esg_'.Str::random(4).'@ocop.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Chủ tịch HTX ESG',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-ESG-'.Str::random(4),
            'name' => 'Vùng trồng ESG',
            'crop' => 'Rau hữu cơ',
            'area' => 10.0,
            'location' => ['province' => 'Lâm Đồng'],
            'status' => 'ACTIVE',
        ]);
        FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'ESG-PLOT-01',
            'name' => 'Thửa ESG 01',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD_ESG_'.Str::random(4),
            'product_name' => 'Rau hữu cơ ESG',
            'category' => 'FRESH',
            'status' => 'ACTIVE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'ESG5-EXTRACT-'.Str::random(4),
            'name' => 'Khung 5 trụ cột ESG',
            'effective_from' => '2027-01-01',
            'status' => 'PUBLISHED',
        ]);
        $pillar1 = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'P1',
            'name' => 'Trụ cột 1: Pháp lý vùng trồng',
            'display_order' => 1,
        ]);
        $crit = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $pillar1->id,
            'code' => 'TC-1.1',
            'name' => 'Pháp lý vùng trồng',
            'max_score' => 7.0,
            'mandatory' => true,
            'display_order' => 1,
        ]);
        $esgIndicator = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $crit->id,
            'code' => 'TC-1.1.1',
            'name' => 'Mã số vùng trồng PUC & WebGIS',
            'max_score' => 7.0,
            'mandatory' => true,
            'metric_key' => 'FARM_PLOT_OR_LAND_USE',
            'display_order' => 1,
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'application_number' => 'HS-ESG-'.Str::random(5),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'target_star' => 5,
            'status' => 'DRAFT',
        ]);

        $evidence = app(OcopEvidenceAutoExtractionService::class)->extractInternalEvidence(
            $app->id,
            'FARM_PLOT',
            $user->id
        );

        $linked = EvidenceLinkModel::where('evidence_id', $evidence->id)
            ->where('indicator_id', $esgIndicator->id)
            ->exists();

        $this->assertTrue($linked, 'Minh chứng trích xuất FARM_PLOT phải tự liên kết vào TC-1.1.1 thông qua metric_key.');
    }
}
