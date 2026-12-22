<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\Services\CriteriaFrameworkService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\CreateCriteriaFrameworkRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateCriteriaFrameworkRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriteriaFrameworkResource;

class CriteriaFrameworkController extends BaseController
{
    public function __construct(
        private readonly CriteriaFrameworkService $frameworkService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem danh sách bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $filters = $request->only(['status', 'search']);
        $perPage = (int) $request->get('per_page', 50);

        $paginator = $this->frameworkService->listFrameworks($filters, $perPage);

        return $this->success(
            data: CriteriaFrameworkResource::collection($paginator->items()),
            message: 'Tải danh sách bộ tiêu chí tổng thể OCOP thành công',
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

    public function store(CreateCriteriaFrameworkRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền tạo bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $framework = $this->frameworkService->createFramework($request->validated());

        return $this->success(
            data: new CriteriaFrameworkResource($framework),
            message: 'Tạo bộ tiêu chí tổng thể OCOP thành công',
            status: 201
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem chi tiết bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $framework = $this->frameworkService->getFrameworkById($id);

        return $this->success(
            data: new CriteriaFrameworkResource($framework),
            message: 'Tải thông tin bộ tiêu chí tổng thể OCOP thành công'
        );
    }

    public function update(string $id, UpdateCriteriaFrameworkRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $framework = $this->frameworkService->updateFramework($id, $request->validated());

        return $this->success(
            data: new CriteriaFrameworkResource($framework),
            message: 'Cập nhật bộ tiêu chí tổng thể OCOP thành công'
        );
    }

    public function publish(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền phát hành bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $publishReadyDrafts = $request->boolean('publish_ready_drafts', true);
        $result = $this->frameworkService->publishFramework($id, $publishReadyDrafts);

        return $this->success(
            data: new CriteriaFrameworkResource($result['framework']),
            message: 'Phát hành bộ tiêu chí tổng thể OCOP thành công',
            meta: [
                'published_version_codes' => $result['published_version_codes'],
                'skipped_drafts' => $result['skipped_drafts'],
            ]
        );
    }

    public function archive(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền lưu trữ bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $framework = $this->frameworkService->archiveFramework($id);

        return $this->success(
            data: new CriteriaFrameworkResource($framework),
            message: 'Lưu trữ bộ tiêu chí tổng thể OCOP thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa bộ tiêu chí tổng thể OCOP', status: 403);
        }

        $this->frameworkService->deleteFramework($id);

        return $this->success(data: null, message: 'Xóa bộ tiêu chí tổng thể OCOP thành công');
    }
}
