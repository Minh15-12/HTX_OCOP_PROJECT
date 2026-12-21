<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MemberToolTrackingModel;

class ToolTrackingService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listToolTrackings(array $filters = [], int $perPage = 15): LengthAwarePaginator
    {
        $query = MemberToolTrackingModel::with(['member', 'plot', 'material', 'creator']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['member_id'])) {
            $query->where('member_id', $filters['member_id']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['calibration_status'])) {
            $query->where('calibration_status', $filters['calibration_status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('serial_number', $likeOp, $search)
                    ->orWhere('brand', $likeOp, $search)
                    ->orWhere('device_type', $likeOp, $search)
                    ->orWhereHas('material', function ($mq) use ($search, $likeOp) {
                        $mq->where('name', $likeOp, $search)->orWhere('sku', $likeOp, $search);
                    })
                    ->orWhereHas('member', function ($mq) use ($search, $likeOp) {
                        $mq->where('member_code', $likeOp, $search)
                            ->orWhereRaw("identity_information->>'full_name' {$likeOp} ?", [$search]);
                    });
            });
        }

        return $query->orderBy('assigned_date', 'desc')->paginate(min(max($perPage, 1), 100));
    }

    public function assignTool(array $data): MemberToolTrackingModel
    {
        $coopId = $this->tenantContext->getCooperativeId();
        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi cấp phát công cụ', 'TENANT_REQUIRED', null, 400);
        }

        $member = MemberModel::withoutTenantScope()->find($data['member_id']);
        if (!$member) {
            throw new DomainException('Xã viên không tồn tại trong hệ thống', 'MEMBER_NOT_FOUND', null, 404);
        }
        if ($member->cooperative_id !== $coopId) {
            throw new DomainException('Xã viên không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        if (!empty($data['farm_plot_id'])) {
            $this->assertPlotBelongsToCooperative($data['farm_plot_id'], $coopId);
        }

        $material = MaterialModel::where('cooperative_id', $coopId)->findOrFail($data['material_id']);
        if (!$material->is_durable_tool) {
            $material->update(['is_durable_tool' => true]);
        }

        $nextCalib = $data['next_calibration_date'] ?? null;
        $calibStatus = $data['calibration_status'] ?? null;
        if (!$calibStatus && $nextCalib) {
            $today = now()->toDateString();
            $dueSoon = now()->addDays(15)->toDateString();
            if ($nextCalib < $today) {
                $calibStatus = 'OVERDUE';
            } elseif ($nextCalib <= $dueSoon) {
                $calibStatus = 'DUE_SOON';
            } else {
                $calibStatus = 'CALIBRATED';
            }
        }

        $tracking = MemberToolTrackingModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'member_id' => $data['member_id'],
            'farm_plot_id' => $data['farm_plot_id'] ?? null,
            'material_id' => $data['material_id'],
            'serial_number' => $data['serial_number'] ?? ('TOOL-'.strtoupper(Str::random(6))),
            'device_type' => $data['device_type'] ?? null,
            'brand' => $data['brand'] ?? null,
            'last_calibration_date' => $data['last_calibration_date'] ?? null,
            'next_calibration_date' => $nextCalib,
            'calibration_status' => $calibStatus,
            'calibration_certificate_url' => $data['calibration_certificate_url'] ?? null,
            'quantity' => (int) ($data['quantity'] ?? 1),
            'status' => 'IN_USE',
            'assigned_date' => $data['assigned_date'] ?? now()->toDateString(),
            'note' => $data['note'] ?? 'Cấp phát công cụ định danh phục vụ chăm sóc nhà màng',
            'created_by' => auth()->check() ? auth()->id() : null,
        ]);

        $this->auditService->log(
            action: 'TOOL_ASSIGNED_TK005',
            entityType: 'MemberToolTracking',
            entityId: $tracking->id,
            after: $tracking->toArray(),
            cooperativeId: $coopId
        );

        return $tracking->load(['member', 'plot', 'material', 'creator']);
    }

    public function returnOrReplaceTool(string $id, string $action, ?string $note = null, array $extraData = []): MemberToolTrackingModel
    {
        $coopId = $this->tenantContext->getCooperativeId();
        $tracking = MemberToolTrackingModel::where('cooperative_id', $coopId)->findOrFail($id);

        if ($action === 'REPLACE_1_1') {
            // Mark old tool as DAMAGED_RETURNED
            $tracking->update([
                'status' => 'DAMAGED_RETURNED',
                'returned_date' => now()->toDateString(),
                'note' => ($tracking->note ? $tracking->note.' | ' : '')."Đổi trả 1:1 xác hỏng: {$note}",
            ]);

            // Issue replacement tool
            $newTracking = MemberToolTrackingModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'member_id' => $tracking->member_id,
                'farm_plot_id' => $tracking->farm_plot_id,
                'material_id' => $tracking->material_id,
                'serial_number' => 'TOOL-REPLACE-'.strtoupper(Str::random(4)),
                'device_type' => $tracking->device_type,
                'brand' => $tracking->brand,
                'last_calibration_date' => now()->toDateString(),
                'next_calibration_date' => $tracking->next_calibration_date ? now()->addMonths(6)->toDateString() : null,
                'calibration_status' => $tracking->next_calibration_date ? 'CALIBRATED' : null,
                'quantity' => $tracking->quantity,
                'status' => 'IN_USE',
                'assigned_date' => now()->toDateString(),
                'note' => "Đổi mới 1:1 thay thế cho công cụ hỏng [{$tracking->serial_number}]",
                'created_by' => auth()->check() ? auth()->id() : null,
            ]);

            $this->auditService->log(
                action: 'TOOL_REPLACED_1_1_TK005',
                entityType: 'MemberToolTracking',
                entityId: $newTracking->id,
                after: $newTracking->toArray(),
                cooperativeId: $coopId
            );

            return $newTracking->load(['member', 'plot', 'material', 'creator']);
        }

        if ($action === 'CALIBRATE' || $action === 'UPDATE_CALIBRATION') {
            $nextDate = $extraData['next_calibration_date'] ?? now()->addMonths(6)->toDateString();
            $tracking->update([
                'last_calibration_date' => $extraData['last_calibration_date'] ?? now()->toDateString(),
                'next_calibration_date' => $nextDate,
                'calibration_status' => 'CALIBRATED',
                'calibration_certificate_url' => $extraData['calibration_certificate_url'] ?? $tracking->calibration_certificate_url,
                'note' => ($tracking->note ? $tracking->note.' | ' : '').($note ?: 'Đã hiệu chuẩn/kiểm định KCS đạt chuẩn OCOP'),
            ]);

            $this->auditService->log(
                action: 'TOOL_CALIBRATED_KCS_OCOP',
                entityType: 'MemberToolTracking',
                entityId: $tracking->id,
                after: $tracking->toArray(),
                cooperativeId: $coopId
            );

            return $tracking->fresh(['member', 'plot', 'material', 'creator']);
        }

        $tracking->update([
            'status' => $action, // MAINTENANCE, DAMAGED_RETURNED, LOST, IN_USE
            'returned_date' => in_array($action, ['DAMAGED_RETURNED', 'LOST'], true) ? now()->toDateString() : null,
            'note' => $note ?: $tracking->note,
        ]);

        $this->auditService->log(
            action: 'TOOL_STATUS_UPDATED_TK005',
            entityType: 'MemberToolTracking',
            entityId: $tracking->id,
            after: $tracking->toArray(),
            cooperativeId: $coopId
        );

        return $tracking->fresh(['member', 'plot', 'material', 'creator']);
    }

    public function getToolByIdOrSerial(string $idOrSerial): MemberToolTrackingModel
    {
        $query = MemberToolTrackingModel::with(['member', 'plot', 'material', 'creator']);
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $tool = $query->where(function ($q) use ($idOrSerial) {
            if (Str::isUuid($idOrSerial)) {
                $q->where('id', $idOrSerial)->orWhere('serial_number', $idOrSerial);
            } else {
                $q->where('serial_number', $idOrSerial);
            }
        })->first();

        if (!$tool) {
            throw new DomainException(
                'Không tìm thấy nông cụ định danh (TK 005) trong HTX',
                'TOOL_TRACKING_NOT_FOUND',
                null,
                404
            );
        }

        return $tool;
    }

    public function updateTool(string $id, array $data): MemberToolTrackingModel
    {
        $coopId = $this->tenantContext->getCooperativeId();
        $tracking = MemberToolTrackingModel::where('cooperative_id', $coopId)->findOrFail($id);
        $before = $tracking->toArray();

        $allowed = array_intersect_key($data, array_flip([
            'farm_plot_id',
            'serial_number',
            'device_type',
            'brand',
            'quantity',
            'assigned_date',
            'note',
        ]));

        if (!empty($allowed['farm_plot_id'])) {
            $this->assertPlotBelongsToCooperative($allowed['farm_plot_id'], $coopId);
        }

        if (!empty($allowed)) {
            $tracking->update($allowed);
            $this->auditService->log(
                action: 'TOOL_METADATA_UPDATED_TK005',
                entityType: 'MemberToolTracking',
                entityId: $tracking->id,
                before: $before,
                after: $tracking->toArray(),
                cooperativeId: $coopId
            );
        }

        return $tracking->fresh(['member', 'plot', 'material', 'creator']);
    }

    private function assertPlotBelongsToCooperative(string $farmPlotId, string $coopId): void
    {
        $plot = FarmPlotModel::with(['productionUnit' => fn ($q) => $q->withoutTenantScope()])
            ->find($farmPlotId);

        if (!$plot) {
            throw new DomainException('Thửa đất canh tác không tồn tại trong hệ thống', 'PLOT_NOT_FOUND', null, 404);
        }

        if ($plot->productionUnit?->cooperative_id !== $coopId) {
            throw new DomainException('Thửa đất không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }
    }
}
