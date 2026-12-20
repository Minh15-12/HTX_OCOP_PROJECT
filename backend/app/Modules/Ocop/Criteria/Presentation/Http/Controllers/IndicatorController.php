<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\DTOs\CreateIndicatorDTO;
use Modules\Ocop\Criteria\Application\DTOs\UpdateIndicatorDTO;
use Modules\Ocop\Criteria\Application\Services\CriteriaTreeService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\CreateIndicatorRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateIndicatorRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\IndicatorResource;

class IndicatorController extends BaseController
{
    public function __construct(
        private readonly CriteriaTreeService $treeService
    ) {}

    public function indexByCriterion(string $criterionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem chỉ tiêu OCOP', status: 403);
        }

        $indicators = $this->treeService->listIndicatorsByCriterion($criterionId);

        return $this->success(
            data: IndicatorResource::collection($indicators),
            message: 'Tải danh sách chỉ tiêu chi tiết thành công'
        );
    }

    public function storeInCriterion(string $criterionId, CreateIndicatorRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình chỉ tiêu OCOP', status: 403);
        }

        $payload = array_merge($request->validated(), ['criterion_id' => $criterionId]);
        $dto = CreateIndicatorDTO::fromArray($payload);
        $indicator = $this->treeService->createIndicator($dto);

        return $this->success(
            data: new IndicatorResource($indicator),
            message: 'Tạo chỉ tiêu thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateIndicatorRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật chỉ tiêu OCOP', status: 403);
        }

        $dto = UpdateIndicatorDTO::fromArray($request->validated());
        $indicator = $this->treeService->updateIndicator($id, $dto);

        return $this->success(
            data: new IndicatorResource($indicator),
            message: 'Cập nhật chỉ tiêu thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa chỉ tiêu OCOP', status: 403);
        }

        $this->treeService->deleteIndicator($id);

        return $this->success(
            message: 'Xóa chỉ tiêu thành công'
        );
    }
}
