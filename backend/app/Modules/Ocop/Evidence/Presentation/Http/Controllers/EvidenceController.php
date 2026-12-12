<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Dossier\Application\Services\OcopApplicationService;
use Modules\Ocop\Evidence\Application\DTOs\UploadEvidenceDTO;
use Modules\Ocop\Evidence\Application\DTOs\VerifyEvidenceDTO;
use Modules\Ocop\Evidence\Application\Services\EvidenceDownloadService;
use Modules\Ocop\Evidence\Application\Services\EvidenceUploadService;
use Modules\Ocop\Evidence\Application\Services\EvidenceVerificationService;
use Modules\Ocop\Evidence\Application\Services\EvidenceVersionService;
use Modules\Ocop\Evidence\Application\Services\OcopEvidenceAutoExtractionService;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Presentation\Http\Requests\AttachVaultEvidenceRequest;
use Modules\Ocop\Evidence\Presentation\Http\Requests\ExtractInternalEvidenceRequest;
use Modules\Ocop\Evidence\Presentation\Http\Requests\UploadEvidenceRequest;
use Modules\Ocop\Evidence\Presentation\Http\Requests\VerifyEvidenceRequest;
use Modules\Ocop\Evidence\Presentation\Http\Resources\EvidenceDetailResource;
use Modules\Ocop\Evidence\Presentation\Http\Resources\EvidenceResource;

class EvidenceController extends BaseController
{
    public function __construct(
        private readonly EvidenceUploadService $uploadService,
        private readonly EvidenceVersionService $versionService,
        private readonly EvidenceVerificationService $verificationService,
        private readonly EvidenceDownloadService $downloadService,
        private readonly OcopEvidenceAutoExtractionService $autoExtractionService,
        private readonly OcopApplicationService $applicationService,
        private readonly TenantContext $tenantContext
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->assertCanRead();

        $query = EvidenceModel::with([
            'currentVersion',
            'indicators',
            'application',
            'versions.uploader',
            'verifiedUser',
        ]);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $scope = $request->query('scope');
        if ($scope === 'vault') {
            $query->whereNull('application_id');
        } elseif ($scope === 'dossier') {
            $query->whereNotNull('application_id');
        }

        if ($request->filled('application_id')) {
            $query->where('application_id', $request->query('application_id'));
        }

        if ($request->filled('evidence_type')) {
            $query->where('evidence_type', $request->query('evidence_type'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }

        if ($request->filled('search')) {
            $search = '%'.trim((string) $request->query('search')).'%';
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', $search)
                    ->orWhere('source_type', 'like', $search);
            });
        }

        $expiryStatus = $request->query('expiry_status');
        if ($expiryStatus === 'EXPIRED') {
            $query->whereNotNull('valid_to')->where('valid_to', '<', Carbon::today()->toDateString());
        } elseif ($expiryStatus === 'EXPIRING_SOON') {
            $today = Carbon::today()->toDateString();
            $soon = Carbon::today()->addDays(30)->toDateString();
            $query->whereNotNull('valid_to')->whereBetween('valid_to', [$today, $soon]);
        } elseif ($expiryStatus === 'VALID') {
            $soon = Carbon::today()->addDays(30)->toDateString();
            $query->whereNotNull('valid_to')->where('valid_to', '>', $soon);
        }

        $evidences = $query->orderBy('created_at', 'desc')->get();

        return $this->success(
            data: EvidenceResource::collection($evidences),
            message: 'Tải danh sách kho minh chứng số thành công'
        );
    }

    public function indexByApplication(string $applicationId): JsonResponse
    {
        $this->assertCanRead();
        $this->applicationService->getApplicationById($applicationId);

        $evidences = EvidenceModel::with([
            'currentVersion',
            'indicators',
            'application',
            'versions.uploader',
            'verifiedUser',
        ])
            ->where('application_id', $applicationId)
            ->orderBy('created_at', 'desc')
            ->get();

        return $this->success(
            data: EvidenceResource::collection($evidences),
            message: 'Tải danh sách minh chứng của hồ sơ thành công'
        );
    }

    public function store(UploadEvidenceRequest $request): JsonResponse
    {
        $this->assertCanUpload();

        $payload = $request->validated();
        $dto = UploadEvidenceDTO::fromArray($payload);
        $evidence = $this->uploadService->uploadEvidence($dto);

        return $this->success(
            data: new EvidenceDetailResource($evidence),
            message: 'Tải lên minh chứng thành công',
            status: 201
        );
    }

    public function storeInApplication(string $applicationId, UploadEvidenceRequest $request): JsonResponse
    {
        $this->assertCanUpload();

        $payload = array_merge($request->validated(), ['application_id' => $applicationId]);
        $dto = UploadEvidenceDTO::fromArray($payload);
        $evidence = $this->uploadService->uploadEvidence($dto);

        return $this->success(
            data: new EvidenceDetailResource($evidence),
            message: 'Tải lên minh chứng thành công',
            status: 201
        );
    }

    public function attachFromVault(string $applicationId, AttachVaultEvidenceRequest $request): JsonResponse
    {
        $this->assertCanUpload();

        $validated = $request->validated();
        $evidence = $this->uploadService->attachFromVault(
            $applicationId,
            $validated['evidence_id'],
            $validated['indicator_id'] ?? null
        );

        return $this->success(
            data: new EvidenceDetailResource($evidence),
            message: 'Đính kèm minh chứng từ Kho dùng chung vào hồ sơ thành công',
            status: 201
        );
    }

    public function updateMetadata(string $id, Request $request): JsonResponse
    {
        $this->assertCanUpload();

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'evidence_type' => ['sometimes', 'string', 'in:CERTIFICATE,LAB_REPORT,PROCESS_PHOTO,LEGAL_DOCUMENT,TEST_REPORT,LOGBOOK,PHOTO,INVOICE,CONTRACT,OTHER,ENVIRONMENTAL,MARKET_CONTRACT,PACKAGING_LABEL,PRODUCT_STORY,LAB_TEST,IP_CERTIFICATE'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date', 'after_or_equal:valid_from'],
        ]);

        $evidence = $this->versionService->getEvidenceById($id);
        if ($evidence->application) {
            $evidence->application->toDomainEntity()->assertEditable();
        }

        $evidence->update($validated);
        $evidence->refresh();

        return $this->success(
            data: new EvidenceDetailResource($evidence),
            message: 'Cập nhật thông tin minh chứng thành công'
        );
    }

    private function assertCanRead(): void
    {
        $user = auth()->user();
        if (!$user) {
            abort(401, 'Chưa đăng nhập.');
        }

        if (
            Gate::allows('OCOP_EVIDENCE.READ')
            || Gate::allows('OCOP_APPLICATION.READ')
            || Gate::allows('OCOP.APPLICATION.VIEW')
            || Gate::allows('OCOP.READ')
        ) {
            return;
        }

        abort(403, 'Bạn không có quyền xem minh chứng OCOP.');
    }

    private function assertCanUpload(): void
    {
        $user = auth()->user();
        if (!$user) {
            abort(401, 'Chưa đăng nhập.');
        }

        if (
            Gate::allows('OCOP_EVIDENCE.UPLOAD')
            || Gate::allows('OCOP_APPLICATION.UPDATE')
            || Gate::allows('OCOP.CREATE')
            || Gate::allows('OCOP.UPDATE')
        ) {
            return;
        }

        abort(403, 'Bạn không có quyền tải lên hoặc chỉnh sửa minh chứng OCOP.');
    }

    public function extractInternal(string $applicationId, ExtractInternalEvidenceRequest $request): JsonResponse
    {
        $this->assertCanUpload();

        $validated = $request->validated();
        $type = $validated['extraction_type'] ?? 'ALL';
        $productionUnitId = $validated['production_unit_id'] ?? null;
        $requestedBy = auth()->id() ?: 'SYSTEM';
        $scope = [
            'extraction_types' => $validated['extraction_types'] ?? null,
            'crop_season_id' => $validated['crop_season_id'] ?? null,
            'date_from' => $validated['date_from'] ?? null,
            'date_to' => $validated['date_to'] ?? null,
            'target_indicator_code' => $validated['target_indicator_code'] ?? null,
            'plot_ids' => $validated['plot_ids'] ?? null,
        ];

        $result = $this->autoExtractionService->extractInternalEvidence(
            $applicationId,
            $type,
            $requestedBy,
            $productionUnitId,
            $scope
        );

        if (is_array($result)) {
            $data = [];
            foreach ($result as $key => $item) {
                $data[$key] = new EvidenceDetailResource($item);
            }
            $msg = 'Trích xuất tự động minh chứng nội bộ HTX thành công';
        } else {
            $data = new EvidenceDetailResource($result);
            $msg = 'Trích xuất tự động minh chứng nội bộ HTX thành công';
        }

        return $this->success(
            data: $data,
            message: $msg,
            status: 201
        );
    }

    public function show(string $id): JsonResponse
    {
        $this->assertCanRead();
        $evidence = $this->versionService->getEvidenceById($id);

        return $this->success(
            data: new EvidenceDetailResource($evidence),
            message: 'Tải thông tin minh chứng thành công'
        );
    }

    public function downloadUrl(string $id): JsonResponse
    {
        $user = auth()->user();
        if (!$user) {
            abort(401, 'Chưa đăng nhập.');
        }

        if (
            !Gate::allows('OCOP_EVIDENCE.DOWNLOAD')
            && !Gate::allows('OCOP_EVIDENCE.READ')
            && !Gate::allows('OCOP_APPLICATION.READ')
            && !Gate::allows('OCOP.READ')
        ) {
            abort(403, 'Bạn không có quyền tải tệp minh chứng OCOP.');
        }

        $downloadData = $this->downloadService->generateSignedUrl($id);

        return $this->success(
            data: $downloadData,
            message: 'Tạo đường dẫn tải file minh chứng an toàn thành công'
        );
    }

    public function fileStream(string $id)
    {
        return $this->downloadService->getPhysicalFileStream($id);
    }

    public function verify(string $id, VerifyEvidenceRequest $request): JsonResponse
    {
        $payload = array_merge($request->validated(), ['evidence_id' => $id]);
        $dto = VerifyEvidenceDTO::fromArray($payload);
        $evidence = $this->verificationService->verifyOrReject($dto);

        $msg = $dto->status === 'VERIFIED'
            ? 'Xác minh minh chứng thành công'
            : 'Đã từ chối minh chứng';

        return $this->success(
            data: new EvidenceResource($evidence),
            message: $msg
        );
    }

    public function destroy(string $id): JsonResponse
    {
        $this->assertCanUpload();
        $this->uploadService->deleteEvidence($id);

        return $this->success(
            data: null,
            message: 'Đã xóa minh chứng thành công'
        );
    }
}
