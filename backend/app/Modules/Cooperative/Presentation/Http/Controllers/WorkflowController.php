<?php

namespace Modules\Cooperative\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Modules\Cooperative\Application\Services\WorkflowApprovalService;

class WorkflowController extends BaseController
{
    public function __construct(private readonly WorkflowApprovalService $workflowService) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('COOPERATIVE.READ') && !Gate::allows('FINANCE.READ') && !Gate::allows('AUDIT.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem luồng phê duyệt', status: 403);
        }

        $instances = $this->workflowService->listWorkflows(
            state: $request->query('state'),
            entityType: $request->query('entity_type')
        );

        return ApiResponse::success(
            data: $instances->map(fn ($i) => $this->serialize($i))->values(),
            message: 'Lấy danh sách quy trình phê duyệt thành công'
        );
    }

    public function show(string $entityType, string $entityId): JsonResponse
    {
        if (!Gate::allows('COOPERATIVE.READ') && !Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem trạng thái phê duyệt', status: 403);
        }

        if (!Str::isUuid($entityId)) {
            return ApiResponse::error('VALIDATION_ERROR', 'entityId phải là UUID hợp lệ', status: 422);
        }

        $instance = $this->workflowService->getInstance($entityType, $entityId);

        return ApiResponse::success(
            data: $this->serialize($instance),
            message: 'Lấy chi tiết quy trình phê duyệt thành công'
        );
    }

    public function advance(Request $request): JsonResponse
    {
        if (
            !Gate::allows('COOPERATIVE.READ')
            && !Gate::allows('FINANCE.READ')
            && !Gate::allows('COOPERATIVE.UPDATE')
            && !Gate::allows('FINANCE.UPDATE')
            && !Gate::allows('FINANCE.TRANSACTION.APPROVE')
        ) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thao tác quy trình phê duyệt', status: 403);
        }

        $validated = $request->validate([
            'entity_type' => ['required', 'string', 'max:100'],
            'entity_id' => ['required', 'uuid'],
            'title' => ['nullable', 'string', 'max:255'],
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $instance = $this->workflowService->advance(
            entityType: $validated['entity_type'],
            entityId: $validated['entity_id'],
            actor: $request->user(),
            reason: $validated['reason'] ?? null,
            title: $validated['title'] ?? null
        );

        return ApiResponse::success(
            data: $this->serialize($instance),
            message: "Chuyển trạng thái phê duyệt sang [{$instance->current_state}] thành công"
        );
    }

    public function reject(Request $request): JsonResponse
    {
        if (
            !Gate::allows('COOPERATIVE.READ')
            && !Gate::allows('FINANCE.READ')
            && !Gate::allows('COOPERATIVE.UPDATE')
            && !Gate::allows('FINANCE.UPDATE')
            && !Gate::allows('FINANCE.TRANSACTION.APPROVE')
        ) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền từ chối quy trình phê duyệt', status: 403);
        }

        $validated = $request->validate([
            'entity_type' => ['required', 'string', 'max:100'],
            'entity_id' => ['required', 'uuid'],
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        $instance = $this->workflowService->reject(
            entityType: $validated['entity_type'],
            entityId: $validated['entity_id'],
            actor: $request->user(),
            reason: $validated['reason']
        );

        return ApiResponse::success(
            data: $this->serialize($instance),
            message: 'Đã từ chối hồ sơ phê duyệt'
        );
    }

    private function serialize($instance): array
    {
        return [
            'id' => $instance->id,
            'cooperative_id' => $instance->cooperative_id,
            'entity_type' => $instance->entity_type,
            'entity_id' => $instance->entity_id,
            'title' => $instance->title,
            'current_state' => $instance->current_state,
            'submitted_by' => $instance->submitted_by,
            'started_at' => $instance->started_at?->toIso8601String(),
            'completed_at' => $instance->completed_at?->toIso8601String(),
            'transitions' => $instance->transitions->map(fn ($t) => [
                'id' => $t->id,
                'from_state' => $t->from_state,
                'to_state' => $t->to_state,
                'actor_id' => $t->actor_id,
                'actor_name' => $t->actor?->full_name ?? $t->actor?->username,
                'reason' => $t->reason,
                'created_at' => $t->created_at?->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
