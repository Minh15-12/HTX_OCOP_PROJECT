<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Modules\Ocop\Criteria\Application\DTOs\CreateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Application\DTOs\UpdateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Application\Services\CriteriaDocumentImportService;
use Modules\Ocop\Criteria\Application\Services\CriteriaVersionService;
use Modules\Ocop\Criteria\Presentation\Http\Requests\CreateCriteriaVersionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Requests\UpdateCriteriaVersionRequest;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriteriaVersionResource;
use Symfony\Component\HttpFoundation\Response;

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

        $filters = $request->only(['status', 'search', 'framework_id', 'product_group_code']);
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
            'framework_id' => ['nullable', 'uuid', 'exists:criteria_frameworks,id'],
            'product_group_code' => ['nullable', 'string', 'max:50'],
        ]);

        $version = $this->versionService->cloneVersion(
            sourceId: $id,
            versionCode: trim($validated['version_code']),
            name: trim($validated['name']),
            effectiveFrom: $validated['effective_from'] ?? null,
            effectiveTo: $validated['effective_to'] ?? null,
            sourceReference: $validated['source_reference'] ?? null,
            frameworkId: $validated['framework_id'] ?? null,
            productGroupCode: $validated['product_group_code'] ?? null
        );

        return $this->success(
            data: new CriteriaVersionResource($version),
            message: 'Nhân bản phiên bản bộ tiêu chí thành bản nháp thành công',
            status: 201
        );
    }

    /**
     * BE-05: nhập bộ tiêu chí từ tệp Word (.docx) thành một bản nháp.
     */
    public function importDocument(Request $request, CriteriaDocumentImportService $importService): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền nhập bộ tiêu chí OCOP từ tệp', status: 403);
        }

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'version_code' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:255'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date'],
            'framework_id' => ['nullable', 'uuid', 'exists:criteria_frameworks,id'],
            'product_group_code' => ['nullable', 'string', 'max:50'],
            'replace_existing_draft' => ['nullable', 'boolean'],
            'new_framework_code' => ['nullable', 'string', 'max:100'],
            'new_framework_name' => ['nullable', 'string', 'max:255'],
            'new_framework_legal_doc' => ['nullable', 'string', 'max:150'],
            'new_framework_description' => ['nullable', 'string', 'max:2000'],
        ]);

        $newFramework = !empty($validated['new_framework_code'])
            ? [
                'code' => $validated['new_framework_code'],
                'name' => $validated['new_framework_name'] ?? $validated['new_framework_code'],
                'legal_document_number' => $validated['new_framework_legal_doc'] ?? null,
                'description' => $validated['new_framework_description'] ?? null,
                'effective_from' => $validated['effective_from'] ?? null,
                'effective_to' => $validated['effective_to'] ?? null,
            ]
            : null;

        $result = $importService->importDocx(
            file: $request->file('file'),
            versionCode: $validated['version_code'],
            name: $validated['name'],
            effectiveFrom: $validated['effective_from'] ?? null,
            effectiveTo: $validated['effective_to'] ?? null,
            frameworkId: $validated['framework_id'] ?? null,
            productGroupCode: $validated['product_group_code'] ?? null,
            replaceExistingDraft: $request->boolean('replace_existing_draft', false),
            newFramework: $newFramework
        );

        return $this->success(
            data: new CriteriaVersionResource($result['version']),
            message: 'Đã bóc tách tệp thành bản nháp bộ tiêu chí, vui lòng đối chiếu và chỉnh sửa',
            meta: [
                'warnings' => $result['warnings'],
                'replaced_version_code' => $result['replaced_version_code'],
            ],
            status: 201
        );
    }

    /**
     * Quét trước tệp Word (1 hoặc nhiều bộ sản phẩm OCOP với số lượng bất kỳ) để tách danh sách bộ sản phẩm.
     */
    public function previewImportDocument(Request $request, CriteriaDocumentImportService $importService): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem trước tệp nhập bộ tiêu chí OCOP', status: 403);
        }

        $request->validate([
            'file' => ['required', 'file', 'max:10240'],
        ]);

        $preview = $importService->previewMultiDocx($request->file('file'));

        return $this->success(
            data: $preview,
            message: $preview['is_multi_set']
                ? "Phát hiện {$preview['set_count']} bộ tiêu chí sản phẩm trong cùng tệp Word"
                : 'Tệp chứa 1 bộ tiêu chí sản phẩm'
        );
    }

    /**
     * GĐ 5: Nhập hàng loạt nhiều bộ sản phẩm OCOP từ 1 tệp Word tổng thành các bản nháp riêng biệt.
     */
    public function importBatchDocument(Request $request, CriteriaDocumentImportService $importService): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền nhập hàng loạt bộ tiêu chí OCOP', status: 403);
        }

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'version_code_prefix' => ['required', 'string', 'max:60'],
            'selected_indexes' => ['nullable', 'array'],
            'selected_indexes.*' => ['integer', 'min:1'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date'],
            'framework_id' => ['nullable', 'uuid', 'exists:criteria_frameworks,id'],
            'replace_existing_draft' => ['nullable', 'boolean'],
            'product_group_overrides' => ['nullable', 'array'],
            'product_group_overrides.*' => ['nullable', 'string', 'max:50'],
            'new_framework_code' => ['nullable', 'string', 'max:100'],
            'new_framework_name' => ['nullable', 'string', 'max:255'],
            'new_framework_legal_doc' => ['nullable', 'string', 'max:150'],
            'new_framework_description' => ['nullable', 'string', 'max:2000'],
        ]);

        $newFramework = !empty($validated['new_framework_code'])
            ? [
                'code' => $validated['new_framework_code'],
                'name' => $validated['new_framework_name'] ?? $validated['new_framework_code'],
                'legal_document_number' => $validated['new_framework_legal_doc'] ?? null,
                'description' => $validated['new_framework_description'] ?? null,
                'effective_from' => $validated['effective_from'] ?? null,
                'effective_to' => $validated['effective_to'] ?? null,
            ]
            : null;

        $results = $importService->importBatchDocx(
            file: $request->file('file'),
            versionCodePrefix: $validated['version_code_prefix'],
            selectedIndexes: array_map('intval', $validated['selected_indexes'] ?? []),
            effectiveFrom: $validated['effective_from'] ?? null,
            effectiveTo: $validated['effective_to'] ?? null,
            frameworkId: $validated['framework_id'] ?? null,
            replaceExistingDraft: $request->boolean('replace_existing_draft', false),
            productGroupOverrides: $validated['product_group_overrides'] ?? [],
            newFramework: $newFramework
        );

        return $this->success(
            data: array_map(fn ($r) => [
                'version' => new CriteriaVersionResource($r['version']),
                'warnings' => $r['warnings'],
                'replaced_version_code' => $r['replaced_version_code'],
            ], $results),
            message: 'Đã tách và nhập thành công '.count($results).' bản nháp bộ tiêu chí sản phẩm OCOP',
            status: 201
        );
    }

    /**
     * Tải về tệp gốc đã dùng để nhập, phục vụ đối chiếu Split-View.
     */
    public function sourceDocument(string $id): Response
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem tệp gốc của bộ tiêu chí OCOP', status: 403);
        }

        $version = $this->versionService->getVersionById($id);
        $import = is_array($version->source_reference) ? ($version->source_reference['import'] ?? null) : null;
        $disk = is_array($import) ? (string) ($import['disk'] ?? '') : '';
        $path = is_array($import) ? (string) ($import['path'] ?? '') : '';

        if (
            $disk === '' ||
            $path === '' ||
            str_contains($path, '..') ||
            !str_starts_with($path, 'criteria-imports/')
        ) {
            throw new DomainException('Phiên bản này không có tệp gốc đính kèm', 'CRITERIA_SOURCE_NOT_FOUND', null, 404);
        }

        $resolvedDisk = $disk;
        $exists = false;
        try {
            $exists = Storage::disk($resolvedDisk)->exists($path);
        } catch (\Throwable) {
            $exists = false;
        }
        if (!$exists && $resolvedDisk !== 'local') {
            $resolvedDisk = 'local';
            $exists = Storage::disk('local')->exists($path);
        }
        if (!$exists) {
            throw new DomainException('Phiên bản này không có tệp gốc đính kèm', 'CRITERIA_SOURCE_NOT_FOUND', null, 404);
        }

        $safeName = preg_replace('/[\r\n"\\\\\/]+/', '_', basename((string) ($import['original_name'] ?? 'bo-tieu-chi.docx')));
        $safeName = $safeName !== '' ? $safeName : 'bo-tieu-chi.docx';

        return Storage::disk($resolvedDisk)->download($path, $safeName);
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
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa bản nháp phiên bản bộ tiêu chí OCOP', status: 403);
        }

        $this->versionService->deleteVersion($id);

        return $this->success(data: null, message: 'Xóa bản nháp phiên bản bộ tiêu chí thành công');
    }
}
