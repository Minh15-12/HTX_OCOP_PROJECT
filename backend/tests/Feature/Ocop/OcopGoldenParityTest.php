<?php

namespace Tests\Feature\Ocop;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\SelfAssessmentModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

/**
 * Suite 2 (Backend Half) — Differential Golden Oracle Parity Test (PHP <-> TypeScript).
 *
 * Reads the shared `shared/testing/ocop_golden_vectors.json` used simultaneously by
 * Vitest (`ocopGoldenParity.test.ts`) to guarantee 100% score & star-rating parity
 * between PHP OcopReadinessService and TypeScript ocopScoring.ts across exact boundaries.
 */
class OcopGoldenParityTest extends TestCase
{
    use RefreshDatabase;

    public function test_backend_readiness_engine_matches_all_shared_golden_vectors_with_frontend(): void
    {
        $vectorPath = base_path('../shared/testing/ocop_golden_vectors.json');
        $this->assertFileExists($vectorPath);

        $decoded = json_decode((string) file_get_contents($vectorPath), true, 512, JSON_THROW_ON_ERROR);
        $vectors = $decoded['vectors'] ?? [];
        $this->assertNotEmpty($vectors);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-GOLD-01',
            'legal_name' => 'HTX Đối Chiếu Golden Vectors',
            'status' => 'ACTIVE',
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD-GOLD-01',
            'product_name' => 'Sản phẩm Golden Parity',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);

        /** @var OcopReadinessService $readiness */
        $readiness = app(OcopReadinessService::class);

        foreach ($vectors as $v) {
            $version = CriteriaVersionModel::create([
                'id' => (string) Str::uuid(),
                'version_code' => 'VER-'.$v['id'],
                'name' => $v['description'],
                'status' => 'PUBLISHED',
                'star_thresholds' => $v['thresholds'],
            ]);

            $app = OcopApplicationModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coop->id,
                'product_id' => $product->id,
                'criteria_version_id' => $version->id,
                'application_number' => 'HS-'.$v['id'],
                'status' => 'SELF_EVALUATING',
            ]);

            $gOrder = 1;
            foreach ($v['groups'] as $gDef) {
                $group = CriteriaGroupModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_version_id' => $version->id,
                    'code' => $gDef['code'],
                    'name' => $gDef['name'],
                    'max_score' => $gDef['max'],
                    'display_order' => $gOrder++,
                ]);

                $criterion = CriterionModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_group_id' => $group->id,
                    'code' => $gDef['code'].'-CRIT',
                    'name' => 'Tiêu chí '.$gDef['code'],
                    'max_score' => $gDef['max'],
                    'display_order' => 1,
                ]);

                $iOrder = 1;
                foreach ($gDef['indicators'] as $iDef) {
                    $ind = IndicatorModel::create([
                        'id' => (string) Str::uuid(),
                        'criterion_id' => $criterion->id,
                        'code' => $iDef['code'],
                        'name' => 'Chỉ tiêu '.$iDef['code'],
                        'max_score' => $iDef['max'],
                        'is_mandatory' => (bool) $iDef['mandatory'],
                        'display_order' => $iOrder++,
                    ]);

                    SelfAssessmentModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coop->id,
                        'application_id' => $app->id,
                        'indicator_id' => $ind->id,
                        'score' => $iDef['score'],
                        'status' => 'COMPLETED',
                    ]);
                }
            }

            $report = $readiness->evaluate($app->fresh(), verifyStorage: false);
            $sa = $report['self_assessment'];

            $this->assertSame(
                (float) $v['expected']['totalScore'],
                (float) $sa['total_score'],
                "Vector {$v['id']}: total_score mismatch"
            );
            $this->assertSame(
                (int) $v['expected']['starRating'],
                (int) $sa['estimated_star'],
                "Vector {$v['id']}: estimated_star mismatch"
            );

            foreach ($v['expected']['groupScores'] as $gCode => $expectedGroupScore) {
                $this->assertSame(
                    (float) $expectedGroupScore,
                    (float) ($sa['group_scores'][$gCode] ?? -1),
                    "Vector {$v['id']}: group score mismatch for {$gCode}"
                );
            }
        }
    }
}
