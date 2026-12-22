<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\DTOs\CreateHarvestDTO;
use Modules\Agriculture\Application\DTOs\UpdateHarvestDTO;
use Modules\Agriculture\Domain\Entities\Harvest;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotTransformationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Product\Infrastructure\Persistence\Models\ProductLotModel;

class HarvestService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly CropSeasonService $seasonService,
        private readonly FarmPlotService $plotService,
        private readonly AuditService $auditService
    ) {}

    public function listHarvests(array $filters = [], int $perPage = 15, string $sort = '-harvest_date'): LengthAwarePaginator
    {
        $query = HarvestModel::with(['cropSeason.productionUnit', 'plot.assignments.member', 'lot']);

        if ($this->tenantContext->hasTenant()) {
            $tenantId = $this->tenantContext->getCooperativeId();
            $query->whereHas('cropSeason.productionUnit', function ($q) use ($tenantId) {
                $q->where('cooperative_id', $tenantId);
            });
        }

        if (!empty($filters['crop_season_id'])) {
            $query->where('crop_season_id', $filters['crop_season_id']);
        }

        if (!empty($filters['plot_id'])) {
            $query->where('plot_id', $filters['plot_id']);
        }

        if (!empty($filters['date_from'])) {
            $query->where('harvest_date', '>=', $filters['date_from']);
        }

        if (!empty($filters['date_to'])) {
            $query->where('harvest_date', '<=', $filters['date_to']);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['harvest_date', 'created_at', 'quantity'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('harvest_date', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getHarvestById(string $id): HarvestModel
    {
        $harvest = HarvestModel::with(['cropSeason.productionUnit.cooperative', 'plot.assignments.member', 'lot'])->find($id);

        if (!$harvest) {
            throw new DomainException('Bản ghi thu hoạch không tồn tại trong hệ thống', 'HARVEST_NOT_FOUND', null, 404);
        }

        if ($this->tenantContext->hasTenant()) {
            $ownerCoopId = $harvest->cropSeason?->productionUnit?->cooperative_id;
            if ($ownerCoopId !== $this->tenantContext->getCooperativeId()) {
                throw new DomainException('Bạn không có quyền truy cập dữ liệu thu hoạch của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        return $harvest;
    }

    public function createHarvest(CreateHarvestDTO $dto): HarvestModel
    {
        $season = $this->seasonService->getSeasonById($dto->cropSeasonId);

        if ($season->status === 'COMPLETED' || $season->status === 'CANCELLED') {
            throw new DomainException('Không thể ghi nhận thu hoạch cho mùa vụ đã kết thúc hoặc đã hủy', 'SEASON_CLOSED', null, 400);
        }

        $plot = $this->plotService->getPlotById($dto->plotId);

        if ($plot->production_unit_id !== $season->production_unit_id) {
            throw new DomainException('Thửa đất không thuộc Vùng sản xuất của mùa vụ này', 'PLOT_SEASON_MISMATCH', null, 400);
        }

        // --- PHI PRE-HARVEST SAFETY CHECK ---
        $this->verifyPhiSafety($season->id, $plot->id, $dto->harvestDate);

        if ($dto->gradeAKg !== null || $dto->gradeBKg !== null || $dto->rejectKg !== null) {
            $sumSplit = round((float) ($dto->gradeAKg ?? 0) + (float) ($dto->gradeBKg ?? 0) + (float) ($dto->rejectKg ?? 0), 2);
            if ($sumSplit > round((float) $dto->quantity + 0.05, 2)) {
                throw new DomainException(
                    "Tổng sản lượng phân loại ({$sumSplit} kg) vượt quá tổng sản lượng cân ({$dto->quantity} kg)",
                    'INVALID_MASS_BALANCE',
                    null,
                    422
                );
            }
            if ($dto->gradeAKg !== null && $dto->gradeBKg !== null && $dto->rejectKg !== null
                && abs($sumSplit - round((float) $dto->quantity, 2)) > 0.05) {
                throw new DomainException(
                    "Tổng Grade A + Grade B + Hàng loại ({$sumSplit} kg) phải khớp tổng sản lượng thu hoạch ({$dto->quantity} kg)",
                    'INVALID_MASS_BALANCE',
                    null,
                    422
                );
            }
        }

        $domainEntity = new Harvest(
            id: (string) Str::uuid(),
            cropSeasonId: $season->id,
            plotId: $plot->id,
            harvestDate: $dto->harvestDate,
            quantity: $dto->quantity,
            unit: $dto->unit,
            qualityInformation: $dto->qualityInformation
        );

        $grade = $dto->grade ?? 'GRADE_B';
        if ($dto->brixLevel !== null && $dto->uniformityRate !== null) {
            if ($dto->uniformityRate >= 90.0 && $dto->brixLevel >= 7.0) {
                $grade = 'GRADE_A';
            } else {
                $grade = 'GRADE_B';
            }
        }
        if (($dto->kcsQuickLab['status'] ?? '') === 'LAB_REJECTED' || ($dto->kcsQuickLab['test_result'] ?? '') === 'LAB_REJECTED') {
            $grade = 'REJECT';
        }

        $qualityInfo = $dto->qualityInformation ?? [];
        if ($grade === 'REJECT') {
            $qualityInfo['grade_a_kg'] = 0.0;
            $qualityInfo['grade_b_kg'] = 0.0;
            $qualityInfo['reject_kg'] = (float) $dto->quantity;
        } else {
            $qualityInfo['grade_a_kg'] = ($grade === 'GRADE_A') ? ($dto->gradeAKg !== null ? (float) $dto->gradeAKg : (float) $dto->quantity) : 0.0;
            $qualityInfo['grade_b_kg'] = $dto->gradeBKg !== null ? (float) $dto->gradeBKg : ($grade === 'GRADE_B' ? (float) $dto->quantity : 0.0);
            $qualityInfo['reject_kg'] = $dto->rejectKg !== null ? (float) $dto->rejectKg : 0.0;
        }
        if ($dto->brixLevel !== null) {
            $qualityInfo['brix_level'] = $dto->brixLevel;
        }
        if ($dto->uniformityRate !== null) {
            $qualityInfo['uniformity_rate'] = $dto->uniformityRate;
        }

        $latestSprayLog = FarmingLogModel::where('crop_season_id', $season->id)
            ->where('plot_id', $plot->id)
            ->whereNotIn('status', ['REJECTED', 'VOIDED'])
            ->whereNotNull('active_ingredient')
            ->where('activity_date', '<=', $dto->harvestDate)
            ->orderBy('activity_date', 'desc')
            ->first();

        $lastSprayDate = $latestSprayLog?->activity_date;
        $lastActiveIngredient = $latestSprayLog?->active_ingredient;
        $daysSinceLastSpray = $lastSprayDate ? Carbon::parse($dto->harvestDate)->diffInDays($lastSprayDate) : null;
        $weighingSlip = !empty($dto->weighingSlipCode) ? trim($dto->weighingSlipCode) : ('PC-SK-'.strtoupper(substr(str_replace('-', '', (string) Str::uuid()), 0, 6)));

        $coop = $season->productionUnit->cooperative;
        $coopId = $coop->id;

        $harvest = DB::transaction(function () use (
            $dto,
            $domainEntity,
            $season,
            $plot,
            $coop,
            $coopId,
            $grade,
            $qualityInfo,
            $lastSprayDate,
            $lastActiveIngredient,
            $daysSinceLastSpray,
            $weighingSlip
        ): HarvestModel {
            $lockedPlot = FarmPlotModel::where('id', $plot->id)->lockForUpdate()->first() ?? $plot;

            $maxStage = HarvestModel::where('crop_season_id', $season->id)->where('plot_id', $plot->id)->max('stage_number');
            $stageNumber = $dto->stageNumber ?? (($maxStage ?? 0) + 1);

            // Anti-fraud: calculate incremental ecological harvest quota under plot row lock
            $harvestQty = (float) $domainEntity->quantity;
            $accumulated = (float) HarvestModel::where('plot_id', $plot->id)
                ->where('crop_season_id', $season->id)
                ->sum('quantity');
            $totalProjected = $accumulated + $harvestQty;
            $plotQuota = $lockedPlot->calculateHarvestQuota();

            $isOverQuota = false;
            $quotaExcessKg = 0.0;
            $quotaAuditStatus = 'APPROVED';
            $quotaAuditNote = null;

            if ($plotQuota > 0 && $totalProjected > $plotQuota) {
                $isOverQuota = true;
                $alreadyOver = max(0.0, $accumulated - $plotQuota);
                $totalOverAfter = max(0.0, $totalProjected - $plotQuota);
                $quotaExcessKg = round(max(0.0, $totalOverAfter - $alreadyOver), 2);
                $quotaAuditStatus = 'NEEDS_RECONCILIATION';
                $quotaAuditNote = "Sản lượng lũy kế ({$totalProjected} kg) vượt định mức trần sinh thái ({$plotQuota} kg) của thửa đất [{$lockedPlot->plot_code}]. Vượt tăng thêm {$quotaExcessKg} kg, cần Ban Kiểm Soát đối soát thực địa.";
            }

            $harvest = HarvestModel::create([
                'id' => $domainEntity->id,
                'crop_season_id' => $domainEntity->cropSeasonId,
                'plot_id' => $domainEntity->plotId,
                'stage_number' => $stageNumber,
                'harvest_date' => $domainEntity->harvestDate,
                'last_spray_date' => $lastSprayDate,
                'last_active_ingredient' => $lastActiveIngredient,
                'days_since_last_spray' => $daysSinceLastSpray,
                'weighing_slip_code' => $weighingSlip,
                'quantity' => $domainEntity->quantity,
                'rejection_weight_kg' => $dto->rejectionWeightKg ?? 0,
                'unit' => $domainEntity->unit,
                'quality_information' => $qualityInfo,
                'kcs_status' => $dto->kcsStatus ?? 'PENDING_KCS',
                'kcs_gate_check' => $dto->kcsGateCheck,
                'kcs_quick_lab' => $dto->kcsQuickLab,
                'grade' => $grade,
                'brix_level' => $dto->brixLevel,
                'uniformity_rate' => $dto->uniformityRate,
                'is_over_quota' => $isOverQuota,
                'quota_excess_kg' => $quotaExcessKg,
                'quota_audit_status' => $quotaAuditStatus,
                'quota_audit_note' => $quotaAuditNote,
                'scale_slip_photo_url' => $dto->scaleSlipPhotoUrl,
                'harvest_window_status' => 'OPTIMAL',
                'harvest_ripeness_percent' => $dto->harvestRipenessPercent ?? 85.00,
                'cutting_tool_sterilized' => $dto->cuttingToolSterilized ?? true,
                'stem_length_cm' => $dto->stemLengthCm ?? 1.80,
                'crate_layer_count' => $dto->crateLayerCount ?? 2,
                'transport_duration_hours' => $dto->transportDurationHours ?? 1.50,
                'cold_storage_temp_c' => $dto->coldStorageTempC ?? 11.00,
                'cold_storage_humidity_percent' => $dto->coldStorageHumidityPercent ?? 88.00,
            ]);

            // Auto-generate standard GS1 lot for harvest (cooperative-scoped daily sequence)
            $coopCode = $coop->cooperative_code ?? 'TT';
            $plotCode = $lockedPlot->plot_code ?? 'P001';
            $dateStr = Carbon::parse($domainEntity->harvestDate)->format('Ymd');
            $coopDailyCount = LotModel::whereHas('harvest.cropSeason.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId))
                ->whereDate('created_at', now()->toDateString())
                ->count();
            $seq = str_pad((string) ($coopDailyCount + 1), 2, '0', STR_PAD_LEFT);
            $lotCode = strtoupper("LOT-{$coopCode}-{$plotCode}-{$dateStr}-{$seq}");

            if (LotModel::where('lot_code', $lotCode)->exists()) {
                $lotCode = strtoupper("LOT-{$coopCode}-{$plotCode}-{$dateStr}-".Str::random(4));
            }

            // Generate GTIN-13 with standard Modulo 10 check digit
            $coopGs1 = $coop->gs1_prefix ?? '8938500000000';
            $prefix12 = substr(preg_replace('/[^0-9]/', '', $coopGs1.'1001'), 0, 12);
            if (strlen($prefix12) < 12) {
                $prefix12 = str_pad($prefix12, 12, '0', STR_PAD_RIGHT);
            }
            $gtinSum = 0;
            for ($i = 0; $i < 12; $i++) {
                $digit = (int) $prefix12[$i];
                $gtinSum += ($i % 2 === 0) ? $digit : ($digit * 3);
            }
            $checkDigit = (10 - ($gtinSum % 10)) % 10;
            $gtin = $prefix12.$checkDigit;

            $expiryDate = Carbon::parse($domainEntity->harvestDate)->addDays(21)->format('Y-m-d');

            $lot = LotModel::create([
                'id' => (string) Str::uuid(),
                'lot_code' => $lotCode,
                'harvest_id' => $harvest->id,
                'quantity' => $domainEntity->quantity,
                'unit' => $domainEntity->unit,
                'status' => 'AVAILABLE',
                'gtin' => $gtin,
                'expiry_date' => $expiryDate,
                'transformation_type' => 'DIRECT',
                'tare_loss_kg' => 0,
                'source_information' => [
                    'harvest_id' => $harvest->id,
                    'plot_code' => $lockedPlot->plot_code,
                    'plot_name' => $lockedPlot->name ?? $lockedPlot->plot_name,
                    'season_name' => $season->name,
                    'weighing_slip_code' => $weighingSlip,
                    'gtin' => $gtin,
                    'expiry_date' => $expiryDate,
                ],
            ]);

            $harvest->update(['lot_id' => $lot->id]);

            $this->auditService->log(
                action: 'LOT_CREATED',
                entityType: 'Lot',
                entityId: $lot->id,
                after: $lot->toArray(),
                cooperativeId: $coopId
            );

            $this->auditService->log(
                action: 'HARVEST_CREATED',
                entityType: 'Harvest',
                entityId: $harvest->id,
                after: $harvest->toArray(),
                cooperativeId: $coopId
            );

            return $harvest;
        });

        return $harvest->load(['cropSeason.productionUnit', 'plot', 'lot']);
    }

    public function updateHarvest(string $id, UpdateHarvestDTO $dto): HarvestModel
    {
        $harvest = $this->getHarvestById($id);
        $before = $harvest->toArray();

        if (($harvest->quality_information['is_settled'] ?? false) === true) {
            throw new DomainException(
                'Phiếu thu hoạch đã được quyết toán chi trả cho xã viên, không thể chỉnh sửa sản lượng hoặc phẩm cấp!',
                'HARVEST_LOCKED_SETTLED',
                null,
                409
            );
        }

        if ($harvest->lot && in_array($harvest->lot->status, ['RECALLED', 'TRANSFORMED', 'DISTRIBUTED'], true) && $dto->quantity !== null && (float) $dto->quantity !== (float) $harvest->quantity) {
            throw new DomainException(
                "Lô GS1 [{$harvest->lot->lot_code}] đang ở trạng thái [{$harvest->lot->status}], không thể chỉnh sửa tổng sản lượng thu hoạch!",
                'LOT_LOCKED_FOR_EDIT',
                null,
                409
            );
        }

        $updates = [];
        if ($dto->harvestDate !== null) {
            $this->verifyPhiSafety($harvest->crop_season_id, $harvest->plot_id, $dto->harvestDate);
            $updates['harvest_date'] = $dto->harvestDate;
        }

        if ($dto->quantity !== null) {
            if ($dto->quantity <= 0) {
                throw new DomainException('Sản lượng thu hoạch phải lớn hơn 0', 'INVALID_HARVEST_QUANTITY', null, 400);
            }
            $updates['quantity'] = $dto->quantity;
        }

        $effectiveQty = (float) ($dto->quantity ?? $harvest->quantity);
        if ($dto->gradeAKg !== null || $dto->gradeBKg !== null || $dto->rejectKg !== null) {
            $checkA = $dto->gradeAKg !== null ? (float) $dto->gradeAKg : (float) $harvest->grade_a_kg;
            $checkB = $dto->gradeBKg !== null ? (float) $dto->gradeBKg : (float) $harvest->grade_b_kg;
            $checkR = $dto->rejectKg !== null ? (float) $dto->rejectKg : (float) $harvest->reject_kg;
            $sumSplit = round($checkA + $checkB + $checkR, 2);
            if ($sumSplit > round($effectiveQty + 0.05, 2)
                || ($dto->gradeAKg !== null && $dto->gradeBKg !== null && $dto->rejectKg !== null && abs($sumSplit - round($effectiveQty, 2)) > 0.05)) {
                throw new DomainException(
                    "Tổng Grade A + Grade B + Hàng loại ({$sumSplit} kg) phải khớp tổng sản lượng ({$effectiveQty} kg)",
                    'INVALID_MASS_BALANCE',
                    null,
                    422
                );
            }
        }

        if ($dto->unit !== null) {
            $updates['unit'] = $dto->unit;
        }
        if ($dto->qualityInformation !== null) {
            $updates['quality_information'] = $dto->qualityInformation;
        }
        if ($dto->kcsStatus !== null) {
            $updates['kcs_status'] = $dto->kcsStatus;
        }
        if ($dto->kcsGateCheck !== null) {
            $updates['kcs_gate_check'] = $dto->kcsGateCheck;
        }
        if ($dto->kcsQuickLab !== null) {
            $updates['kcs_quick_lab'] = $dto->kcsQuickLab;
        }
        if ($dto->grade !== null) {
            $updates['grade'] = $dto->grade;
        }
        if ($dto->brixLevel !== null) {
            $updates['brix_level'] = $dto->brixLevel;
        }
        if ($dto->uniformityRate !== null) {
            $updates['uniformity_rate'] = $dto->uniformityRate;
        }

        $quickLabStatus = strtoupper((string) ($dto->kcsQuickLab['test_result'] ?? $dto->kcsQuickLab['status'] ?? $harvest->kcs_quick_lab['test_result'] ?? $harvest->kcs_quick_lab['status'] ?? ''));
        $isLabRejected = $quickLabStatus === 'LAB_REJECTED';

        // Handle grade and kg updates if provided
        $currentQuality = $updates['quality_information'] ?? $harvest->quality_information ?? [];
        $qualityChanged = $dto->qualityInformation !== null;
        $effectiveGrade = $isLabRejected ? 'REJECT' : ($dto->grade ?? $harvest->grade);
        if ($isLabRejected) {
            $updates['grade'] = 'REJECT';
            $updates['kcs_status'] = 'REJECTED';
            $currentQuality['grade_a_kg'] = 0.0;
            $currentQuality['grade_b_kg'] = 0.0;
            $currentQuality['reject_kg'] = $effectiveQty;
            $qualityChanged = true;
        } else {
            if ($effectiveGrade !== 'GRADE_A') {
                $currentQuality['grade_a_kg'] = 0.0;
                $qualityChanged = true;
            } elseif ($dto->gradeAKg !== null) {
                $currentQuality['grade_a_kg'] = (float) $dto->gradeAKg;
                $qualityChanged = true;
            }
            if ($dto->gradeBKg !== null) {
                $currentQuality['grade_b_kg'] = (float) $dto->gradeBKg;
                $qualityChanged = true;
            }
            if ($dto->rejectKg !== null) {
                $currentQuality['reject_kg'] = (float) $dto->rejectKg;
                $qualityChanged = true;
            }
        }
        if ($dto->brixLevel !== null) {
            $currentQuality['brix_level'] = $dto->brixLevel;
            $qualityChanged = true;
        }
        if ($dto->uniformityRate !== null) {
            $currentQuality['uniformity_rate'] = $dto->uniformityRate;
            $qualityChanged = true;
        }
        if ($qualityChanged) {
            $updates['quality_information'] = $currentQuality;
        }
        if ($dto->stageNumber !== null) {
            $updates['stage_number'] = $dto->stageNumber;
        }
        if ($dto->weighingSlipCode !== null) {
            $updates['weighing_slip_code'] = $dto->weighingSlipCode;
        }
        if ($dto->rejectionWeightKg !== null) {
            $updates['rejection_weight_kg'] = $dto->rejectionWeightKg;
        }

        if (!empty($updates)) {
            DB::transaction(function () use ($harvest, &$updates, $dto, $before): void {
                if ($dto->quantity !== null) {
                    $lockedPlot = FarmPlotModel::where('id', $harvest->plot_id)->lockForUpdate()->first();
                    if ($lockedPlot) {
                        $otherAccumulated = (float) HarvestModel::where('plot_id', $harvest->plot_id)
                            ->where('crop_season_id', $harvest->crop_season_id)
                            ->where('id', '!=', $harvest->id)
                            ->sum('quantity');
                        $newQty = (float) $dto->quantity;
                        $totalProjected = $otherAccumulated + $newQty;
                        $plotQuota = $lockedPlot->calculateHarvestQuota();

                        if ($plotQuota > 0 && $totalProjected > $plotQuota) {
                            $alreadyOver = max(0.0, $otherAccumulated - $plotQuota);
                            $totalOverAfter = max(0.0, $totalProjected - $plotQuota);
                            $excessKg = round(max(0.0, $totalOverAfter - $alreadyOver), 2);
                            $updates['is_over_quota'] = true;
                            $updates['quota_excess_kg'] = $excessKg;
                            if ($harvest->quota_audit_status !== 'APPROVED' || $newQty > (float) $harvest->quantity) {
                                $updates['quota_audit_status'] = 'NEEDS_RECONCILIATION';
                            }
                            $updates['quota_audit_note'] = "Sản lượng lũy kế ({$totalProjected} kg) vượt định mức trần sinh thái ({$plotQuota} kg) của thửa đất [{$lockedPlot->plot_code}].";
                        } else {
                            $updates['is_over_quota'] = false;
                            $updates['quota_excess_kg'] = 0.0;
                            $updates['quota_audit_status'] = 'APPROVED';
                            $updates['quota_audit_note'] = null;
                        }
                    }
                }

                $harvest->update($updates);

                if ($dto->quantity !== null && $harvest->lot && in_array($harvest->lot->status, ['AVAILABLE', 'CREATED'], true)) {
                    $harvest->lot->update(['quantity' => $dto->quantity]);
                }

                $this->auditService->log(
                    action: 'HARVEST_UPDATED',
                    entityType: 'Harvest',
                    entityId: $harvest->id,
                    before: $before,
                    after: $harvest->fresh()->toArray(),
                    cooperativeId: $harvest->cropSeason->productionUnit->cooperative_id
                );
            });
        }

        return $harvest->fresh(['cropSeason.productionUnit', 'plot', 'lot']);
    }

    public function deleteHarvest(string $id): void
    {
        $harvest = $this->getHarvestById($id);
        $season = $harvest->cropSeason;

        if ($season->status === 'COMPLETED' || $season->status === 'CANCELLED' || $season->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Không thể xóa lệnh thu hoạch thuộc mùa vụ đã kết thúc hoặc đã đóng băng sổ!', 'SEASON_LOCKED', null, 409);
        }

        if (($harvest->quality_information['is_settled'] ?? false) === true) {
            throw new DomainException('Lệnh thu hoạch đã được quyết toán chi tiền cho xã viên, không thể xóa!', 'HARVEST_ALREADY_SETTLED', null, 409);
        }

        $lots = LotModel::query()
            ->where('harvest_id', $harvest->id)
            ->when($harvest->lot_id, fn ($q) => $q->orWhere('id', $harvest->lot_id))
            ->get();

        foreach ($lots as $lot) {
            if (in_array($lot->status, ['TRANSFORMED', 'DISTRIBUTED', 'RECALLED', 'PACKED'], true)) {
                throw new DomainException(
                    "Lô GS1 [{$lot->lot_code}] đang ở trạng thái [{$lot->status}], không thể xóa lệnh thu hoạch gốc!",
                    'LOT_ALREADY_PROCESSED',
                    null,
                    409
                );
            }
            if (LotModel::where('parent_lot_id', $lot->id)->exists()) {
                throw new DomainException('Lô GS1 đã được chia tách thành lô thành phẩm con, không thể xóa!', 'LOT_HAS_CHILDREN', null, 409);
            }
            if (LotTransformationModel::where('parent_lot_id', $lot->id)->orWhere('child_lot_id', $lot->id)->exists()) {
                throw new DomainException('Lô GS1 đã có lịch sử chế biến/chuyển đổi lô, không thể xóa!', 'LOT_HAS_TRANSFORMATION', null, 409);
            }
            if (ProductLotModel::where('lot_id', $lot->id)->exists()) {
                throw new DomainException('Lô GS1 đã gắn vào Sản phẩm OCOP, vui lòng gỡ liên kết trước khi xóa!', 'LOT_LINKED_TO_PRODUCT', null, 409);
            }
        }

        $before = $harvest->toArray();
        $coopId = $season->productionUnit->cooperative_id;

        DB::transaction(function () use ($harvest, $lots, $before, $coopId): void {
            foreach ($lots as $lot) {
                $lot->delete();
            }
            $harvest->delete();

            $this->auditService->log(
                action: 'HARVEST_DELETED',
                entityType: 'Harvest',
                entityId: $harvest->id,
                before: $before,
                after: ['deleted_lot_ids' => $lots->pluck('id')->all(), 'deleted_lot_codes' => $lots->pluck('lot_code')->all()],
                cooperativeId: $coopId
            );
        });
    }

    public function gateCheck(string $id, array $params = []): HarvestModel
    {
        $harvest = $this->getHarvestById($id);
        $harvestDate = $params['harvest_date'] ?? $harvest->harvest_date->format('Y-m-d');

        // Gate Check: Enforce PHI safety check; if harvest_date < safe_harvest_date, throw ERR_HARVEST_PHI_VIOLATION (HTTP 400)
        $this->verifyPhiSafety($harvest->crop_season_id, $harvest->plot_id, $harvestDate);

        $requiresKcsLabMandate = FarmingLogModel::where('crop_season_id', $harvest->crop_season_id)
            ->where('plot_id', $harvest->plot_id)
            ->whereNotIn('status', ['REJECTED', 'VOIDED'])
            ->where('requires_kcs_lab', true)
            ->exists();

        $before = $harvest->toArray();
        // Server-computed safety flags must always take precedence over client payload
        $gateCheckData = array_merge($params, [
            'passed' => true,
            'phi_checked' => true,
            'requires_kcs_lab_mandate' => $requiresKcsLabMandate,
            'safe_harvest_date' => $harvestDate,
            'harvest_date' => $harvestDate,
            'checked_at' => now()->toIso8601String(),
            'note' => $params['note'] ?? ($requiresKcsLabMandate
                ? 'Đạt PHI cổng nông trường — CHÚ Ý: Thửa đất có nhật ký phối trộn/thuốc ngoài HTX, BẮT BUỘC test nhanh Quick Lab!'
                : 'Cổng nông trường: Đạt đối soát an toàn PHI'),
        ]);

        $harvest->update([
            'kcs_status' => 'GATE_PASSED',
            'kcs_gate_check' => $gateCheckData,
        ]);

        $this->auditService->log(
            action: 'HARVEST_GATE_CHECK_PASSED',
            entityType: 'Harvest',
            entityId: $harvest->id,
            before: $before,
            after: $harvest->toArray(),
            cooperativeId: $harvest->cropSeason->productionUnit->cooperative_id
        );

        return $harvest->fresh(['cropSeason.productionUnit', 'plot', 'lot']);
    }

    public function quickLab(string $id, array $params = []): HarvestModel
    {
        $harvest = $this->getHarvestById($id);
        $before = $harvest->toArray();

        $gatePassed = in_array($harvest->kcs_status, ['GATE_PASSED', 'LAB_PASSED', 'LAB_REJECTED', 'GRADED'], true)
            || (($harvest->kcs_gate_check['passed'] ?? false) === true);

        if (!$gatePassed) {
            throw new DomainException(
                'Biên bản thu hoạch phải vượt qua Kiểm tra cổng (Gate Check) trước khi thực hiện Kiểm nghiệm nhanh (Quick Lab)',
                'INVALID_KCS_SEQUENCE',
                null,
                422
            );
        }

        $status = strtoupper($params['status'] ?? $params['test_result'] ?? 'LAB_PASSED');
        $testKit = $params['test_kit'] ?? $params['kit_code'] ?? 'KIT-AGRO-2026';
        $ppm = isset($params['ppm']) ? (float) $params['ppm'] : (isset($params['residue_ppm']) ? (float) $params['residue_ppm'] : 0.001);

        $quickLabData = [
            'status' => $status,
            'test_result' => $status,
            'test_kit' => $testKit,
            'kit_code' => $testKit,
            'ppm' => $ppm,
            'residue_ppm' => $ppm,
            'active_substances_tested' => $params['active_substances_tested'] ?? ['Chlorpyrifos', 'Imidacloprid'],
            'tested_at' => $params['tested_at'] ?? now()->toIso8601String(),
            'tester_name' => $params['tester_name'] ?? ('Tổ KCS '.($harvest->cropSeason?->productionUnit?->cooperative?->legal_name ?: 'HTX')),
            'note' => $params['note'] ?? ($status === 'LAB_PASSED' ? 'Đạt kiểm nghiệm an toàn dư lượng' : 'Vi phạm dư lượng hóa chất cấm'),
        ];

        $updates = [
            'kcs_status' => $status,
            'kcs_quick_lab' => $quickLabData,
        ];

        if ($status === 'LAB_REJECTED') {
            $updates['grade'] = 'REJECT';
            $qualityInfo = $harvest->quality_information ?? [];
            $qualityInfo['grade_a_kg'] = 0.0;
            $qualityInfo['grade_b_kg'] = 0.0;
            $qualityInfo['reject_kg'] = (float) $harvest->quantity;
            $qualityInfo['final_grade'] = 'REJECT';
            $updates['quality_information'] = $qualityInfo;
        }

        $harvest->update($updates);

        $this->auditService->log(
            action: 'HARVEST_QUICK_LAB_RECORDED',
            entityType: 'Harvest',
            entityId: $harvest->id,
            before: $before,
            after: $harvest->toArray(),
            cooperativeId: $harvest->cropSeason->productionUnit->cooperative_id
        );

        return $harvest->fresh(['cropSeason.productionUnit', 'plot', 'lot']);
    }

    public function grading(string $id, array $params = []): HarvestModel
    {
        $harvest = $this->getHarvestById($id);
        $before = $harvest->toArray();

        if (($harvest->quality_information['is_settled'] ?? false) === true) {
            throw new DomainException(
                'Phiếu thu hoạch đã được quyết toán chi trả cho xã viên, không thể phân loại lại!',
                'HARVEST_ALREADY_SETTLED',
                null,
                409
            );
        }

        $labRecorded = in_array($harvest->kcs_status, ['LAB_PASSED', 'LAB_REJECTED', 'GRADED'], true)
            || !empty($harvest->kcs_quick_lab);

        if (!$labRecorded) {
            throw new DomainException(
                'Biên bản thu hoạch phải hoàn tất Kiểm nghiệm nhanh (Quick Lab) trước khi thực hiện Phân loại (Grading)',
                'INVALID_KCS_SEQUENCE',
                null,
                422
            );
        }

        $brixLevel = isset($params['brix_level']) ? (float) $params['brix_level'] : 0.0;
        $uniformityRate = isset($params['uniformity_rate']) ? (float) $params['uniformity_rate'] : 0.0;

        // If previously rejected in quick lab or marked REJECT, remain REJECT
        if (($harvest->kcs_quick_lab['status'] ?? '') === 'LAB_REJECTED' || $harvest->grade === 'REJECT') {
            $finalGrade = 'REJECT';
            $gradeAKg = 0.0;
            $gradeBKg = 0.0;
            $rejectKg = (float) $harvest->quantity;
        } else {
            // Grade A requires uniformity >= 90% and Brix >= 7
            if ($uniformityRate >= 90.0 && $brixLevel >= 7.0) {
                $finalGrade = 'GRADE_A';
                $gradeAKg = isset($params['grade_a_kg']) ? (float) $params['grade_a_kg'] : (float) $harvest->quantity;
                $gradeBKg = isset($params['grade_b_kg']) ? (float) $params['grade_b_kg'] : 0.0;
                $rejectKg = isset($params['reject_kg']) ? (float) $params['reject_kg'] : 0.0;
            } else {
                $finalGrade = 'GRADE_B';
                $gradeAKg = 0.0;
                $gradeBKg = isset($params['grade_b_kg']) ? (float) $params['grade_b_kg'] : (float) $harvest->quantity;
                $rejectKg = isset($params['reject_kg']) ? (float) $params['reject_kg'] : 0.0;
            }
        }

        if ($finalGrade !== 'GRADE_A') {
            $gradeAKg = 0.0;
        }

        if ($gradeAKg < 0 || $gradeBKg < 0 || $rejectKg < 0) {
            throw new DomainException(
                'Sản lượng phân loại (Grade A, Grade B, Hàng loại) không được phép âm.',
                'INVALID_MASS_BALANCE',
                null,
                422
            );
        }

        $harvestQty = (float) $harvest->quantity;
        $sumSplit = round($gradeAKg + $gradeBKg + $rejectKg, 2);
        $hasAllWeights = array_key_exists('grade_a_kg', $params)
            && array_key_exists('grade_b_kg', $params)
            && array_key_exists('reject_kg', $params);
        if ($sumSplit > round($harvestQty + 0.05, 2)
            || ($hasAllWeights && $finalGrade !== 'REJECT' && abs($sumSplit - round($harvestQty, 2)) > 0.05)) {
            throw new DomainException(
                "Tổng sản lượng phân loại Grade A + Grade B + Hàng loại ({$sumSplit} kg) không khớp tổng sản lượng cân ({$harvestQty} kg).",
                'INVALID_MASS_BALANCE',
                null,
                422
            );
        }

        $qualityInfo = array_merge($harvest->quality_information ?? [], [
            'grade_a_kg' => ($finalGrade === 'GRADE_A') ? $gradeAKg : 0.0,
            'grade_b_kg' => $gradeBKg,
            'reject_kg' => $rejectKg,
            'brix_level' => $brixLevel,
            'uniformity_rate' => $uniformityRate,
            'final_grade' => $finalGrade,
        ]);

        $harvest->update([
            'grade' => $finalGrade,
            'brix_level' => $brixLevel,
            'uniformity_rate' => $uniformityRate,
            'kcs_status' => 'GRADED',
            'quality_information' => $qualityInfo,
        ]);

        $this->auditService->log(
            action: 'HARVEST_GRADED',
            entityType: 'Harvest',
            entityId: $harvest->id,
            before: $before,
            after: $harvest->toArray(),
            cooperativeId: $harvest->cropSeason->productionUnit->cooperative_id
        );

        return $harvest->fresh(['cropSeason.productionUnit', 'plot', 'lot']);
    }

    private function verifyPhiSafety(string $seasonId, string $plotId, string $harvestDate): void
    {
        $safetyDateStr = null;
        $isolationId = null;

        $activeIsolation = PhiCalculationModel::whereNotIn('status', ['CANCELLED', 'VOIDED'])
            ->where('safety_date', '>', $harvestDate)
            ->whereHas('farmingLog', function ($q) use ($plotId, $harvestDate) {
                $q->where('plot_id', $plotId)
                    ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                    ->whereDate('activity_date', '<=', $harvestDate);
            })
            ->orderBy('safety_date', 'desc')
            ->first();

        if ($activeIsolation) {
            $safetyDateStr = $activeIsolation->safety_date->format('Y-m-d');
            $isolationId = $activeIsolation->id;
        } else {
            $phiLogs = FarmingLogModel::where('plot_id', $plotId)
                ->where('phi_days', '>', 0)
                ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                ->whereDate('activity_date', '<=', $harvestDate)
                ->get();

            foreach ($phiLogs as $pLog) {
                $calcSafe = Carbon::parse($pLog->activity_date)->addDays((int) $pLog->phi_days)->format('Y-m-d');
                if ($calcSafe > $harvestDate && ($safetyDateStr === null || $calcSafe > $safetyDateStr)) {
                    $safetyDateStr = $calcSafe;
                    $isolationId = $pLog->id;
                }
            }
        }

        if ($safetyDateStr !== null) {
            $season = $this->seasonService->getSeasonById($seasonId);
            $this->auditService->log(
                action: 'PHI_VIOLATION_ATTEMPTED',
                entityType: 'Harvest',
                entityId: $plotId,
                after: [
                    'crop_season_id' => $seasonId,
                    'plot_id' => $plotId,
                    'harvest_date' => $harvestDate,
                    'safety_date' => $safetyDateStr,
                    'active_isolation_id' => $isolationId,
                ],
                cooperativeId: $season->productionUnit->cooperative_id
            );

            throw new DomainException(
                "Cảnh báo an toàn PHI: Thửa đất đang trong thời gian cách ly sử dụng vật tư đến hết ngày [{$safetyDateStr}]. Ngày thu hoạch [{$harvestDate}] chưa đủ điều kiện an toàn!",
                'ERR_HARVEST_PHI_VIOLATION',
                ['safe_harvest_date' => $safetyDateStr],
                400
            );
        }
    }

    public function auditQuota(string $id, string $status, ?string $note = null): HarvestModel
    {
        $harvest = $this->getHarvestById($id);
        $before = $harvest->toArray();

        $harvest->update([
            'quota_audit_status' => $status,
            'quota_audit_note' => $note,
        ]);

        $this->auditService->log(
            action: 'HARVEST_QUOTA_AUDITED',
            entityType: 'Harvest',
            entityId: $harvest->id,
            before: $before,
            after: $harvest->toArray(),
            cooperativeId: $harvest->cropSeason->productionUnit->cooperative_id
        );

        return $harvest->fresh(['cropSeason.productionUnit', 'plot', 'lot']);
    }

    /**
     * Calculate optimal harvest window based on standard biological growth days and PHI quarantine.
     */
    public function calculateHarvestWindow(string $plotId, string $seasonId): array
    {
        $season = $this->seasonService->getSeasonById($seasonId);
        $plot = $this->plotService->getPlotById($plotId);

        // Standard growth period for pepper / Sweet Palermo: 80 days
        $standardGrowthDays = 80;
        $plantingDate = $season->start_date ? Carbon::parse($season->start_date) : now()->subDays(75);
        $optimalStart = $plantingDate->copy()->addDays($standardGrowthDays);
        $optimalEnd = $optimalStart->copy()->addDays(12);

        // Pre-harvest Interval PHI check
        $safeHarvestDate = $plot->quarantine_until ? Carbon::parse($plot->quarantine_until) : null;
        $effectiveStart = $optimalStart->copy();
        if ($safeHarvestDate && $safeHarvestDate->gt($optimalStart)) {
            $effectiveStart = $safeHarvestDate->copy();
        }

        $today = now()->startOfDay();
        $status = 'READY';
        $message = 'Thửa đất đang trong cửa sổ thu hoạch tối ưu (độ chín sinh lý & độ ngọt Brix đạt đỉnh)';
        $daysDiff = 0;

        if ($safeHarvestDate && $today->lt($safeHarvestDate)) {
            $status = 'IN_QUARANTINE';
            $daysDiff = $today->diffInDays($safeHarvestDate, false);
            $message = "Thửa đất ĐANG CÁCH LY PHI. Còn {$daysDiff} ngày nữa mới được phép thu hoạch an toàn";
        } elseif ($today->lt($effectiveStart)) {
            $status = 'TOO_EARLY';
            $daysDiff = $today->diffInDays($effectiveStart, false);
            $message = "Thu hoạch sớm. Còn {$daysDiff} ngày nữa mới đến thời điểm thu hoạch tối ưu";
        } elseif ($today->gt($optimalEnd)) {
            $status = 'OVERDUE';
            $daysDiff = $today->diffInDays($optimalEnd, false);
            $message = "Thu hoạch muộn ({$daysDiff} ngày). Nguy cơ quả quá chín, nứt nhũn hoặc bùng phát sâu bệnh đợt mới";
        }

        return [
            'plot_id' => $plot->id,
            'plot_code' => $plot->plot_code,
            'crop_season_id' => $season->id,
            'season_name' => $season->name,
            'planting_date' => $plantingDate->format('Y-m-d'),
            'optimal_start_date' => $effectiveStart->format('Y-m-d'),
            'optimal_end_date' => $optimalEnd->format('Y-m-d'),
            'safe_harvest_date' => $safeHarvestDate ? $safeHarvestDate->format('Y-m-d') : null,
            'status' => $status,
            'days_difference' => abs((int) $daysDiff),
            'message' => $message,
        ];
    }
}
