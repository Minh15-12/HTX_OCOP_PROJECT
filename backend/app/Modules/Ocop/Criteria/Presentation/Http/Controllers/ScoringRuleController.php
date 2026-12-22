<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\Services\CriteriaRuleService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\StoreScoringRuleRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateScoringRuleRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\ScoringRuleResource;

class ScoringRuleController extends BaseController
{
    public function __construct(
        private readonly CriteriaRuleService $ruleService
    ) {}

    public function index(string $versionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem quy tắc chấm điểm', status: 403);
        }

        $rules = $this->ruleService->listScoringRules($versionId);

        return $this->success(
            data: ScoringRuleResource::collection($rules),
            message: 'Tải danh sách quy tắc chấm điểm thành công'
        );
    }

    public function store(string $versionId, StoreScoringRuleRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình quy tắc chấm điểm', status: 403);
        }

        $rule = $this->ruleService->createScoringRule($versionId, $request->validated());

        return $this->success(
            data: new ScoringRuleResource($rule),
            message: 'Tạo quy tắc chấm điểm thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateScoringRuleRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật quy tắc chấm điểm', status: 403);
        }

        $rule = $this->ruleService->updateScoringRule($id, $request->validated());

        return $this->success(
            data: new ScoringRuleResource($rule),
            message: 'Cập nhật quy tắc chấm điểm thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa quy tắc chấm điểm', status: 403);
        }

        $this->ruleService->deleteScoringRule($id);

        return $this->success(data: null, message: 'Xóa quy tắc chấm điểm thành công');
    }
}
