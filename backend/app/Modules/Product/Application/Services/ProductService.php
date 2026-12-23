<?php

namespace Modules\Product\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\LotService;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Criteria\Domain\Support\ProductGroupCode;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Application\DTOs\AttachProductLotDTO;
use Modules\Product\Application\DTOs\CreateProductDTO;
use Modules\Product\Application\DTOs\UpdateProductDTO;
use Modules\Product\Domain\Entities\Product;
use Modules\Product\Infrastructure\Persistence\Models\ProductLotModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class ProductService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LotService $lotService,
        private readonly AuditService $auditService
    ) {}

    public function listProducts(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = ProductModel::with(['cooperative', 'plot', 'productionUnit', 'lots']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['category'])) {
            $query->where('category', $filters['category']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['product_group_code'])) {
            $variants = ProductGroupCode::variants((string) $filters['product_group_code']);
            if (!empty($variants)) {
                $query->whereIn('product_group_code', $variants);
            }
        }

        if (!empty($filters['ocop_status'])) {
            $query->where('ocop_status', $filters['ocop_status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('product_code', $likeOp, $search)
                    ->orWhere('product_name', $likeOp, $search)
                    ->orWhere('category', $likeOp, $search)
                    ->orWhere('puc_code', $likeOp, $search)
                    ->orWhere('gtin_barcode', $likeOp, $search);
            });
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['created_at', 'product_code', 'product_name', 'category', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getProductById(string $id): ProductModel
    {
        $query = ProductModel::with(['cooperative', 'plot', 'productionUnit', 'lots']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $product = $query->where('id', $id)->first();

        if (!$product) {
            throw new DomainException('Sản phẩm không tồn tại trong hệ thống', 'PRODUCT_NOT_FOUND', null, 404);
        }

        return $product;
    }

    public function createProduct(CreateProductDTO $dto): ProductModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo sản phẩm', 'TENANT_REQUIRED', null, 400);
        }

        $domainEntity = new Product(
            id: (string) Str::uuid(),
            cooperativeId: $coopId,
            productCode: $dto->productCode,
            productName: $dto->productName,
            category: $dto->category,
            specification: $dto->specification,
            brand: $dto->brand,
            qualityInformation: $dto->qualityInformation,
            status: 'ACTIVE'
        );

        $exists = ProductModel::where('cooperative_id', $coopId)
            ->where('product_code', $domainEntity->productCode)
            ->exists();

        if ($exists) {
            throw new DomainException("Mã sản phẩm [{$domainEntity->productCode}] đã tồn tại trong Hợp tác xã", 'DUPLICATE_PRODUCT_CODE', null, 409);
        }

        if (in_array($dto->ocopStatus, ['CERTIFIED', 'OCOP_3_STAR', 'OCOP_4_STAR', 'OCOP_5_STAR'], true) && (empty($dto->decisionNumber) || empty($dto->decisionDate))) {
            throw new DomainException(
                'Sản phẩm mới tạo không thể tự đặt trạng thái Đã chứng nhận (CERTIFIED) khi chưa có Số Quyết định và Ngày công nhận.',
                'CERTIFIED_REQUIRES_DECISION',
                null,
                422
            );
        }

        $decisionDate = $dto->decisionDate;
        $expiryDate = $dto->expiryDate;
        if ($decisionDate && empty($expiryDate)) {
            $expiryDate = date('Y-m-d', strtotime($decisionDate.' + 3 years'));
        }

        $origin = $this->resolveAndValidateOrigin(
            coopId: $coopId,
            productionUnitId: $dto->productionUnitId,
            productionUnitIds: $dto->productionUnitIds,
            farmPlotId: $dto->farmPlotId,
            farmPlotIds: $dto->farmPlotIds,
            pucCode: $dto->pucCode,
            dossierId: $dto->dossierId
        );

        $product = ProductModel::create([
            'id' => $domainEntity->id,
            'cooperative_id' => $domainEntity->cooperativeId,
            'product_code' => $domainEntity->productCode,
            'product_name' => $domainEntity->productName,
            'category' => $domainEntity->category,
            'product_group_code' => ProductGroupCode::normalize($dto->productGroupCode),
            'specification' => $domainEntity->specification,
            'brand' => $domainEntity->brand,
            'puc_code' => $origin['puc_code'],
            'production_unit_id' => $origin['production_unit_id'],
            'production_unit_ids' => $origin['production_unit_ids'],
            'farm_plot_id' => $origin['farm_plot_id'],
            'farm_plot_ids' => $origin['farm_plot_ids'],
            'gtin_barcode' => $dto->gtinBarcode,
            'standard_applied' => $dto->standardApplied,
            'product_story' => $dto->productStory,
            'ocop_status' => $dto->ocopStatus ?: 'CANDIDATE',
            'decision_number' => $dto->decisionNumber,
            'decision_date' => $decisionDate,
            'expiry_date' => $expiryDate,
            'dossier_id' => $dto->dossierId,
            'quality_information' => $domainEntity->qualityInformation,
            'status' => $domainEntity->status,
        ]);

        $this->auditService->log(
            action: 'PRODUCT_CREATED',
            entityType: 'Product',
            entityId: $product->id,
            after: $product->toArray(),
            cooperativeId: $coopId
        );

        return $product->load(['cooperative', 'plot', 'productionUnit', 'dossier']);
    }

    public function updateProduct(string $id, UpdateProductDTO $dto): ProductModel
    {
        $product = $this->getProductById($id);
        $before = $product->toArray();

        $updates = [];
        if ($dto->productName !== null) {
            $updates['product_name'] = $dto->productName;
        }
        if ($dto->category !== null) {
            $updates['category'] = $dto->category;
        }
        if ($dto->hasProductGroupCode) {
            $updates['product_group_code'] = ProductGroupCode::normalize($dto->productGroupCode);
        }
        if ($dto->specification !== null) {
            $updates['specification'] = $dto->specification;
        }
        if ($dto->brand !== null) {
            $updates['brand'] = $dto->brand;
        }
        if ($dto->pucCode !== null) {
            $updates['puc_code'] = $dto->pucCode;
        }
        if ($dto->gtinBarcode !== null) {
            $updates['gtin_barcode'] = $dto->gtinBarcode;
        }
        if ($dto->standardApplied !== null) {
            $updates['standard_applied'] = $dto->standardApplied;
        }
        if ($dto->productStory !== null) {
            $updates['product_story'] = $dto->productStory;
        }
        if ($dto->ocopStatus !== null) {
            $updates['ocop_status'] = $dto->ocopStatus;
        }
        if ($dto->decisionNumber !== null) {
            $updates['decision_number'] = $dto->decisionNumber;
        }
        if ($dto->decisionDate !== null) {
            $updates['decision_date'] = $dto->decisionDate;
        }
        if ($dto->expiryDate !== null) {
            $updates['expiry_date'] = $dto->expiryDate;
        }
        if ($dto->dossierId !== null) {
            $updates['dossier_id'] = $dto->dossierId;
        }
        if ($dto->qualityInformation !== null) {
            $updates['quality_information'] = $dto->qualityInformation;
        }
        if ($dto->status !== null) {
            $updates['status'] = $dto->status;
        }

        $effectiveOcopStatus = $dto->ocopStatus ?? $product->ocop_status;
        $effectiveDecisionNumber = $dto->decisionNumber !== null ? $dto->decisionNumber : $product->decision_number;
        $effectiveDecisionDate = $dto->decisionDate !== null ? $dto->decisionDate : ($product->decision_date?->format('Y-m-d') ?? $product->decision_date);

        if (in_array($effectiveOcopStatus, ['CERTIFIED', 'OCOP_3_STAR', 'OCOP_4_STAR', 'OCOP_5_STAR'], true) && (empty($effectiveDecisionNumber) || empty($effectiveDecisionDate))) {
            throw new DomainException(
                'Không thể chuyển sản phẩm sang trạng thái Đã chứng nhận (CERTIFIED) khi chưa có Số Quyết định và Ngày công nhận.',
                'CERTIFIED_REQUIRES_DECISION',
                null,
                422
            );
        }

        $originTouched = $dto->hasFarmPlotIds || $dto->hasFarmPlotId || $dto->hasProductionUnitIds || $dto->hasProductionUnitId;
        if ($originTouched) {
            $nextPlotIds = $dto->hasFarmPlotIds
                ? ($dto->farmPlotIds ?? [])
                : ($dto->hasFarmPlotId
                    ? ($dto->farmPlotId ? [$dto->farmPlotId] : [])
                    : ($product->farm_plot_ids ?? ($product->farm_plot_id ? [$product->farm_plot_id] : [])));
            $nextUnitIds = $dto->hasProductionUnitIds
                ? ($dto->productionUnitIds ?? [])
                : ($dto->hasProductionUnitId
                    ? ($dto->productionUnitId ? [$dto->productionUnitId] : [])
                    : (is_array($product->production_unit_ids)
                        ? $product->production_unit_ids
                        : ($product->production_unit_id ? [$product->production_unit_id] : [])));
            $nextUnitId = $dto->hasProductionUnitId
                ? $dto->productionUnitId
                : ($dto->hasProductionUnitIds ? ($nextUnitIds[0] ?? null) : $product->production_unit_id);
            $nextPlotId = $dto->hasFarmPlotId ? $dto->farmPlotId : null;
            $nextPucCode = $dto->pucCode !== null ? $dto->pucCode : $product->puc_code;

            $origin = $this->resolveAndValidateOrigin(
                coopId: $product->cooperative_id,
                productionUnitId: $nextUnitId,
                productionUnitIds: $nextUnitIds,
                farmPlotId: $nextPlotId,
                farmPlotIds: $nextPlotIds,
                pucCode: $nextPucCode,
                dossierId: $dto->dossierId
            );

            $updates['production_unit_id'] = $origin['production_unit_id'];
            $updates['production_unit_ids'] = $origin['production_unit_ids'];
            $updates['farm_plot_ids'] = $origin['farm_plot_ids'];
            $updates['farm_plot_id'] = $origin['farm_plot_id'];
            if ($origin['puc_code'] !== null || $dto->pucCode !== null) {
                $updates['puc_code'] = $origin['puc_code'];
            }
        } else {
            $this->resolveAndValidateOrigin(
                coopId: $product->cooperative_id,
                productionUnitId: null,
                productionUnitIds: null,
                farmPlotId: null,
                farmPlotIds: null,
                pucCode: $dto->pucCode ?? $product->puc_code,
                dossierId: $dto->dossierId
            );
        }

        if (!empty($updates)) {
            $product->update($updates);

            $this->auditService->log(
                action: 'PRODUCT_UPDATED',
                entityType: 'Product',
                entityId: $product->id,
                before: $before,
                after: $product->toArray(),
                cooperativeId: $product->cooperative_id
            );
        }

        return $product->fresh(['cooperative', 'plot', 'productionUnit', 'dossier', 'lots']);
    }

    public function deleteProduct(string $id): void
    {
        $product = $this->getProductById($id);

        if ($product->lots()->exists()) {
            throw new DomainException(
                "Sản phẩm [{$product->product_name}] đang có lô hàng GS1 liên kết, vui lòng gỡ liên kết lô trước khi xóa.",
                'PRODUCT_HAS_LINKED_LOTS',
                null,
                409
            );
        }

        $hasDossiers = OcopApplicationModel::withoutTenantScope()
            ->where('product_id', $product->id)
            ->exists();
        if ($hasDossiers) {
            throw new DomainException(
                "Sản phẩm [{$product->product_name}] đang gắn với Hồ sơ OCOP, không thể xóa để bảo toàn dữ liệu đánh giá.",
                'PRODUCT_HAS_DOSSIERS',
                null,
                409
            );
        }

        $before = $product->toArray();
        $product->delete();

        $this->auditService->log(
            action: 'PRODUCT_DELETED',
            entityType: 'Product',
            entityId: $product->id,
            before: $before,
            cooperativeId: $product->cooperative_id
        );
    }

    public function attachLot(AttachProductLotDTO $dto): void
    {
        $product = $this->getProductById($dto->productId);
        // Validate cross-tenant via LotService first, then perform strict safety/origin/balance checks under row lock
        $this->lotService->getLotById($dto->lotId);

        DB::transaction(function () use ($dto, $product): void {
            /** @var LotModel|null $lot */
            $lot = LotModel::with(['harvest.cropSeason.productionUnit', 'harvest.plot'])
                ->lockForUpdate()
                ->find($dto->lotId);

            if (!$lot) {
                throw new DomainException('Lô sản phẩm không tồn tại trong hệ thống', 'LOT_NOT_FOUND', null, 404);
            }

            $harvest = $lot->harvest;
            $unit = $harvest?->cropSeason?->productionUnit;
            $lotCoopId = $unit?->cooperative_id;

            if ($lotCoopId && $lotCoopId !== $product->cooperative_id) {
                throw new DomainException(
                    'Không thể liên kết lô hàng thuộc Hợp tác xã khác vào sản phẩm của HTX hiện tại.',
                    'UNAUTHORIZED_TENANT_ACCESS',
                    null,
                    403
                );
            }

            // 1. Block duplicate attachment on the same product
            $exists = ProductLotModel::where('product_id', $product->id)
                ->where('lot_id', $lot->id)
                ->exists();

            if ($exists) {
                throw new DomainException("Lô hàng [{$lot->lot_code}] đã được liên kết với sản phẩm này", 'DUPLICATE_PRODUCT_LOT', null, 409);
            }

            // 2. Block invalid / unsafe lot lifecycle states
            $blockedLotStatuses = ['RECALLED', 'EXPIRED', 'REJECTED', 'TRANSFORMED', 'DISPOSED', 'CANCELLED'];
            $lotStatusUpper = strtoupper((string) ($lot->status ?? 'CREATED'));
            if (in_array($lotStatusUpper, $blockedLotStatuses, true) || $lot->recalled_at !== null) {
                throw new DomainException(
                    "Lô hàng [{$lot->lot_code}] đang ở trạng thái [{$lotStatusUpper}] hoặc đã thu hồi, không đủ điều kiện gắn vào sản phẩm OCOP.",
                    'INVALID_LOT_STATUS',
                    null,
                    422
                );
            }

            if ($lot->expiry_date && $lot->expiry_date->lt(now()->startOfDay())) {
                throw new DomainException(
                    "Lô hàng [{$lot->lot_code}] đã hết hạn sử dụng ({$lot->expiry_date->format('Y-m-d')}).",
                    'LOT_EXPIRED',
                    null,
                    422
                );
            }

            // 3. Block source harvest that failed KCS / PHI / Lab / Quota safety gates
            if ($harvest) {
                $quickLab = is_array($harvest->kcs_quick_lab) ? $harvest->kcs_quick_lab : [];
                $gateCheck = is_array($harvest->kcs_gate_check) ? $harvest->kcs_gate_check : [];

                if (
                    $harvest->grade === 'REJECT'
                    || $harvest->kcs_status === 'REJECTED'
                    || (($quickLab['test_result'] ?? null) === 'LAB_REJECTED')
                    || (array_key_exists('passed', $gateCheck) && $gateCheck['passed'] === false)
                    || ($harvest->quota_audit_status === 'REJECTED')
                ) {
                    throw new DomainException(
                        "Lô hàng [{$lot->lot_code}] có nguồn thu hoạch không đạt kiểm định an toàn KCS / PHI / Lab hoặc bị loại (REJECT), bị chặn liên kết vào sản phẩm OCOP.",
                        'LOT_FAILED_KCS_OR_PHI',
                        null,
                        422
                    );
                }

                // 4. Enforce origin consistency when Product specifies Plots, Production Units, or PUC codes
                $allowedPlotIds = array_values(array_unique(array_filter(array_merge(
                    is_array($product->farm_plot_ids) ? $product->farm_plot_ids : [],
                    $product->farm_plot_id ? [$product->farm_plot_id] : []
                ))));
                $allowedUnitIds = array_values(array_unique(array_filter(array_merge(
                    is_array($product->production_unit_ids) ? $product->production_unit_ids : [],
                    $product->production_unit_id ? [$product->production_unit_id] : []
                ))));

                if (!empty($allowedPlotIds) && !in_array($harvest->plot_id, $allowedPlotIds, true)) {
                    throw new DomainException(
                        "Lô hàng [{$lot->lot_code}] xuất phát từ thửa đất khác với danh sách thửa đất đã ghim trên sản phẩm OCOP.",
                        'LOT_ORIGIN_MISMATCH',
                        null,
                        422
                    );
                }

                if (empty($allowedPlotIds) && !empty($allowedUnitIds) && !in_array($unit?->id, $allowedUnitIds, true)) {
                    throw new DomainException(
                        "Lô hàng [{$lot->lot_code}] thuộc vùng trồng ngoài danh sách vùng trồng đã ghim trên sản phẩm OCOP.",
                        'LOT_ORIGIN_MISMATCH',
                        null,
                        422
                    );
                }

                $regInfo = is_array($unit?->registration_information) ? $unit->registration_information : [];
                $lotPucCandidates = array_values(array_unique(array_filter([
                    strtoupper(trim((string) ($unit?->unit_code ?? ''))),
                    strtoupper(trim((string) ($regInfo['puc_code'] ?? ''))),
                ])));
                $productPucs = array_values(array_unique(array_filter(array_map(
                    fn ($code) => strtoupper(trim($code)),
                    explode(',', (string) ($product->puc_code ?? ''))
                ))));

                if (!empty($productPucs) && !empty($lotPucCandidates) && empty(array_intersect($productPucs, $lotPucCandidates))) {
                    throw new DomainException(
                        'Lô hàng ['.$lot->lot_code.'] thuộc mã vùng trồng ['.implode(', ', $lotPucCandidates).'], không khớp với mã vùng trồng ['.implode(', ', $productPucs).'] của sản phẩm.',
                        'LOT_PUC_MISMATCH',
                        null,
                        422
                    );
                }
            }

            // 5. Enforce lot quantity mass-balance across attached products
            $lotTotalQty = (float) $lot->quantity;
            $alreadyAllocated = (float) ProductLotModel::where('lot_id', $lot->id)->sum('quantity');
            $remainingQty = round($lotTotalQty - $alreadyAllocated, 4);

            if ($remainingQty <= 0) {
                throw new DomainException(
                    "Lô hàng [{$lot->lot_code}] đã phân bổ hết sản lượng khả dụng ({$lotTotalQty} {$lot->unit}).",
                    'LOT_QUANTITY_EXHAUSTED',
                    null,
                    422
                );
            }

            $requestedQty = $dto->quantity !== null ? (float) $dto->quantity : $remainingQty;
            if ($requestedQty <= 0) {
                throw new DomainException('Sản lượng phân bổ phải lớn hơn 0.', 'INVALID_QUANTITY', null, 422);
            }

            if ($requestedQty - $remainingQty > 0.0001) {
                throw new DomainException(
                    "Sản lượng yêu cầu ({$requestedQty} {$lot->unit}) vượt quá sản lượng còn lại của lô [{$lot->lot_code}] ({$remainingQty} {$lot->unit}).",
                    'LOT_QUANTITY_EXCEEDED',
                    null,
                    422
                );
            }

            ProductLotModel::create([
                'product_id' => $product->id,
                'lot_id' => $lot->id,
                'quantity' => $requestedQty,
                'created_at' => now(),
            ]);

            $this->auditService->log(
                action: 'PRODUCT_LOT_ATTACHED',
                entityType: 'Product',
                entityId: $product->id,
                after: ['product_id' => $product->id, 'lot_id' => $lot->id, 'quantity' => $requestedQty],
                cooperativeId: $product->cooperative_id
            );
        });
    }

    private function resolveAndValidateOrigin(
        string $coopId,
        ?string $productionUnitId,
        ?array $productionUnitIds,
        ?string $farmPlotId,
        ?array $farmPlotIds,
        ?string $pucCode,
        ?string $dossierId
    ): array {
        $explicitUnitIds = $productionUnitIds !== null
            ? array_values(array_unique(array_filter(array_map('strval', $productionUnitIds))))
            : (!empty($productionUnitId) ? [(string) $productionUnitId] : []);
        if (!empty($productionUnitId) && !in_array((string) $productionUnitId, $explicitUnitIds, true)) {
            $explicitUnitIds[] = (string) $productionUnitId;
        }

        $resolvedUnits = collect();
        if (!empty($explicitUnitIds)) {
            $resolvedUnits = ProductionUnitModel::withoutGlobalScope('tenant')
                ->whereIn('id', $explicitUnitIds)
                ->where('cooperative_id', $coopId)
                ->get();
            if ($resolvedUnits->count() !== count($explicitUnitIds)) {
                throw new DomainException(
                    'Vùng trồng liên kết không tồn tại hoặc không thuộc Hợp tác xã hiện tại.',
                    'PRODUCTION_UNIT_TENANT_MISMATCH',
                    null,
                    422
                );
            }
        }

        $plotIds = $farmPlotIds !== null
            ? array_values(array_unique(array_filter(array_map('strval', $farmPlotIds))))
            : (!empty($farmPlotId) ? [(string) $farmPlotId] : []);

        $derivedPucs = [];
        $plotUnitIds = [];
        if (!empty($plotIds)) {
            $plots = FarmPlotModel::withoutGlobalScope('tenant')
                ->with('productionUnit')
                ->whereIn('id', $plotIds)
                ->get();

            if ($plots->count() !== count($plotIds)) {
                throw new DomainException(
                    'Có thửa đất vùng trồng không tồn tại hoặc không thuộc Hợp tác xã hiện tại.',
                    'FARM_PLOT_TENANT_MISMATCH',
                    null,
                    422
                );
            }

            foreach ($plots as $plot) {
                if (!$plot->productionUnit || $plot->productionUnit->cooperative_id !== $coopId) {
                    throw new DomainException(
                        'Thửa đất vùng trồng không tồn tại hoặc không thuộc Hợp tác xã hiện tại.',
                        'FARM_PLOT_TENANT_MISMATCH',
                        null,
                        422
                    );
                }
                $plotUnitIds[] = $plot->production_unit_id;
                $reg = is_array($plot->productionUnit->registration_information) ? $plot->productionUnit->registration_information : [];
                $code = trim((string) ($reg['puc_code'] ?? $plot->productionUnit->unit_code ?? ''));
                if ($code !== '') {
                    $derivedPucs[] = $code;
                }
            }
        } elseif ($resolvedUnits->isNotEmpty()) {
            foreach ($resolvedUnits as $u) {
                $reg = is_array($u->registration_information) ? $u->registration_information : [];
                $code = trim((string) ($reg['puc_code'] ?? $u->unit_code ?? ''));
                if ($code !== '') {
                    $derivedPucs[] = $code;
                }
            }
        }

        if (!empty($dossierId)) {
            $dossierValid = OcopApplicationModel::withoutTenantScope()
                ->where('id', $dossierId)
                ->where('cooperative_id', $coopId)
                ->exists();
            if (!$dossierValid) {
                throw new DomainException(
                    'Hồ sơ OCOP liên kết không tồn tại hoặc không thuộc Hợp tác xã hiện tại.',
                    'DOSSIER_TENANT_MISMATCH',
                    null,
                    422
                );
            }
        }

        $uniquePlotUnitIds = array_values(array_unique(array_filter($plotUnitIds)));
        $finalUnitIds = array_values(array_unique(array_filter(array_merge($explicitUnitIds, $uniquePlotUnitIds))));
        $finalUnitId = $productionUnitId ?: ($finalUnitIds[0] ?? null);
        $finalPucCode = trim((string) ($pucCode ?? '')) !== ''
            ? trim((string) $pucCode)
            : (!empty($derivedPucs) ? implode(', ', array_values(array_unique($derivedPucs))) : null);
        $primaryPlotId = (!empty($farmPlotId) && in_array($farmPlotId, $plotIds, true))
            ? $farmPlotId
            : ($plotIds[0] ?? null);

        return [
            'production_unit_id' => $finalUnitId,
            'production_unit_ids' => $finalUnitIds,
            'farm_plot_ids' => $plotIds,
            'farm_plot_id' => $primaryPlotId,
            'puc_code' => $finalPucCode,
        ];
    }

    public function detachLot(string $productId, string $lotId): void
    {
        $product = $this->getProductById($productId);

        $deleted = ProductLotModel::where('product_id', $product->id)
            ->where('lot_id', $lotId)
            ->delete();

        if (!$deleted) {
            throw new DomainException('Liên kết giữa sản phẩm và lô hàng không tồn tại', 'PRODUCT_LOT_NOT_FOUND', null, 404);
        }

        $this->auditService->log(
            action: 'PRODUCT_LOT_DETACHED',
            entityType: 'Product',
            entityId: $product->id,
            before: ['product_id' => $product->id, 'lot_id' => $lotId],
            cooperativeId: $product->cooperative_id
        );
    }

    public function listProductLots(string $productId): Collection
    {
        $product = $this->getProductById($productId);

        return $product->lots;
    }
}
