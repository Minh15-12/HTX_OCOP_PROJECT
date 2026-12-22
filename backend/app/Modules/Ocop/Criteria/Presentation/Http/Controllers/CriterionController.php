<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\DTOs\CreateCriterionDTO;
use Modules\Ocop\Criteria\Application\DTOs\UpdateCriterionDTO;
use Modules\Ocop\Criteria\Application\Services\CriteriaTreeService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\CreateCriterionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateCriterionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriterionResource;

class CriterionController extends BaseController
{
    public function __construct(
        private readonly CriteriaTreeService $treeService
    ) {}

    public function indexByGroup(string $groupId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem tiêu chí OCOP', status: 403);
        }

        $criteria = $this->treeService->listCriteriaByGroup($groupId);

        return $this->success(
            data: CriterionResource::collection($criteria),
            message: 'Tải danh sách tiêu chí thành công'
        );
    }

    public function storeInGroup(string $groupId, CreateCriterionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình tiêu chí OCOP', status: 403);
        }

        $payload = array_merge($request->validated(), ['criteria_group_id' => $groupId]);
        $dto = CreateCriterionDTO::fromArray($payload);
        $criterion = $this->treeService->createCriterion($dto);

        return $this->success(
            data: new CriterionResource($criterion),
            message: 'Tạo tiêu chí thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateCriterionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật tiêu chí OCOP', status: 403);
        }

        $dto = UpdateCriterionDTO::fromArray($request->validated());
        $criterion = $this->treeService->updateCriterion($id, $dto);

        return $this->success(
            data: new CriterionResource($criterion),
            message: 'Cập nhật tiêu chí thành công'
        );
    }

    public function updateInGroup(string $groupId, string $criterionId, UpdateCriterionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật tiêu chí OCOP', status: 403);
        }

        $dto = UpdateCriterionDTO::fromArray($request->validated());
        $criterion = $this->treeService->updateCriterion($criterionId, $dto, $groupId);

        return $this->success(
            data: new CriterionResource($criterion),
            message: 'Cập nhật tiêu chí thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa tiêu chí OCOP', status: 403);
        }

        $this->treeService->deleteCriterion($id);

        return $this->success(data: null, message: 'Xóa tiêu chí thành công');
    }

    public function destroyInGroup(string $groupId, string $criterionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa tiêu chí OCOP', status: 403);
        }

        $this->treeService->deleteCriterion($criterionId, $groupId);

        return $this->success(data: null, message: 'Xóa tiêu chí thành công');
    }
}
