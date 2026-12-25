<?php

namespace Tests\Feature\Ocop;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Constants\StarThresholds;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateCriteriaVersionRequest;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\SelfAssessmentModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Services\OcopScoreSuggestionService;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

/**
 * Verifies fully dynamic star scales (e.g. 1-3 stars, 1-5 stars, 1-6 stars) across
 * StarThresholds, UpdateCriteriaVersionRequest, OcopReadinessService and OcopScoreSuggestionService.
 */
class OcopDynamicStarScaleTest extends TestCase
{
    use RefreshDatabase;

    public function test_star_thresholds_helper_supports_1_to_3_and_1_to_6_scales_without_fallback_leak(): void
    {
        // 1-3 star scale: score 95 must cap at 3 stars (never leak into default 4 or 5 stars)
        $threeScale = StarThresholds::normalize(['1' => 20, '2' => 50, '3' => 80]);
        $this->assertSame(['1' => 20.0, '2' => 50.0, '3' => 80.0], $threeScale);
        $this->assertSame(3, StarThresholds::maxStar($threeScale));
        $this->assertSame(3, StarThresholds::resolveHighestStar(95.0, $threeScale));
        $this->assertSame(2, StarThresholds::resolveHighestStar(65.0, $threeScale));
        $this->assertSame(0, StarThresholds::resolveHighestStar(15.0, $threeScale));

        // 1-6 star scale: score 96 reaches 6 stars
        $sixScale = StarThresholds::normalize(['2' => 30, '3' => 50, '4' => 70, '5' => 85, '6' => 95]);
        $this->assertSame(6, StarThresholds::maxStar($sixScale));
        $this->assertSame(6, StarThresholds::resolveHighestStar(96.0, $sixScale));
        $this->assertSame(5, StarThresholds::resolveHighestStar(90.0, $sixScale));
        $this->assertSame(6, StarThresholds::parseClassification('6_STAR'));
        $this->assertSame(6, StarThresholds::parseClassification('SIX_STAR'));

        // Empty config falls back to QD148/QD1489 1-5 star default
        $defaultScale = StarThresholds::normalize(null);
        $this->assertSame(StarThresholds::DEFAULT_MAP, $defaultScale);
        $this->assertSame(5, StarThresholds::maxStar($defaultScale));
    }

    public function test_update_criteria_version_request_validates_dynamic_star_keys_1_to_10(): void
    {
        $rules = (new UpdateCriteriaVersionRequest)->rules();

        $validThree = Validator::make(['star_thresholds' => ['1' => 20, '2' => 50, '3' => 80]], $rules);
        $this->assertFalse($validThree->fails(), json_encode($validThree->errors()->all()));

        $validSix = Validator::make(['star_thresholds' => ['2' => 30, '3' => 50, '4' => 70, '5' => 85, '6' => 95]], $rules);
        $this->assertFalse($validSix->fails(), json_encode($validSix->errors()->all()));

        $invalidOutOfRange = Validator::make(['star_thresholds' => ['11' => 99]], $rules);
        $this->assertTrue($invalidOutOfRange->fails());

        $invalidNonInt = Validator::make(['star_thresholds' => ['six' => 95]], $rules);
        $this->assertTrue($invalidNonInt->fails());
    }

    public function test_readiness_service_evaluates_1_to_3_and_1_to_6_star_scales_accurately(): void
    {
        [$coop, $product] = $this->seedCoopAndProduct();
        /** @var OcopReadinessService $readiness */
        $readiness = app(OcopReadinessService::class);

        // Case A: 1-3 star version with score 92 -> estimated_star = 3, max_star_level = 3
        $app3 = $this->createScoredApplication($coop, $product, ['1' => 20, '2' => 50, '3' => 80], 92.0, 3);
        $report3 = $readiness->evaluate($app3->fresh(), verifyStorage: false);
        $this->assertSame(3, $report3['self_assessment']['estimated_star']);
        $this->assertSame(3, $report3['self_assessment']['max_star_level']);

        // Case B: 1-6 star version with score 96 -> estimated_star = 6, max_star_level = 6
        $app6 = $this->createScoredApplication($coop, $product, ['2' => 30, '3' => 50, '4' => 70, '5' => 85, '6' => 95], 96.0, 6);
        $report6 = $readiness->evaluate($app6->fresh(), verifyStorage: false);
        $this->assertSame(6, $report6['self_assessment']['estimated_star']);
        $this->assertSame(6, $report6['self_assessment']['max_star_level']);
    }

    public function test_score_suggestion_service_caps_at_3_star_and_supports_6_star_with_provincial_cap(): void
    {
        [$coop, $product] = $this->seedCoopAndProduct();
        /** @var OcopScoreSuggestionService $suggester */
        $suggester = app(OcopScoreSuggestionService::class);

        // Build a 6-star version with high-weight indicators satisfied by active evidences
        $v6 = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-SIX-STAR',
            'name' => 'Bộ tiêu chí mở rộng 1-6 sao',
            'status' => 'PUBLISHED',
            'star_thresholds' => ['2' => 30, '3' => 50, '4' => 70, '5' => 85, '6' => 95],
        ]);
        $this->attachFullPassingIndicators($v6);

        // Provincial application reaching 96+ score -> capped at 5_STAR (Tiềm năng 6 Sao Quốc gia)
        $appProvince = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $v6->id,
            'application_number' => 'HS-6STAR-PROV',
            'status' => 'SELF_EVALUATING',
            'target_star' => 4,
            'eval_level' => 'PROVINCE',
        ]);
        $this->attachSatisfyingEvidences($coop, $appProvince);

        $resProv = $suggester->getScoreSuggestions($appProvince->id);
        $this->assertSame(6, $resProv['max_star_level']);
        $this->assertGreaterThanOrEqual(95.0, $resProv['total_suggested_score']);
        $this->assertSame('5_STAR', $resProv['predicted_star']);
        $this->assertStringContainsString('Tiềm năng 6 Sao', $resProv['predicted_star_label']);

        // Central application reaching 96+ score -> awarded 6_STAR
        $appCentral = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $v6->id,
            'application_number' => 'HS-6STAR-CENT',
            'status' => 'SELF_EVALUATING',
            'target_star' => 6,
            'eval_level' => 'CENTRAL',
        ]);
        $this->attachSatisfyingEvidences($coop, $appCentral);

        $resCent = $suggester->getScoreSuggestions($appCentral->id);
        $this->assertSame('6_STAR', $resCent['predicted_star']);
        $this->assertStringContainsString('6 Sao OCOP Quốc gia', $resCent['predicted_star_label']);

        // 1-3 star version: even with >=95 score, predicted_star must cap strictly at 3_STAR
        $v3 = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-THREE-STAR',
            'name' => 'Bộ tiêu chí rút gọn 1-3 sao',
            'status' => 'PUBLISHED',
            'star_thresholds' => ['1' => 20, '2' => 50, '3' => 80],
        ]);
        $this->attachFullPassingIndicators($v3);

        $app3 = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $v3->id,
            'application_number' => 'HS-3STAR-CAP',
            'status' => 'SELF_EVALUATING',
            'target_star' => 3,
            'eval_level' => 'PROVINCE',
        ]);
        $this->attachSatisfyingEvidences($coop, $app3);

        $res3 = $suggester->getScoreSuggestions($app3->id);
        $this->assertSame(3, $res3['max_star_level']);
        $this->assertSame('3_STAR', $res3['predicted_star']);
    }

    private function seedCoopAndProduct(): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-DYN-'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Thang Sao Động',
            'contact_information' => ['address' => 'Đà Lạt, Lâm Đồng'],
            'status' => 'ACTIVE',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-DYN-'.Str::upper(Str::random(4)),
            'name' => 'Vùng trồng Đà Lạt',
            'crop' => 'Ớt chuông',
            'area' => 12.0,
            'location' => ['province' => 'Lâm Đồng'],
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-DYN-01',
            'name' => 'Thửa kiểm thử 01',
            'area' => 12.0,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Đông Xuân',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonths(2)->format('Y-m-d'),
            'expected_end_date' => now()->addMonths(4)->format('Y-m-d'),
            'status' => 'ACTIVE',
        ]);

        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'IRRIGATION',
            'activity_date' => now()->subDays(5)->format('Y-m-d'),
            'description' => 'Tưới nhỏ giọt tuân thủ VietGAP',
            'status' => 'VERIFIED',
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD-DYN-'.Str::upper(Str::random(4)),
            'product_name' => 'Ớt chuông Sweet Palermo',
            'category' => 'FOOD',
            'gtin_barcode' => '8938501234567',
            'specification' => ['packaging' => 'Hộp giấy thân thiện môi trường'],
            'status' => 'ACTIVE',
        ]);

        return [$coop, $product];
    }

    private function createScoredApplication(
        CooperativeModel $coop,
        ProductModel $product,
        array $thresholds,
        float $score,
        int $targetStar
    ): OcopApplicationModel {
        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-'.Str::upper(Str::random(6)),
            'name' => 'Dynamic Scale Version',
            'status' => 'PUBLISHED',
            'star_thresholds' => $thresholds,
        ]);

        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'GA',
            'name' => 'Nhóm tổng hợp',
            'max_score' => 100,
            'display_order' => 1,
        ]);
        $criterion = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'GA-C1',
            'name' => 'Tiêu chí 1',
            'max_score' => 100,
            'display_order' => 1,
        ]);
        $ind = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $criterion->id,
            'code' => 'IND-01',
            'name' => 'Chỉ tiêu 1',
            'max_score' => 100,
            'is_mandatory' => false,
            'display_order' => 1,
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-'.Str::upper(Str::random(6)),
            'status' => 'SELF_EVALUATING',
            'target_star' => $targetStar,
        ]);

        SelfAssessmentModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'application_id' => $app->id,
            'indicator_id' => $ind->id,
            'score' => $score,
            'status' => 'COMPLETED',
        ]);

        return $app;
    }

    private function attachFullPassingIndicators(CriteriaVersionModel $version): void
    {
        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'GA',
            'name' => 'Tổng hợp tiêu chí',
            'max_score' => 100,
            'display_order' => 1,
        ]);
        $criterion = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'GA-C1',
            'name' => 'Tiêu chí chuẩn',
            'max_score' => 100,
            'display_order' => 1,
        ]);

        $specs = [
            ['TC-A.4.1', 'ENVIRONMENTAL_COMMITMENT', 25],
            ['TC-B.1.2', 'PACKAGING_AND_QR_LABEL', 25],
            ['TC-C.2.1', 'VIETGAP_CERTIFICATE', 25],
            ['TC-C.2.2', 'PHI_LOG', 25],
        ];
        foreach ($specs as $idx => [$code, $metricKey, $max]) {
            IndicatorModel::create([
                'id' => (string) Str::uuid(),
                'criterion_id' => $criterion->id,
                'code' => $code,
                'name' => $code,
                'max_score' => $max,
                'metric_key' => $metricKey,
                'is_mandatory' => false,
                'display_order' => $idx + 1,
            ]);
        }
    }

    private function attachSatisfyingEvidences(CooperativeModel $coop, OcopApplicationModel $app): void
    {
        $types = [
            ['ENVIRONMENTAL_COMMITMENT', 'Cam kết bảo vệ môi trường đạt chuẩn'],
            ['PACKAGING_AND_QR_LABEL', 'Bao bì nhãn mác và mã vạch QR GS1'],
            ['VIETGAP_CERTIFICATE', 'Giấy chứng nhận VietGAP còn hiệu lực'],
            ['PHI_LOG', 'Phiếu kiểm nghiệm an toàn thực phẩm & nhật ký cách ly PHI'],
        ];
        foreach ($types as [$type, $title]) {
            EvidenceModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coop->id,
                'application_id' => $app->id,
                'evidence_type' => $type,
                'title' => $title,
                'status' => 'ACTIVE',
                'valid_from' => now()->subMonths(2)->format('Y-m-d'),
                'valid_to' => now()->addYear()->format('Y-m-d'),
            ]);
        }
    }
}
