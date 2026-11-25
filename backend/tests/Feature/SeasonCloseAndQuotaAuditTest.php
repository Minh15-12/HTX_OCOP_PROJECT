<?php

namespace Tests\Feature;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\CropSeasonService;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Tests\TestCase;

class SeasonCloseAndQuotaAuditTest extends TestCase
{
    public function test_close_season_blocks_when_over_quota_harvest_needs_reconciliation(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_SEA_'.Str::random(5),
            'legal_name' => 'HTX Mùa Vụ Test',
            'status' => 'ACTIVE',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-'.Str::random(5),
            'name' => 'Vùng trồng Test',
            'crop' => 'Ớt chuông',
            'area' => 2.5,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-'.Str::random(4),
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Test Chốt Sổ',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonths(2)->toDateString(),
            'expected_end_date' => now()->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => now()->toDateString(),
            'quantity' => 500,
            'unit' => 'kg',
            'grade' => 'GRADE_A',
            'is_over_quota' => true,
            'quota_excess_kg' => 50,
            'quota_audit_status' => 'NEEDS_RECONCILIATION',
        ]);

        /** @var CropSeasonService $seasonService */
        $seasonService = app(CropSeasonService::class);

        try {
            $seasonService->closeSeason($season->id);
            $this->fail('Expected DomainException OVER_QUOTA_AUDIT_PENDING was not thrown.');
        } catch (DomainException $e) {
            $this->assertEquals('OVER_QUOTA_AUDIT_PENDING', $e->getErrorCode());
        }

        // Once BKS approves over-quota audit, season can close cleanly
        $harvest->update(['quota_audit_status' => 'APPROVED']);
        $closed = $seasonService->closeSeason($season->id);

        $this->assertEquals('COMPLETED', $closed->status);
    }
}
