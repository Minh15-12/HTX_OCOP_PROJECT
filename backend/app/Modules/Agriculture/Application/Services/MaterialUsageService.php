<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\DTOs\CreateMaterialUsageDTO;
use Modules\Agriculture\Domain\Entities\MaterialUsage;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MaterialUsageModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class MaterialUsageService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly FarmingLogService $logService,
        private readonly AuditService $auditService,
        private readonly ?AgrochemicalCatalogService $catalogService = null,
        private readonly ?TankMixCompatibilityService $compatibilityService = null
    ) {}

    public function listUsagesByLog(string $logId): Collection
    {
        $log = $this->logService->getLogById($logId);

        return MaterialUsageModel::with('material')
            ->where('farming_log_id', $log->id)
            ->get();
    }

    public function getUsageById(string $id): MaterialUsageModel
    {
        $usage = MaterialUsageModel::with([
            'farmingLog.cropSeason.productionUnit' => fn ($q) => $q->withoutTenantScope()->with('cooperative'),
            'material',
        ])->find($id);

        if (!$usage) {
            throw new DomainException('Thông tin vật tư sử dụng không tồn tại', 'MATERIAL_USAGE_NOT_FOUND', null, 404);
        }

        $ownerCoopId = $usage->farmingLog?->cropSeason?->productionUnit?->cooperative_id;
        if ($this->tenantContext->hasTenant() && (!$ownerCoopId || $ownerCoopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException('Bạn không có quyền truy cập dữ liệu của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        return $usage;
    }

    public function createUsage(CreateMaterialUsageDTO $dto): MaterialUsageModel
    {
        $log = $this->logService->getLogById($dto->farmingLogId);

        if ($log->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể bổ sung vật tư!', 'LOGBOOK_FROZEN', null, 403);
        }

        if ($log->cropSeason->status === 'COMPLETED' || $log->cropSeason->status === 'CANCELLED') {
            throw new DomainException('Không thể thêm vật tư sử dụng vào nhật ký của mùa vụ đã đóng', 'SEASON_CLOSED', null, 400);
        }

        if ($log->status === 'VERIFIED') {
            throw new DomainException('Không thể thêm vật tư vào nhật ký đã được thẩm định (VERIFIED). Vui lòng thu hồi thẩm định hoặc lập đính chính.', 'LOG_ALREADY_VERIFIED', null, 400);
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException('Nhật ký canh tác này đã bị hủy bỏ (VOIDED), không thể gắn thêm vật tư.', 'ERR_LOG_VOIDED', null, 422);
        }

        // Verify material belongs to same tenant
        $coopId = $log->cropSeason->productionUnit->cooperative_id;
        $matQuery = MaterialModel::query();
        if ($this->tenantContext->hasTenant()) {
            $matQuery->where('cooperative_id', $this->tenantContext->getCooperativeId());
        } else {
            $matQuery->where('cooperative_id', $coopId);
        }
        $material = $matQuery->where('id', $dto->materialId)->first();

        if (!$material) {
            throw new DomainException('Vật tư không tồn tại hoặc thuộc Hợp tác xã khác', 'MATERIAL_NOT_FOUND', null, 404);
        }

        $safetyInfo = is_array($material->safety_information) ? $material->safety_information : [];
        if (strtoupper((string) ($safetyInfo['regulatory_status'] ?? '')) === 'BANNED') {
            throw new DomainException(
                "Vật tư [{$material->name}] nằm trong danh mục BỊ CẤM theo quy định kỹ thuật.",
                'ERR_MATERIAL_REGULATORY_RESTRICTED',
                null,
                422
            );
        }

        $actDate = $log->activity_date ? Carbon::parse($log->activity_date) : now();
        $catalog = $this->catalogService ?? app(AgrochemicalCatalogService::class);
        $compatibility = $this->compatibilityService ?? app(TankMixCompatibilityService::class);

        $ingredientText = $safetyInfo['active_ingredient'] ?? $material->name;
        if ($ingredientText) {
            $bannedMatch = $catalog->detectBannedIngredient((string) $ingredientText, $actDate, $coopId);
            if ($bannedMatch) {
                throw new DomainException(
                    'Hoạt chất "'.$ingredientText.'" nằm trong danh mục CẤM SỬ DỤNG theo '.$bannedMatch['legal_document_no'].'.',
                    'ERR_BANNED_PESTICIDE_VIOLATION',
                    ['banned_match' => $bannedMatch],
                    422
                );
            }
        }

        $matchedIngredient = $ingredientText ? $catalog->matchIngredient((string) $ingredientText, $actDate, $coopId) : null;
        $matPhi = max(
            0,
            (int) ($safetyInfo['phi_days'] ?? 0),
            (int) ($matchedIngredient?->default_phi_days ?? 0)
        );

        $plot = FarmPlotModel::find($log->plot_id);
        if ($plot) {
            $compatResult = $compatibility->evaluate(
                [[
                    'material_id' => $material->id,
                    'material_name' => $material->name,
                    'active_ingredient' => $matchedIngredient?->canonical_name ?? $ingredientText,
                    'phi_days' => $matPhi,
                ]],
                $plot->id,
                $actDate->format('Y-m-d'),
                $coopId,
                (string) $log->activity_type,
                $log->id
            );

            if (($compatResult['overall_severity'] ?? 'SAFE') === 'PROHIBITED') {
                $firstBan = $compatResult['warnings'][0] ?? null;
                throw new DomainException(
                    $firstBan['reason'] ?? 'Vật tư thuộc danh mục CẤM SỬ DỤNG khi phối trộn/áp dụng.',
                    'ERR_BANNED_PESTICIDE_VIOLATION',
                    ['compatibility' => $compatResult],
                    422
                );
            }

            if (($compatResult['overall_severity'] ?? 'SAFE') === 'CRITICAL_CONFLICT') {
                throw new DomainException(
                    'Phát hiện xung đột phối trộn NGHIÊM TRỌNG (Mức ĐỎ) với nhật ký hoặc vật tư hiện tại.',
                    'ERR_TANK_MIX_CRITICAL_CONFLICT',
                    ['compatibility' => $compatResult],
                    422
                );
            }

            $matPhi = max($matPhi, (int) ($compatResult['max_phi_days'] ?? 0));
        }

        $domainEntity = new MaterialUsage(
            id: (string) Str::uuid(),
            farmingLogId: $log->id,
            materialId: $material->id,
            quantity: $dto->quantity,
            unit: $dto->unit,
            batchReference: $dto->batchReference
        );

        $usage = DB::transaction(function () use ($domainEntity, $log, $material, $matchedIngredient, $ingredientText, $matPhi, $actDate, $coopId): MaterialUsageModel {
            $usage = MaterialUsageModel::create([
                'id' => $domainEntity->id,
                'farming_log_id' => $domainEntity->farmingLogId,
                'material_id' => $domainEntity->materialId,
                'quantity' => $domainEntity->quantity,
                'unit' => $domainEntity->unit,
                'batch_reference' => $domainEntity->batchReference,
            ]);

            if ($matPhi > (int) ($log->phi_days ?? 0)) {
                $effectivePhi = max((int) ($log->phi_days ?? 0), $matPhi);
                $logUpdates = ['phi_days' => $effectivePhi];
                if (empty($log->active_ingredient) && ($matchedIngredient?->canonical_name || $ingredientText)) {
                    $logUpdates['active_ingredient'] = $matchedIngredient?->canonical_name ?? $ingredientText;
                }
                $log->update($logUpdates);

                $safetyDate = $actDate->copy()->addDays($effectivePhi)->format('Y-m-d');
                $existingPhi = PhiCalculationModel::where('farming_log_id', $log->id)->first();
                if ($existingPhi) {
                    $existingPhi->update([
                        'material_id' => $existingPhi->material_id ?: $material->id,
                        'application_date' => $actDate->format('Y-m-d'),
                        'configured_phi_days' => $effectivePhi,
                        'safety_date' => $safetyDate,
                        'status' => 'ACTIVE',
                    ]);
                } else {
                    PhiCalculationModel::create([
                        'id' => (string) Str::uuid(),
                        'farming_log_id' => $log->id,
                        'material_id' => $material->id,
                        'application_date' => $actDate->format('Y-m-d'),
                        'configured_phi_days' => $effectivePhi,
                        'safety_date' => $safetyDate,
                        'status' => 'ACTIVE',
                        'source_reference' => ['source' => 'MATERIAL_USAGE', 'usage_id' => $usage->id],
                        'created_at' => now(),
                    ]);
                }

                $this->logService->recheckPlotQuarantineStatus($log->plot_id);
            }

            $this->auditService->log(
                action: 'MATERIAL_USAGE_CREATED',
                entityType: 'MaterialUsage',
                entityId: $usage->id,
                after: $usage->toArray(),
                cooperativeId: $coopId
            );

            return $usage;
        });

        return $usage->load('material');
    }

    public function deleteUsage(string $id): void
    {
        $usage = $this->getUsageById($id);
        $log = $usage->farmingLog;

        if ($log->cropSeason->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký mùa vụ này đã khóa đóng băng (FROZEN_ARCHIVED), không thể xóa vật tư!', 'LOGBOOK_FROZEN', null, 403);
        }

        if ($log->cropSeason->status === 'COMPLETED' || $log->cropSeason->status === 'CANCELLED') {
            throw new DomainException('Không thể xóa vật tư sử dụng của mùa vụ đã đóng', 'SEASON_CLOSED', null, 400);
        }

        if ($log->status === 'VERIFIED') {
            throw new DomainException('Không thể xóa vật tư thuộc nhật ký đã thẩm định (VERIFIED).', 'LOG_ALREADY_VERIFIED', null, 400);
        }

        if ($log->status === 'VOIDED') {
            throw new DomainException('Không thể thay đổi vật tư thuộc nhật ký đã hủy bỏ (VOIDED).', 'ERR_LOG_VOIDED', null, 422);
        }

        $before = $usage->toArray();
        $coopId = $log->cropSeason->productionUnit->cooperative_id;

        DB::transaction(function () use ($usage, $log, $id, $before, $coopId): void {
            $usage->delete();

            // Recompute max PHI from remaining usages, log items, and primary material
            $log->load(['items', 'material', 'materialUsages.material']);
            $recomputedPhi = (int) ($log->material?->safety_information['phi_days'] ?? 0);
            foreach ($log->items as $item) {
                $recomputedPhi = max($recomputedPhi, (int) ($item->phi_days ?? 0));
            }
            foreach ($log->materialUsages as $remaining) {
                $recomputedPhi = max($recomputedPhi, (int) ($remaining->material?->safety_information['phi_days'] ?? 0));
            }

            if ($recomputedPhi !== (int) ($log->phi_days ?? 0)) {
                $log->update(['phi_days' => $recomputedPhi]);
                if ($recomputedPhi > 0 && $log->activity_date) {
                    $safetyDate = Carbon::parse($log->activity_date)->addDays($recomputedPhi)->format('Y-m-d');
                    PhiCalculationModel::where('farming_log_id', $log->id)->update([
                        'configured_phi_days' => $recomputedPhi,
                        'safety_date' => $safetyDate,
                        'status' => 'ACTIVE',
                    ]);
                } else {
                    PhiCalculationModel::where('farming_log_id', $log->id)->update(['status' => 'CANCELLED']);
                }
                $this->logService->recheckPlotQuarantineStatus($log->plot_id);
            }

            $this->auditService->log(
                action: 'MATERIAL_USAGE_DELETED',
                entityType: 'MaterialUsage',
                entityId: $id,
                before: $before,
                cooperativeId: $coopId
            );
        });
    }
}
