<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Criteria\Application\Services\DocumentTemplateService;

class DocumentTemplateController extends BaseController
{
    public function __construct(
        private readonly DocumentTemplateService $service
    ) {}

    public function index(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem mẫu biểu kết xuất', status: 403);
        }

        $templates = $this->service->listByVersion($id);

        return $this->success(
            data: [
                'templates' => $templates,
                'supported_placeholders' => DocumentTemplateService::supportedPlaceholders(),
            ],
            message: 'Tải danh sách mẫu biểu kết xuất thành công'
        );
    }

    public function store(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền tải lên mẫu biểu kết xuất', status: 403);
        }

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'form_type' => ['required', 'string', 'in:FORM_01,FORM_02,FORM_03,FULL_DOSSIER'],
            'name' => ['required', 'string', 'max:255'],
            'template_version' => ['nullable', 'string', 'max:80'],
        ]);

        $template = $this->service->uploadTemplate(
            versionId: $id,
            file: $request->file('file'),
            formType: $validated['form_type'],
            name: $validated['name'],
            templateVersion: $validated['template_version'] ?? null,
            actorId: auth()->id() ? (string) auth()->id() : null
        );

        return $this->success(
            data: $template,
            message: 'Tải lên mẫu biểu Word (.docx) thành công',
            status: 201
        );
    }

    public function destroy(string $id, string $templateId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa hoặc lưu trữ mẫu biểu kết xuất', status: 403);
        }

        $result = $this->service->deleteOrArchiveTemplate(
            versionId: $id,
            templateId: $templateId,
            actorId: auth()->id() ? (string) auth()->id() : null
        );

        return $this->success(
            data: $result,
            message: $result['mode'] === 'DELETED'
                ? 'Đã xóa mẫu biểu khỏi bản nháp thành công'
                : 'Đã lưu trữ mẫu biểu để bảo toàn lịch sử xuất hồ sơ cũ'
        );
    }
}
