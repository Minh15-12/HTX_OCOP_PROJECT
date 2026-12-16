<?php

namespace Database\Seeders\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;

/**
 * Ensures supporting warehouse stock issues, an unmapped plot (for UNVERIFIABLE tests),
 * and clean lookup context exist before IcsTriageAndTankMixDemoSeeder generates logs.
 */
class IcsDemoScenarioSupport
{
    /**
     * Create an idempotent APPROVED/ISSUED stock issue covering demo materials so
     * stock_quota_reconciliation produces real ml/g progress bars and exact quota tiers.
     */
    public static function ensureDemoStockIssue(
        string $coopId,
        CropSeasonModel $season,
        ?string $memberId,
        UserModel $approver,
        array $materials
    ): void {
        $issueNumber = 'PXK-ICS-DEMO-01';
        if (StockIssueModel::withoutGlobalScopes()->where('cooperative_id', $coopId)->where('issue_number', $issueNumber)->exists()) {
            return;
        }

        $warehouseId = WarehouseModel::withoutGlobalScopes()
            ->where('cooperative_id', $coopId)
            ->orderBy('created_at')
            ->value('id');

        if (!$warehouseId) {
            return;
        }

        $lines = [];
        $totalAmount = 0.0;

        $allocations = [
            ['mat' => $materials['neem'] ?? null, 'qty' => 4.0, 'price' => 185000, 'batch' => 'LOT-NEEM-2612'],
            ['mat' => $materials['tricho'] ?? null, 'qty' => 4.0, 'price' => 95000, 'batch' => 'LOT-TRICHO-2612'],
            ['mat' => $materials['calmag'] ?? null, 'qty' => 2.0, 'price' => 620000, 'batch' => 'LOT-CALMAG-2612'],
            ['mat' => $materials['orius'] ?? null, 'qty' => 10.0, 'price' => 240000, 'batch' => 'LOT-ORIUS-2612'],
            ['mat' => $materials['metarhizium'] ?? null, 'qty' => 1.0, 'price' => 110000, 'batch' => 'LOT-META-2612'],
        ];

        foreach ($allocations as $alloc) {
            /** @var MaterialModel|null $mat */
            $mat = $alloc['mat'];
            if (!$mat) {
                continue;
            }
            $lineAmount = $alloc['qty'] * $alloc['price'];
            $totalAmount += $lineAmount;
            $lines[] = [
                'material_id' => $mat->id,
                'quantity' => $alloc['qty'],
                'unit_price' => $alloc['price'],
                'batch_code' => $alloc['batch'],
                'line_amount' => $lineAmount,
            ];
        }

        if (empty($lines)) {
            return;
        }

        $issue = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'warehouse_id' => $warehouseId,
            'issue_number' => $issueNumber,
            'issue_date' => now()->subDays(4)->toDateString(),
            'member_id' => $memberId,
            'crop_season_id' => $season->id,
            'is_credit' => false,
            'issue_type' => 'FARMER_SUPPLY',
            'purpose' => 'Cấp vật tư phục vụ đối soát nhật ký hậu kiểm ICS v2',
            'status' => 'ISSUED',
            'total_amount' => $totalAmount,
            'created_by' => $approver->id,
            'approved_by' => $approver->id,
        ]);

        foreach ($lines as $line) {
            StockIssueLineModel::create(array_merge($line, [
                'id' => (string) Str::uuid(),
                'stock_issue_id' => $issue->id,
            ]));
        }
    }

    /**
     * Ensure one active plot without a GIS GeoJSON polygon exists so the workbench
     * demonstrates honest UNVERIFIABLE GPS status rather than guessing PASS/FAIL.
     */
    public static function ensureUnmappedPlot(string $productionUnitId): FarmPlotModel
    {
        $existing = FarmPlotModel::where('plot_code', 'PLOT-TT-MORONG-01')->first();
        if ($existing) {
            if ($existing->geometry_geojson !== null) {
                $existing->update(['geometry_geojson' => null]);
            }

            return $existing;
        }

        return FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $productionUnitId,
            'plot_code' => 'PLOT-TT-MORONG-01',
            'area' => 1.5000,
            'status' => 'ACTIVE',
            'greenhouse_type' => 'OPEN_FIELD',
            'geometry_geojson' => null,
            'land_relation' => [
                'note' => 'Khu nhà màng mở rộng mới tiếp nhận — đang chờ đo đạc ranh giới WebGIS.',
            ],
        ]);
    }

    /**
     * Keep demo season plot harvest dates at least 28 days ahead of now() so active spraying
     * logs with normal 3–7 day PHI pass PHI-vs-harvest cross-checking realistically.
     *
     * @param  array<int, string>  $plotIds
     */
    public static function ensureActiveHarvestSchedule(string $seasonId, array $plotIds): void
    {
        if (!Schema::hasTable('crop_season_plots')) {
            return;
        }

        $minSafeHarvest = now()->addDays(21)->toDateString();
        $targetStart = now()->addDays(28)->toDateString();
        $targetEnd = now()->addDays(60)->toDateString();

        foreach (array_unique($plotIds) as $plotId) {
            $row = CropSeasonPlotModel::where('crop_season_id', $seasonId)
                ->where('plot_id', $plotId)
                ->first();

            if ($row && (!$row->expected_harvest_start || $row->expected_harvest_start->toDateString() < $minSafeHarvest)) {
                $row->update([
                    'expected_harvest_start' => $targetStart,
                    'expected_harvest_end' => $targetEnd,
                ]);
            }
        }
    }

    public static function findIngredient(string $keyword): ?PesticideActiveIngredientModel
    {
        return PesticideActiveIngredientModel::where('canonical_name', 'like', "%{$keyword}%")->first();
    }

    public static function resolveDemoApprover(string $coopId, UserModel $fallbackUser): UserModel
    {
        $officer = UserModel::where('cooperative_id', $coopId)
            ->where('id', '!=', $fallbackUser->id)
            ->whereIn('username', ['admin_htx', 'kysu_htx', 'admin'])
            ->first();

        if ($officer) {
            return $officer;
        }

        return UserModel::where('cooperative_id', $coopId)
            ->where('id', '!=', $fallbackUser->id)
            ->first() ?? $fallbackUser;
    }

    /**
     * Safely delete an existing demo record (attachments + items + revisions + PHI + log)
     * before re-seeding so dates, real JPEG files, EXIF, dHash, and v2 precheck stay fresh.
     */
    public static function purgeExistingDemoLog(string $clientUuid): void
    {
        $existing = DB::table('farming_logs')->where('client_uuid', $clientUuid)->first(['id']);
        if (!$existing) {
            return;
        }

        $logId = $existing->id;
        if (Schema::hasTable('material_usages')) {
            DB::table('material_usages')->where('farming_log_id', $logId)->delete();
        }
        DB::table('farming_log_attachments')->where('farming_log_id', $logId)->delete();
        DB::table('farming_log_items')->where('farming_log_id', $logId)->delete();
        DB::table('farming_log_revisions')->where('farming_log_id', $logId)->delete();
        DB::table('farming_log_amendments')->where('farming_log_id', $logId)->delete();
        DB::table('phi_calculations')->where('farming_log_id', $logId)->delete();
        DB::table('farming_logs')->where('id', $logId)->delete();
    }
}
