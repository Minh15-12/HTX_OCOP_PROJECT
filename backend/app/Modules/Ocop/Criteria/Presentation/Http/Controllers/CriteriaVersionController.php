<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\DTOs\CreateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Application\DTOs\UpdateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Application\Services\CriteriaVersionService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\CreateCriteriaVersionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateCriteriaVersionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriteriaVersionResource;

class CriteriaVersionController extends BaseController
{
    public function __construct(
        private readonly CriteriaVersionService $versionService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem bộ tiêu chí OCOP', status: 403);
        }

        $filters = $request->only(['status', 'search']);
        $perPage = (int) $request->get('per_page', 15);
        $sort = (string) $request->get('sort', '-created_at');

        $paginator = $this->versionService->listVersions($filters, $perPage, $sort);

        $resourceCollection = CriteriaVersionResource::collection($paginator->items());

        return $this->success(
            data: $resourceCollection,
            message: 'Tải danh sách phiên bản bộ tiêu chí thành công',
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

    public function store(CreateCriteriaVersionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền tạo phiên bản bộ tiêu chí OCOP', status: 403);
        }

        $dto = CreateCriteriaVersionDTO::fromArray($request->validated());
        $version = $this->versionService->createVersion($dto);

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Tạo bản nháp phiên bản bộ tiêu chí thành công',
            status: 201
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem chi tiết bộ tiêu chí OCOP', status: 403);
        }

        $version = $this->versionService->getVersionById($id);

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Tải thông tin phiên bản bộ tiêu chí thành công'
        );
    }

    public function update(string $id, UpdateCriteriaVersionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật bộ tiêu chí OCOP', status: 403);
        }

        $dto = UpdateCriteriaVersionDTO::fromArray($request->validated());
        $version = $this->versionService->updateVersion($id, $dto);

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Cập nhật phiên bản bộ tiêu chí thành công'
        );
    }

    public function publish(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền phát hành bộ tiêu chí OCOP', status: 403);
        }

        $version = $this->versionService->publishVersion($id);

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Phát hành phiên bản bộ tiêu chí thành công'
        );
    }

    public function clone(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền nhân bản bộ tiêu chí OCOP', status: 403);
        }

        $validated = $request->validate([
            'version_code' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:255'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date'],
            'source_reference' => ['nullable'],
        ]);

        $version = $this->versionService->cloneVersion(
            sourceId: $id,
            versionCode: trim($validated['version_code']),
            name: trim($validated['name']),
            effectiveFrom: $validated['effective_from'] ?? null,
            effectiveTo: $validated['effective_to'] ?? null,
            sourceReference: $validated['source_reference'] ?? null
        );

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Nhân bản phiên bản bộ tiêu chí thành bản nháp thành công',
            status: 201
        );
    }

    public function archive(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền lưu trữ phiên bản bộ tiêu chí OCOP', status: 403);
        }

        $version = $this->versionService->archiveVersion($id);

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Lưu trữ phiên bản bộ tiêu chí thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa phiên bản bộ tiêu chí OCOP', status: 403);
        }

        $this->versionService->deleteVersion($id);

        return $this->success(
            message: 'Xóa bản nháp phiên bản bộ tiêu chí thành công'
        );
    }
}
