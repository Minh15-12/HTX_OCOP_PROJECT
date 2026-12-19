<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogAmendmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogRevisionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

/**
 * Audit-Safe Error Correction Lifecycle for Farming Logs:
 * 1) Pre-harvest Revision & Resubmit (snapshot_before/after + diff + re-hash + Pre-check re-score)
 * 2) Soft Voiding (VOIDED replacing hard delete; keeps hash chain intact)
 * 3) Immutable Post-Harvest / Frozen Addendum (farming_log_amendments + PHI Lot Recall alert)
 */
class FarmingLogCorrectionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AgrochemicalCatalogService $catalogService,
        private readonly TankMixCompatibilityService $compatibilityService,
        private readonly IcsPolicyConfigService $icsPolicyService,
        private readonly FarmingLogAttachmentService $attachmentService,
        private readonly FarmingLogPrecheckService $precheckService,
        private readonly FarmingLogService $farmingLogService,
        private readonly AuditService $auditService
    ) {}

    /**
     * Farmer/Officer edits a SUBMITTED or REJECTED log prior to harvest, saving an immutable
     * revision snapshot + diff and resetting status to SUBMITTED for ICS verification.
     *
     * @param  array<string, mixed>  $payload
     */
    public function correctAndResubmitLog(string $id, array $payload, ?string $actorId = null): FarmingLogModel
    {
        $actorId = $actorId ?: auth()->id();
        $log = $this->loadAuthorizedLog($id);
        $this->assertCanMemberOrOfficerMutate($log, $actorId);

        if ($log->cropSeason?->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException(
                'Sổ nhật ký mùa vụ đã khóa đóng băng (FROZEN_ARCHIVED). Chỉ được lập Bút toán Đính chính (Amendment).',
                'LOGBOOK_FROZEN',
                null,
                403
            );
        }

        if (!in_array($log->status, ['SUBMITTED', 'REJECTED'], true)) {
            throw new DomainException(
                "Nhật ký đang ở trạng thái {$log->status}, không thể sửa trực tiếp. Hãy lập Bút toán Đính chính (Amendment).",
                'ERR_REQUIRES_AMENDMENT_FLOW',
                null,
                422
            );
        }

        $actDateStr = (string) ($payload['activity_date'] ?? $log->activity_date?->format('Y-m-d') ?? now()->toDateString());
        $origDateStr = $log->activity_date?->format('Y-m-d') ?? $actDateStr;
        $minDateCheck = min($actDateStr, $origDateStr);

        if ($this->hasPostActivityHarvest($log->crop_season_id, $log->plot_id, $minDateCheck)) {
            throw new DomainException(
                'Thửa đất đã phát sinh thu hoạch sau ngày thực hiện tác vụ này. Vui lòng dùng Bút toán Đính chính (Amendment) để bảo toàn chuỗi truy xuất.',
                'ERR_POST_HARVEST_REQUIRES_AMENDMENT',
                null,
                422
            );
        }

        $coopId = $log->cropSeason->productionUnit->cooperative_id;
        $policy = $this->icsPolicyService->getForCooperative($coopId);

        $newActType = (string) ($payload['activity_type'] ?? $log->activity_type);
        $newActDate = Carbon::parse($actDateStr);
        $newItems = array_key_exists('items', $payload) ? $payload['items'] : null;

        // Build evaluation payload (new items if provided, else existing single material or existing items)
        if (is_array($newItems)) {
            $evalItems = $newItems;
        } elseif ($log->items->isNotEmpty() && !array_key_exists('material_id', $payload) && !array_key_exists('material_name', $payload)) {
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
        } else {
            $matId = $payload['material_id'] ?? $log->material_id;
            $matName = $payload['material_name'] ?? $log->material?->name;
            $activeIng = $payload['active_ingredient'] ?? $log->active_ingredient;
            $evalItems = ($matId || $matName || $activeIng) ? [[
                'material_id' => $matId,
                'material_name' => $matName ?: ($activeIng ?: 'Vật tư'),
                'active_ingredient' => $activeIng,
                'resistance_group' => $payload['resistance_group'] ?? $log->resistance_group,
                'quantity_applied' => (float) ($payload['quantity_applied'] ?? $log->quantity_applied ?? 0),
                'unit' => (string) ($payload['unit'] ?? $log->unit ?? 'ml'),
                'phi_days' => (int) ($payload['phi_days'] ?? $log->phi_days ?? 0),
                'is_external_purchase' => (bool) ($payload['is_external_purchase'] ?? $log->is_external_purchase),
            ]] : [];
        }

        $compatResult = (!empty($evalItems) || strtoupper($newActType) === 'BIOCONTROL')
            ? $this->compatibilityService->evaluate($evalItems, $log->plot_id, $actDateStr, $coopId, $newActType, $log->id)
            : [
                'overall_severity' => 'SAFE',
                'catalog_version' => null,
                'max_phi_days' => 0,
                'requires_kcs_lab' => false,
                'has_unknown_material' => false,
                'warnings' => [],
                'resolved_items' => [],
            ];

        if (($compatResult['overall_severity'] ?? 'SAFE') === 'PROHIBITED') {
            $firstBan = $compatResult['warnings'][0] ?? null;
            throw new DomainException(
                $firstBan['reason'] ?? 'Hoạt chất/vật tư nằm trong danh mục CẤM SỬ DỤNG.',
                'ERR_BANNED_PESTICIDE_VIOLATION',
                ['compatibility' => $compatResult],
                422
            );
        }

        $conflictAck = (bool) ($payload['conflict_acknowledged'] ?? false);
        if (($compatResult['overall_severity'] ?? 'SAFE') === 'CRITICAL_CONFLICT' && !$conflictAck && !$log->conflict_acknowledged_at) {
            throw new DomainException(
                'Phát hiện xung đột phối trộn NGHIÊM TRỌNG (Mức ĐỎ). Vui lòng xác nhận giải trình hoặc tách bình phun.',
                'ERR_TANK_MIX_CRITICAL_CONFLICT',
                ['compatibility' => $compatResult],
                422
            );
        }

        $effectivePhi = max(
            0,
            (int) ($payload['phi_days'] ?? $log->phi_days ?? 0),
            (int) ($compatResult['max_phi_days'] ?? 0)
        );
        $matIdForPhi = $payload['material_id'] ?? $log->material_id;
        if ($effectivePhi === 0 && $matIdForPhi) {
            $mat = MaterialModel::find($matIdForPhi);
            if ($mat && isset($mat->safety_information['phi_days']) && is_numeric($mat->safety_information['phi_days'])) {
                $effectivePhi = max($effectivePhi, (int) $mat->safety_information['phi_days']);
            }
        }

        $isBackdated = max(0.0, $newActDate->copy()->endOfDay()->diffInMinutes(now(), false) / 60.0) > $policy->backdateGraceHours;
        $snapshotBefore = $log->load('items')->toArray();

        return DB::transaction(function () use (
            $log,
            $payload,
            $actorId,
            $coopId,
            $policy,
            $newActType,
            $newActDate,
            $effectivePhi,
            $isBackdated,
            $compatResult,
            $snapshotBefore,
            $newItems,
            $conflictAck
        ) {
            $oldHash = $log->hash_sha256 ?: str_repeat('0', 64);
            $newVersionNo = (int) ($log->revision_count ?? 0) + 1;

            $scalarFields = [
                'activity_type' => $newActType,
                'activity_date' => $newActDate->format('Y-m-d'),
                'description' => array_key_exists('description', $payload) ? $payload['description'] : $log->description,
                'material_id' => array_key_exists('material_id', $payload) ? $payload['material_id'] : $log->material_id,
                'material_batch_number' => array_key_exists('material_batch_number', $payload) ? $payload['material_batch_number'] : $log->material_batch_number,
                'quantity_applied' => array_key_exists('quantity_applied', $payload) ? $payload['quantity_applied'] : $log->quantity_applied,
                'unit' => array_key_exists('unit', $payload) ? $payload['unit'] : $log->unit,
                'phi_days' => $effectivePhi,
                'is_external_purchase' => array_key_exists('is_external_purchase', $payload) ? (bool) $payload['is_external_purchase'] : $log->is_external_purchase,
                'active_ingredient' => array_key_exists('active_ingredient', $payload) ? $payload['active_ingredient'] : $log->active_ingredient,
                'resistance_group' => array_key_exists('resistance_group', $payload) ? $payload['resistance_group'] : $log->resistance_group,
                'material_lot_number' => array_key_exists('material_lot_number', $payload) ? $payload['material_lot_number'] : $log->material_lot_number,
                'material_export_slip_code' => array_key_exists('material_export_slip_code', $payload) ? $payload['material_export_slip_code'] : $log->material_export_slip_code,
                'biocontrol_agent_name' => array_key_exists('biocontrol_agent_name', $payload) ? $payload['biocontrol_agent_name'] : $log->biocontrol_agent_name,
                'biocontrol_release_rate' => array_key_exists('biocontrol_release_rate', $payload) ? $payload['biocontrol_release_rate'] : $log->biocontrol_release_rate,
                'water_volume_liters' => array_key_exists('water_volume_liters', $payload) ? $payload['water_volume_liters'] : $log->water_volume_liters,
                'application_equipment' => array_key_exists('application_equipment', $payload) ? $payload['application_equipment'] : $log->application_equipment,
                'pest_target' => array_key_exists('pest_target', $payload) ? $payload['pest_target'] : $log->pest_target,
                'pest_density' => array_key_exists('pest_density', $payload) ? $payload['pest_density'] : $log->pest_density,
                'fertigation_method' => array_key_exists('fertigation_method', $payload) ? $payload['fertigation_method'] : $log->fertigation_method,
                'ec_solution' => array_key_exists('ec_solution', $payload) ? $payload['ec_solution'] : $log->ec_solution,
                'ec_drain' => array_key_exists('ec_drain', $payload) ? $payload['ec_drain'] : $log->ec_drain,
                'ph_solution' => array_key_exists('ph_solution', $payload) ? $payload['ph_solution'] : $log->ph_solution,
                'tank_composition' => array_key_exists('tank_composition', $payload) ? $payload['tank_composition'] : $log->tank_composition,
                'attachment_reference' => array_key_exists('attachment_reference', $payload) ? $payload['attachment_reference'] : $log->attachment_reference,
                'is_backdated' => $isBackdated,
                'compatibility_status' => $compatResult['overall_severity'] ?? 'SAFE',
                'compatibility_warnings' => $compatResult['warnings'] ?? [],
                'requires_kcs_lab' => (bool) ($compatResult['requires_kcs_lab'] ?? false),
                'status' => 'SUBMITTED',
                'verified_by' => null,
                'verified_at' => null,
                'rejection_reason' => null,
                'revision_count' => $newVersionNo,
                'prev_hash' => $oldHash,
            ];

            $lat = $payload['gps_latitude'] ?? $payload['gps_lat'] ?? null;
            $lng = $payload['gps_longitude'] ?? $payload['gps_lng'] ?? null;
            if ($lat !== null && $lng !== null) {
                $newLat = (float) $lat;
                $newLng = (float) $lng;
                $scalarFields['gps_latitude'] = $newLat;
                $scalarFields['gps_longitude'] = $newLng;

                $plot = $log->plot ?: FarmPlotModel::find($log->plot_id);
                if ($plot) {
                    $geoCheck = $this->farmingLogService->calculateGpsDistanceToPlot(
                        $plot,
                        $newLat,
                        $newLng,
                        (float) $policy->gpsToleranceMeters
                    );
                    $scalarFields['gps_distance_to_edge_meters'] = $geoCheck['distance'];
                    $scalarFields['is_gps_verified'] = $geoCheck['verified'];
                }
            }
            if ($conflictAck) {
                $scalarFields['conflict_acknowledged_at'] = now();
                $scalarFields['conflict_acknowledgement_note'] = $payload['conflict_acknowledgement_note'] ?? null;
            }

            $itemsPayloadForHash = is_array($newItems) ? $newItems : $log->items->toArray();
            $newHash = hash('sha256', sprintf(
                '%s|%s|%s|%s|%s|%d|%s|REV:%d',
                $oldHash,
                $log->id,
                $log->plot_id,
                $newActType,
                $newActDate->format('Y-m-d'),
                $effectivePhi,
                json_encode($itemsPayloadForHash),
                $newVersionNo
            ));
            $scalarFields['hash_sha256'] = $newHash;

            $prevRejection = $log->rejection_reason;
            $log->update($scalarFields);

            if (is_array($newItems)) {
                FarmingLogItemModel::where('farming_log_id', $log->id)->delete();
                $resolvedItems = $compatResult['resolved_items'] ?? [];
                foreach ($newItems as $idx => $item) {
                    $resolved = $resolvedItems[$idx] ?? [];
                    FarmingLogItemModel::create([
                        'id' => (string) Str::uuid(),
                        'farming_log_id' => $log->id,
                        'material_id' => $item['material_id'] ?? ($resolved['material_id'] ?? null),
                        'ingredient_id' => $resolved['ingredient_id'] ?? null,
                        'material_name' => $resolved['material_name'] ?? ($item['material_name'] ?? 'Vật tư'),
                        'item_type' => $item['item_type'] ?? ($resolved['item_type'] ?? 'PESTICIDE'),
                        'active_ingredient' => $resolved['active_ingredient'] ?? ($item['active_ingredient'] ?? null),
                        'resistance_group' => $resolved['resistance_group'] ?? ($item['resistance_group'] ?? null),
                        'compatibility_tags_snapshot' => $resolved['compatibility_tags'] ?? null,
                        'quantity_applied' => $resolved['quantity_applied'] ?? ($item['quantity_applied'] ?? 1),
                        'dose_per_tank' => $resolved['dose_per_tank'] ?? ($item['dose_per_tank'] ?? null),
                        'tank_capacity_liters' => $resolved['tank_capacity_liters'] ?? ($item['tank_capacity_liters'] ?? null),
                        'tank_count' => $resolved['tank_count'] ?? ($item['tank_count'] ?? null),
                        'unit' => $resolved['unit'] ?? ($item['unit'] ?? 'ml'),
                        'phi_days' => max((int) ($item['phi_days'] ?? 0), (int) ($resolved['server_phi_days'] ?? 0)),
                        'is_external_purchase' => (bool) ($item['is_external_purchase'] ?? $scalarFields['is_external_purchase']),
                        'is_unknown_material' => (bool) ($resolved['is_unknown_material'] ?? false),
                        'material_lot_number' => $item['material_lot_number'] ?? null,
                        'material_export_slip_code' => $item['material_export_slip_code'] ?? null,
                    ]);
                }
            }

            $attachmentDupSources = [];
            $attachmentNearDupSources = [];
            if (array_key_exists('attachment_reference', $payload) && is_array($payload['attachment_reference'])) {
                $log->attachments()->delete();
                $attRes = $this->attachmentService->processAndStore(
                    $log->id,
                    $coopId,
                    $payload['attachment_reference'],
                    $log->is_external_purchase ? 'LABEL_PHOTO' : 'FIELD_EVIDENCE',
                    $policy->phashHammingWarnThreshold
                );
                $attachmentDupSources = $attRes['duplicate_sources'] ?? [];
                $attachmentNearDupSources = $attRes['near_duplicate_sources'] ?? [];
            } else {
                $attachmentDupSources = $log->attachments()->where('is_duplicate_hash', true)->get()->toArray();
                $attachmentNearDupSources = $log->attachments()->where('is_near_duplicate_phash', true)->get()->toArray();
            }

            $log->load(['items', 'attachments']);

            $precheck = $this->precheckService->evaluate($log, $policy, [
                'duplicate_hashes' => $attachmentDupSources,
                'near_duplicate_hashes' => $attachmentNearDupSources,
                'attachment_count' => is_array($log->attachment_reference) ? count($log->attachment_reference) : 0,
                'has_unknown_material' => (bool) ($compatResult['has_unknown_material'] ?? false),
                'dose_metrics' => $compatResult['dose_metrics'] ?? [],
            ]);

            $log->update([
                'ics_risk_tier' => $precheck['ics_risk_tier'],
                'precheck_results' => $precheck,
            ]);

            // Sync PHI calculation & quarantine status
            if ($effectivePhi > 0) {
                $safetyDate = $newActDate->copy()->addDays($effectivePhi)->format('Y-m-d');
                PhiCalculationModel::where('farming_log_id', $log->id)->update(['status' => 'CANCELLED']);
                PhiCalculationModel::create([
                    'id' => (string) Str::uuid(),
                    'farming_log_id' => $log->id,
                    'material_id' => $log->material_id,
                    'application_date' => $newActDate->format('Y-m-d'),
                    'configured_phi_days' => $effectivePhi,
                    'safety_date' => $safetyDate,
                    'status' => 'ACTIVE',
                    'source_reference' => ['source' => 'FARMING_LOG_REVISION', 'revision' => $newVersionNo],
                    'created_at' => now(),
                ]);
            } else {
                PhiCalculationModel::where('farming_log_id', $log->id)->update(['status' => 'CANCELLED']);
            }
            $this->farmingLogService->recheckPlotQuarantineStatus($log->plot_id);

            $snapshotAfter = $log->fresh(['items'])->toArray();
            $diffSummary = $this->computeDiffSummary($snapshotBefore, $snapshotAfter);

            FarmingLogRevisionModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'farming_log_id' => $log->id,
                'version_no' => $newVersionNo,
                'snapshot_before' => $snapshotBefore,
                'snapshot_after' => $snapshotAfter,
                'diff_summary' => $diffSummary,
                'rejection_reason' => $prevRejection,
                'correction_reason' => $payload['correction_reason'],
                'corrected_by' => $actorId,
                'prev_hash' => $oldHash,
                'hash_sha256' => $newHash,
            ]);

            $this->auditService->log(
                action: 'FARMING_LOG_REVISED_AND_RESUBMITTED',
                entityType: 'FarmingLog',
                entityId: $log->id,
                before: $snapshotBefore,
                after: [
                    'version_no' => $newVersionNo,
                    'correction_reason' => $payload['correction_reason'],
                    'diff_summary' => $diffSummary,
                ],
                cooperativeId: $coopId
            );

            return $log->fresh([
                'cropSeason.productionUnit',
                'plot',
                'performer',
                'verifier',
                'material',
                'items',
                'attachments',
                'revisions.corrector',
                'amendments',
                'phiCalculations',
            ]);
        });
    }

    /**
     * Soft-void a mistakenly created or duplicate log prior to harvest. Preserves audit trail.
     */
    public function voidLog(string $id, string $voidReason, ?string $actorId = null): FarmingLogModel
    {
        $actorId = $actorId ?: auth()->id();
        $log = $this->loadAuthorizedLog($id);
        $this->assertCanMemberOrOfficerMutate($log, $actorId);

        if ($log->cropSeason?->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException(
                'Sổ nhật ký mùa vụ đã khóa đóng băng (FROZEN_ARCHIVED), không thể hủy bản ghi.',
                'LOGBOOK_FROZEN',
                null,
                403
            );
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException('Nhật ký này đã được đánh dấu hủy (VOIDED) trước đó.', 'ERR_ALREADY_VOIDED', null, 422);
        }

        if ($log->status === 'VERIFIED' && !Gate::allows('AGRICULTURE.UPDATE') && !Gate::allows('FARMING_LOG.UPDATE')) {
            throw new DomainException(
                'Nhật ký đã thẩm định chỉ cán bộ kỹ thuật / Chủ nhiệm HTX mới có quyền hủy.',
                'FORBIDDEN',
                null,
                403
            );
        }

        $actDateStr = $log->activity_date?->format('Y-m-d') ?? now()->toDateString();
        if ($this->hasPostActivityHarvest($log->crop_season_id, $log->plot_id, $actDateStr)) {
            throw new DomainException(
                'Thửa đất đã phát sinh thu hoạch sau ngày thực hiện tác vụ này. Không thể đánh dấu VOIDED, vui lòng lập Bút toán Bổ sung (Amendment).',
                'ERR_POST_HARVEST_REQUIRES_AMENDMENT',
                null,
                422
            );
        }

        $coopId = $log->cropSeason->productionUnit->cooperative_id;
        $before = $log->toArray();

        return DB::transaction(function () use ($log, $voidReason, $actorId, $coopId, $before) {
            $log->update([
                'status' => 'VOIDED',
                'void_reason' => $voidReason,
                'voided_by' => $actorId,
                'voided_at' => now(),
            ]);

            PhiCalculationModel::where('farming_log_id', $log->id)->update(['status' => 'CANCELLED']);
            $this->farmingLogService->recheckPlotQuarantineStatus($log->plot_id);

            $this->auditService->log(
                action: 'FARMING_LOG_VOIDED',
                entityType: 'FarmingLog',
                entityId: $log->id,
                before: $before,
                after: [
                    'status' => 'VOIDED',
                    'void_reason' => $voidReason,
                    'voided_by' => $actorId,
                ],
                cooperativeId: $coopId
            );

            return $log->fresh([
                'cropSeason.productionUnit',
                'plot',
                'performer',
                'verifier',
                'voidedBy',
                'items',
                'revisions',
                'amendments',
                'phiCalculations',
            ]);
        });
    }

    /**
     * Append an immutable post-harvest / post-freeze Amendment to a Farming Log without
     * mutating original historical columns, and detect any PHI breach requiring Lot recall.
     *
     * @param  array<string, mixed>  $payload
     */
    public function createAmendment(string $id, array $payload, ?string $actorId = null): FarmingLogAmendmentModel
    {
        $actorId = $actorId ?: auth()->id();
        $log = $this->loadAuthorizedLog($id);

        if ($log->status === 'VOIDED') {
            throw new DomainException('Không thể lập bút toán đính chính cho nhật ký đã bị hủy (VOIDED).', 'ERR_LOG_VOIDED', null, 422);
        }

        $coopId = $log->cropSeason->productionUnit->cooperative_id;
        $correctedFields = is_array($payload['corrected_fields']) ? $payload['corrected_fields'] : [];

        // Analyze PHI impact on downstream harvests & traceability lots
        $origDate = $log->activity_date?->format('Y-m-d') ?? now()->toDateString();
        $newDateStr = (string) ($correctedFields['activity_date'] ?? $origDate);
        $newActDate = Carbon::parse($newDateStr);

        $correctedPhi = isset($correctedFields['phi_days']) ? max(0, (int) $correctedFields['phi_days']) : (int) ($log->phi_days ?? 0);
        if (!empty($correctedFields['active_ingredient']) || !empty($correctedFields['material_name'])) {
            $lookup = (string) ($correctedFields['active_ingredient'] ?? $correctedFields['material_name']);
            $matchedIng = $this->catalogService->matchIngredient($lookup, $newActDate, $coopId);
            if ($matchedIng && (int) $matchedIng->default_phi_days > $correctedPhi) {
                $correctedPhi = (int) $matchedIng->default_phi_days;
                $correctedFields['resolved_catalog_phi_days'] = $correctedPhi;
            }
        }

        $phiImpactDetected = false;
        $triggeredRecallLotIds = [];
        $hasPhiChange = $correctedPhi > 0 && ($correctedPhi > (int) ($log->phi_days ?? 0) || isset($correctedFields['activity_date']) || isset($correctedFields['active_ingredient']) || isset($correctedFields['material_name']));

        if ($hasPhiChange) {
            $newSafeDate = $newActDate->copy()->addDays($correctedPhi)->format('Y-m-d');

            $affectedHarvests = HarvestModel::with('lot')
                ->where('crop_season_id', $log->crop_season_id)
                ->where('plot_id', $log->plot_id)
                ->whereDate('harvest_date', '>=', $newActDate->format('Y-m-d'))
                ->whereDate('harvest_date', '<', $newSafeDate)
                ->get();

            if ($affectedHarvests->isNotEmpty()) {
                $phiImpactDetected = true;
                $harvestIds = $affectedHarvests->pluck('id')->all();

                $lotIdsFromHarvestCol = $affectedHarvests->pluck('lot_id')->filter()->values()->all();
                $lotIdsFromLotTable = LotModel::whereIn('harvest_id', $harvestIds)->pluck('id')->all();
                $baseLotIds = array_values(array_unique(array_merge($lotIdsFromHarvestCol, $lotIdsFromLotTable)));

                if (!empty($baseLotIds)) {
                    $allRecallIds = [];
                    $queue = $baseLotIds;
                    while (!empty($queue)) {
                        $nextQueue = [];
                        foreach ($queue as $candidateId) {
                            if (!isset($allRecallIds[$candidateId])) {
                                $allRecallIds[$candidateId] = true;
                                $nextQueue[] = $candidateId;
                            }
                        }
                        if (empty($nextQueue)) {
                            break;
                        }
                        $queue = LotModel::whereIn('parent_lot_id', $nextQueue)->pluck('id')->all();
                    }
                    $triggeredRecallLotIds = array_keys($allRecallIds);
                }
            }
        }

        $approveImmediately = (bool) ($payload['approve_immediately'] ?? true);

        return DB::transaction(function () use (
            $log,
            $coopId,
            $payload,
            $correctedFields,
            $hasPhiChange,
            $correctedPhi,
            $newActDate,
            $phiImpactDetected,
            $triggeredRecallLotIds,
            $actorId,
            $approveImmediately
        ) {
            $amendmentId = (string) Str::uuid();
            $baseHash = $log->hash_sha256 ?: str_repeat('0', 64);
            $amendmentHash = hash('sha256', sprintf(
                '%s|%s|%s|%s|%s',
                $baseHash,
                $amendmentId,
                $payload['amendment_type'],
                $payload['reason'],
                json_encode($correctedFields)
            ));

            $amendment = FarmingLogAmendmentModel::create([
                'id' => $amendmentId,
                'cooperative_id' => $coopId,
                'farming_log_id' => $log->id,
                'amendment_type' => $payload['amendment_type'],
                'reason' => $payload['reason'],
                'corrected_fields' => $correctedFields,
                'phi_impact_detected' => $phiImpactDetected,
                'triggered_recall_lot_ids' => $triggeredRecallLotIds,
                'created_by' => $actorId,
                'approved_by' => $approveImmediately ? $actorId : null,
                'approved_at' => $approveImmediately ? now() : null,
                'hash_sha256' => $amendmentHash,
            ]);

            if ($approveImmediately && $hasPhiChange) {
                $newSafeDate = $newActDate->copy()->addDays($correctedPhi)->format('Y-m-d');
                $existingPhi = PhiCalculationModel::where('farming_log_id', $log->id)
                    ->orderByDesc('created_at')
                    ->first();

                if ($existingPhi && $newSafeDate > ($existingPhi->safety_date?->format('Y-m-d') ?? '')) {
                    $existingPhi->update([
                        'application_date' => $newActDate->format('Y-m-d'),
                        'configured_phi_days' => $correctedPhi,
                        'safety_date' => $newSafeDate,
                        'status' => 'ACTIVE',
                    ]);
                } elseif (!$existingPhi) {
                    PhiCalculationModel::create([
                        'id' => (string) Str::uuid(),
                        'farming_log_id' => $log->id,
                        'material_id' => $log->material_id,
                        'application_date' => $newActDate->format('Y-m-d'),
                        'configured_phi_days' => $correctedPhi,
                        'safety_date' => $newSafeDate,
                        'status' => 'ACTIVE',
                        'source_reference' => ['source' => 'POST_HARVEST_AMENDMENT', 'amendment_id' => $amendment->id],
                        'created_at' => now(),
                    ]);
                }

                app(FarmingLogService::class)->recheckPlotQuarantineStatus($log->plot_id);
            }

            $this->auditService->log(
                action: $phiImpactDetected ? 'POST_HARVEST_PHI_AMENDMENT_ALERT' : 'FARMING_LOG_AMENDMENT_CREATED',
                entityType: 'FarmingLogAmendment',
                entityId: $amendment->id,
                after: [
                    'farming_log_id' => $log->id,
                    'amendment_type' => $payload['amendment_type'],
                    'reason' => $payload['reason'],
                    'phi_impact_detected' => $phiImpactDetected,
                    'triggered_recall_lot_ids' => $triggeredRecallLotIds,
                ],
                cooperativeId: $coopId
            );

            return $amendment->load(['creator', 'approver']);
        });
    }

    private function loadAuthorizedLog(string $id): FarmingLogModel
    {
        $log = FarmingLogModel::with([
            'cropSeason.productionUnit',
            'plot',
            'items',
            'attachments',
            'phiCalculations',
        ])->find($id);

        if (!$log) {
            throw new DomainException('Nhật ký canh tác không tồn tại trong hệ thống', 'FARMING_LOG_NOT_FOUND', null, 404);
        }

        if ($this->tenantContext->hasTenant() && $log->cropSeason?->productionUnit?->cooperative_id !== $this->tenantContext->getCooperativeId()) {
            throw new DomainException('Bạn không có quyền thao tác nhật ký canh tác của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        return $log;
    }

    private function assertCanMemberOrOfficerMutate(FarmingLogModel $log, ?string $actorId): void
    {
        if (Gate::allows('AGRICULTURE.UPDATE') || Gate::allows('FARMING_LOG.UPDATE')) {
            return;
        }

        $hasCreatePerm = Gate::allows('AGRICULTURE.CREATE') || Gate::allows('FARMING_LOG.CREATE');
        if ($hasCreatePerm && $actorId) {
            if ($log->performed_by === $actorId) {
                return;
            }
            $assignedToPlot = MemberPlotAssignmentModel::where('plot_id', $log->plot_id)
                ->whereHas('member', fn ($q) => $q->where('user_id', $actorId))
                ->exists();
            if ($assignedToPlot) {
                return;
            }
        }

        throw new DomainException('Bạn không có quyền chỉnh sửa hoặc hủy bản ghi nhật ký này', 'FORBIDDEN', null, 403);
    }

    private function hasPostActivityHarvest(string $seasonId, string $plotId, string $activityDate): bool
    {
        return HarvestModel::where('crop_season_id', $seasonId)
            ->where('plot_id', $plotId)
            ->whereDate('harvest_date', '>=', $activityDate)
            ->exists();
    }

    /**
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @return array<string, array{before: mixed, after: mixed}>
     */
    private function computeDiffSummary(array $before, array $after): array
    {
        $trackedKeys = [
            'activity_type',
            'activity_date',
            'description',
            'material_id',
            'quantity_applied',
            'unit',
            'phi_days',
            'active_ingredient',
            'resistance_group',
            'is_external_purchase',
            'water_volume_liters',
            'application_equipment',
            'fertigation_method',
            'ec_solution',
            'ec_drain',
            'ph_solution',
            'tank_composition',
            'pest_target',
            'pest_density',
            'biocontrol_agent_name',
            'biocontrol_release_rate',
            'items',
        ];

        $diffs = [];
        foreach ($trackedKeys as $key) {
            $valBefore = $before[$key] ?? null;
            $valAfter = $after[$key] ?? null;
            if (json_encode($valBefore) !== json_encode($valAfter)) {
                $diffs[$key] = [
                    'before' => $valBefore,
                    'after' => $valAfter,
                ];
            }
        }

        return $diffs;
    }
}
