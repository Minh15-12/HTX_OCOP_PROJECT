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

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $filters = $request->only([
            'entity_type',
            'entity_id',
            'actor_id',
            'user_id',
            'action',
            'module',
            'severity',
            'search',
            'request_id',
            'date_from',
            'date_to',
        ]);
        $filters['cooperative_id'] = $scopeResolution;

        $perPage = max(1, min(100, (int) $request->get('per_page', 20)));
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

    public function summary(Request $request): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem tổng hợp kiểm toán hệ thống', status: 403);
        }

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $filters = $request->only(['date_from', 'date_to']);
        $filters['cooperative_id'] = $scopeResolution;

        $summary = $this->auditQueryService->getAuditSummary($filters);

        return $this->success(
            data: $summary,
            message: 'Tải tổng hợp trạng thái kiểm toán hệ thống thành công'
        );
    }

    public function show(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem chi tiết nhật ký kiểm toán', status: 403);
        }

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $event = $this->auditQueryService->getAuditEvent($id, $scopeResolution);

        return $this->success(
            data: new AuditLogResource($event),
            message: 'Tải thông tin chi tiết nhật ký kiểm toán thành công'
        );
    }

    public function traceOcop(Request $request, string $applicationId): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền truy vết chuỗi lịch sử hồ sơ OCOP', status: 403);
        }

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $traceData = $this->auditQueryService->traceOcopApplication($applicationId, $scopeResolution);

        return $this->success(
            data: $traceData,
            message: 'Truy vết chuỗi lịch sử dữ liệu hồ sơ OCOP thành công'
        );
    }

    public function traceMember(Request $request, string $memberId): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền truy vết chuỗi lịch sử xã viên', status: 403);
        }

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $traceData = $this->auditQueryService->traceMember($memberId, $scopeResolution);

        return $this->success(
            data: $traceData,
            message: 'Truy vết chuỗi lịch sử dữ liệu xã viên thành công'
        );
    }

    public function traceEntity(Request $request): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền truy vết chuỗi lịch sử đối tượng', status: 403);
        }

        $validated = $request->validate([
            'entity_type' => ['required', 'string', 'max:100'],
            'entity_id' => ['required', 'string', 'max:255'],
        ]);

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $traceData = $this->auditQueryService->traceEntity(
            $validated['entity_type'],
            $validated['entity_id'],
            $scopeResolution
        );

        return $this->success(
            data: $traceData,
            message: 'Truy vết chuỗi lịch sử đối tượng thành công'
        );
    }

    public function verifyHashChain(Request $request): JsonResponse
    {
        if (!Gate::allows('AUDIT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kiểm tra tính toàn vẹn chuỗi kiểm toán', status: 403);
        }

        $scopeResolution = $this->resolveCooperativeScope($request);
        if ($scopeResolution instanceof JsonResponse) {
            return $scopeResolution;
        }

        $result = $this->auditQueryService->verifyHashChain($scopeResolution);

        return $this->success(
            data: $result,
            message: 'Kiểm tra tính toàn vẹn chuỗi khối kiểm toán SHA-256 thành công'
        );
    }

    /**
     * Enforce strict tenant scope from authenticated TenantContext / User rather than trusting client cooperative_id.
     */
    private function resolveCooperativeScope(Request $request): string|JsonResponse|null
    {
        $requestedCoopId = $request->query('cooperative_id');
        $user = auth()->user();

        if ($this->tenantContext->hasTenant()) {
            $scopedCoopId = $this->tenantContext->getCooperativeId();
            if (!empty($requestedCoopId) && $requestedCoopId !== $scopedCoopId) {
                return $this->error(
                    'UNAUTHORIZED_TENANT_ACCESS',
                    'Bạn không có quyền xem nhật ký kiểm toán của Hợp tác xã khác',
                    status: 403
                );
            }

            return $scopedCoopId;
        }

        if ($user && $user->cooperative_id && empty($requestedCoopId)) {
            return $user->cooperative_id;
        }

        return is_string($requestedCoopId) && $requestedCoopId !== '' ? $requestedCoopId : null;
    }
}
