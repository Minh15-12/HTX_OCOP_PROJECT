<?php

namespace Database\Seeders;

use Carbon\Carbon;
use Database\Seeders\Support\IcsDemoScenarioCatalog;
use Database\Seeders\Support\IcsDemoScenarioSupport;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Modules\Agriculture\Application\Services\FarmingLogPrecheckService;
use Modules\Agriculture\Application\Services\IcsPolicyConfigService;
use Modules\Agriculture\Application\Services\TankMixCompatibilityService;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogRevisionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class IcsTriageAndTankMixDemoSeeder extends Seeder
{
    public function run(): void
    {
        $season = CropSeasonModel::with('productionUnit')
            ->where('status', 'ACTIVE')
            ->withCount('farmingLogs')
            ->orderByDesc('farming_logs_count')
            ->orderByDesc('start_date')
            ->first()
            ?? CropSeasonModel::with('productionUnit')->first();

        if (!$season || !$season->productionUnit) {
            $this->command?->warn('Chưa có mùa vụ ACTIVE để seed dữ liệu Hậu kiểm ICS.');

            return;
        }

        $coopId = $season->productionUnit->cooperative_id;

        // Xã viên thực hiện thực địa (khác admin/officer để bảo đảm SoD)
        $farmer1 = UserModel::where('username', 'xavien01')->first()
            ?? UserModel::where('cooperative_id', $coopId)->first();
        $farmer2 = UserModel::where('username', 'thanhvien01')->first() ?? $farmer1;

        if (!$farmer1) {
            $this->command?->warn('Không tìm thấy tài khoản xã viên để seed dữ liệu ICS.');

            return;
        }

        $approver = IcsDemoScenarioSupport::resolveDemoApprover($coopId, $farmer1);
        $farmer1MemberId = DB::table('members')->where('user_id', $farmer1->id)->value('id');
        $assignedPlotIds = $farmer1MemberId
            ? MemberPlotAssignmentModel::where('member_id', $farmer1MemberId)->pluck('plot_id')->all()
            : [];

        $farmer1Plots = !empty($assignedPlotIds)
            ? FarmPlotModel::whereIn('id', $assignedPlotIds)->get()
            : collect();

        $allPlots = FarmPlotModel::where('production_unit_id', $season->production_unit_id)
            ->where('plot_code', '!=', 'PLOT-TT-MORONG-01')
            ->get();
        if ($allPlots->isEmpty()) {
            $allPlots = FarmPlotModel::where('plot_code', '!=', 'PLOT-TT-MORONG-01')->get();
        }
        if ($allPlots->isEmpty()) {
            $this->command?->warn('Không có thửa đất nào để seed dữ liệu ICS.');

            return;
        }

        $plotA = $farmer1Plots->first() ?? $allPlots->first();
        $plotB = $farmer1Plots->skip(1)->first() ?? $allPlots->skip(1)->first() ?? $plotA;
        $plotC = $allPlots->whereNotIn('id', [$plotA->id, $plotB->id])->first() ?? $plotB;
        $plotD = $allPlots->whereNotIn('id', [$plotA->id, $plotB->id, $plotC->id])->first() ?? $plotC;
        $plotNoGis = IcsDemoScenarioSupport::ensureUnmappedPlot($season->production_unit_id);

        IcsDemoScenarioSupport::ensureActiveHarvestSchedule($season->id, [
            $plotA->id,
            $plotB->id,
            $plotC->id,
            $plotD->id,
        ]);

        $catalogVersion = PesticideCatalogVersionModel::where('status', 'PUBLISHED')
            ->orderByDesc('effective_from')
            ->first();

        $matNeem = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Neem Oil%')->first();
        $matTricho = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Trichoderma%')->first();
        $matCalMag = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Cal-Mag%')->first();
        $matOrius = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Orius%')->first();
        $matMeta = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Metarhizium%')->first();

        IcsDemoScenarioSupport::ensureDemoStockIssue($coopId, $season, $farmer1MemberId, $approver, [
            'neem' => $matNeem,
            'tricho' => $matTricho,
            'calmag' => $matCalMag,
            'orius' => $matOrius,
            'metarhizium' => $matMeta,
        ]);

        $policyService = app(IcsPolicyConfigService::class);
        $policy = $policyService->getForCooperative($coopId);
        $precheck = app(FarmingLogPrecheckService::class);
        $attachmentService = app(FarmingLogAttachmentService::class);
        $compatibilityService = app(TankMixCompatibilityService::class);

        $specs = IcsDemoScenarioCatalog::buildSpecs([
            'season' => $season,
            'plotA' => $plotA,
            'plotB' => $plotB,
            'plotC' => $plotC,
            'plotD' => $plotD,
            'plotNoGis' => $plotNoGis,
            'farmer1' => $farmer1,
            'farmer2' => $farmer2,
            'approver' => $approver,
            'catalogVersion' => $catalogVersion,
            'policy' => $policy,
            'matNeem' => $matNeem,
            'matTricho' => $matTricho,
            'matCalMag' => $matCalMag,
            'matOrius' => $matOrius,
            'matMeta' => $matMeta,
            'ingNeem' => IcsDemoScenarioSupport::findIngredient('Azadirachtin'),
            'ingMatrine' => IcsDemoScenarioSupport::findIngredient('Matrine'),
            'ingCopper' => IcsDemoScenarioSupport::findIngredient('Copper'),
            'ingTricho' => IcsDemoScenarioSupport::findIngredient('Trichoderma'),
            'ingMancozeb' => IcsDemoScenarioSupport::findIngredient('Mancozeb'),
            'ingMineralOil' => IcsDemoScenarioSupport::findIngredient('Dầu khoáng'),
            'ingAbamectin' => IcsDemoScenarioSupport::findIngredient('Abamectin'),
        ]);

        // Dọn rác E2E test cũ (nếu có) và các bản ghi demo ics-demo-2026-* trước khi nạp mới
        $cleanedE2e = IcsDemoScenarioSupport::cleanupLegacyE2eArtifacts();
        foreach ($specs as $spec) {
            IcsDemoScenarioSupport::purgeExistingDemoLog($spec['client_uuid']);
        }

        $exactDupDataUrl = null;
        $tierCounts = ['GREEN' => 0, 'YELLOW' => 0, 'RED' => 0];

        foreach ($specs as $spec) {
            $images = $spec['images'] ?? [];
            if (!empty($spec['capture_dup_source']) && !empty($images[0])) {
                $exactDupDataUrl = $images[0];
            }
            if (!empty($spec['use_exact_dup_source']) && $exactDupDataUrl !== null) {
                $images = [$exactDupDataUrl];
            }

            $log = $this->createRealisticDemoLog(
                clientUuid: $spec['client_uuid'],
                attributes: $spec['attributes'],
                coopId: $coopId,
                imageDataUrls: $images,
                items: $spec['items'] ?? [],
                precheck: $precheck,
                attachmentService: $attachmentService,
                compatibilityService: $compatibilityService,
                policy: $policy,
                createdAtOverride: $spec['created_at_override'] ?? null
            );

            if ($log->status === 'SUBMITTED' && isset($tierCounts[$log->ics_risk_tier])) {
                $tierCounts[$log->ics_risk_tier]++;
            }

            if (!empty($spec['create_revision_v1']) && !FarmingLogRevisionModel::where('farming_log_id', $log->id)->exists()) {
                FarmingLogRevisionModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'farming_log_id' => $log->id,
                    'version_no' => 1,
                    'snapshot_before' => ['water_volume_liters' => 100, 'description' => 'Phun phòng nấm lá luống 2'],
                    'snapshot_after' => ['water_volume_liters' => 120, 'description' => $log->description],
                    'diff_summary' => [
                        'water_volume_liters' => ['before' => 100, 'after' => 120],
                        'description' => ['before' => 'Phun phòng nấm lá luống 2', 'after' => $log->description],
                    ],
                    'rejection_reason' => 'Chưa ghi rõ thể tích bình pha thực tế và xác nhận sự cố.',
                    'correction_reason' => 'Đã cập nhật đúng thể tích bình 120L và bổ sung tường trình sự cố.',
                    'corrected_by' => $farmer2->id,
                    'prev_hash' => str_repeat('0', 64),
                    'hash_sha256' => hash('sha256', 'REV-ICS-DEMO-17-V1'),
                ]);
            }
        }

        // Bổ sung ảnh thật theo đúng loại công việc cho toàn bộ nhật ký cũ chưa có file MinIO/dHash
        $backfilledCount = IcsDemoScenarioSupport::backfillLegacyLogsWithoutRealAttachments($coopId);
        $policyService->recalculatePendingLogs($coopId);

        $this->command?->info(sprintf(
            'Đã seed thành công 23 bản ghi ICS v2 (SUBMITTED: %d Xanh, %d Vàng, %d Đỏ; 2 Từ chối; 2 False-Positive), backfill ảnh thật cho %d nhật ký cũ và dọn %d bản ghi E2E.',
            $tierCounts['GREEN'],
            $tierCounts['YELLOW'],
            $tierCounts['RED'],
            $backfilledCount,
            $cleanedE2e
        ));
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, string>  $imageDataUrls
     * @param  array<int, array<string, mixed>>  $items
     */
    private function createRealisticDemoLog(
        string $clientUuid,
        array $attributes,
        string $coopId,
        array $imageDataUrls,
        array $items,
        FarmingLogPrecheckService $precheck,
        FarmingLogAttachmentService $attachmentService,
        TankMixCompatibilityService $compatibilityService,
        mixed $policy,
        mixed $createdAtOverride = null
    ): FarmingLogModel {
        $logId = (string) Str::uuid();
        $log = FarmingLogModel::create(array_merge($attributes, [
            'id' => $logId,
            'client_uuid' => $clientUuid,
            'attachment_reference' => [],
            'prev_hash' => str_repeat('0', 64),
            'hash_sha256' => hash('sha256', $clientUuid.'|'.$logId),
        ]));

        if ($createdAtOverride !== null) {
            DB::table('farming_logs')->where('id', $log->id)->update(['created_at' => $createdAtOverride]);
            $log->refresh();
        }

        foreach ($items as $itemData) {
            FarmingLogItemModel::create(array_merge($itemData, [
                'id' => (string) Str::uuid(),
                'farming_log_id' => $log->id,
            ]));
        }

        $storedResult = ['records' => [], 'duplicate_sources' => [], 'near_duplicate_sources' => []];
        if (!empty($imageDataUrls)) {
            $storedResult = $attachmentService->processAndStore(
                logId: $log->id,
                cooperativeId: $coopId,
                rawReferences: $imageDataUrls,
                defaultRole: 'FIELD_EVIDENCE',
                phashHammingThreshold: $policy->phashHammingWarnThreshold
            );

            $paths = array_values(array_filter(array_map(
                static fn (array $r) => $r['storage_path'] ?? null,
                $storedResult['records']
            )));

            $log->update(['attachment_reference' => $paths]);
        }

        $log->load('items', 'attachments', 'material');

        $doseMetrics = [];
        $hasUnknown = false;
        if ($log->items->isNotEmpty()) {
            try {
                $compat = $compatibilityService->evaluate(
                    items: $log->items->map(fn ($i) => [
                        'material_id' => $i->material_id,
                        'material_name' => $i->material_name,
                        'active_ingredient' => $i->active_ingredient,
                        'resistance_group' => $i->resistance_group,
                        'quantity_applied' => (float) $i->quantity_applied,
                        'unit' => $i->unit,
                        'phi_days' => (int) $i->phi_days,
                        'is_external_purchase' => (bool) $i->is_external_purchase,
                    ])->all(),
                    plotId: $log->plot_id,
                    activityDate: $log->activity_date?->format('Y-m-d'),
                    cooperativeId: $coopId,
                    activityType: (string) $log->activity_type,
                    excludeLogId: $log->id
                );
                $doseMetrics = $compat['dose_metrics'] ?? [];
                $hasUnknown = (bool) ($compat['has_unknown_material'] ?? false);
            } catch (\Throwable) {
                $doseMetrics = [];
            }
        }

        $precheckResult = $precheck->evaluate($log, $policy, [
            'attachment_count' => count($imageDataUrls),
            'duplicate_hashes' => $storedResult['duplicate_sources'],
            'near_duplicate_hashes' => $storedResult['near_duplicate_sources'],
            'has_unknown_material' => $hasUnknown,
            'dose_metrics' => $doseMetrics,
        ]);

        $log->update([
            'ics_risk_tier' => $precheckResult['ics_risk_tier'],
            'precheck_results' => $precheckResult,
        ]);

        $this->ensurePhiRecord($log, $items);

        return $log->fresh(['items', 'attachments']);
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function ensurePhiRecord(FarmingLogModel $log, array $items = []): void
    {
        $phiDays = (int) ($log->phi_days ?? 0);
        if ($phiDays <= 0 || in_array(strtoupper((string) $log->status), ['REJECTED', 'VOIDED'], true)) {
            return;
        }

        $actDate = Carbon::parse($log->activity_date);
        $safetyDate = $actDate->copy()->addDays($phiDays)->format('Y-m-d');
        $materialId = $log->material_id;
        if (!$materialId) {
            foreach ($items as $it) {
                if (!empty($it['material_id'])) {
                    $materialId = $it['material_id'];
                    break;
                }
            }
        }

        PhiCalculationModel::firstOrCreate(
            ['farming_log_id' => $log->id],
            [
                'id' => (string) Str::uuid(),
                'material_id' => $materialId,
                'application_date' => $actDate->format('Y-m-d'),
                'configured_phi_days' => $phiDays,
                'safety_date' => $safetyDate,
                'status' => 'ACTIVE',
                'source_reference' => ['source' => 'FARMING_LOG', 'log_id' => $log->id],
                'created_at' => now(),
            ]
        );

        if ($safetyDate > now()->format('Y-m-d') && $log->plot_id) {
            FarmPlotModel::where('id', $log->plot_id)->update(['status' => 'IN_QUARANTINE']);
        }
    }
}
