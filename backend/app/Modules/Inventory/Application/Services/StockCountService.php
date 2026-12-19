<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Application\Services\JournalPostingService;
use Modules\Inventory\Application\DTOs\CreateStockCountDTO;
use Modules\Inventory\Domain\Entities\StockCount;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;

class StockCountService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly MaterialService $materialService,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService,
        private readonly StockPendingNotifier $stockPendingNotifier
    ) {}

    public function listCounts(array $filters = [], int $perPage = 15, string $sort = '-count_date'): LengthAwarePaginator
    {
        $query = StockCountModel::with(['cooperative', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('count_number', $likeOp, $search);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['count_date', 'created_at', 'count_number', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('count_date', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getCountById(string $id): StockCountModel
    {
        $query = StockCountModel::with(['cooperative', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $count = $query->where('id', $id)->first();

        if (!$count) {
            throw new DomainException('Phiếu kiểm kê kho không tồn tại trong hệ thống', 'STOCK_COUNT_NOT_FOUND', null, 404);
        }

        return $count;
    }

    public function createCount(CreateStockCountDTO $dto): StockCountModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo phiếu kiểm kê', 'TENANT_REQUIRED', null, 400);
        }

        if (empty($dto->lines)) {
            throw new DomainException('Phiếu kiểm kê kho phải chứa ít nhất 1 dòng vật tư', 'EMPTY_COUNT_LINES', null, 400);
        }

        $countNumber = $dto->customCountNumber ?: strtoupper('PKK-'.now()->format('Ymd').'-'.Str::random(4));

        $exists = StockCountModel::where('count_number', $countNumber)->exists();
        if ($exists) {
            throw new DomainException("Mã phiếu kiểm kê kho [{$countNumber}] đã tồn tại", 'DUPLICATE_COUNT_NUMBER', null, 409);
        }

        return DB::transaction(function () use ($dto, $coopId, $countNumber) {
            $linesToInsert = [];

            foreach ($dto->lines as $lineDto) {
                if ($lineDto->actualQuantity < 0) {
                    throw new DomainException('Số lượng kiểm kê thực tế không được âm', 'INVALID_COUNT_QUANTITY', null, 400);
                }

                $material = MaterialModel::where('cooperative_id', $coopId)
                    ->where('id', $lineDto->materialId)
                    ->first();

                if (!$material) {
                    throw new DomainException("Vật tư [{$lineDto->materialId}] không tồn tại trong HTX", 'MATERIAL_NOT_FOUND', null, 404);
                }

                $expectedQuantity = $this->materialService->calculateAvailableStock($material->id);
                $difference = $lineDto->actualQuantity - $expectedQuantity;

                $linesToInsert[] = [
                    'id' => (string) Str::uuid(),
                    'material_id' => $material->id,
                    'expected_quantity' => $expectedQuantity,
                    'actual_quantity' => $lineDto->actualQuantity,
                    'difference' => $difference,
                    'reason' => $lineDto->reason,
                ];
            }

            $count = StockCountModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'count_number' => $countNumber,
                'count_date' => $dto->countDate,
                'scope' => $dto->scope,
                'status' => 'DRAFT',
                'reason' => $dto->reason,
                'created_by' => auth()->check() ? auth()->id() : null,
            ]);

            foreach ($linesToInsert as $line) {
                $line['stock_count_id'] = $count->id;
                StockCountLineModel::create($line);
            }

            $this->auditService->log(
                action: 'STOCK_COUNT_CREATED',
                entityType: 'StockCount',
                entityId: $count->id,
                after: $count->toArray(),
                cooperativeId: $coopId
            );

            return $count->load(['lines.material', 'creator']);
        });
    }

    public function completeCount(string $id): StockCountModel
    {
        $count = $this->getCountById($id);

        $domainEntity = new StockCount(
            id: $count->id,
            cooperativeId: $count->cooperative_id,
            countNumber: $count->count_number,
            countDate: $count->count_date->format('Y-m-d'),
            status: $count->status
        );

        $domainEntity->complete();
        $count->update(['status' => $domainEntity->status]);

        $this->auditService->log(
            action: 'STOCK_COUNT_COMPLETED',
            entityType: 'StockCount',
            entityId: $count->id,
            after: $count->toArray(),
            cooperativeId: $count->cooperative_id
        );

        $actorId = auth()->check() ? auth()->id() : null;
        $this->stockPendingNotifier->notifyCountCompleted($count, $actorId);

        return $count->fresh(['lines.material', 'creator']);
    }

    public function approveCount(string $id): StockCountModel
    {
        $count = $this->getCountById($id);

        if ($count->status === 'APPROVED') {
            return $count;
        }

        $approverId = auth()->check() ? auth()->id() : null;

        return DB::transaction(function () use ($count, $approverId) {
            $lockedCount = StockCountModel::with('lines')
                ->where('id', $count->id)
                ->where('cooperative_id', $count->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedCount) {
                throw new DomainException('Không tìm thấy phiếu kiểm kê kho', 'STOCK_COUNT_NOT_FOUND', null, 404);
            }

            if ($lockedCount->status === 'APPROVED') {
                return $lockedCount->fresh(['lines.material', 'creator', 'approver']);
            }

            if ($approverId && $lockedCount->created_by && $approverId === $lockedCount->created_by) {
                throw new DomainException(
                    'Vi phạm nguyên tắc Bất kiêm nhiệm (SoD): Người lập phiếu kiểm kê không được tự phê duyệt chốt sổ kiểm kê!',
                    'SEPARATION_OF_DUTIES_VIOLATION',
                    null,
                    403
                );
            }

            $domainEntity = new StockCount(
                id: $lockedCount->id,
                cooperativeId: $lockedCount->cooperative_id,
                countNumber: $lockedCount->count_number,
                countDate: $lockedCount->count_date->format('Y-m-d'),
                status: $lockedCount->status
            );

            $domainEntity->approve($approverId ?: 'SYSTEM');

            $this->accountingPeriodService->assertPostingDateOpen(
                $lockedCount->cooperative_id,
                $lockedCount->count_date?->format('Y-m-d') ?? now()->toDateString()
            );

            $surplusValue = 0.0;
            $shortageValue = 0.0;

            foreach ($lockedCount->lines as $line) {
                $delta = (float) $line->actual_quantity - (float) $line->expected_quantity;
                if (abs($delta) < 0.0001) {
                    continue;
                }

                $fallbackUnitCost = (float) (MaterialBatchModel::where('cooperative_id', $lockedCount->cooperative_id)
                    ->where('material_id', $line->material_id)
                    ->where('unit_cost', '>', 0)
                    ->orderByDesc('created_at')
                    ->value('unit_cost')
                    ?? StockReceiptLineModel::where('material_id', $line->material_id)
                        ->where('unit_price', '>', 0)
                        ->whereHas('stockReceipt', fn ($q) => $q->where('status', 'APPROVED'))
                        ->orderByDesc('created_at')
                        ->value('unit_price')
                    ?? 0.0);

                if ($delta > 0) {
                    $latestBatch = MaterialBatchModel::where('cooperative_id', $lockedCount->cooperative_id)
                        ->where('material_id', $line->material_id)
                        ->where('status', 'ACTIVE')
                        ->orderBy('created_at', 'desc')
                        ->lockForUpdate()
                        ->first();

                    if ($latestBatch) {
                        $latestBatch->increment('quantity', $delta);
                        $unitCost = (float) ($latestBatch->unit_cost > 0 ? $latestBatch->unit_cost : $fallbackUnitCost);
                    } else {
                        MaterialBatchModel::create([
                            'id' => (string) Str::uuid(),
                            'cooperative_id' => $lockedCount->cooperative_id,
                            'material_id' => $line->material_id,
                            'batch_number' => 'KK-'.$lockedCount->count_number.'-'.strtoupper(Str::random(3)),
                            'quantity' => $delta,
                            'initial_quantity' => $delta,
                            'unit_cost' => $fallbackUnitCost,
                            'status' => 'ACTIVE',
                        ]);
                        $unitCost = $fallbackUnitCost;
                    }
                    $surplusValue += $delta * $unitCost;
                } else {
                    $toDeduct = abs($delta);
                    $batches = MaterialBatchModel::where('cooperative_id', $lockedCount->cooperative_id)
                        ->where('material_id', $line->material_id)
                        ->where('status', '!=', 'DISPOSED')
                        ->where('quantity', '>', 0)
                        ->orderByRaw('expired_at ASC NULLS LAST')
                        ->orderBy('created_at', 'asc')
                        ->lockForUpdate()
                        ->get();

                    foreach ($batches as $batch) {
                        if ($toDeduct <= 0) {
                            break;
                        }
                        $step = min((float) $batch->quantity, $toDeduct);
                        $batch->decrement('quantity', $step);
                        $toDeduct -= $step;
                        $unitCost = (float) ($batch->unit_cost > 0 ? $batch->unit_cost : $fallbackUnitCost);
                        $shortageValue += $step * $unitCost;
                    }
                    if ($toDeduct > 0) {
                        $shortageValue += $toDeduct * $fallbackUnitCost;
                    }
                }
            }

            $lockedCount->update([
                'status' => $domainEntity->status,
                'approved_by' => $approverId,
            ]);

            $this->journalPostingService->postStockCountAdjustment(
                $lockedCount,
                round($shortageValue, 2),
                round($surplusValue, 2)
            );

            $this->auditService->log(
                action: 'STOCK_COUNT_APPROVED',
                entityType: 'StockCount',
                entityId: $lockedCount->id,
                after: $lockedCount->toArray(),
                cooperativeId: $lockedCount->cooperative_id
            );

            return $lockedCount->fresh(['lines.material', 'creator', 'approver']);
        });
    }

    public function updateDraftCount(string $id, CreateStockCountDTO $dto): StockCountModel
    {
        $count = $this->getCountById($id);
        if ($count->status !== 'DRAFT') {
            throw new DomainException('Chỉ được chỉnh sửa phiếu kiểm kê ở trạng thái DRAFT', 'INVALID_COUNT_STATE', null, 422);
        }
        if (empty($dto->lines)) {
            throw new DomainException('Phiếu kiểm kê kho phải chứa ít nhất 1 dòng vật tư', 'EMPTY_COUNT_LINES', null, 400);
        }

        return DB::transaction(function () use ($count, $dto) {
            $before = $count->toArray();
            $count->lines()->delete();

            foreach ($dto->lines as $lineDto) {
                if ($lineDto->actualQuantity < 0) {
                    throw new DomainException('Số lượng kiểm kê thực tế không được âm', 'INVALID_COUNT_QUANTITY', null, 400);
                }
                $material = MaterialModel::where('cooperative_id', $count->cooperative_id)
                    ->where('id', $lineDto->materialId)
                    ->first();
                if (!$material) {
                    throw new DomainException("Vật tư [{$lineDto->materialId}] không tồn tại trong HTX", 'MATERIAL_NOT_FOUND', null, 404);
                }
                $expectedQuantity = $this->materialService->calculateAvailableStock($material->id);
                StockCountLineModel::create([
                    'id' => (string) Str::uuid(),
                    'stock_count_id' => $count->id,
                    'material_id' => $material->id,
                    'expected_quantity' => $expectedQuantity,
                    'actual_quantity' => $lineDto->actualQuantity,
                    'difference' => $lineDto->actualQuantity - $expectedQuantity,
                    'reason' => $lineDto->reason,
                ]);
            }

            $count->update([
                'count_date' => $dto->countDate,
                'reason' => $dto->reason,
                'scope' => $dto->scope ?? $count->scope,
            ]);

            $this->auditService->log(
                action: 'STOCK_COUNT_UPDATED',
                entityType: 'StockCount',
                entityId: $count->id,
                before: $before,
                after: $count->toArray(),
                cooperativeId: $count->cooperative_id
            );

            return $count->fresh(['lines.material', 'creator', 'approver']);
        });
    }

    public function deleteDraftCount(string $id): void
    {
        $count = $this->getCountById($id);
        if ($count->status !== 'DRAFT') {
            throw new DomainException('Chỉ có thể xóa phiếu kiểm kê nháp (DRAFT)', 'INVALID_COUNT_STATE', null, 422);
        }

        DB::transaction(function () use ($count) {
            $before = $count->toArray();
            $count->lines()->delete();
            $count->delete();

            $this->auditService->log(
                action: 'STOCK_COUNT_DELETED',
                entityType: 'StockCount',
                entityId: $count->id,
                before: $before,
                cooperativeId: $count->cooperative_id
            );
        });
    }

    public function cancelCount(string $id): StockCountModel
    {
        $count = $this->getCountById($id);

        return DB::transaction(function () use ($count) {
            $lockedCount = StockCountModel::where('id', $count->id)
                ->where('cooperative_id', $count->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedCount) {
                throw new DomainException('Phiếu kiểm kê kho không tồn tại', 'STOCK_COUNT_NOT_FOUND', null, 404);
            }

            $domainEntity = new StockCount(
                id: $lockedCount->id,
                cooperativeId: $lockedCount->cooperative_id,
                countNumber: $lockedCount->count_number,
                countDate: $lockedCount->count_date->format('Y-m-d'),
                status: $lockedCount->status
            );
            $domainEntity->cancel();
            $lockedCount->update(['status' => $domainEntity->status]);

            $this->auditService->log(
                action: 'STOCK_COUNT_CANCELLED',
                entityType: 'StockCount',
                entityId: $lockedCount->id,
                after: $lockedCount->toArray(),
                cooperativeId: $lockedCount->cooperative_id
            );

            return $lockedCount->fresh(['lines.material', 'creator', 'approver']);
        });
    }
}
