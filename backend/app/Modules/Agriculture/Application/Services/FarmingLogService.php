<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Constants\ProhibitedPesticides;
use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\DTOs\CreateFarmingLogDTO;
use Modules\Agriculture\Application\DTOs\UpdateFarmingLogDTO;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Notification\Domain\Notifications\FieldLogPendingNotification;
use Modules\Notification\Domain\Notifications\FieldLogRejectedNotification;

class FarmingLogService
{
    /**
     * Danh mục 31 hoạt chất thuốc BVTV CẤM SỬ DỤNG tại Việt Nam theo Thông tư 75/2025/TT-BNNMT
     */
    public const BANNED_ACTIVE_INGREDIENTS = ProhibitedPesticides::BANNED_ACTIVE_INGREDIENTS;

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly CropSeasonService $seasonService,
        private readonly FarmPlotService $plotService,
        private readonly AuditService $auditService,
        private readonly IcsPolicyConfigService $icsPolicyService,
        private readonly AgrochemicalCatalogService $catalogService,
        private readonly TankMixCompatibilityService $compatibilityService,
        private readonly FarmingLogAttachmentService $attachmentService,
        private readonly FarmingLogPrecheckService $precheckService
    ) {}

    public function getPendingSummary(): array
    {
        $baseQuery = FarmingLogModel::query();
        if ($this->tenantContext->hasTenant()) {
            $tenantId = $this->tenantContext->getCooperativeId();
            $baseQuery->whereHas('cropSeason.productionUnit', function ($q) use ($tenantId) {
                $q->where('cooperative_id', $tenantId);
            });
        }

        $boolTrue = DB::connection()->getDriverName() === 'pgsql' ? 'true' : '1';
        $boolFalse = DB::connection()->getDriverName() === 'pgsql' ? 'false' : '0';
        $stats = (clone $baseQuery)
            ->selectRaw("
                SUM(CASE WHEN status = 'SUBMITTED' THEN 1 ELSE 0 END) as pending_count,
                SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
                SUM(CASE WHEN status = 'SUBMITTED' AND ics_risk_tier = 'GREEN' THEN 1 ELSE 0 END) as green_pending_count,
                SUM(CASE WHEN status = 'SUBMITTED' AND ics_risk_tier = 'YELLOW' THEN 1 ELSE 0 END) as yellow_pending_count,
                SUM(CASE WHEN status = 'SUBMITTED' AND ics_risk_tier = 'RED' THEN 1 ELSE 0 END) as red_pending_count,
                SUM(CASE WHEN status = 'SUBMITTED' AND compatibility_status = 'CRITICAL_CONFLICT' THEN 1 ELSE 0 END) as critical_conflict_count,
                SUM(CASE WHEN status = 'SUBMITTED' AND (is_backdated = {$boolTrue} OR is_gps_verified = {$boolFalse} OR ics_risk_tier = 'RED') THEN 1 ELSE 0 END) as anomaly_count
            ")
            ->first();

        $pendingCount = (int) ($stats->pending_count ?? 0);
        $rejectedCount = (int) ($stats->rejected_count ?? 0);
        $greenPendingCount = (int) ($stats->green_pending_count ?? 0);
        $yellowPendingCount = (int) ($stats->yellow_pending_count ?? 0);
        $redPendingCount = (int) ($stats->red_pending_count ?? 0);
        $criticalConflictCount = (int) ($stats->critical_conflict_count ?? 0);
        $anomalyCount = (int) ($stats->anomaly_count ?? 0);

        $latestPending = (clone $baseQuery)
            ->with('plot:id,plot_code')
            ->where('status', 'SUBMITTED')
            ->orderByDesc('created_at')
            ->first();

        $pendingBySeason = (clone $baseQuery)
            ->where('status', 'SUBMITTED')
            ->whereNotNull('crop_season_id')
            ->selectRaw('crop_season_id, COUNT(*) as pending_count')
            ->groupBy('crop_season_id')
            ->orderByDesc('pending_count')
            ->with('cropSeason:id,name')
            ->get()
            ->map(fn ($row) => [
                'crop_season_id' => $row->crop_season_id,
                'crop_season_name' => $row->cropSeason?->name ?? 'Mùa vụ',
                'pending_count' => (int) $row->pending_count,
            ])
            ->values()
            ->all();

        return [
            'pending_count' => $pendingCount,
            'rejected_count' => $rejectedCount,
            'anomaly_count' => $anomalyCount,
            'green_pending_count' => $greenPendingCount,
            'yellow_pending_count' => $yellowPendingCount,
            'red_pending_count' => $redPendingCount,
            'critical_conflict_count' => $criticalConflictCount,
            'latest_pending_id' => $latestPending?->id,
            'latest_plot_code' => $latestPending?->plot?->plot_code,
            'latest_pending_at' => $latestPending?->created_at?->toIso8601String(),
            'pending_by_season' => $pendingBySeason,
        ];
    }

    public function listLogs(array $filters = [], int $perPage = 15, string $sort = '-activity_date'): LengthAwarePaginator
    {
        $query = FarmingLogModel::with([
            'cropSeason.productionUnit',
            'plot',
            'performer',
            'verifier',
            'voidedBy',
            'material',
            'items.material',
            'attachments.duplicateOfLog.plot',
            'attachments.duplicateOfLog.attachments',
            'revisions.corrector',
            'amendments.creator',
            'amendments.approver',
            'materialUsages',
            'phiCalculations',
        ]);

        if ($this->tenantContext->hasTenant()) {
            $tenantId = $this->tenantContext->getCooperativeId();
            $query->whereHas('cropSeason.productionUnit', function ($q) use ($tenantId) {
                $q->where('cooperative_id', $tenantId);
            });
        }

        // Cô lập theo đúng xã viên: nông dân thuần (HTX_MEMBER) chỉ xem được nhật ký do chính mình ghi
        // hoặc thuộc thửa đất được phân công trực tiếp; quản lý / kỹ sư / kiểm toán là trường hợp ngoại lệ xem toàn HTX.
        $actor = auth()->user();
        if ($actor instanceof UserModel && $this->isFarmerOnlyUser($actor)) {
            $assignedPlotIds = $this->resolveAssignedPlotIdsForUser($actor->id);
            $query->where(function ($q) use ($actor, $assignedPlotIds) {
                $q->where('performed_by', $actor->id);
                if (!empty($assignedPlotIds)) {
                    $q->orWhereIn('plot_id', $assignedPlotIds);
                }
            });
        }

        if (!empty($filters['crop_season_id'])) {
            $query->where('crop_season_id', $filters['crop_season_id']);
        }

        if (!empty($filters['search']) && is_string($filters['search'])) {
            $keyword = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($keyword, $likeOp) {
                $q->where('description', $likeOp, $keyword)
                    ->orWhere('active_ingredient', $likeOp, $keyword)
                    ->orWhere('material_lot_number', $likeOp, $keyword)
                    ->orWhere('material_batch_number', $likeOp, $keyword)
                    ->orWhere('activity_type', $likeOp, $keyword)
                    ->orWhereHas('plot', function ($pq) use ($keyword, $likeOp) {
                        $pq->where('plot_code', $likeOp, $keyword)
                            ->orWhere('name', $likeOp, $keyword);
                    })
                    ->orWhereHas('performer', function ($uq) use ($keyword, $likeOp) {
                        $uq->where('full_name', $likeOp, $keyword);
                    })
                    ->orWhereHas('material', function ($mq) use ($keyword, $likeOp) {
                        $mq->where('name', $likeOp, $keyword);
                    })
                    ->orWhereHas('items', function ($iq) use ($keyword, $likeOp) {
                        $iq->where('material_name', $likeOp, $keyword)
                            ->orWhere('active_ingredient', $likeOp, $keyword);
                    });
            });
        }

        if (!empty($filters['plot_id'])) {
            $query->where('plot_id', $filters['plot_id']);
        }

        if (!empty($filters['activity_type'])) {
            $query->where('activity_type', $filters['activity_type']);
        }

        if (!empty($filters['status']) && $filters['status'] !== 'ALL') {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['ics_risk_tier']) && $filters['ics_risk_tier'] !== 'ALL') {
            $query->where('ics_risk_tier', strtoupper((string) $filters['ics_risk_tier']));
        }

        if (!empty($filters['compatibility_status']) && $filters['compatibility_status'] !== 'ALL') {
            $query->where('compatibility_status', strtoupper((string) $filters['compatibility_status']));
        }

        if (!empty($filters['performed_by'])) {
            $query->where('performed_by', $filters['performed_by']);
        }

        if (isset($filters['is_external_purchase'])) {
            $query->where('is_external_purchase', filter_var($filters['is_external_purchase'], FILTER_VALIDATE_BOOLEAN));
        }

        if (!empty($filters['has_duplicate_photo']) && filter_var($filters['has_duplicate_photo'], FILTER_VALIDATE_BOOLEAN)) {
            $query->whereHas('attachments', fn ($q) => $q->where('is_duplicate_hash', true));
        }

        if (isset($filters['is_backdated'])) {
            $query->where('is_backdated', filter_var($filters['is_backdated'], FILTER_VALIDATE_BOOLEAN));
        }

        if (!empty($filters['date_from'])) {
            $query->where('activity_date', '>=', $filters['date_from']);
        }

        if (!empty($filters['date_to'])) {
            $query->where('activity_date', '<=', $filters['date_to']);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['activity_date', 'created_at', 'activity_type', 'status', 'ics_risk_tier'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('activity_date', 'desc');
        }
        if ($sortField !== 'created_at') {
            $query->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getLogById(string $id): FarmingLogModel
    {
        $log = FarmingLogModel::with([
            'cropSeason.productionUnit' => fn ($q) => $q->withoutTenantScope()->with('cooperative'),
            'plot',
            'performer',
            'verifier',
            'material',
            'items.material',
            'attachments.duplicateOfLog.plot',
            'attachments.duplicateOfLog.attachments',
            'revisions.corrector',
            'amendments.creator',
            'amendments.approver',
            'voidedBy',
            'materialUsages',
            'phiCalculations',
        ])->find($id);

        if (!$log) {
            throw new DomainException('Nhật ký canh tác không tồn tại trong hệ thống', 'FARMING_LOG_NOT_FOUND', null, 404);
        }

        $ownerCoopId = $log->cropSeason?->productionUnit?->cooperative_id;
        if ($this->tenantContext->hasTenant() && (!$ownerCoopId || $ownerCoopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException('Bạn không có quyền truy cập nhật ký canh tác của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        $actor = auth()->user();
        if ($actor instanceof UserModel && $this->isFarmerOnlyUser($actor)) {
            $assignedPlotIds = $this->resolveAssignedPlotIdsForUser($actor->id);
            $isOwner = $log->performed_by === $actor->id || in_array($log->plot_id, $assignedPlotIds, true);
            if (!$isOwner) {
                throw new DomainException('Bạn không có quyền xem nhật ký canh tác của xã viên khác', 'FORBIDDEN', null, 403);
            }
        }

        return $log;
    }

    public function createLog(CreateFarmingLogDTO $dto): FarmingLogModel
    {
        // 1. Kiểm tra Idempotency cho đồng bộ ngoại tuyến (Offline PWA)
        if ($dto->clientUuid) {
            $existingQuery = FarmingLogModel::where('client_uuid', $dto->clientUuid);
            if ($this->tenantContext->hasTenant()) {
                $coopId = $this->tenantContext->getCooperativeId();
                $existingQuery->whereHas('cropSeason.productionUnit', function ($q) use ($coopId) {
                    $q->where('cooperative_id', $coopId);
                });
            }
            $existing = $existingQuery->first();
            if ($existing) {
                return $existing->load(['cropSeason.productionUnit', 'plot', 'performer', 'verifier', 'material', 'items', 'phiCalculations']);
            }
        }

        $season = $this->seasonService->getSeasonById($dto->cropSeasonId);

        if ($season->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể ghi thêm nhật ký mới!', 'LOGBOOK_FROZEN', null, 403);
        }

        if ($season->status === 'COMPLETED' || $season->status === 'CANCELLED') {
            throw new DomainException('Không thể ghi nhật ký canh tác cho mùa vụ đã kết thúc', 'SEASON_CLOSED', null, 400);
        }

        $plot = $this->plotService->getPlotById($dto->plotId);

        // Invariant: Thửa đất phải thuộc vùng sản xuất của mùa vụ
        if ($plot->production_unit_id !== $season->production_unit_id) {
            throw new DomainException('Thửa đất không thuộc Vùng sản xuất của mùa vụ này', 'PLOT_SEASON_MISMATCH', null, 400);
        }

        $coopId = $season->productionUnit->cooperative_id;
        $policy = $this->icsPolicyService->getForCooperative($coopId);

        // 2. Kiểm tra GPS Geofencing theo dung sai động của HTX (COOP_POLICY)
        $geoCheck = $this->calculateGpsDistanceToPlot($plot, $dto->gpsLatitude, $dto->gpsLongitude, $policy->gpsToleranceMeters);

        // BR-FARM-003: Phun thuốc bắt buộc phải có tọa độ GPS và ảnh hiện trường
        $hasAttachments = !empty($dto->attachmentReference) && is_array($dto->attachmentReference) && count($dto->attachmentReference) > 0;
        if (in_array(strtoupper($dto->activityType), ['SPRAYING', 'PHUN_THUOC'], true)) {
            if ($dto->gpsLatitude === null || $dto->gpsLongitude === null) {
                throw new DomainException('Nhật ký phun thuốc bảo vệ thực vật bắt buộc phải cung cấp tọa độ GPS thực địa', 'ERR_GPS_LOCATION_REQUIRED', null, 422);
            }
            if (!app()->runningUnitTests() && !$hasAttachments) {
                throw new DomainException('Nhật ký phun thuốc bảo vệ thực vật bắt buộc phải đính kèm ít nhất 1 ảnh chụp hiện trường (BR-FARM-003)', 'ERR_EVIDENCE_PHOTO_REQUIRED', null, 422);
            }
        }

        // Vật tư tự mua ngoài HTX bắt buộc phải có ảnh chụp bao bì/nhãn thuốc
        $hasExternalItem = $dto->isExternalPurchase;
        if (!empty($dto->items) && is_array($dto->items)) {
            foreach ($dto->items as $it) {
                if (!empty($it['is_external_purchase'])) {
                    $hasExternalItem = true;
                    break;
                }
            }
        }
        if ($hasExternalItem && !app()->runningUnitTests() && !$hasAttachments) {
            throw new DomainException(
                'Vật tư mua ngoài hệ thống HTX bắt buộc phải đính kèm ảnh chụp nhãn bao bì để kỹ sư ICS kiểm định',
                'ERR_EXTERNAL_LABEL_PHOTO_REQUIRED',
                null,
                422
            );
        }

        $actDate = Carbon::parse($dto->activityDate);

        if (in_array(strtoupper($dto->activityType), ['HARVEST', 'THU_HOACH'], true)) {
            $actDateStr = $actDate->format('Y-m-d');
            $safetyDateStr = null;

            $activeIsolation = PhiCalculationModel::whereNotIn('status', ['CANCELLED', 'VOIDED'])
                ->where('safety_date', '>', $actDateStr)
                ->whereHas('farmingLog', function ($q) use ($plot, $actDateStr) {
                    $q->where('plot_id', $plot->id)
                        ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                        ->whereDate('activity_date', '<=', $actDateStr);
                })
                ->orderByDesc('safety_date')
                ->first();

            if ($activeIsolation) {
                $safetyDateStr = $activeIsolation->safety_date->format('Y-m-d');
            } else {
                $phiLogs = FarmingLogModel::where('plot_id', $plot->id)
                    ->where('phi_days', '>', 0)
                    ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                    ->whereDate('activity_date', '<=', $actDateStr)
                    ->get();

                foreach ($phiLogs as $pLog) {
                    $calcSafe = Carbon::parse($pLog->activity_date)->addDays((int) $pLog->phi_days)->format('Y-m-d');
                    if ($calcSafe > $actDateStr && ($safetyDateStr === null || $calcSafe > $safetyDateStr)) {
                        $safetyDateStr = $calcSafe;
                    }
                }
            }

            if ($safetyDateStr !== null) {
                throw new DomainException(
                    "Thửa đất đang trong thời gian cách ly PHI đến hết ngày {$safetyDateStr}, hệ thống khóa ghi nhận Thu hoạch trước ngày an toàn!",
                    'ERR_HARVEST_PHI_VIOLATION',
                    ['safe_harvest_date' => $safetyDateStr],
                    422
                );
            }
        }

        // 3. Đánh giá tương thích Tank-Mix 2 tầng & Danh mục Nông dược theo phiên bản ngày activity_date
        if ($dto->activeIngredient) {
            $this->checkBannedActiveIngredient($dto->activeIngredient, $actDate, $coopId);
        }

        $evalItems = [];
        if (!empty($dto->items) && is_array($dto->items)) {
            $evalItems = $dto->items;
        } elseif ($dto->materialId || ($dto->materialName !== null && trim($dto->materialName) !== '') || ($dto->activeIngredient !== null && trim($dto->activeIngredient) !== '')) {
            $evalItems = [[
                'material_id' => $dto->materialId,
                'material_name' => $dto->materialName ?: ($dto->activeIngredient ?: 'Vật tư'),
                'active_ingredient' => $dto->activeIngredient,
                'resistance_group' => $dto->resistanceGroup,
                'quantity_applied' => $dto->quantityApplied ?? 0,
                'unit' => $dto->unit ?? 'ml',
                'phi_days' => $dto->phiDays ?? 0,
                'is_external_purchase' => $dto->isExternalPurchase,
                'material_lot_number' => $dto->materialLotNumber,
                'material_export_slip_code' => $dto->materialExportSlipCode,
            ]];
        }

        $catalogVersion = $this->catalogService->resolveVersionForDate($actDate);
        $compatResult = (!empty($evalItems) || strtoupper($dto->activityType) === 'BIOCONTROL')
            ? $this->compatibilityService->evaluate($evalItems, $plot->id, $dto->activityDate, $coopId, $dto->activityType)
            : [
                'overall_severity' => 'SAFE',
                'catalog_version' => $catalogVersion ? ['id' => $catalogVersion->id] : null,
                'max_phi_days' => 0,
                'requires_kcs_lab' => false,
                'has_unknown_material' => false,
                'warnings' => [],
                'resolved_items' => [],
            ];

        if (($compatResult['overall_severity'] ?? 'SAFE') === 'PROHIBITED') {
            $firstBan = $compatResult['warnings'][0] ?? null;
            $errCode = ($firstBan['rule_code'] ?? '') === 'SYS_MATERIAL_REGULATORY_RESTRICTED'
                ? 'ERR_MATERIAL_REGULATORY_RESTRICTED'
                : 'ERR_BANNED_PESTICIDE_VIOLATION';
            throw new DomainException(
                $firstBan['reason'] ?? 'Hoạt chất/vật tư nằm trong danh mục CẤM SỬ DỤNG. Vui lòng dừng ngay hoạt động!',
                $errCode,
                ['compatibility' => $compatResult],
                422
            );
        }

        if (($compatResult['overall_severity'] ?? 'SAFE') === 'CRITICAL_CONFLICT' && !$dto->conflictAcknowledged) {
            throw new DomainException(
                'Phát hiện xung đột phối trộn NGHIÊM TRỌNG (Mức ĐỎ). Vui lòng tách thành 2 lần phun riêng nếu chưa pha, hoặc xác nhận đã phun & ghi rõ giải trình để mở xét nghiệm KCS.',
                'ERR_TANK_MIX_CRITICAL_CONFLICT',
                ['compatibility' => $compatResult],
                422
            );
        }

        // 4. Kiểm tra quy tắc Ghi trễ nhật ký theo Grace Period động (tính từ cuối ngày activity_date 23:59:59 để tránh phạt oan)
        $actEnd = $actDate->copy()->endOfDay();
        $capturedAt = $dto->clientCapturedAt ? Carbon::parse($dto->clientCapturedAt) : null;
        $referenceTime = $capturedAt ?: now();
        $diffHours = max(0.0, $actEnd->diffInMinutes($referenceTime, false) / 60.0);
        $isBackdated = $diffHours > $policy->backdateGraceHours;

        // Phân tách trách nhiệm (SoD - Luật HTX 2023 & VietGAP TCVN 11892-1:2017):
        $resolvedPerformerId = $dto->performedBy ?: (auth()->check() ? auth()->id() : null);
        $isSelfCreator = auth()->check() && $resolvedPerformerId && $resolvedPerformerId === auth()->id();
        $isAuthorizedOfficer = false;
        if (auth()->check()) {
            $u = auth()->user();
            if ($u instanceof UserModel) {
                $isAuthorizedOfficer = $u->hasRole('AGRICULTURE_OFFICER') || $u->hasRole('HTX_OWNER') || $u->hasRole('SYSTEM_ADMIN');
            }
        }
        $isCriticalConflict = ($compatResult['overall_severity'] ?? 'SAFE') === 'CRITICAL_CONFLICT';
        $status = ($dto->status === 'VERIFIED' && $isAuthorizedOfficer && !$isCriticalConflict && !$isSelfCreator) ? 'VERIFIED' : 'SUBMITTED';

        // 5. Xác định PHI uy quyền (Authoritative MAX từ Catalog/Material) và kiểm tra xung đột lịch thu hoạch
        $effectivePhi = max(0, (int) ($dto->phiDays ?? 0), (int) ($compatResult['max_phi_days'] ?? 0));
        if ($effectivePhi === 0 && $dto->materialId) {
            $mat = MaterialModel::find($dto->materialId);
            if ($mat && isset($mat->safety_information['phi_days']) && is_numeric($mat->safety_information['phi_days'])) {
                $effectivePhi = max($effectivePhi, (int) $mat->safety_information['phi_days']);
            }
        }

        $harvestConflictWarning = null;
        $this->validateHarvestScheduleConflict($plot->id, $dto->activityDate, $effectivePhi, $harvestConflictWarning);

        // 6. Tính toán Hash SHA-256 chuỗi bảo chứng toàn vẹn (Tamper-Evidence)
        $prevHash = FarmingLogModel::where('crop_season_id', $season->id)
            ->whereNotNull('hash_sha256')
            ->orderBy('created_at', 'desc')
            ->value('hash_sha256') ?? str_repeat('0', 64);

        $logId = (string) Str::uuid();
        $hashPayload = sprintf(
            '%s|%s|%s|%s|%s|%d|%s',
            $prevHash,
            $logId,
            $plot->id,
            $dto->activityType,
            $actDate->format('Y-m-d'),
            $effectivePhi,
            json_encode($dto->items ?? [])
        );
        $currentHash = hash('sha256', $hashPayload);

        $resolvedVersionId = $compatResult['catalog_version']['id'] ?? $catalogVersion?->id;

        $log = DB::transaction(function () use (
            $dto,
            $logId,
            $season,
            $plot,
            $coopId,
            $policy,
            $actDate,
            $capturedAt,
            $isBackdated,
            $status,
            $effectivePhi,
            $geoCheck,
            $prevHash,
            $currentHash,
            $harvestConflictWarning,
            $compatResult,
            $resolvedVersionId,
            $isCriticalConflict,
            $resolvedPerformerId
        ) {
            $log = FarmingLogModel::create([
                'id' => $logId,
                'client_uuid' => $dto->clientUuid,
                'crop_season_id' => $season->id,
                'catalog_version_id' => $resolvedVersionId,
                'plot_id' => $plot->id,
                'activity_type' => $dto->activityType,
                'fertigation_method' => $dto->fertigationMethod,
                'ec_solution' => $dto->ecSolution,
                'ec_drain' => $dto->ecDrain,
                'ph_solution' => $dto->phSolution,
                'tank_composition' => $dto->tankComposition,
                'pest_target' => $dto->pestTarget,
                'pest_density' => $dto->pestDensity,
                'active_ingredient' => $dto->activeIngredient,
                'resistance_group' => $dto->resistanceGroup,
                'material_lot_number' => $dto->materialLotNumber,
                'material_export_slip_code' => $dto->materialExportSlipCode,
                'biocontrol_agent_name' => $dto->biocontrolAgentName,
                'biocontrol_release_rate' => $dto->biocontrolReleaseRate,
                'water_volume_liters' => $dto->waterVolumeLiters,
                'application_equipment' => $dto->applicationEquipment,
                'status' => $status,
                'compatibility_status' => $compatResult['overall_severity'] ?? 'SAFE',
                'compatibility_warnings' => $compatResult['warnings'] ?? [],
                'conflict_acknowledged_at' => $isCriticalConflict && $dto->conflictAcknowledged ? now() : null,
                'conflict_acknowledgement_note' => $isCriticalConflict && $dto->conflictAcknowledged ? $dto->conflictAcknowledgementNote : null,
                'requires_kcs_lab' => (bool) ($compatResult['requires_kcs_lab'] ?? false),
                'ics_policy_snapshot' => $policy->toArray(),
                'is_backdated' => $isBackdated,
                'verified_by' => $status === 'VERIFIED' ? (auth()->id() ?: null) : null,
                'verified_at' => $status === 'VERIFIED' ? now() : null,
                'activity_date' => $actDate->format('Y-m-d'),
                'client_captured_at' => $capturedAt,
                'description' => $harvestConflictWarning ? ($harvestConflictWarning.($dto->description ? "\n".$dto->description : '')) : $dto->description,
                'voice_raw_text' => $dto->voiceRawText,
                'performed_by' => $resolvedPerformerId,
                'attachment_reference' => $dto->attachmentReference,
                'material_id' => $dto->materialId,
                'material_batch_number' => $dto->materialBatchNumber,
                'quantity_applied' => $dto->quantityApplied,
                'unit' => $dto->unit,
                'phi_days' => $effectivePhi,
                'is_external_purchase' => $dto->isExternalPurchase,
                'gps_latitude' => $dto->gpsLatitude,
                'gps_longitude' => $dto->gpsLongitude,
                'gps_distance_to_edge_meters' => $geoCheck['distance'],
                'is_gps_verified' => $geoCheck['verified'],
                'prev_hash' => $prevHash,
                'hash_sha256' => $currentHash,
            ]);

            // Lưu danh mục Tank-mix nếu có (hoặc item đơn từ resolved_items)
            $resolvedItems = $compatResult['resolved_items'] ?? [];
            if (!empty($dto->items) && is_array($dto->items)) {
                foreach ($dto->items as $idx => $item) {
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
                        'unit' => $resolved['unit'] ?? ($item['unit'] ?? 'Lít'),
                        'phi_days' => max((int) ($item['phi_days'] ?? 0), (int) ($resolved['server_phi_days'] ?? 0)),
                        'is_external_purchase' => (bool) ($item['is_external_purchase'] ?? $dto->isExternalPurchase),
                        'is_unknown_material' => (bool) ($resolved['is_unknown_material'] ?? false),
                        'material_lot_number' => $item['material_lot_number'] ?? null,
                        'material_export_slip_code' => $item['material_export_slip_code'] ?? null,
                    ]);
                }
            } elseif ($dto->materialName !== null && trim($dto->materialName) !== '' && !$dto->materialId) {
                $resolved = $resolvedItems[0] ?? [];
                $actUpper = strtoupper($dto->activityType);
                $inferredType = in_array($actUpper, ['FERTILIZING', 'FERTILIZATION'], true)
                    ? 'FERTILIZER'
                    : ($actUpper === 'BIOCONTROL'
                        ? 'BIOCONTROL'
                        : (in_array($actUpper, ['SPRAYING', 'PEST_CONTROL'], true) ? 'PESTICIDE' : 'OTHER'));

                FarmingLogItemModel::create([
                    'id' => (string) Str::uuid(),
                    'farming_log_id' => $log->id,
                    'material_id' => null,
                    'ingredient_id' => $resolved['ingredient_id'] ?? null,
                    'material_name' => trim($dto->materialName),
                    'item_type' => $inferredType,
                    'active_ingredient' => $resolved['active_ingredient'] ?? $dto->activeIngredient,
                    'resistance_group' => $resolved['resistance_group'] ?? $dto->resistanceGroup,
                    'compatibility_tags_snapshot' => $resolved['compatibility_tags'] ?? null,
                    'quantity_applied' => $dto->quantityApplied ?? 0,
                    'unit' => $dto->unit ?? 'kg',
                    'phi_days' => $effectivePhi,
                    'is_external_purchase' => $dto->isExternalPurchase,
                    'is_unknown_material' => (bool) ($resolved['is_unknown_material'] ?? false),
                    'material_lot_number' => $dto->materialLotNumber,
                    'material_export_slip_code' => $dto->materialExportSlipCode,
                ]);
            }

            // Lưu file đính kèm & kiểm tra trùng SHA-256 / dHash trong cùng HTX
            $attachmentResult = [
                'records' => [],
                'has_duplicate_hash' => false,
                'duplicate_sources' => [],
                'near_duplicate_sources' => [],
            ];
            if (!empty($dto->attachmentReference) && is_array($dto->attachmentReference)) {
                $defaultRole = $dto->isExternalPurchase ? 'LABEL_PHOTO' : 'FIELD_EVIDENCE';
                $attachmentResult = $this->attachmentService->processAndStore(
                    $log->id,
                    $coopId,
                    $dto->attachmentReference,
                    $defaultRole,
                    $policy->phashHammingWarnThreshold
                );
            }

            $log->load(['items', 'attachments']);

            // Chấm điểm Pre-check phân luồng XANH / VÀNG / ĐỎ
            $precheck = $this->precheckService->evaluate($log, $policy, [
                'duplicate_hashes' => $attachmentResult['duplicate_sources'] ?? [],
                'near_duplicate_hashes' => $attachmentResult['near_duplicate_sources'] ?? [],
                'attachment_count' => is_array($dto->attachmentReference) ? count($dto->attachmentReference) : 0,
                'harvest_conflict_warning' => $harvestConflictWarning,
                'has_unknown_material' => (bool) ($compatResult['has_unknown_material'] ?? false),
                'dose_metrics' => $compatResult['dose_metrics'] ?? [],
            ]);

            $effectiveStatus = $log->status;
            if ($effectiveStatus === 'VERIFIED' && ($precheck['ics_risk_tier'] ?? 'GREEN') === 'RED') {
                $effectiveStatus = 'SUBMITTED';
            }

            $log->update([
                'ics_risk_tier' => $precheck['ics_risk_tier'],
                'precheck_results' => $precheck,
                'status' => $effectiveStatus,
                'verified_by' => $effectiveStatus === 'VERIFIED' ? $log->verified_by : null,
                'verified_at' => $effectiveStatus === 'VERIFIED' ? $log->verified_at : null,
            ]);

            // Xử lý cách ly PHI nếu có dùng hóa chất/thuốc
            if ($effectivePhi > 0) {
                $safetyDate = $actDate->copy()->addDays($effectivePhi)->format('Y-m-d');
                $phiMaterialId = $dto->materialId;
                if (!$phiMaterialId && !empty($dto->items) && is_array($dto->items)) {
                    foreach ($dto->items as $it) {
                        if (!empty($it['material_id'])) {
                            $phiMaterialId = $it['material_id'];
                            break;
                        }
                    }
                }

                PhiCalculationModel::create([
                    'id' => (string) Str::uuid(),
                    'farming_log_id' => $log->id,
                    'material_id' => $phiMaterialId,
                    'application_date' => $dto->activityDate,
                    'configured_phi_days' => $effectivePhi,
                    'safety_date' => $safetyDate,
                    'status' => 'ACTIVE',
                    'source_reference' => ['source' => 'FARMING_LOG', 'log_id' => $log->id],
                    'created_at' => now(),
                ]);

                // Khóa thửa đất sang trạng thái cách ly IN_QUARANTINE
                $plot->update([
                    'status' => 'IN_QUARANTINE',
                    'quarantine_until' => $safetyDate,
                ]);
            }

            $this->auditService->log(
                action: 'FARMING_LOG_CREATED',
                entityType: 'FarmingLog',
                entityId: $log->id,
                after: $log->fresh()->toArray(),
                cooperativeId: $coopId
            );

            return $log->load([
                'cropSeason.productionUnit',
                'plot',
                'performer',
                'verifier',
                'material',
                'items',
                'attachments.duplicateOfLog.plot',
                'attachments.duplicateOfLog.attachments',
                'phiCalculations',
            ]);
        });

        // Phát thông báo cảnh báo tức thì lên Chuông Header cho Ban Kỹ thuật / Chủ nhiệm HTX khi có tác vụ ngoài đồng mới chờ hậu kiểm
        if ($log->status === 'SUBMITTED') {
            $this->notifyPendingFieldLog($log);
        }

        return $log;
    }

    public function updateLog(string $id, UpdateFarmingLogDTO $dto): FarmingLogModel
    {
        $log = $this->getLogById($id);

        if ($log->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể chỉnh sửa nhật ký!', 'LOGBOOK_FROZEN', null, 403);
        }

        if ($log->cropSeason->status === 'COMPLETED' || $log->cropSeason->status === 'CANCELLED') {
            throw new DomainException('Không thể cập nhật nhật ký canh tác của mùa vụ đã đóng', 'SEASON_CLOSED', null, 400);
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException(
                'Nhật ký này đã bị hủy bỏ (VOIDED) theo quy trình kiểm soát lịch sử, không thể chỉnh sửa!',
                'ERR_LOG_VOIDED',
                null,
                422
            );
        }

        if ($log->status === 'VERIFIED') {
            throw new DomainException(
                'Không thể chỉnh sửa nhật ký đã được thẩm định hợp chuẩn VietGAP. Cần thực hiện quy trình thu hồi thẩm định trước.',
                'LOG_ALREADY_VERIFIED',
                null,
                400
            );
        }

        $coopId = $log->cropSeason->productionUnit->cooperative_id;
        $actDate = Carbon::parse($dto->activityDate ?? $log->activity_date);
        $actType = $dto->activityType ?? $log->activity_type;

        // Kiểm tra hoạt chất cấm theo ngày hoạt động & danh mục HTX
        $effectiveActiveIngredient = $dto->activeIngredient !== null ? $dto->activeIngredient : $log->active_ingredient;
        if ($effectiveActiveIngredient) {
            $this->checkBannedActiveIngredient($effectiveActiveIngredient, $actDate, $coopId);
        }

        $effectiveMaterialId = $dto->materialId !== null ? $dto->materialId : $log->material_id;
        $headerMaterialPhi = 0;
        if ($effectiveMaterialId) {
            $hdrMat = MaterialModel::find($effectiveMaterialId);
            if ($hdrMat) {
                $safetyInfo = is_array($hdrMat->safety_information) ? $hdrMat->safety_information : [];
                if (strtoupper((string) ($safetyInfo['regulatory_status'] ?? '')) === 'BANNED') {
                    throw new DomainException("Vật tư [{$hdrMat->name}] nằm trong danh mục BỊ CẤM.", 'ERR_MATERIAL_REGULATORY_RESTRICTED', null, 422);
                }
                if (!empty($safetyInfo['active_ingredient'])) {
                    $this->checkBannedActiveIngredient((string) $safetyInfo['active_ingredient'], $actDate, $coopId);
                }
                if (isset($safetyInfo['phi_days']) && is_numeric($safetyInfo['phi_days'])) {
                    $headerMaterialPhi = (int) $safetyInfo['phi_days'];
                }
            }
        }

        $itemsForEval = [];
        if (is_array($dto->items)) {
            foreach ($dto->items as $it) {
                if (!empty($it['active_ingredient'])) {
                    $this->checkBannedActiveIngredient($it['active_ingredient'], $actDate, $coopId);
                }
                $itemsForEval[] = $it;
            }
        } else {
            $log->loadMissing('items');
            foreach ($log->items as $existingItem) {
                $itemsForEval[] = [
                    'material_id' => $existingItem->material_id,
                    'material_name' => $existingItem->material_name,
                    'active_ingredient' => $existingItem->active_ingredient,
                    'resistance_group' => $existingItem->resistance_group,
                    'phi_days' => (int) ($existingItem->phi_days ?? 0),
                    'item_type' => $existingItem->item_type,
                    'quantity_applied' => $existingItem->quantity_applied,
                    'unit' => $existingItem->unit,
                    'is_external_purchase' => $existingItem->is_external_purchase,
                ];
            }
        }
        if (empty($itemsForEval) && ($effectiveMaterialId || $effectiveActiveIngredient)) {
            $itemsForEval[] = [
                'material_id' => $effectiveMaterialId,
                'material_name' => $effectiveActiveIngredient ?: 'Vật tư',
                'active_ingredient' => $effectiveActiveIngredient,
                'phi_days' => max((int) ($dto->phiDays ?? $log->phi_days ?? 0), $headerMaterialPhi),
            ];
        }

        $plot = $log->plot ?? $this->plotService->getPlotById($log->plot_id);
        $compatResult = (!empty($itemsForEval) || strtoupper($actType) === 'BIOCONTROL')
            ? $this->compatibilityService->evaluate($itemsForEval, $plot->id, $actDate->format('Y-m-d'), $coopId, $actType, $log->id)
            : [
                'overall_severity' => 'SAFE',
                'max_phi_days' => 0,
                'requires_kcs_lab' => false,
                'has_unknown_material' => false,
                'warnings' => [],
                'resolved_items' => [],
            ];

        if (($compatResult['overall_severity'] ?? 'SAFE') === 'PROHIBITED') {
            $firstBan = $compatResult['warnings'][0] ?? null;
            $errCode = ($firstBan['rule_code'] ?? '') === 'SYS_MATERIAL_REGULATORY_RESTRICTED'
                ? 'ERR_MATERIAL_REGULATORY_RESTRICTED'
                : 'ERR_BANNED_PESTICIDE_VIOLATION';
            throw new DomainException(
                $firstBan['reason'] ?? 'Hoạt chất/vật tư nằm trong danh mục CẤM SỬ DỤNG.',
                $errCode,
                ['compatibility' => $compatResult],
                422
            );
        }

        if (($compatResult['overall_severity'] ?? 'SAFE') === 'CRITICAL_CONFLICT' && !$log->conflict_acknowledged_at) {
            throw new DomainException(
                'Phát hiện xung đột phối trộn NGHIÊM TRỌNG (Mức ĐỎ). Không thể cập nhật hỗn hợp xung đột khi chưa giải trình.',
                'ERR_TANK_MIX_CRITICAL_CONFLICT',
                ['compatibility' => $compatResult],
                422
            );
        }

        $before = $log->load('items')->toArray();
        $updates = [];

        if ($dto->activityType !== null) {
            $updates['activity_type'] = $dto->activityType;
        }
        if ($dto->activityDate !== null) {
            $updates['activity_date'] = $dto->activityDate;
        }
        if ($dto->description !== null) {
            $updates['description'] = $dto->description;
        }
        if ($dto->performedBy !== null) {
            $updates['performed_by'] = $dto->performedBy;
        }
        if ($dto->attachmentReference !== null) {
            $updates['attachment_reference'] = $dto->attachmentReference;
        }
        if ($dto->materialId !== null) {
            $updates['material_id'] = $dto->materialId;
        }
        if ($dto->materialBatchNumber !== null) {
            $updates['material_batch_number'] = $dto->materialBatchNumber;
        }
        if ($dto->quantityApplied !== null) {
            $updates['quantity_applied'] = $dto->quantityApplied;
        }
        if ($dto->unit !== null) {
            $updates['unit'] = $dto->unit;
        }
        if ($dto->gpsLatitude !== null) {
            $updates['gps_latitude'] = $dto->gpsLatitude;
        }
        if ($dto->gpsLongitude !== null) {
            $updates['gps_longitude'] = $dto->gpsLongitude;
        }
        if ($dto->activeIngredient !== null) {
            $updates['active_ingredient'] = $dto->activeIngredient;
        }
        if ($dto->resistanceGroup !== null) {
            $updates['resistance_group'] = $dto->resistanceGroup;
        }
        if ($dto->materialLotNumber !== null) {
            $updates['material_lot_number'] = $dto->materialLotNumber;
        }
        if ($dto->materialExportSlipCode !== null) {
            $updates['material_export_slip_code'] = $dto->materialExportSlipCode;
        }
        if ($dto->waterVolumeLiters !== null) {
            $updates['water_volume_liters'] = $dto->waterVolumeLiters;
        }
        if ($dto->isExternalPurchase !== null) {
            $updates['is_external_purchase'] = $dto->isExternalPurchase;
        }
        if ($dto->fertigationMethod !== null) {
            $updates['fertigation_method'] = $dto->fertigationMethod;
        }
        if ($dto->ecSolution !== null) {
            $updates['ec_solution'] = $dto->ecSolution;
        }
        if ($dto->ecDrain !== null) {
            $updates['ec_drain'] = $dto->ecDrain;
        }
        if ($dto->phSolution !== null) {
            $updates['ph_solution'] = $dto->phSolution;
        }
        if ($dto->tankComposition !== null) {
            $updates['tank_composition'] = $dto->tankComposition;
        }
        if ($dto->pestTarget !== null) {
            $updates['pest_target'] = $dto->pestTarget;
        }
        if ($dto->pestDensity !== null) {
            $updates['pest_density'] = $dto->pestDensity;
        }
        if ($dto->biocontrolAgentName !== null) {
            $updates['biocontrol_agent_name'] = $dto->biocontrolAgentName;
        }
        if ($dto->biocontrolReleaseRate !== null) {
            $updates['biocontrol_release_rate'] = $dto->biocontrolReleaseRate;
        }

        $hasItemsUpdate = is_array($dto->items);
        $maxItemPhi = 0;
        if ($hasItemsUpdate) {
            foreach ($dto->items as $it) {
                $maxItemPhi = max($maxItemPhi, (int) ($it['phi_days'] ?? 0));
            }
        }
        $authoritativePhi = max(
            0,
            (int) ($compatResult['max_phi_days'] ?? 0),
            $headerMaterialPhi,
            $maxItemPhi
        );
        if ($dto->phiDays !== null || $hasItemsUpdate || $dto->materialId !== null || $dto->activeIngredient !== null) {
            $requestedPhi = $dto->phiDays !== null ? (int) $dto->phiDays : (int) ($log->phi_days ?? 0);
            $updates['phi_days'] = max($requestedPhi, $authoritativePhi);
        }

        $updates['compatibility_status'] = $compatResult['overall_severity'] ?? ($log->compatibility_status ?? 'SAFE');
        $updates['compatibility_warnings'] = $compatResult['warnings'] ?? [];
        $updates['requires_kcs_lab'] = (bool) ($compatResult['requires_kcs_lab'] ?? $log->requires_kcs_lab);

        if (!empty($updates) || $hasItemsUpdate) {
            $wasRejected = $log->status === 'REJECTED';
            if ($wasRejected) {
                $updates['status'] = 'SUBMITTED';
                $updates['verified_by'] = null;
                $updates['verified_at'] = null;
                $updates['rejection_reason'] = null;
            }

            $policy = $this->icsPolicyService->getForCooperative($coopId);

            DB::transaction(function () use ($log, $updates, $dto, $hasItemsUpdate, $wasRejected, $before, $compatResult, $policy, $coopId): void {
                if (!empty($updates)) {
                    $log->update($updates);
                }

                if ($hasItemsUpdate) {
                    FarmingLogItemModel::where('farming_log_id', $log->id)->delete();
                    $resolvedItems = $compatResult['resolved_items'] ?? [];
                    foreach ($dto->items as $idx => $item) {
                        $resolved = $resolvedItems[$idx] ?? [];
                        FarmingLogItemModel::create([
                            'id' => (string) Str::uuid(),
                            'farming_log_id' => $log->id,
                            'material_id' => $item['material_id'] ?? null,
                            'ingredient_id' => $resolved['ingredient_id'] ?? null,
                            'material_name' => $resolved['material_name'] ?? ($item['material_name'] ?? 'Vật tư'),
                            'item_type' => $item['item_type'] ?? 'PESTICIDE',
                            'active_ingredient' => $resolved['active_ingredient'] ?? ($item['active_ingredient'] ?? null),
                            'resistance_group' => $resolved['resistance_group'] ?? ($item['resistance_group'] ?? null),
                            'compatibility_tags_snapshot' => $resolved['compatibility_tags'] ?? null,
                            'quantity_applied' => $item['quantity_applied'] ?? 1,
                            'dose_per_tank' => $resolved['dose_per_tank'] ?? ($item['dose_per_tank'] ?? null),
                            'tank_capacity_liters' => $resolved['tank_capacity_liters'] ?? ($item['tank_capacity_liters'] ?? null),
                            'tank_count' => $resolved['tank_count'] ?? ($item['tank_count'] ?? null),
                            'unit' => $item['unit'] ?? 'Lít',
                            'phi_days' => max((int) ($item['phi_days'] ?? 0), (int) ($resolved['server_phi_days'] ?? 0)),
                            'is_external_purchase' => (bool) ($item['is_external_purchase'] ?? $log->is_external_purchase),
                            'is_unknown_material' => (bool) ($resolved['is_unknown_material'] ?? false),
                            'material_lot_number' => $item['material_lot_number'] ?? null,
                            'material_export_slip_code' => $item['material_export_slip_code'] ?? null,
                        ]);
                    }
                }

                $log->load(['items', 'attachments']);
                $precheck = $this->precheckService->evaluate($log, $policy, [
                    'has_unknown_material' => (bool) ($compatResult['has_unknown_material'] ?? false),
                ]);
                $log->update([
                    'ics_risk_tier' => $precheck['ics_risk_tier'],
                    'precheck_results' => $precheck,
                ]);

                // Đồng bộ bản ghi tính toán PHI và trạng thái cách ly thửa đất
                if ($wasRejected || isset($updates['phi_days']) || isset($updates['activity_date']) || $hasItemsUpdate || isset($updates['material_id'])) {
                    $effPhi = (int) ($updates['phi_days'] ?? $log->phi_days ?? 0);
                    $effDate = $updates['activity_date'] ?? ($log->activity_date instanceof \DateTimeInterface ? $log->activity_date->format('Y-m-d') : $log->activity_date);
                    if ($effPhi > 0 && $effDate) {
                        $safetyDate = Carbon::parse($effDate)->addDays($effPhi)->format('Y-m-d');
                        $existingPhi = PhiCalculationModel::where('farming_log_id', $log->id)->first();
                        if ($existingPhi) {
                            $existingPhi->update([
                                'application_date' => $effDate,
                                'configured_phi_days' => $effPhi,
                                'safety_date' => $safetyDate,
                                'status' => 'ACTIVE',
                            ]);
                        } else {
                            PhiCalculationModel::create([
                                'id' => (string) Str::uuid(),
                                'farming_log_id' => $log->id,
                                'material_id' => $log->material_id,
                                'application_date' => $effDate,
                                'configured_phi_days' => $effPhi,
                                'safety_date' => $safetyDate,
                                'status' => 'ACTIVE',
                                'source_reference' => ['source' => 'FARMING_LOG_UPDATE', 'log_id' => $log->id],
                                'created_at' => now(),
                            ]);
                        }
                    } else {
                        PhiCalculationModel::where('farming_log_id', $log->id)->update(['status' => 'CANCELLED']);
                    }
                    $this->recheckPlotQuarantineStatus($log->plot_id);
                }

                $this->auditService->log(
                    action: 'FARMING_LOG_UPDATED',
                    entityType: 'FarmingLog',
                    entityId: $log->id,
                    before: $before,
                    after: $log->fresh(['items'])->toArray(),
                    cooperativeId: $coopId
                );
            });
        }

        return $log->fresh(['cropSeason.productionUnit', 'plot', 'performer', 'verifier', 'material', 'items', 'phiCalculations']);
    }

    private function notifyPendingFieldLog(FarmingLogModel $log): void
    {
        try {
            $coopId = $log->cropSeason?->productionUnit?->cooperative_id;
            if (!$coopId) {
                return;
            }
            $officers = UserModel::where('cooperative_id', $coopId)
                ->whereHas('roles', function ($q) {
                    $q->whereIn('code', ['HTX_OWNER', 'HTX_DIRECTOR', 'HTX_STAFF', 'AGRICULTURE_OFFICER', 'SYSTEM_ADMIN']);
                })
                ->get();

            $notif = new FieldLogPendingNotification(
                log: $log,
                plotCode: $log->plot?->plot_code,
                performerName: $log->performer?->full_name,
                tankMixCount: $log->items ? $log->items->count() : 0,
                icsRiskTier: $log->ics_risk_tier
            );

            foreach ($officers as $officer) {
                $officer->notify(clone $notif);
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to notify pending field log: '.$e->getMessage());
        }
    }

    public function deleteLog(string $id): void
    {
        $log = $this->getLogById($id);

        if ($log->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể xóa nhật ký!', 'LOGBOOK_FROZEN', null, 403);
        }

        if (in_array($log->cropSeason->status, ['COMPLETED', 'CANCELLED'], true)) {
            throw new DomainException('Không thể xóa nhật ký canh tác của mùa vụ đã đóng hoặc hủy', 'SEASON_CLOSED', null, 400);
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException(
                'Nhật ký đã hủy bỏ (VOIDED) được lưu vết vĩnh viễn để bảo toàn lịch sử kiểm toán, không thể xóa cứng.',
                'ERR_LOG_VOIDED',
                null,
                409
            );
        }

        if ($log->status === 'VERIFIED') {
            throw new DomainException(
                'Không thể xóa nhật ký đã được thẩm định hợp chuẩn VietGAP. Cần thực hiện quy trình thu hồi thẩm định trước.',
                'LOG_ALREADY_VERIFIED',
                null,
                400
            );
        }

        if ((int) ($log->phi_days ?? 0) > 0 || PhiCalculationModel::where('farming_log_id', $id)->exists()) {
            throw new DomainException(
                'Nhật ký có ràng buộc thời gian cách ly PHI không được xóa cứng. Vui lòng sử dụng quy trình hủy mềm (Void).',
                'ERR_LOG_HARD_DELETE_FORBIDDEN',
                null,
                409
            );
        }

        if ($log->hash_sha256 && FarmingLogModel::where('crop_season_id', $log->crop_season_id)->where('prev_hash', $log->hash_sha256)->exists()) {
            throw new DomainException(
                'Nhật ký đã nằm trong chuỗi băm SHA-256 liên hoàn với bản ghi kế tiếp. Vui lòng sử dụng quy trình hủy mềm (Void) để bảo toàn chuỗi kiểm toán.',
                'ERR_HASH_CHAIN_LINKED_USE_VOID',
                null,
                409
            );
        }

        $hasHarvest = HarvestModel::where('crop_season_id', $log->crop_season_id)
            ->where('plot_id', $log->plot_id)
            ->exists();

        if ($hasHarvest) {
            throw new DomainException('Không thể xóa nhật ký canh tác của thửa đất đã có biên bản thu hoạch', 'HARVEST_EXISTS', null, 400);
        }

        $snapshot = $log->toArray();
        $coopId = $log->cropSeason->productionUnit->cooperative_id;

        PhiCalculationModel::where('farming_log_id', $id)->delete();
        FarmingLogItemModel::where('farming_log_id', $id)->delete();

        $log->delete();

        $this->auditService->log(
            action: 'FARMING_LOG_DELETED',
            entityType: 'FarmingLog',
            entityId: $id,
            before: $snapshot,
            after: null,
            cooperativeId: $coopId
        );
    }

    /**
     * Duyệt thẩm định nhật ký canh tác (Hệ thống Kiểm soát Nội bộ - ICS)
     *
     * @param  array<int, string>|null  $dismissedChecks
     */
    public function verifyLog(string $id, ?string $verifierId, ?string $notes = null, ?array $dismissedChecks = null): FarmingLogModel
    {
        $log = $this->getLogById($id);

        if ($log->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể thay đổi thẩm định!', 'LOGBOOK_FROZEN', null, 403);
        }

        if (in_array($log->cropSeason->status, ['COMPLETED', 'CANCELLED'], true)) {
            throw new DomainException('Không thể thẩm định nhật ký canh tác của mùa vụ đã đóng hoặc hủy.', 'SEASON_CLOSED', null, 400);
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException('Nhật ký đã hủy bỏ (VOIDED), không thể thẩm định.', 'ERR_LOG_VOIDED', null, 422);
        }

        $actorVerifierId = $verifierId ?: (auth()->check() ? auth()->id() : null);
        if ($actorVerifierId && $log->performed_by && $actorVerifierId === $log->performed_by) {
            throw new DomainException(
                'Vi phạm nguyên tắc phân tách trách nhiệm (SoD): Không thể tự thẩm định nhật ký do chính mình ghi nhận.',
                'ERR_SELF_APPROVAL_FORBIDDEN',
                ['log_id' => $log->id],
                403
            );
        }

        $cleanedDismissed = is_array($dismissedChecks)
            ? array_values(array_unique(array_filter(array_map('strval', $dismissedChecks))))
            : [];

        $precheckChecks = is_array($log->precheck_results['checks'] ?? null)
            ? $log->precheck_results['checks']
            : [];
        $hasFailChecks = collect($precheckChecks)->contains(fn ($c) => ($c['status'] ?? null) === 'FAIL');
        if (strtoupper((string) $log->ics_risk_tier) === 'RED' && $hasFailChecks && mb_strlen(trim((string) $notes)) < 5) {
            throw new DomainException(
                'Phiếu Luồng Đỏ có lỗi kỹ thuật (FAIL) bắt buộc nhập lý do xác minh / giải trình ngoại lệ (tối thiểu 5 ký tự) kể cả khi đã bác bỏ cảnh báo.',
                'ERR_RED_OVERRIDE_REASON_REQUIRED',
                ['log_id' => $log->id],
                422
            );
        }

        $existingMeta = is_array($log->ics_review_metadata) ? $log->ics_review_metadata : [];
        if (!empty($cleanedDismissed) || $notes) {
            $existingMeta = array_merge($existingMeta, [
                'dismissed_checks' => $cleanedDismissed,
                'review_notes' => $notes,
                'reviewed_by' => $actorVerifierId,
                'reviewed_at' => now()->toIso8601String(),
            ]);
        }

        $log->update([
            'status' => 'VERIFIED',
            'verified_by' => $actorVerifierId,
            'verified_at' => now(),
            'rejection_reason' => null,
            'ics_review_metadata' => !empty($existingMeta) ? $existingMeta : null,
        ]);

        // Khôi phục trạng thái cách ly PHI nếu nhật ký này từng bị từ chối trước đó
        if (($log->phi_days ?? 0) > 0) {
            PhiCalculationModel::where('farming_log_id', $id)
                ->where('status', 'CANCELLED')
                ->update(['status' => 'ACTIVE']);
            $this->recheckPlotQuarantineStatus($log->plot_id);
        }

        $this->auditService->log(
            action: 'FARMING_LOG_VERIFIED',
            entityType: 'FarmingLog',
            entityId: $log->id,
            after: [
                'status' => 'VERIFIED',
                'notes' => $notes,
                'dismissed_checks' => $cleanedDismissed,
            ],
            cooperativeId: $log->cropSeason->productionUnit->cooperative_id
        );

        return $log->fresh([
            'cropSeason.productionUnit',
            'plot',
            'performer',
            'verifier',
            'voidedBy',
            'material',
            'items.material',
            'attachments.duplicateOfLog.plot',
            'attachments.duplicateOfLog.attachments',
            'revisions.corrector',
            'amendments.creator',
            'amendments.approver',
            'phiCalculations',
        ]);
    }

    /**
     * Duyệt hàng loạt có kiểm soát (Guarded Batch Verify):
     * Chỉ cho phép các nhật ký Luồng Xanh (GREEN), trạng thái SUBMITTED, đủ tỷ lệ kiểm tra mẫu (spot-check),
     * áp dụng khóa dòng (lockForUpdate) và chặn tuyệt đối tự duyệt phiếu của chính mình.
     */
    public function batchVerifyLogs(
        array $logIds,
        array $spotCheckedIds = [],
        ?string $verifierId = null,
        ?string $notes = null
    ): array {
        $logIds = array_values(array_unique(array_filter(array_map('strval', $logIds))));
        $spotCheckedIds = array_values(array_unique(array_filter(array_map('strval', $spotCheckedIds))));

        if (empty($logIds)) {
            throw new DomainException('Danh sách nhật ký duyệt hàng loạt không được rỗng.', 'ERR_EMPTY_BATCH_VERIFY', null, 422);
        }

        $actorId = $verifierId ?: (auth()->check() ? auth()->id() : null);
        $coopId = $this->tenantContext->hasTenant()
            ? $this->tenantContext->getCooperativeId()
            : auth()->user()?->cooperative_id;

        $policy = $this->icsPolicyService->getForCooperative($coopId);

        if (count($logIds) > $policy->batchVerifyMaxSize) {
            throw new DomainException(
                'Số lượng duyệt hàng loạt ('.count($logIds).") vượt giới hạn cho phép của HTX ({$policy->batchVerifyMaxSize} bản ghi/lần).",
                'ERR_BATCH_SIZE_EXCEEDED',
                ['max_size' => $policy->batchVerifyMaxSize],
                422
            );
        }

        $spotCheckedValidCount = count(array_intersect($logIds, $spotCheckedIds));
        // Quy tắc kiểm duyệt thủ công 100%: mọi nhật ký (kể cả Luồng Xanh) đều bắt buộc kỹ sư mở kiểm tra trực tiếp 100%.
        $requiredSpotCount = count($logIds);
        if ($spotCheckedValidCount < $requiredSpotCount) {
            throw new DomainException(
                "Mọi nhật ký (kể cả Luồng Xanh) đều bắt buộc kỹ sư mở kiểm tra trực tiếp 100% ({$requiredSpotCount}/{$requiredSpotCount} phiếu) trước khi phê chuẩn.",
                'ERR_SPOT_CHECK_INSUFFICIENT',
                ['required_spot_count' => $requiredSpotCount, 'provided' => $spotCheckedValidCount],
                422
            );
        }

        $batchVerifyId = (string) Str::uuid();

        return DB::transaction(function () use ($logIds, $spotCheckedIds, $spotCheckedValidCount, $actorId, $coopId, $notes, $batchVerifyId) {
            $lockedLogs = FarmingLogModel::with('cropSeason.productionUnit')
                ->whereIn('id', $logIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($lockedLogs->count() !== count($logIds)) {
                throw new DomainException('Một hoặc nhiều nhật ký không tồn tại trong hệ thống.', 'FARMING_LOG_NOT_FOUND', null, 404);
            }

            $plotIdsToRecheck = [];
            $resolvedCoopId = $coopId;

            foreach ($lockedLogs as $log) {
                $logCoopId = $log->cropSeason?->productionUnit?->cooperative_id;
                if ($coopId && $logCoopId !== $coopId) {
                    throw new DomainException(
                        'Bạn không có quyền duyệt nhật ký thuộc Hợp tác xã khác.',
                        'UNAUTHORIZED_TENANT_ACCESS',
                        ['log_id' => $log->id],
                        403
                    );
                }
                if (!$resolvedCoopId && $logCoopId) {
                    $resolvedCoopId = $logCoopId;
                }

                if ($log->cropSeason?->logbook_status === 'FROZEN_ARCHIVED') {
                    throw new DomainException(
                        "Sổ nhật ký mùa vụ của nhật ký [{$log->id}] đã đóng băng (FROZEN_ARCHIVED).",
                        'LOGBOOK_FROZEN',
                        ['log_id' => $log->id],
                        403
                    );
                }

                if ($log->status !== 'SUBMITTED') {
                    throw new DomainException(
                        "Nhật ký [{$log->id}] đang ở trạng thái {$log->status}, không thể duyệt hàng loạt.",
                        'ERR_BATCH_VERIFY_INVALID_STATUS',
                        ['log_id' => $log->id, 'status' => $log->status],
                        422
                    );
                }

                if ($log->ics_risk_tier !== 'GREEN'
                    || in_array($log->compatibility_status, ['CRITICAL_CONFLICT', 'PROHIBITED'], true)
                    || (bool) $log->is_backdated) {
                    throw new DomainException(
                        "Từ chối duyệt hàng loạt: Nhật ký [{$log->id}] thuộc luồng {$log->ics_risk_tier} hoặc có dấu hiệu bất thường, bắt buộc hậu kiểm đơn lẻ.",
                        'ERR_BATCH_VERIFY_RISK_VIOLATION',
                        ['log_id' => $log->id, 'ics_risk_tier' => $log->ics_risk_tier],
                        422
                    );
                }

                if ($actorId && $log->performed_by && $log->performed_by === $actorId) {
                    throw new DomainException(
                        'Vi phạm nguyên tắc phân tách trách nhiệm (SoD): Không thể tự duyệt nhật ký do chính mình ghi nhận.',
                        'ERR_SELF_APPROVAL_FORBIDDEN',
                        ['log_id' => $log->id],
                        403
                    );
                }
            }

            foreach ($lockedLogs as $log) {
                $log->update([
                    'status' => 'VERIFIED',
                    'verified_by' => $actorId,
                    'verified_at' => now(),
                    'batch_verify_id' => $batchVerifyId,
                    'rejection_reason' => null,
                ]);

                if (($log->phi_days ?? 0) > 0) {
                    PhiCalculationModel::where('farming_log_id', $log->id)
                        ->where('status', 'CANCELLED')
                        ->update(['status' => 'ACTIVE']);
                    $plotIdsToRecheck[$log->plot_id] = true;
                }
            }

            foreach (array_keys($plotIdsToRecheck) as $plotId) {
                $this->recheckPlotQuarantineStatus((string) $plotId);
            }

            $this->auditService->log(
                action: 'FARMING_LOG_BATCH_VERIFIED',
                entityType: 'FarmingLogBatch',
                entityId: $batchVerifyId,
                after: [
                    'batch_verify_id' => $batchVerifyId,
                    'verified_count' => $lockedLogs->count(),
                    'log_ids' => $logIds,
                    'spot_checked_ids' => array_values(array_intersect($logIds, $spotCheckedIds)),
                    'notes' => $notes,
                ],
                cooperativeId: $resolvedCoopId
            );

            return [
                'batch_verify_id' => $batchVerifyId,
                'verified_count' => $lockedLogs->count(),
                'spot_checked_count' => $spotCheckedValidCount,
                'log_ids' => $logIds,
            ];
        });
    }

    /**
     * Từ chối thẩm định nhật ký canh tác (ICS Rejection)
     */
    public function rejectLog(string $id, ?string $verifierId, string $rejectionReason): FarmingLogModel
    {
        $log = $this->getLogById($id);

        if ($log->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể từ chối thẩm định!', 'LOGBOOK_FROZEN', null, 403);
        }

        if (in_array($log->cropSeason->status, ['COMPLETED', 'CANCELLED'], true)) {
            throw new DomainException('Không thể thay đổi thẩm định nhật ký của mùa vụ đã đóng hoặc hủy.', 'SEASON_CLOSED', null, 400);
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException('Nhật ký đã hủy bỏ (VOIDED), không thể cập nhật trạng thái thẩm định.', 'ERR_LOG_VOIDED', null, 422);
        }

        $log->update([
            'status' => 'REJECTED',
            'verified_by' => $verifierId ?: (auth()->check() ? auth()->id() : null),
            'verified_at' => now(),
            'rejection_reason' => $rejectionReason,
        ]);

        // Nếu nhật ký bị từ chối, giải phóng trạng thái cách ly nếu không còn nhật ký nào khác
        PhiCalculationModel::where('farming_log_id', $id)->update(['status' => 'CANCELLED']);
        $this->recheckPlotQuarantineStatus($log->plot_id);

        $this->auditService->log(
            action: 'FARMING_LOG_REJECTED',
            entityType: 'FarmingLog',
            entityId: $log->id,
            after: ['status' => 'REJECTED', 'reason' => $rejectionReason],
            cooperativeId: $log->cropSeason->productionUnit->cooperative_id
        );

        $freshLog = $log->fresh(['cropSeason.productionUnit', 'plot', 'performer', 'verifier', 'material', 'items', 'phiCalculations']);
        $this->notifyRejectedFieldLog($freshLog, $rejectionReason, $verifierId ?: (auth()->check() ? auth()->id() : null));

        return $freshLog;
    }

    /**
     * Xác định người dùng có phải nông dân thuần (HTX_MEMBER) không có quyền quản trị/kỹ thuật toàn HTX hay không.
     */
    private function isFarmerOnlyUser(?UserModel $user): bool
    {
        if (!$user) {
            return false;
        }

        if (Gate::allows('AGRICULTURE.UPDATE') || Gate::allows('FARMING_LOG.UPDATE')) {
            return false;
        }

        $supervisoryRoles = [
            'SYSTEM_ADMIN',
            'HTX_OWNER',
            'HTX_DIRECTOR',
            'HTX_SUPERVISOR',
            'AGRICULTURE_OFFICER',
            'HTX_STAFF',
            'STOREKEEPER',
            'ACCOUNTANT',
            'AUDITOR',
            'AUTHORITY',
            'CRITERIA_ADMIN',
            'KCS_OFFICER',
        ];

        $user->loadMissing('roles');
        foreach ($supervisoryRoles as $roleCode) {
            if ($user->hasRole($roleCode)) {
                return false;
            }
        }

        return $user->hasRole('HTX_MEMBER') || $user->hasRole('MEMBER');
    }

    /**
     * Lấy danh sách ID các thửa đất được phân công trực tiếp cho tài khoản xã viên.
     *
     * @return array<int, string>
     */
    private function resolveAssignedPlotIdsForUser(string $userId): array
    {
        return MemberPlotAssignmentModel::whereHas('member', fn ($q) => $q->where('user_id', $userId))
            ->pluck('plot_id')
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Phát thông báo từ chối nhật ký đến ĐÚNG người nông dân tạo phiếu và xã viên phụ trách thửa đất đó.
     */
    private function notifyRejectedFieldLog(FarmingLogModel $log, string $rejectionReason, ?string $verifierId = null): void
    {
        try {
            $coopId = $log->cropSeason?->productionUnit?->cooperative_id;
            if (!$coopId) {
                return;
            }

            $recipientIds = [];
            if ($log->performed_by) {
                $recipientIds[] = $log->performed_by;
            }

            $assignedUserIds = MemberPlotAssignmentModel::with('member:id,user_id')
                ->where('plot_id', $log->plot_id)
                ->get()
                ->pluck('member.user_id')
                ->filter()
                ->all();

            $recipientIds = array_values(array_unique(array_merge($recipientIds, $assignedUserIds)));
            if ($verifierId) {
                $recipientIds = array_values(array_filter($recipientIds, fn ($uid) => $uid !== $verifierId));
            }
            if (empty($recipientIds)) {
                return;
            }

            $recipients = UserModel::where('cooperative_id', $coopId)
                ->whereIn('id', $recipientIds)
                ->get();

            $notif = new FieldLogRejectedNotification(
                log: $log,
                rejectionReason: $rejectionReason,
                plotCode: $log->plot?->plot_code,
                verifierName: $log->verifier?->full_name
            );

            foreach ($recipients as $recipient) {
                $recipient->notify(clone $notif);
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to notify rejected field log: '.$e->getMessage());
        }
    }

    /**
     * Thu hồi thẩm định nhật ký canh tác (ICS Unverify / Revoke)
     */
    public function unverifyLog(string $id, ?string $verifierId, ?string $reason = null): FarmingLogModel
    {
        $log = $this->getLogById($id);

        return DB::transaction(function () use ($log, $reason) {
            $lockedLog = FarmingLogModel::with('cropSeason.productionUnit')
                ->where('id', $log->id)
                ->lockForUpdate()
                ->first();
            if (!$lockedLog) {
                throw new DomainException('Nhật ký canh tác không tồn tại', 'LOG_NOT_FOUND', null, 404);
            }

            if ($lockedLog->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
                throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể thu hồi thẩm định!', 'LOGBOOK_FROZEN', null, 403);
            }

            if (in_array($lockedLog->cropSeason->status, ['COMPLETED', 'CANCELLED'], true)) {
                throw new DomainException('Không thể thu hồi thẩm định nhật ký của mùa vụ đã đóng hoặc hủy.', 'SEASON_CLOSED', null, 400);
            }

            if ($lockedLog->status !== 'VERIFIED') {
                throw new DomainException('Nhật ký này chưa được thẩm định hoặc đang ở trạng thái khác', 'LOG_NOT_VERIFIED', null, 400);
            }

            $activityDate = $lockedLog->activity_date?->format('Y-m-d') ?? now()->toDateString();
            $hasPostActivityHarvest = HarvestModel::where('crop_season_id', $lockedLog->crop_season_id)
                ->where('plot_id', $lockedLog->plot_id)
                ->whereDate('harvest_date', '>=', $activityDate)
                ->exists();
            if ($hasPostActivityHarvest) {
                throw new DomainException(
                    'Thửa đất đã phát sinh thu hoạch sau ngày thực hiện tác vụ này. Không thể thu hồi thẩm định; vui lòng lập Bút toán Đính chính (Amendment) để bảo toàn chuỗi truy xuất.',
                    'ERR_POST_HARVEST_REQUIRES_AMENDMENT',
                    null,
                    422
                );
            }

            $lockedLog->update([
                'status' => 'SUBMITTED',
                'verified_by' => null,
                'verified_at' => null,
                'rejection_reason' => $reason ? "Thu hồi thẩm định: {$reason}" : 'Thu hồi thẩm định để chỉnh sửa giải trình',
            ]);

            $this->auditService->log(
                action: 'FARMING_LOG_UNVERIFIED',
                entityType: 'FarmingLog',
                entityId: $lockedLog->id,
                after: ['status' => 'SUBMITTED', 'reason' => $reason],
                cooperativeId: $lockedLog->cropSeason->productionUnit->cooperative_id
            );

            return $lockedLog->fresh(['cropSeason.productionUnit', 'plot', 'performer', 'verifier', 'material', 'items', 'phiCalculations']);
        });
    }

    /**
     * Đồng bộ ngoại tuyến hàng loạt (Offline PWA Sync)
     */
    public function batchSync(array $logs): array
    {
        $results = [];
        foreach ($logs as $index => $itemData) {
            try {
                if (!is_array($itemData)) {
                    throw new DomainException('Dữ liệu nhật ký ngoại tuyến không hợp lệ', 'INVALID_SYNC_ITEM', null, 422);
                }
                foreach (['crop_season_id', 'plot_id', 'activity_type', 'activity_date'] as $requiredKey) {
                    if (empty($itemData[$requiredKey])) {
                        throw new DomainException("Thiếu trường bắt buộc [{$requiredKey}] trong bản ghi đồng bộ", 'MISSING_SYNC_FIELD', null, 422);
                    }
                }
                $dto = new CreateFarmingLogDTO(
                    cropSeasonId: $itemData['crop_season_id'],
                    plotId: $itemData['plot_id'],
                    activityType: $itemData['activity_type'],
                    activityDate: $itemData['activity_date'],
                    description: $itemData['description'] ?? null,
                    performedBy: $itemData['performed_by'] ?? null,
                    attachmentReference: $itemData['attachment_reference'] ?? null,
                    materialId: $itemData['material_id'] ?? null,
                    materialBatchNumber: $itemData['material_batch_number'] ?? null,
                    quantityApplied: isset($itemData['quantity_applied']) ? (float) $itemData['quantity_applied'] : null,
                    unit: $itemData['unit'] ?? null,
                    phiDays: isset($itemData['phi_days']) ? (int) $itemData['phi_days'] : null,
                    gpsLatitude: isset($itemData['gps_latitude']) ? (float) $itemData['gps_latitude'] : null,
                    gpsLongitude: isset($itemData['gps_longitude']) ? (float) $itemData['gps_longitude'] : null,
                    fertigationMethod: $itemData['fertigation_method'] ?? null,
                    ecSolution: isset($itemData['ec_solution']) ? (float) $itemData['ec_solution'] : null,
                    ecDrain: isset($itemData['ec_drain']) ? (float) $itemData['ec_drain'] : null,
                    phSolution: isset($itemData['ph_solution']) ? (float) $itemData['ph_solution'] : null,
                    tankComposition: $itemData['tank_composition'] ?? null,
                    pestTarget: $itemData['pest_target'] ?? null,
                    pestDensity: $itemData['pest_density'] ?? null,
                    activeIngredient: $itemData['active_ingredient'] ?? null,
                    resistanceGroup: $itemData['resistance_group'] ?? null,
                    materialLotNumber: $itemData['material_lot_number'] ?? null,
                    materialExportSlipCode: $itemData['material_export_slip_code'] ?? null,
                    biocontrolAgentName: $itemData['biocontrol_agent_name'] ?? null,
                    biocontrolReleaseRate: $itemData['biocontrol_release_rate'] ?? null,
                    waterVolumeLiters: isset($itemData['water_volume_liters']) ? (float) $itemData['water_volume_liters'] : null,
                    applicationEquipment: $itemData['application_equipment'] ?? null,
                    clientUuid: $itemData['client_uuid'] ?? null,
                    items: $itemData['items'] ?? null,
                    voiceRawText: $itemData['voice_raw_text'] ?? null,
                    status: $itemData['status'] ?? 'SUBMITTED',
                    isExternalPurchase: (bool) ($itemData['is_external_purchase'] ?? false),
                    materialName: $itemData['material_name'] ?? null,
                    conflictAcknowledged: (bool) ($itemData['conflict_acknowledged'] ?? false),
                    conflictAcknowledgementNote: $itemData['conflict_acknowledgement_note'] ?? null,
                    clientCapturedAt: $itemData['client_captured_at'] ?? null
                );

                $created = $this->createLog($dto);
                $results[] = [
                    'index' => $index,
                    'client_uuid' => $itemData['client_uuid'] ?? null,
                    'server_id' => $created->id,
                    'status' => 'SUCCESS',
                ];
            } catch (\Throwable $e) {
                $results[] = [
                    'index' => $index,
                    'client_uuid' => is_array($itemData) ? ($itemData['client_uuid'] ?? null) : null,
                    'status' => 'ERROR',
                    'message' => $e instanceof DomainException ? $e->getMessage() : 'Không thể đồng bộ bản ghi nhật ký',
                ];
            }
        }

        return $results;
    }

    /**
     * Lấy danh mục hoạt chất thuốc BVTV cấm sử dụng theo phiên bản thông tư đang có hiệu lực
     */
    public function getBannedPesticides(): array
    {
        $coopId = auth()->user()?->cooperative_id;
        $items = $this->catalogService->getIngredientsForDate(now(), $coopId, 'BANNED');
        if ($items->isNotEmpty()) {
            return $items->pluck('canonical_name')->values()->all();
        }

        return self::BANNED_ACTIVE_INGREDIENTS;
    }

    // =========================================================================
    // PRIVATE HELPER METHODS
    // =========================================================================

    private function checkBannedActiveIngredient(?string $ingredient, ?Carbon $date = null, ?string $cooperativeId = null): void
    {
        if (!$ingredient) {
            return;
        }
        $match = $this->catalogService->detectBannedIngredient($ingredient, $date, $cooperativeId);
        if ($match) {
            throw new DomainException(
                'Hoạt chất "'.$ingredient.'" nằm trong danh mục CẤM SỬ DỤNG theo '.$match['legal_document_no'].'. Vui lòng dừng ngay hoạt động!',
                'ERR_BANNED_PESTICIDE_VIOLATION',
                ['banned_match' => $match],
                422
            );
        }
    }

    private function validateHarvestScheduleConflict(string $plotId, string $activityDate, int $phiDays, ?string &$warningOut = null): void
    {
        if ($phiDays <= 0) {
            return;
        }

        $safeDate = Carbon::parse($activityDate)->addDays($phiDays)->format('Y-m-d');

        // Tìm lịch thu hoạch đã cam kết của thửa đất này
        $conflict = CropSeasonPlotModel::with(['plot.productionUnit'])->where('plot_id', $plotId)
            ->where('expected_harvest_start', '<=', $safeDate)
            ->where('expected_harvest_end', '>=', $activityDate)
            ->first();

        if ($conflict) {
            $hStart = $conflict->expected_harvest_start ? Carbon::parse($conflict->expected_harvest_start)->format('d/m/Y') : 'N/A';
            $hEnd = $conflict->expected_harvest_end ? Carbon::parse($conflict->expected_harvest_end)->format('d/m/Y') : 'N/A';
            $safeDateFormatted = Carbon::parse($safeDate)->format('d/m/Y');

            $warningOut = "⚠️ CẢNH BÁO XUNG ĐỘT THU HOẠCH: Ngày an toàn PHI ({$safeDateFormatted}) chồng lấn lịch thu hoạch cam kết ({$hStart} - {$hEnd}) của thửa đất.";

            $this->auditService->log(
                action: 'HARVEST_SCHEDULE_CONFLICT_DETECTED',
                entityType: 'CropSeasonPlot',
                entityId: $conflict->id,
                after: [
                    'plot_id' => $plotId,
                    'activity_date' => $activityDate,
                    'phi_days' => $phiDays,
                    'safety_date' => $safeDate,
                    'expected_harvest_start' => $conflict->expected_harvest_start,
                    'expected_harvest_end' => $conflict->expected_harvest_end,
                ],
                cooperativeId: $conflict->plot->productionUnit->cooperative_id ?? null
            );
        }
    }

    public function calculateGpsDistanceToPlot(FarmPlotModel $plot, ?float $lat, ?float $lon, float $toleranceMeters = 50.0): array
    {
        if ($lat === null || $lon === null) {
            return ['distance' => null, 'verified' => true];
        }

        $boundary = $this->extractPlotPolygon($plot);
        if (is_array($boundary) && count($boundary) >= 3) {
            // Tầng 1: Point-in-Polygon
            if ($this->isPointInPolygon($lat, $lon, $boundary)) {
                return ['distance' => 0.0, 'verified' => true];
            }

            // Tầng 2: Khoảng cách ngắn nhất tới cạnh mép thửa đất
            $minDist = $this->minDistanceToPolygonEdges($lat, $lon, $boundary);

            return [
                'distance' => round($minDist, 2),
                'verified' => $minDist <= $toleranceMeters,
            ];
        }

        // Fallback: Tâm thửa đất nếu không có đa giác
        $cLat = $plot->gps_lat ?? ($plot->latitude ?? null);
        $cLon = $plot->gps_lng ?? ($plot->longitude ?? null);

        if ($cLat !== null && $cLon !== null) {
            $dist = $this->haversineDistanceMeters($lat, $lon, (float) $cLat, (float) $cLon);

            return [
                'distance' => round($dist, 2),
                'verified' => $dist <= $toleranceMeters,
            ];
        }

        return ['distance' => null, 'verified' => true];
    }

    private function extractPlotPolygon(FarmPlotModel $plot): ?array
    {
        $boundary = $plot->boundary_coordinates;
        if (is_array($boundary) && count($boundary) >= 3) {
            return $boundary;
        }

        $geojson = $plot->geometry_geojson;
        if (is_string($geojson)) {
            $decoded = json_decode($geojson, true);
            $geojson = is_array($decoded) ? $decoded : null;
        }
        if (!is_array($geojson)) {
            return null;
        }

        $geometry = ($geojson['type'] ?? null) === 'Feature'
            ? ($geojson['geometry'] ?? null)
            : $geojson;

        if (!is_array($geometry) || empty($geometry['coordinates'])) {
            return null;
        }

        $type = $geometry['type'] ?? '';
        $ring = match ($type) {
            'Polygon' => $geometry['coordinates'][0] ?? null,
            'MultiPolygon' => $geometry['coordinates'][0][0] ?? null,
            default => null,
        };

        if (!is_array($ring) || count($ring) < 3) {
            return null;
        }

        // GeoJSON coordinates are [lng, lat]; normalize to [lat, lng]
        $converted = [];
        foreach ($ring as $pt) {
            if (is_array($pt) && isset($pt[0], $pt[1])) {
                $converted[] = [(float) $pt[1], (float) $pt[0]];
            }
        }

        return count($converted) >= 3 ? $converted : null;
    }

    private function isPointInPolygon(float $lat, float $lon, array $polygon): bool
    {
        $inside = false;
        $n = count($polygon);
        for ($i = 0, $j = $n - 1; $i < $n; $j = $i++) {
            $xi = is_array($polygon[$i]) ? ($polygon[$i][0] ?? $polygon[$i]['lat']) : 0;
            $yi = is_array($polygon[$i]) ? ($polygon[$i][1] ?? $polygon[$i]['lng']) : 0;
            $xj = is_array($polygon[$j]) ? ($polygon[$j][0] ?? $polygon[$j]['lat']) : 0;
            $yj = is_array($polygon[$j]) ? ($polygon[$j][1] ?? $polygon[$j]['lng']) : 0;

            $intersect = (($yi > $lon) !== ($yj > $lon))
                && ($lat < ($xj - $xi) * ($lon - $yi) / ($yj - $yi + 1e-12) + $xi);
            if ($intersect) {
                $inside = !$inside;
            }
        }

        return $inside;
    }

    private function minDistanceToPolygonEdges(float $lat, float $lon, array $polygon): float
    {
        $minDist = PHP_FLOAT_MAX;
        $n = count($polygon);
        for ($i = 0, $j = $n - 1; $i < $n; $j = $i++) {
            $lat1 = is_array($polygon[$i]) ? ($polygon[$i][0] ?? $polygon[$i]['lat']) : 0;
            $lon1 = is_array($polygon[$i]) ? ($polygon[$i][1] ?? $polygon[$i]['lng']) : 0;
            $lat2 = is_array($polygon[$j]) ? ($polygon[$j][0] ?? $polygon[$j]['lat']) : 0;
            $lon2 = is_array($polygon[$j]) ? ($polygon[$j][1] ?? $polygon[$j]['lng']) : 0;

            $dist = $this->distanceToSegmentMeters($lat, $lon, $lat1, $lon1, $lat2, $lon2);
            if ($dist < $minDist) {
                $minDist = $dist;
            }
        }

        return $minDist;
    }

    private function distanceToSegmentMeters(float $lat, float $lon, float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        // Phép chiếu lên đoạn thẳng (flat earth approximation cho khoảng cách nhỏ)
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);
        $r = 6371000; // Bán kính trái đất (mét)

        $x1 = 0;
        $y1 = 0;
        $x2 = $dLon * cos(deg2rad(($lat1 + $lat2) / 2)) * $r;
        $y2 = $dLat * $r;

        $pLat = deg2rad($lat - $lat1);
        $pLon = deg2rad($lon - $lon1);
        $px = $pLon * cos(deg2rad(($lat1 + $lat) / 2)) * $r;
        $py = $pLat * $r;

        $l2 = ($x2 - $x1) * ($x2 - $x1) + ($y2 - $y1) * ($y2 - $y1);
        if ($l2 === 0.0) {
            return sqrt($px * $px + $py * $py);
        }

        $t = max(0, min(1, ($px * $x2 + $py * $y2) / $l2));
        $projX = $t * $x2;
        $projY = $t * $y2;

        return sqrt(($px - $projX) * ($px - $projX) + ($py - $projY) * ($py - $projY));
    }

    private function haversineDistanceMeters(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $r = 6371000;
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) * sin($dLat / 2) +
            cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
            sin($dLon / 2) * sin($dLon / 2);
        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $r * $c;
    }

    public function recheckPlotQuarantineStatus(string $plotId): void
    {
        $maxSafetyDate = PhiCalculationModel::whereHas('farmingLog', function ($q) use ($plotId) {
            $q->where('plot_id', $plotId)
                ->whereNotIn('status', ['REJECTED', 'VOIDED']);
        })
            ->whereNotIn('status', ['CANCELLED', 'VOIDED', 'COMPLETED'])
            ->where('safety_date', '>=', now()->format('Y-m-d'))
            ->max('safety_date');

        if ($maxSafetyDate) {
            FarmPlotModel::where('id', $plotId)->update([
                'status' => 'IN_QUARANTINE',
                'quarantine_until' => $maxSafetyDate,
            ]);
        } else {
            FarmPlotModel::where('id', $plotId)->update([
                'status' => 'ACTIVE',
                'quarantine_until' => null,
            ]);
        }
    }

    /**
     * Resolve an unknown/external pesticide item inside a pending or rejected farming log
     * after an ICS officer promotes or maps it to a valid dictionary ingredient,
     * recalculating Tank-Mix compatibility, PHI quarantine, and ICS v2 precheck tiers.
     */
    public function resolveExternalMaterialItem(
        string $itemId,
        PesticideActiveIngredientModel $ingredient,
        string $cooperativeId,
        ?string $actorId = null
    ): FarmingLogModel {
        return DB::transaction(function () use ($itemId, $ingredient, $cooperativeId, $actorId): FarmingLogModel {
            $item = FarmingLogItemModel::with(['farmingLog.cropSeason.productionUnit'])
                ->lockForUpdate()
                ->find($itemId);

            if (!$item || !$item->farmingLog) {
                throw new DomainException(
                    'Không tìm thấy dòng vật tư trong nhật ký canh tác.',
                    'ERR_FARMING_LOG_ITEM_NOT_FOUND',
                    ['item_id' => $itemId],
                    404
                );
            }

            $log = $item->farmingLog;
            $logCoopId = $log->cropSeason?->productionUnit?->cooperative_id;
            if ($logCoopId !== $cooperativeId) {
                throw new DomainException(
                    'Không có quyền chuẩn hóa vật tư cho nhật ký thuộc Hợp tác xã khác.',
                    'ERR_TENANT_ACCESS_DENIED',
                    ['item_id' => $itemId],
                    403
                );
            }

            if (in_array(strtoupper((string) $log->status), ['VERIFIED', 'VOIDED'], true)) {
                throw new DomainException(
                    'Nhật ký đã thẩm định hoặc đã hủy bỏ, không thể cập nhật trực tiếp.',
                    'ERR_LOG_LOCKED',
                    ['log_id' => $log->id],
                    422
                );
            }

            $updatedPhi = max((int) $item->phi_days, (int) $ingredient->default_phi_days);
            $item->update([
                'ingredient_id' => $ingredient->id,
                'active_ingredient' => $ingredient->canonical_name,
                'resistance_group' => $ingredient->resistance_group ?: $item->resistance_group,
                'compatibility_tags_snapshot' => !empty($ingredient->compatibility_tags)
                    ? $ingredient->compatibility_tags
                    : $item->compatibility_tags_snapshot,
                'phi_days' => $updatedPhi,
                'is_unknown_material' => false,
            ]);

            $log->load(['items', 'attachments', 'material']);

            $evalItems = $log->items->map(fn ($i) => [
                'material_id' => $i->material_id,
                'material_name' => $i->material_name,
                'active_ingredient' => $i->active_ingredient,
                'resistance_group' => $i->resistance_group,
                'quantity_applied' => (float) $i->quantity_applied,
                'unit' => $i->unit,
                'phi_days' => (int) $i->phi_days,
                'is_external_purchase' => (bool) $i->is_external_purchase,
                'is_unknown_material' => (bool) $i->is_unknown_material,
            ])->all();

            $compat = $this->compatibilityService->evaluate(
                items: $evalItems,
                plotId: $log->plot_id,
                activityDate: $log->activity_date?->format('Y-m-d'),
                cooperativeId: $cooperativeId,
                activityType: (string) $log->activity_type,
                excludeLogId: $log->id
            );

            $maxPhi = max((int) $log->phi_days, (int) ($compat['max_phi_days'] ?? 0), (int) $log->items->max('phi_days'));
            $policy = $this->icsPolicyService->getForCooperative($cooperativeId);

            // Apply updated compatibility fields onto $log in-memory before precheck runs
            $log->phi_days = $maxPhi;
            $log->compatibility_status = (string) ($compat['overall_severity'] ?? $log->compatibility_status ?? 'SAFE');
            $log->compatibility_warnings = $compat['warnings'] ?? [];
            $log->requires_kcs_lab = (bool) ($compat['requires_kcs_lab'] ?? $log->requires_kcs_lab);

            $precheck = $this->precheckService->evaluate($log, $policy, [
                'has_unknown_material' => (bool) ($compat['has_unknown_material'] ?? false),
                'dose_metrics' => $compat['dose_metrics'] ?? [],
            ]);

            $log->update([
                'phi_days' => $maxPhi,
                'compatibility_status' => $log->compatibility_status,
                'compatibility_warnings' => $log->compatibility_warnings,
                'requires_kcs_lab' => $log->requires_kcs_lab,
                'ics_risk_tier' => $precheck['ics_risk_tier'] ?? $log->ics_risk_tier,
                'precheck_results' => $precheck,
            ]);

            if ($maxPhi > 0 && $log->activity_date && $log->status !== 'REJECTED') {
                $safetyDate = Carbon::parse($log->activity_date)->addDays($maxPhi)->format('Y-m-d');
                $phiRow = PhiCalculationModel::where('farming_log_id', $log->id)->first();
                if ($phiRow) {
                    $phiRow->update([
                        'configured_phi_days' => $maxPhi,
                        'safety_date' => $safetyDate,
                    ]);
                } else {
                    PhiCalculationModel::create([
                        'id' => (string) Str::uuid(),
                        'farming_log_id' => $log->id,
                        'material_id' => $log->material_id,
                        'application_date' => Carbon::parse($log->activity_date)->format('Y-m-d'),
                        'configured_phi_days' => $maxPhi,
                        'safety_date' => $safetyDate,
                        'status' => 'ACTIVE',
                        'source_reference' => ['source' => 'ICS_EXTERNAL_RESOLVED', 'log_id' => $log->id],
                    ]);
                }

                if ($log->plot_id) {
                    $this->recheckPlotQuarantineStatus($log->plot_id);
                }
            }

            $this->auditService->log(
                action: 'ICS_EXTERNAL_MATERIAL_RESOLVED',
                entityType: 'FarmingLog',
                entityId: $log->id,
                after: [
                    'item_id' => $item->id,
                    'ingredient_id' => $ingredient->id,
                    'canonical_name' => $ingredient->canonical_name,
                    'phi_days' => $maxPhi,
                    'compatibility_status' => $log->compatibility_status,
                    'ics_risk_tier' => $log->ics_risk_tier,
                ],
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );

            return $log->fresh(['items', 'attachments']);
        });
    }

    /**
     * Lấy danh sách vật tư (thuốc BVTV / phân bón) đã được HTX xuất kho hợp lệ cho xã viên / thửa đất trong mùa vụ.
     * Tuân thủ Nguyên tắc A: cô lập tuyệt đối theo cooperative_id và member_id từ phiên đăng nhập.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getMemberIssuedMaterials(?string $cropSeasonId = null, ?string $plotId = null): array
    {
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;
        if (!$coopId) {
            return [];
        }

        $actor = auth()->user();
        $targetMemberIds = [];

        if ($actor instanceof UserModel && $this->isFarmerOnlyUser($actor)) {
            $memberId = MemberModel::where('cooperative_id', $coopId)
                ->where('user_id', $actor->id)
                ->value('id');
            if (!$memberId) {
                return [];
            }
            $targetMemberIds = [$memberId];
        } elseif ($plotId) {
            $plot = FarmPlotModel::where('id', $plotId)
                ->whereHas('productionUnit', fn ($q) => $q->where('cooperative_id', $coopId))
                ->first();
            if ($plot) {
                $targetMemberIds = MemberPlotAssignmentModel::where('plot_id', $plot->id)
                    ->where('status', 'ACTIVE')
                    ->pluck('member_id')
                    ->filter()
                    ->unique()
                    ->values()
                    ->all();
            }
        }

        $linesQuery = StockIssueLineModel::with(['stockIssue', 'material'])
            ->whereHas('stockIssue', function ($q) use ($coopId, $cropSeasonId, $targetMemberIds) {
                $q->where('cooperative_id', $coopId)
                    ->whereIn('status', ['APPROVED', 'COMPLETED', 'ISSUED']);
                if ($cropSeasonId) {
                    $q->where(function ($sq) use ($cropSeasonId) {
                        $sq->where('crop_season_id', $cropSeasonId)
                            ->orWhereNull('crop_season_id');
                    });
                }
                if (!empty($targetMemberIds)) {
                    $q->whereIn('member_id', $targetMemberIds);
                }
            });

        $lines = $linesQuery->get()->sortByDesc(fn ($l) => (string) ($l->stockIssue?->issue_date ?? ''));
        if ($lines->isEmpty()) {
            return [];
        }

        $materialIds = $lines->pluck('material_id')->filter()->unique()->values()->all();

        // Preload batches for expiry lookup (tenant-scoped)
        $batchesByMat = MaterialBatchModel::where('cooperative_id', $coopId)
            ->whereIn('material_id', $materialIds)
            ->orderBy('expired_at')
            ->get()
            ->groupBy('material_id');

        // Preload already logged usage in this season for these materials (tenant-scoped)
        $usedQuery = FarmingLogItemModel::with('farmingLog')
            ->whereIn('material_id', $materialIds)
            ->whereHas('farmingLog', function ($q) use ($coopId, $cropSeasonId, $plotId) {
                $q->whereNotIn('status', ['VOIDED', 'REJECTED'])
                    ->whereHas('cropSeason.productionUnit', fn ($uq) => $uq->where('cooperative_id', $coopId));
                if ($cropSeasonId) {
                    $q->where('crop_season_id', $cropSeasonId);
                }
                if ($plotId) {
                    $q->where('plot_id', $plotId);
                }
            });

        $usedItems = $usedQuery->get();
        $usedBySlipAndMat = [];
        $usedByMat = [];
        foreach ($usedItems as $uItem) {
            [$normQty, $dim] = $this->precheckService->normalizeQuantityUnit(
                (float) $uItem->quantity_applied,
                (string) ($uItem->unit ?? '')
            );
            $slipKey = strtoupper(trim((string) ($uItem->material_export_slip_code ?? '')));
            $matId = (string) $uItem->material_id;
            $usedByMat[$matId][$dim] = ($usedByMat[$matId][$dim] ?? 0.0) + $normQty;
            if ($slipKey !== '') {
                $usedBySlipAndMat[$slipKey.'|'.$matId][$dim] = ($usedBySlipAndMat[$slipKey.'|'.$matId][$dim] ?? 0.0) + $normQty;
            }
        }

        $today = now()->startOfDay();
        $result = [];

        foreach ($lines as $line) {
            $issue = $line->stockIssue;
            $mat = $line->material;
            if (!$issue || !$mat) {
                continue;
            }

            $safety = is_array($mat->safety_information) ? $mat->safety_information : [];
            $conv = (float) ($mat->conversion_factor ?? 1.0);
            $issuedQty = (float) $line->quantity;

            // Compute usage quantity in base ml / g if possible
            if ($conv > 1.0 && !empty($mat->usage_unit)) {
                $rawUsageQty = $issuedQty * $conv;
                $rawUsageUnit = (string) $mat->usage_unit;
                [$issuedBaseQty, $baseDim, $baseUnit] = $this->precheckService->normalizeQuantityUnit($rawUsageQty, $rawUsageUnit);
            } else {
                [$issuedBaseQty, $baseDim, $baseUnit] = $this->precheckService->normalizeQuantityUnit($issuedQty, (string) ($mat->unit ?? ''));
            }

            $slipCode = (string) ($issue->issue_number ?? $issue->issue_code ?? '');
            $slipKey = strtoupper(trim($slipCode)).'|'.$mat->id;
            $usedBaseQty = $usedBySlipAndMat[$slipKey][$baseDim]
                ?? $usedByMat[$mat->id][$baseDim]
                ?? 0.0;
            $remainingBaseQty = max(0.0, round($issuedBaseQty - $usedBaseQty, 2));

            // Resolve batch + expiry
            $matBatches = $batchesByMat->get($mat->id, collect());
            $batch = null;
            if (!empty($line->batch_code)) {
                $batch = $matBatches->first(fn ($b) => strcasecmp((string) $b->batch_number, (string) $line->batch_code) === 0);
            }
            if (!$batch) {
                $batch = $matBatches->first(fn ($b) => (float) $b->quantity > 0 && ($b->expired_at === null || $b->expired_at->gte($today)))
                    ?? $matBatches->first(fn ($b) => (float) $b->quantity > 0)
                    ?? $matBatches->first();
            }

            $batchNumber = $line->batch_code ?: ($batch?->batch_number ?? null);
            $expiredAt = $batch?->expired_at?->format('Y-m-d')
                ?? (isset($safety['expiry_date']) && is_string($safety['expiry_date']) ? $safety['expiry_date'] : null);
            $daysUntilExpiry = $expiredAt ? (int) $today->diffInDays(Carbon::parse($expiredAt)->startOfDay(), false) : null;
            $isExpired = $daysUntilExpiry !== null && $daysUntilExpiry < 0;

            $result[] = [
                'issue_id' => $issue->id,
                'issue_code' => $slipCode,
                'issue_date' => $issue->issue_date ? Carbon::parse($issue->issue_date)->format('Y-m-d') : null,
                'member_id' => $issue->member_id,
                'crop_season_id' => $issue->crop_season_id,
                'material_id' => $mat->id,
                'material_sku' => $mat->sku,
                'material_name' => $mat->name,
                'material_category' => $mat->category,
                'unit' => $mat->unit,
                'usage_unit' => $baseUnit,
                'conversion_factor' => $conv,
                'batch_id' => $batch?->id,
                'batch_number' => $batchNumber,
                'expired_at' => $expiredAt,
                'days_until_expiry' => $daysUntilExpiry,
                'is_expired' => $isExpired,
                'issued_quantity' => round($issuedQty, 4),
                'issued_usage_quantity' => round($issuedBaseQty, 2),
                'used_usage_quantity' => round($usedBaseQty, 2),
                'remaining_usage_quantity' => $remainingBaseQty,
                'active_ingredient_id' => $mat->active_ingredient_id,
                'active_ingredient' => $safety['active_ingredient'] ?? null,
                'phi_days' => isset($safety['phi_days']) ? (int) $safety['phi_days'] : 0,
                'formulation' => $safety['formulation'] ?? null,
                'dosage' => $safety['dosage'] ?? null,
                'regulatory_status' => $mat->regulatory_status ?? 'COMPLIANT',
                'is_biocontrol_agent' => (bool) ($safety['is_biocontrol_agent'] ?? false),
            ];
        }

        return array_values($result);
    }
}
