<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\Services\CriteriaRuleService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\StoreMandatoryConditionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateMandatoryConditionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\MandatoryConditionResource;

class MandatoryConditionController extends BaseController
{
    public function __construct(
        private readonly CriteriaRuleService $ruleService
    ) {}

    public function index(string $versionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem điều kiện bắt buộc', status: 403);
        }

        $conditions = $this->ruleService->listMandatoryConditions($versionId);

        return $this->success(
            data: MandatoryConditionResource::collection($conditions),
            message: 'Tải danh sách điều kiện bắt buộc thành công'
        );
    }

    public function store(string $versionId, StoreMandatoryConditionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình điều kiện bắt buộc', status: 403);
        }

        $condition = $this->ruleService->createMandatoryCondition($versionId, $request->validated());

        return $this->success(
            data: new MandatoryConditionResource($condition),
            message: 'Tạo điều kiện bắt buộc thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateMandatoryConditionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật điều kiện bắt buộc', status: 403);
        }

        $condition = $this->ruleService->updateMandatoryCondition($id, $request->validated());

        return $this->success(
            data: new MandatoryConditionResource($condition),
            message: 'Cập nhật điều kiện bắt buộc thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa điều kiện bắt buộc', status: 403);
        }

        $this->ruleService->deleteMandatoryCondition($id);

        return $this->success(data: null, message: 'Xóa điều kiện bắt buộc thành công');
    }
}
