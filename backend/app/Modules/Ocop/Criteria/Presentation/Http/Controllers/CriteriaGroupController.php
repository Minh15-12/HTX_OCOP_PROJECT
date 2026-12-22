<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\DTOs\CreateCriteriaGroupDTO;
use Modules\Ocop\Criteria\Application\DTOs\UpdateCriteriaGroupDTO;
use Modules\Ocop\Criteria\Application\Services\CriteriaTreeService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\CreateCriteriaGroupRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateCriteriaGroupRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriteriaGroupResource;

class CriteriaGroupController extends BaseController
{
    public function __construct(
        private readonly CriteriaTreeService $treeService
    ) {}

    public function indexByVersion(string $versionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem nhóm tiêu chí OCOP', status: 403);
        }

        $groups = $this->treeService->listGroupsByVersion($versionId);

        return $this->success(
            data: CriteriaGroupResource::collection($groups),
            message: 'Tải danh sách nhóm tiêu chí thành công'
        );
    }

    public function storeInVersion(string $versionId, CreateCriteriaGroupRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình nhóm tiêu chí OCOP', status: 403);
        }

        $payload = array_merge($request->validated(), ['criteria_version_id' => $versionId]);
        $dto = CreateCriteriaGroupDTO::fromArray($payload);
        $group = $this->treeService->createGroup($dto);

        return $this->success(
            data: new CriteriaGroupResource($group),
            message: 'Tạo nhóm tiêu chí thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateCriteriaGroupRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật nhóm tiêu chí OCOP', status: 403);
        }

        $dto = UpdateCriteriaGroupDTO::fromArray($request->validated());
        $group = $this->treeService->updateGroup($id, $dto);

        return $this->success(
            data: new CriteriaGroupResource($group),
            message: 'Cập nhật nhóm tiêu chí thành công'
        );
    }

    public function updateInVersion(string $versionId, string $groupId, UpdateCriteriaGroupRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật nhóm tiêu chí OCOP', status: 403);
        }

        $dto = UpdateCriteriaGroupDTO::fromArray($request->validated());
        $group = $this->treeService->updateGroup($groupId, $dto, $versionId);

        return $this->success(
            data: new CriteriaGroupResource($group),
            message: 'Cập nhật nhóm tiêu chí thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa nhóm tiêu chí OCOP', status: 403);
        }

        $this->treeService->deleteGroup($id);

        return $this->success(data: null, message: 'Xóa nhóm tiêu chí thành công');
    }

    public function destroyInVersion(string $versionId, string $groupId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa nhóm tiêu chí OCOP', status: 403);
        }

        $this->treeService->deleteGroup($groupId, $versionId);

        return $this->success(data: null, message: 'Xóa nhóm tiêu chí thành công');
    }
}
