<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Agriculture\Application\Support\AgrochemicalCacheKeys;
use Modules\Agriculture\Domain\ValueObjects\IcsPolicyConfig;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;

class IcsPolicyConfigService
{
    public function __construct(
        private readonly AuditService $auditService,
        private readonly FarmingLogPrecheckService $precheckService,
        private readonly TankMixCompatibilityService $compatibilityService
    ) {}

    public function getForCooperative(?string $cooperativeId): IcsPolicyConfig
    {
        if (!$cooperativeId) {
            return new IcsPolicyConfig;
        }

        $cached = Cache::get(AgrochemicalCacheKeys::icsPolicyKey($cooperativeId));
        if (is_array($cached)) {
            return IcsPolicyConfig::fromArray($cached);
        }

        $coop = CooperativeModel::find($cooperativeId);
        $legal = $coop?->legal_information ?? [];
        $saved = $legal['system_settings']['ics_policy'] ?? [];
        $config = IcsPolicyConfig::fromArray(is_array($saved) ? $saved : []);

        Cache::put(
            AgrochemicalCacheKeys::icsPolicyKey($cooperativeId),
            $config->toArray(),
            AgrochemicalCacheKeys::DEFAULT_TTL_SECONDS
        );

        return $config;
    }

    public function updateForCooperative(string $cooperativeId, array $incomingPolicy): IcsPolicyConfig
    {
        $coop = CooperativeModel::find($cooperativeId);
        if (!$coop) {
            throw new DomainException('Không xác định được Hợp tác xã để lưu cấu hình ICS.', 'TENANT_REQUIRED', null, 404);
        }

        $legal = is_array($coop->legal_information) ? $coop->legal_information : [];
        $systemSettings = is_array($legal['system_settings'] ?? null) ? $legal['system_settings'] : [];
        $beforePolicy = is_array($systemSettings['ics_policy'] ?? null)
            ? IcsPolicyConfig::fromArray($systemSettings['ics_policy'])->toArray()
            : IcsPolicyConfig::fromArray([])->toArray();

        $normalized = IcsPolicyConfig::validateAndMerge($beforePolicy, $incomingPolicy);
        unset($normalized['bounds'], $normalized['locked_invariants']);

        $systemSettings['ics_policy'] = $normalized;
        $legal['system_settings'] = $systemSettings;
        $coop->update(['legal_information' => $legal]);

        AgrochemicalCacheKeys::forgetTenantIcsPolicy($cooperativeId);
        AgrochemicalCacheKeys::bumpTenantVersionHash($cooperativeId);

        $this->auditService->log(
            action: 'ICS_POLICY_UPDATED',
            entityType: 'SystemSetting',
            entityId: $coop->id,
            before: $beforePolicy,
            after: $normalized,
            cooperativeId: $coop->id
        );

        return $this->getForCooperative($cooperativeId);
    }

    /**
     * Re-evaluate all SUBMITTED (pending) farming logs for a single cooperative tenant
     * using the latest saved IcsPolicyConfig.
     *
     * @return array{recalculated_count: int, tier_counts: array{GREEN: int, YELLOW: int, RED: int}}
     */
    public function recalculatePendingLogs(string $cooperativeId): array
    {
        $policy = $this->getForCooperative($cooperativeId);
        $tierCounts = ['GREEN' => 0, 'YELLOW' => 0, 'RED' => 0];
        $updated = 0;

        DB::transaction(function () use ($cooperativeId, $policy, &$tierCounts, &$updated) {
            $pendingLogs = FarmingLogModel::with(['items', 'attachments', 'plot', 'cropSeason.productionUnit'])
                ->where('status', 'SUBMITTED')
                ->whereHas('cropSeason.productionUnit', function ($q) use ($cooperativeId) {
                    $q->where('cooperative_id', $cooperativeId);
                })
                ->lockForUpdate()
                ->get();

            foreach ($pendingLogs as $log) {
                $evalItems = [];
                if ($log->items->isNotEmpty()) {
                    $evalItems = $log->items->map(fn ($i) => [
                        'material_id' => $i->material_id,
                        'material_name' => $i->material_name,
                        'active_ingredient' => $i->active_ingredient,
                        'resistance_group' => $i->resistance_group,
                        'quantity_applied' => (float) $i->quantity_applied,
                        'unit' => $i->unit,
                        'phi_days' => (int) $i->phi_days,
                        'is_external_purchase' => (bool) $i->is_external_purchase,
                    ])->all();
                } elseif ($log->material_id || $log->active_ingredient) {
                    $evalItems = [[
                        'material_id' => $log->material_id,
                        'material_name' => $log->material?->name ?: ($log->active_ingredient ?: 'Vật tư'),
                        'active_ingredient' => $log->active_ingredient,
                        'resistance_group' => $log->resistance_group,
                        'quantity_applied' => (float) ($log->quantity_applied ?? 0),
                        'unit' => (string) ($log->unit ?? 'ml'),
                        'phi_days' => (int) ($log->phi_days ?? 0),
                        'is_external_purchase' => (bool) $log->is_external_purchase,
                    ]];
                }

                $doseMetrics = [];
                $hasUnknown = false;
                if (!empty($evalItems)) {
                    try {
                        $compat = $this->compatibilityService->evaluate(
                            items: $evalItems,
                            plotId: $log->plot_id,
                            activityDate: $log->activity_date?->format('Y-m-d'),
                            cooperativeId: $cooperativeId,
                            activityType: (string) $log->activity_type,
                            excludeLogId: $log->id
                        );
                        $doseMetrics = $compat['dose_metrics'] ?? [];
                        $hasUnknown = (bool) ($compat['has_unknown_material'] ?? false);
                    } catch (\Throwable) {
                        $doseMetrics = [];
                    }
                }

                $precheck = $this->precheckService->evaluate($log, $policy, [
                    'has_unknown_material' => $hasUnknown,
                    'dose_metrics' => $doseMetrics,
                ]);

                $tier = $precheck['ics_risk_tier'] ?? 'YELLOW';
                $tierCounts[$tier] = ($tierCounts[$tier] ?? 0) + 1;

                $recomputedGpsVerified = $log->gps_distance_to_edge_meters !== null
                    ? ((float) $log->gps_distance_to_edge_meters <= $policy->gpsToleranceMeters)
                    : (bool) $log->is_gps_verified;

                $log->update([
                    'ics_risk_tier' => $tier,
                    'precheck_results' => $precheck,
                    'ics_policy_snapshot' => $policy->toArray(),
                    'is_gps_verified' => $recomputedGpsVerified,
                ]);
                $updated++;
            }

            $this->auditService->log(
                action: 'ICS_POLICY_PENDING_RECALCULATED',
                entityType: 'SystemSetting',
                entityId: $cooperativeId,
                after: [
                    'recalculated_count' => $updated,
                    'tier_counts' => $tierCounts,
                ],
                cooperativeId: $cooperativeId
            );
        });

        return [
            'recalculated_count' => $updated,
            'tier_counts' => $tierCounts,
        ];
    }

    /**
     * Aggregate dismissed false-positive check counts across verified logs in the cooperative
     * so managers can tune ICS thresholds based on real field data.
     *
     * @return array<string, int>
     */
    public function getFalsePositiveStats(string $cooperativeId): array
    {
        $logs = FarmingLogModel::whereNotNull('ics_review_metadata')
            ->whereHas('cropSeason.productionUnit', fn ($q) => $q->where('cooperative_id', $cooperativeId))
            ->select(['id', 'ics_review_metadata'])
            ->get();

        $counts = [];
        foreach ($logs as $log) {
            $meta = is_array($log->ics_review_metadata) ? $log->ics_review_metadata : [];
            $dismissed = is_array($meta['dismissed_checks'] ?? null) ? $meta['dismissed_checks'] : [];
            foreach ($dismissed as $code) {
                $key = (string) $code;
                if ($key !== '') {
                    $counts[$key] = ($counts[$key] ?? 0) + 1;
                }
            }
        }

        return $counts;
    }
}
