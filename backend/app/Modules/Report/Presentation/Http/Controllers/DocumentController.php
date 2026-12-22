<?php

namespace Modules\Report\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Report\Application\Services\OcopDocumentService;
use Modules\Report\Presentation\Http\Resources\GeneratedDocumentResource;

class DocumentController extends BaseController
{
    public function __construct(
        private readonly OcopDocumentService $documentService
    ) {}

    public function generateDossier(string $applicationId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP_APPLICATION.CREATE') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kết xuất bộ hồ sơ OCOP', status: 403);
        }

        $requestedBy = auth()->id() ?: 'SYSTEM';
        $document = $this->documentService->generateOcopDossierPdf($applicationId, $requestedBy);

        return $this->success(
            data: new GeneratedDocumentResource($document),
            message: 'Yêu cầu kết xuất bộ hồ sơ OCOP PDF thành công',
            status: 201
        );
    }

    public function generateCertificate(string $applicationId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_DECISION.APPROVE') && !Gate::allows('OCOP_DECISION.RECORD') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kết xuất Giấy chứng nhận OCOP', status: 403);
        }

        $requestedBy = auth()->id() ?: 'SYSTEM';
        $document = $this->documentService->generateCertificatePdf($applicationId, $requestedBy);

        return $this->success(
            data: new GeneratedDocumentResource($document),
            message: 'Yêu cầu kết xuất Giấy chứng nhận OCOP thành công',
            status: 201
        );
    }

    public function generateForm01(string $applicationId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP_APPLICATION.CREATE') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kết xuất Biểu số 01', status: 403);
        }

        $requestedBy = auth()->id() ?: 'SYSTEM';
        $document = $this->documentService->generateForm01Html($applicationId, $requestedBy);

        return $this->success(
            data: new GeneratedDocumentResource($document),
            message: 'Kết xuất Biểu số 01 (Phiếu đăng ký đánh giá phân hạng OCOP) thành công',
            status: 201
        );
    }

    public function generateForm02(string $applicationId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP_APPLICATION.CREATE') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kết xuất Biểu số 02', status: 403);
        }

        $requestedBy = auth()->id() ?: 'SYSTEM';
        $document = $this->documentService->generateForm02Html($applicationId, $requestedBy);

        return $this->success(
            data: new GeneratedDocumentResource($document),
            message: 'Kết xuất Biểu số 02 (Báo cáo tự đánh giá sản phẩm OCOP) thành công',
            status: 201
        );
    }

    public function generateForm03(string $applicationId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP_APPLICATION.CREATE') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kết xuất Biểu số 03', status: 403);
        }

        $requestedBy = auth()->id() ?: 'SYSTEM';
        $document = $this->documentService->generateForm03Html($applicationId, $requestedBy);

        return $this->success(
            data: new GeneratedDocumentResource($document),
            message: 'Kết xuất Biểu số 03 (Báo cáo đánh giá của UBND cấp xã) thành công',
            status: 201
        );
    }

    public function exportFormDocx(string $applicationId, string $formType, Request $request)
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền kết xuất biểu mẫu Word (.docx)', status: 403);
        }

        $requestedBy = auth()->id() ? (string) auth()->id() : 'SYSTEM';
        $result = $this->documentService->exportFormDocx($applicationId, $formType, $requestedBy);
        $safeFileName = preg_replace('/[^A-Za-z0-9._-]+/', '_', $result['file_name']) ?: 'ocop_form.docx';

        return response($result['content'], 200, [
            'Content-Type' => $result['mime_type'],
            'Content-Disposition' => "attachment; filename=\"{$safeFileName}\"",
            'X-Template-Version' => $result['template_version'],
            'X-Document-Checksum' => $result['checksum'],
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function previewForm01(string $applicationId, Request $request)
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP_EVIDENCE.READ') && !Gate::allows('REPORT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem trước Biểu số 01', status: 403);
        }

        $html = $this->documentService->getForm01PreviewHtml($applicationId);

        if ($request->wantsJson() && !$request->has('raw')) {
            return $this->success(
                data: ['html' => $html, 'document_type' => 'OCOP_FORM_01'],
                message: 'Tải xem trước Biểu số 01 thành công'
            );
        }

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self' data:",
        ]);
    }

    public function previewForm02(string $applicationId, Request $request)
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP_EVIDENCE.READ') && !Gate::allows('REPORT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem trước Biểu số 02', status: 403);
        }

        $html = $this->documentService->getForm02PreviewHtml($applicationId);

        if ($request->wantsJson() && !$request->has('raw')) {
            return $this->success(
                data: ['html' => $html, 'document_type' => 'OCOP_FORM_02'],
                message: 'Tải xem trước Biểu số 02 thành công'
            );
        }

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self' data:",
        ]);
    }

    public function previewForm03(string $applicationId, Request $request)
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP_EVIDENCE.READ') && !Gate::allows('REPORT.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem trước Biểu số 03', status: 403);
        }

        $html = $this->documentService->getForm03PreviewHtml($applicationId);

        if ($request->wantsJson() && !$request->has('raw')) {
            return $this->success(
                data: ['html' => $html, 'document_type' => 'OCOP_FORM_03'],
                message: 'Tải xem trước Biểu số 03 thành công'
            );
        }

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self' data:",
        ]);
    }

    public function download(string $id)
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP_EVIDENCE.DOWNLOAD') && !Gate::allows('REPORT.READ') && !Gate::allows('REPORT.EXPORT')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền tải xuống tài liệu OCOP', status: 403);
        }

        $fileInfo = $this->documentService->downloadDocument($id);
        $safeFileName = preg_replace('/[\r\n\x00-\x1F"]+/', '_', basename((string) $fileInfo['file_name'])) ?: 'document.html';

        return response($fileInfo['content'], 200, [
            'Content-Type' => $fileInfo['mime_type'],
            'Content-Disposition' => 'attachment; filename="'.$safeFileName.'"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
            'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
        ]);
    }

    public function exportDocument(string $applicationId, Request $request)
    {
        if (!Gate::allows('OCOP_EVIDENCE.DOWNLOAD') && !Gate::allows('REPORT.EXPORT') && !Gate::allows('OCOP_APPLICATION.UPDATE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xuất bộ tài liệu OCOP', status: 403);
        }

        $validated = $request->validate([
            'type' => ['nullable', 'string', 'in:FORM_01,FORM_02,FORM_03,SELF_ASSESSMENT,FULL_BUNDLE'],
            'format' => ['nullable', 'string', 'in:pdf,docx,zip'],
        ]);

        $type = $validated['type'] ?? 'FORM_01';
        $format = $validated['format'] ?? 'pdf';
        if ($type === 'FULL_BUNDLE') {
            $format = 'zip';
        }

        $export = $this->documentService->exportDossierArtifact($applicationId, $type, $format);

        return response($export['content'], 200, [
            'Content-Type' => $export['mime_type'],
            'Content-Disposition' => 'attachment; filename="'.$export['file_name'].'"',
            'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
        ]);
    }
}
