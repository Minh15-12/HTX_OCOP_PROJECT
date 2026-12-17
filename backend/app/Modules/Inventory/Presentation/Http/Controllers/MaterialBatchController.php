<?php

namespace Modules\Inventory\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Application\Services\JournalPostingService;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;

class MaterialBatchController extends BaseController
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách lô vật tư FEFO', status: 403);
        }

        $query = MaterialBatchModel::with(['material', 'warehouse']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if ($materialId = $request->input('material_id')) {
            $query->where('material_id', $materialId);
        }

        if ($warehouseId = $request->input('warehouse_id')) {
            $query->where('warehouse_id', $warehouseId);
        }

        if ($status = $request->input('status')) {
            $upper = strtoupper((string) $status);
            if ($upper === 'EXPIRED') {
                $query->whereNotNull('expired_at')->where('expired_at', '<', now()->toDateString());
            } else {
                $query->where('status', $upper);
            }
        }

        if ($days = $request->input('expiring_within_days')) {
            $daysInt = max(1, (int) $days);
            $query->whereNotNull('expired_at')
                ->where('expired_at', '>=', now()->toDateString())
                ->where('expired_at', '<=', now()->addDays($daysInt)->toDateString())
                ->where('quantity', '>', 0);
        }

        if ($search = $request->input('search')) {
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $term = '%'.trim((string) $search).'%';
            $query->where(function ($q) use ($term, $likeOp) {
                $q->where('batch_number', $likeOp, $term)
                    ->orWhereHas('material', fn ($mq) => $mq->where('name', $likeOp, $term)->orWhere('sku', $likeOp, $term));
            });
        }

        $perPage = min(max((int) $request->input('per_page', 50), 1), 100);
        $paginator = $query->orderByRaw('expired_at ASC NULLS LAST')
            ->orderBy('created_at', 'desc')
            ->paginate($perPage);

        $items = collect($paginator->items())->map(function (MaterialBatchModel $batch) {
            $expiredAt = $batch->expired_at?->format('Y-m-d');
            $isExpired = $batch->expired_at ? Carbon::parse($batch->expired_at)->startOfDay()->isPast() : false;

            return [
                'id' => $batch->id,
                'cooperative_id' => $batch->cooperative_id,
                'warehouse_id' => $batch->warehouse_id,
                'warehouse_name' => $batch->warehouse?->name,
                'material_id' => $batch->material_id,
                'material_name' => $batch->material?->name,
                'material_sku' => $batch->material?->sku,
                'material_unit' => $batch->material?->unit,
                'batch_code' => $batch->batch_number,
                'batch_number' => $batch->batch_number,
                'quantity' => (float) $batch->quantity,
                'initial_quantity' => (float) $batch->initial_quantity,
                'unit_cost' => (float) $batch->unit_cost,
                'manufacture_date' => $batch->manufactured_at?->format('Y-m-d'),
                'expired_at' => $expiredAt,
                'is_expired' => $isExpired,
                'status' => $batch->status,
                'created_at' => $batch->created_at?->toIso8601String(),
            ];
        })->values();

        return ApiResponse::success(
            data: $items,
            message: 'Lấy danh sách lô vật tư FEFO thành công',
            meta: [
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ]
        );
    }

    public function dispose(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thanh lý / tiêu hủy lô vật tư', status: 403);
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $batch = DB::transaction(function () use ($id, $validated) {
            $query = MaterialBatchModel::where('id', $id);
            if ($this->tenantContext->hasTenant()) {
                $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
            }

            $locked = $query->lockForUpdate()->first();
            if (!$locked) {
                throw new DomainException('Không tìm thấy lô vật tư để tiêu hủy/thanh lý', 'BATCH_NOT_FOUND', null, 404);
            }

            if ($locked->status === 'DISPOSED') {
                return $locked;
            }

            $before = $locked->toArray();
            $disposedQty = (float) $locked->quantity;
            $disposedValue = round($disposedQty * (float) $locked->unit_cost, 2);

            $locked->update([
                'quantity' => 0,
                'disposed_quantity' => round((float) ($locked->disposed_quantity ?? 0) + $disposedQty, 4),
                'status' => 'DISPOSED',
            ]);

            $reasonText = $validated['reason'] ?? 'Thanh lý / tiêu hủy lô hết hạn';
            if ($disposedValue > 0) {
                $this->journalPostingService->postBatchDisposal(
                    batch: $locked,
                    disposedValue: $disposedValue,
                    reason: $reasonText
                );
            }

            $this->auditService->log(
                action: 'MATERIAL_BATCH_DISPOSED',
                entityType: 'MaterialBatch',
                entityId: $locked->id,
                before: $before,
                after: array_merge($locked->toArray(), ['reason' => $reasonText]),
                cooperativeId: $locked->cooperative_id
            );

            return $locked->fresh(['material', 'warehouse']);
        });

        return ApiResponse::success(
            data: [
                'id' => $batch->id,
                'batch_code' => $batch->batch_number,
                'quantity' => (float) $batch->quantity,
                'status' => $batch->status,
            ],
            message: 'Đã ghi nhận hủy/thanh lý lô vật tư thành công'
        );
    }
}
