<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Constants\ProhibitedPesticides;
use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Inventory\Application\DTOs\CreateMaterialDTO;
use Modules\Inventory\Application\DTOs\UpdateMaterialDTO;
use Modules\Inventory\Domain\Entities\Material;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;

class MaterialService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listMaterials(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = MaterialModel::with(['cooperative', 'batches.warehouse']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['category'])) {
            $query->where('category', $filters['category']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('sku', $likeOp, $search)
                    ->orWhere('name', $likeOp, $search)
                    ->orWhere('category', $likeOp, $search);
            });
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['created_at', 'sku', 'name', 'category', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        $paginator = $query->paginate(min(max($perPage, 1), 100));
        $materialIds = $paginator->getCollection()->pluck('id')->all();

        if (!empty($materialIds)) {
            $receiptSums = StockReceiptLineModel::whereIn('material_id', $materialIds)
                ->whereHas('stockReceipt', fn ($q) => $q->where('status', 'APPROVED'))
                ->select('material_id', DB::raw('SUM(quantity) as total_qty'))
                ->groupBy('material_id')
                ->pluck('total_qty', 'material_id');

            $issueSums = StockIssueLineModel::whereIn('material_id', $materialIds)
                ->whereHas('stockIssue', fn ($q) => $q->where('status', 'APPROVED'))
                ->select('material_id', DB::raw('SUM(quantity) as total_qty'))
                ->groupBy('material_id')
                ->pluck('total_qty', 'material_id');

            $countAdjSums = StockCountLineModel::whereIn('material_id', $materialIds)
                ->whereHas('stockCount', fn ($q) => $q->where('status', 'APPROVED'))
                ->select('material_id', DB::raw('SUM(difference) as total_diff'))
                ->groupBy('material_id')
                ->pluck('total_diff', 'material_id');

            $disposedSums = MaterialBatchModel::whereIn('material_id', $materialIds)
                ->where('cooperative_id', $this->tenantContext->getCooperativeId() ?: ($paginator->getCollection()->first()?->cooperative_id))
                ->where('status', 'DISPOSED')
                ->select('material_id', DB::raw('SUM(disposed_quantity) as total_disposed'))
                ->groupBy('material_id')
                ->pluck('total_disposed', 'material_id');

            $latestPrices = StockReceiptLineModel::whereIn('material_id', $materialIds)
                ->where('unit_price', '>', 0)
                ->whereHas('stockReceipt', fn ($q) => $q->where('status', 'APPROVED'))
                ->orderByDesc('created_at')
                ->get(['material_id', 'unit_price'])
                ->unique('material_id')
                ->pluck('unit_price', 'material_id');

            foreach ($paginator->getCollection() as $mat) {
                $avail = max(
                    0.0,
                    (float) ($receiptSums[$mat->id] ?? 0)
                    - (float) ($issueSums[$mat->id] ?? 0)
                    + (float) ($countAdjSums[$mat->id] ?? 0)
                    - (float) ($disposedSums[$mat->id] ?? 0)
                );
                $mat->setAttribute('_available_stock', $avail);
                $mat->setAttribute('_latest_unit_price', isset($latestPrices[$mat->id]) ? (float) $latestPrices[$mat->id] : 0.0);
            }
        }

        return $paginator;
    }

    public function getMaterialById(string $id): MaterialModel
    {
        $query = MaterialModel::with('cooperative');

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $material = $query->where('id', $id)->first();

        if (!$material) {
            throw new DomainException('Vật tư không tồn tại trong hệ thống', 'MATERIAL_NOT_FOUND', null, 404);
        }

        return $material;
    }

    public function calculateAvailableStock(string $materialId): float
    {
        $receiptQty = (float) StockReceiptLineModel::where('material_id', $materialId)
            ->whereHas('stockReceipt', function ($q) {
                $q->where('status', 'APPROVED');
            })
            ->sum('quantity');

        $issueQty = (float) StockIssueLineModel::where('material_id', $materialId)
            ->whereHas('stockIssue', function ($q) {
                $q->where('status', 'APPROVED');
            })
            ->sum('quantity');

        $countAdjustment = (float) StockCountLineModel::where('material_id', $materialId)
            ->whereHas('stockCount', function ($q) {
                $q->where('status', 'APPROVED');
            })
            ->sum('difference');

        $disposedQty = (float) MaterialBatchModel::withoutTenantScope()
            ->where('material_id', $materialId)
            ->where('status', 'DISPOSED')
            ->sum('disposed_quantity');

        return max(0.0, $receiptQty - $issueQty + $countAdjustment - $disposedQty);
    }

    public function createMaterial(CreateMaterialDTO $dto): MaterialModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi thêm mới vật tư', 'TENANT_REQUIRED', null, 400);
        }

        // Prohibited active ingredient check (MARD banned PPP list)
        $resolvedSafety = $this->resolveLinkedIngredientSafety(
            $dto->activeIngredientId,
            $dto->safetyInformation ?? [],
            $coopId
        );
        $this->validateProhibitedSubstances($dto->name, $resolvedSafety);

        $domainEntity = new Material(
            id: (string) Str::uuid(),
            cooperativeId: $coopId,
            sku: $dto->sku,
            name: $dto->name,
            category: $dto->category,
            unit: $dto->unit,
            safetyInformation: $resolvedSafety,
            reorderThreshold: $dto->reorderThreshold,
            status: 'ACTIVE'
        );

        $exists = MaterialModel::where('cooperative_id', $coopId)
            ->where('sku', $domainEntity->sku)
            ->exists();

        if ($exists) {
            throw new DomainException("Mã SKU vật tư [{$domainEntity->sku}] đã tồn tại trong Hợp tác xã", 'DUPLICATE_MATERIAL_SKU', null, 409);
        }

        $isDurableTool = $dto->isDurableTool ?? (strtoupper($domainEntity->category) === 'TOOL');
        $accountCode = $dto->accountCode ?: ($isDurableTool ? '1525' : '1521');

        $material = MaterialModel::create([
            'id' => $domainEntity->id,
            'cooperative_id' => $domainEntity->cooperativeId,
            'sku' => $domainEntity->sku,
            'name' => $domainEntity->name,
            'category' => $domainEntity->category,
            'account_code' => $accountCode,
            'is_durable_tool' => $isDurableTool,
            'unit' => $domainEntity->unit,
            'usage_unit' => $dto->usageUnit ?: $domainEntity->unit,
            'conversion_factor' => $dto->conversionFactor > 0 ? $dto->conversionFactor : 1.0,
            'active_ingredient_id' => $dto->activeIngredientId,
            'safety_information' => $domainEntity->safetyInformation,
            'reorder_threshold' => $domainEntity->reorderThreshold,
            'status' => $domainEntity->status,
        ]);

        $this->auditService->log(
            action: 'MATERIAL_CREATED',
            entityType: 'Material',
            entityId: $material->id,
            after: $material->toArray(),
            cooperativeId: $coopId
        );

        return $material->load('cooperative');
    }

    public function updateMaterial(string $id, UpdateMaterialDTO $dto): MaterialModel
    {
        $material = $this->getMaterialById($id);
        $before = $material->toArray();

        $updates = [];
        if ($dto->name !== null) {
            $updates['name'] = $dto->name;
        }
        if ($dto->category !== null) {
            $updates['category'] = $dto->category;
        }
        if ($dto->unit !== null) {
            $updates['unit'] = $dto->unit;
        }
        if ($dto->usageUnit !== null) {
            $updates['usage_unit'] = $dto->usageUnit;
        }
        if ($dto->conversionFactor !== null && $dto->conversionFactor > 0) {
            $updates['conversion_factor'] = $dto->conversionFactor;
        }
        if ($dto->safetyInformation !== null) {
            $updates['safety_information'] = $dto->safetyInformation;
        }
        if ($dto->reorderThreshold !== null) {
            $updates['reorder_threshold'] = $dto->reorderThreshold;
        }
        if ($dto->status !== null) {
            $updates['status'] = $dto->status;
        }
        if ($dto->accountCode !== null) {
            $updates['account_code'] = $dto->accountCode;
        }
        if ($dto->isDurableTool !== null) {
            $updates['is_durable_tool'] = $dto->isDurableTool;
        }
        if ($dto->hasActiveIngredientId) {
            $updates['active_ingredient_id'] = $dto->activeIngredientId;
            $baseSafety = $updates['safety_information'] ?? ($material->safety_information ?? []);
            $updates['safety_information'] = $this->resolveLinkedIngredientSafety(
                $dto->activeIngredientId,
                is_array($baseSafety) ? $baseSafety : [],
                $material->cooperative_id
            );
        }

        if (!empty($updates)) {
            if (isset($updates['name']) || isset($updates['safety_information'])) {
                $this->validateProhibitedSubstances(
                    $updates['name'] ?? $material->name,
                    $updates['safety_information'] ?? $material->safety_information
                );
            }

            $material->update($updates);

            $this->auditService->log(
                action: 'MATERIAL_UPDATED',
                entityType: 'Material',
                entityId: $material->id,
                before: $before,
                after: $material->toArray(),
                cooperativeId: $material->cooperative_id
            );
        }

        return $material->fresh('cooperative');
    }

    public function validateProhibitedSubstances(?string $name, ?array $safetyInformation): void
    {
        $textToSearch = ($name ?? '').' '.json_encode($safetyInformation ?? [], JSON_UNESCAPED_UNICODE);
        $cooperativeId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;

        $bannedMatch = ProhibitedPesticides::detectMatch($textToSearch);
        if ($bannedMatch !== null) {
            $this->auditService->log(
                action: 'PROHIBITED_SUBSTANCE_DETECTED',
                entityType: 'Material',
                after: ['name' => $name, 'banned_substance' => $bannedMatch],
                cooperativeId: $cooperativeId
            );

            throw new DomainException(
                "Vật tư hoặc chế phẩm chứa hoạt chất cấm [{$bannedMatch}] theo Thông tư 75/2025/TT-BNNMT",
                'ERR_SUPPLY_PROHIBITED_SUBSTANCE',
                null,
                422
            );
        }

        if (!empty($safetyInformation['is_prohibited'])) {
            $this->auditService->log(
                action: 'PROHIBITED_SUBSTANCE_DETECTED',
                entityType: 'Material',
                after: ['name' => $name, 'banned_substance' => 'is_prohibited_flag'],
                cooperativeId: $cooperativeId
            );

            throw new DomainException(
                'Vật tư đánh dấu chứa hoạt chất cấm theo quy định của Bộ NN&PTNT',
                'ERR_SUPPLY_PROHIBITED_SUBSTANCE',
                null,
                422
            );
        }
    }

    private function resolveLinkedIngredientSafety(?string $ingredientId, array $safetyInformation, string $cooperativeId): array
    {
        if (!$ingredientId) {
            return $safetyInformation;
        }

        $ingredient = PesticideActiveIngredientModel::find($ingredientId);
        if (!$ingredient) {
            throw new DomainException('Hoạt chất liên kết không tồn tại trong Kho Tri thức BVTV', 'INGREDIENT_NOT_FOUND', null, 404);
        }

        if ($ingredient->cooperative_id !== null && $ingredient->cooperative_id !== $cooperativeId) {
            throw new DomainException('Không được phép liên kết hoạt chất thuộc Từ điển riêng của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        if (strtoupper((string) $ingredient->regulatory_status) === 'BANNED') {
            throw new DomainException(
                "Hoạt chất [{$ingredient->canonical_name}] thuộc danh mục CẤM lưu hành, không thể gắn vào vật tư Kho HTX",
                'ERR_SUPPLY_PROHIBITED_SUBSTANCE',
                null,
                422
            );
        }

        $explicitPhi = isset($safetyInformation['phi_days']) && is_numeric($safetyInformation['phi_days'])
            ? (int) $safetyInformation['phi_days']
            : 0;
        $safetyInformation['active_ingredient'] = $ingredient->canonical_name;
        $safetyInformation['phi_days'] = max($explicitPhi, (int) $ingredient->default_phi_days);
        if ($ingredient->formulation) {
            $safetyInformation['formulation'] = $ingredient->formulation;
        }
        if ($ingredient->resistance_group) {
            $safetyInformation['resistance_group'] = $ingredient->resistance_group;
        }
        if (is_array($ingredient->compatibility_tags) && !empty($ingredient->compatibility_tags)) {
            $safetyInformation['compatibility_tags'] = array_values($ingredient->compatibility_tags);
        }
        if ($ingredient->recommended_dose_min !== null) {
            $safetyInformation['recommended_dose_min'] = (float) $ingredient->recommended_dose_min;
        }
        if ($ingredient->recommended_dose_max !== null) {
            $safetyInformation['recommended_dose_max'] = (float) $ingredient->recommended_dose_max;
        }
        if ($ingredient->dose_unit) {
            $safetyInformation['dose_unit'] = $ingredient->dose_unit;
        }

        return $safetyInformation;
    }
}
