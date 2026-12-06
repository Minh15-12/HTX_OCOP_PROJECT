<?php

namespace Modules\Audit\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Audit\Presentation\Http\Resources\AuditLogResource;
use Modules\Cooperative\Application\Services\TenantContext;

class AuditLogController extends BaseController
{
    public function __construct(
        private readonly AuditQueryService $auditQueryService,
        private readonly TenantContext $tenantContext
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem nhật ký kiểm toán hệ thống', status: 403);
        }

        $filters = $request->only([
            'entity_type',
            'entity_id',
            'actor_id',
            'user_id',
            'cooperative_id',
            'action',
            'date_from',
            'date_to',
        ]);

        // Tenant scope filtering locked to TenantContext when active
        $user = auth()->user();
        if ($this->tenantContext->hasTenant()) {
            $scopedCoopId = $this->tenantContext->getCooperativeId();
            if (!empty($filters['cooperative_id']) && $filters['cooperative_id'] !== $scopedCoopId) {
                return $this->error('UNAUTHORIZED_TENANT_ACCESS', 'Bạn không có quyền xem nhật ký kiểm toán của Hợp tác xã khác', status: 403);
            }
            $filters['cooperative_id'] = $scopedCoopId;
        } elseif ($user && $user->cooperative_id && empty($filters['cooperative_id'])) {
            $filters['cooperative_id'] = $user->cooperative_id;
        }

        $perPage = (int) $request->get('per_page', 15);
        $paginator = $this->auditQueryService->listAuditEvents($filters, $perPage);

        return $this->success(
            data: AuditLogResource::collection($paginator->items()),
            message: 'Tải nhật ký kiểm toán hệ thống thành công',
            meta: [
                'pagination' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'last_page' => $paginator->lastPage(),
                ],
            ]
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem chi tiết nhật ký kiểm toán', status: 403);
        }

        $event = $this->auditQueryService->getAuditEvent($id);

        return $this->success(
            data: new AuditLogResource($event),
            message: 'Tải thông tin chi tiết nhật ký kiểm toán thành công'
        );
    }

    public function traceOcop(string $applicationId): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền truy vết chuỗi lịch sử hồ sơ OCOP', status: 403);
        }

        $traceData = $this->auditQueryService->traceOcopApplication($applicationId);

        return $this->success(
            data: $traceData,
            message: 'Truy vết chuỗi lịch sử dữ liệu hồ sơ OCOP thành công'
        );
    }

    public function traceMember(string $memberId): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền truy vết chuỗi lịch sử xã viên', status: 403);
        }

        $traceData = $this->auditQueryService->traceMember($memberId);

        return $this->success(
            data: $traceData,
            message: 'Truy vết chuỗi lịch sử dữ liệu xã viên thành công'
        );
    }

    public function verifyHashChain(Request $request): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kiểm tra tính toàn vẹn chuỗi kiểm toán', status: 403);
        }

        $coopId = $request->query('cooperative_id');
        $user = auth()->user();
        if ($this->tenantContext->hasTenant()) {
            $scopedCoopId = $this->tenantContext->getCooperativeId();
            if (!empty($coopId) && $coopId !== $scopedCoopId) {
                return $this->error('UNAUTHORIZED_TENANT_ACCESS', 'Bạn không có quyền kiểm tra chuỗi kiểm toán của Hợp tác xã khác', status: 403);
            }
            $coopId = $scopedCoopId;
        } elseif ($user && $user->cooperative_id && empty($coopId)) {
            $coopId = $user->cooperative_id;
        }

        $result = $this->auditQueryService->verifyHashChain($coopId);

        return $this->success(
            data: $result,
            message: 'Kiểm tra tính toàn vẹn chuỗi khối kiểm toán SHA-256 thành công'
        );
    }
}
