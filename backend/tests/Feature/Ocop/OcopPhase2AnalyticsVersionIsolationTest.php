<?php

namespace Tests\Feature\Ocop;

use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\SelfAssessmentModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Application\Services\DashboardReportService;
use Tests\TestCase;

class OcopPhase2AnalyticsVersionIsolationTest extends TestCase
{
    public function test_radar_and_gap_analysis_isolate_3_group_and_5_pillar_versions_without_mixing_axes(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_RDR_'.Str::random(4),
            'legal_name' => 'HTX Phân tích Đa Phiên bản',
            'status' => 'ACTIVE',
        ]);
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD_RDR_'.Str::random(4),
            'product_name' => 'Ớt chuông Đà Lạt',
            'category' => 'FRESH',
            'status' => 'ACTIVE',
        ]);

        // Version 1: 3 nhóm (GA 40, GB 25, GC 35)
        $v3 = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'V-3G-'.Str::random(4),
            'name' => 'Bộ 3 phần QĐ 1489',
            'effective_from' => '2025-07-06',
            'status' => 'PUBLISHED',
        ]);
        $v3Inds = [];
        foreach ([['GA', 40.0], ['GB', 25.0], ['GC', 35.0]] as $idx => [$code, $max]) {
            $g = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $v3->id, 'code' => $code, 'name' => "Nhóm {$code}", 'display_order' => $idx + 1]);
            $c = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $g->id, 'code' => "TC-{$code}.1", 'name' => "TC {$code}", 'max_score' => $max, 'display_order' => 1]);
            $v3Inds[] = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c->id, 'code' => "TC-{$code}.1.1", 'name' => "Chỉ tiêu {$code}", 'max_score' => $max, 'display_order' => 1]);
        }

        // Version 2: 5 trụ cột ESG (P1 25, P2 20, P3 20, P4 15, P5 20)
        $v5 = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'V-5P-'.Str::random(4),
            'name' => 'Bộ 5 trụ cột ESG',
            'effective_from' => '2027-01-01',
            'status' => 'PUBLISHED',
        ]);
        $v5Inds = [];
        foreach ([['P1', 25.0], ['P2', 20.0], ['P3', 20.0], ['P4', 15.0], ['P5', 20.0]] as $idx => [$code, $max]) {
            $g = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $v5->id, 'code' => $code, 'name' => "Trụ cột {$code}", 'display_order' => $idx + 1]);
            $c = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $g->id, 'code' => "TC-{$code}.1", 'name' => "TC {$code}", 'max_score' => $max, 'display_order' => 1]);
            $v5Inds[] = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c->id, 'code' => "TC-{$code}.1.1", 'name' => "Chỉ tiêu {$code}", 'max_score' => $max, 'display_order' => 1]);
        }

        $app3 = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'application_number' => 'HS-3G-'.Str::random(4),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $v3->id,
            'target_star' => 4,
            'status' => 'SELF_ASSESSING',
        ]);
        foreach ($v3Inds as $ind) {
            SelfAssessmentModel::create([
                'id' => (string) Str::uuid(),
                'application_id' => $app3->id,
                'indicator_id' => $ind->id,
                'score' => (float) $ind->max_score - 2.0,
                'status' => 'COMPLETED',
            ]);
        }

        $app5 = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'application_number' => 'HS-5P-'.Str::random(4),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $v5->id,
            'target_star' => 5,
            'status' => 'SELF_ASSESSING',
        ]);
        foreach ($v5Inds as $ind) {
            SelfAssessmentModel::create([
                'id' => (string) Str::uuid(),
                'application_id' => $app5->id,
                'indicator_id' => $ind->id,
                'score' => (float) $ind->max_score - 3.0,
                'status' => 'COMPLETED',
            ]);
        }

        $service = app(DashboardReportService::class);

        // Mặc định KHÔNG trộn 8 trục (chỉ lấy đúng 1 phiên bản)
        $defaultAnalytics = $service->getOcopAnalyticsSummary($coop->id);
        $this->assertCount(2, $defaultAnalytics['available_criteria_versions']);
        $this->assertNotContains(count($defaultAnalytics['radar_pillars']), [8], 'Không được trộn lẫn trục 3 nhóm và 5 trụ cột.');

        // Chọn tường minh phiên bản 5 trụ cột ESG
        $esgAnalytics = $service->getOcopAnalyticsSummary($coop->id, $v5->id);
        $this->assertSame($v5->id, $esgAnalytics['selected_criteria_version']['id']);
        $this->assertCount(5, $esgAnalytics['radar_pillars']);
        $this->assertSame([25.0, 20.0, 20.0, 15.0, 20.0], array_map('floatval', array_column($esgAnalytics['radar_pillars'], 'maxScore')));
        $this->assertSame([22.0, 17.0, 17.0, 12.0, 17.0], array_map('floatval', array_column($esgAnalytics['radar_pillars'], 'score')));

        // Chọn tường minh phiên bản 3 phần QĐ 1489
        $qdAnalytics = $service->getOcopAnalyticsSummary($coop->id, $v3->id);
        $this->assertSame($v3->id, $qdAnalytics['selected_criteria_version']['id']);
        $this->assertCount(3, $qdAnalytics['radar_pillars']);
        $this->assertSame([40.0, 25.0, 35.0], array_map('floatval', array_column($qdAnalytics['radar_pillars'], 'maxScore')));
    }
}
