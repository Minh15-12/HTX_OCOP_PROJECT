<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Dossier\Application\Services\OcopApplicationService;
use Modules\Ocop\Evidence\Application\DTOs\UploadEvidenceDTO;
use Modules\Ocop\Evidence\Application\DTOs\VerifyEvidenceDTO;
use Modules\Ocop\Evidence\Application\Services\EvidenceDownloadService;
use Modules\Ocop\Evidence\Application\Services\EvidenceUploadService;
use Modules\Ocop\Evidence\Application\Services\EvidenceVaultSummaryService;
use Modules\Ocop\Evidence\Application\Services\EvidenceVerificationService;
use Modules\Ocop\Evidence\Application\Services\EvidenceVersionService;
use Modules\Ocop\Evidence\Application\Services\OcopEvidenceAutoExtractionService;
use Modules\Ocop\Evidence\Domain\Support\EvidenceChecklistSchemaRegistry;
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
        private readonly EvidenceVaultSummaryService $summaryService,
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->assertCanRead();

        $query = EvidenceModel::with([
            'currentVersion',
            'indicators',
            'application.product',
            'versions.uploader',
            'verifiedUser',
            'uploader',
        ])->withCount('reusedCopies');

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

        if ($request->filled('semantic_tag')) {
            $query->where('semantic_tag', $request->query('semantic_tag'));
        }

        if ($request->filled('status')) {
            $status = strtoupper((string) $request->query('status'));
            if ($status === 'PENDING') {
                $query->whereNotIn('status', ['VERIFIED', 'REJECTED']);
            } else {
                $query->where('status', $status);
            }
        }

        if ($request->filled('source_mode')) {
            $sourceMode = strtoupper((string) $request->query('source_mode'));
            if ($sourceMode === 'MANUAL') {
                $query->whereIn(DB::raw('UPPER(COALESCE(source_type, \'UPLOAD\'))'), ['UPLOAD', 'FILE_UPLOAD', 'MANUAL', 'VAULT_ATTACH']);
            } elseif ($sourceMode === 'AUTO_EXTRACT') {
                $query->whereNotIn(DB::raw('UPPER(COALESCE(source_type, \'UPLOAD\'))'), ['UPLOAD', 'FILE_UPLOAD', 'MANUAL', 'VAULT_ATTACH']);
            }
        }

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->query('search')));
            $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term).'%';
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(title) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(source_type, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(semantic_tag, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(legal_reference, \'\')) LIKE ?', [$like]);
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

    public function summary(Request $request): JsonResponse
    {
        $this->assertCanRead();

        $applicationId = $request->query('application_id');
        $criteriaVersionId = $request->query('criteria_version_id');

        $summary = $this->summaryService->buildSummary(
            is_string($applicationId) && $applicationId !== '' ? $applicationId : null,
            is_string($criteriaVersionId) && $criteriaVersionId !== '' ? $criteriaVersionId : null
        );

        return $this->success(
            data: $summary,
            message: 'Tải tổng hợp sức khỏe kho minh chứng và ma trận quy chuẩn thành công'
        );
    }

    public function updateChecklistSchema(string $versionId, Request $request): JsonResponse
    {
        if (
            !Gate::allows('OCOP_CRITERIA.MANAGE')
            && !Gate::allows('SYSTEM.SETTINGS.MANAGE')
        ) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình danh mục minh chứng theo phiên bản tiêu chí', status: 403);
        }

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.code' => ['required', 'string', 'max:80'],
            'items.*.stt' => ['nullable', 'integer', 'min:1'],
            'items.*.label' => ['required', 'string', 'max:255'],
            'items.*.group' => ['nullable', 'string', 'max:40'],
            'items.*.mandatory_level' => ['nullable', 'string', 'in:REQUIRED,CONDITIONAL,OPTIONAL'],
            'items.*.legal_basis' => ['nullable', 'string', 'max:300'],
            'items.*.issuing_authority' => ['nullable', 'string', 'max:255'],
            'items.*.max_validity_months' => ['nullable', 'integer', 'min:1', 'max:240'],
            'items.*.recommended_evidence_type' => ['nullable', 'string', 'max:60'],
            'items.*.required_semantic_tags' => ['nullable', 'array'],
            'items.*.auto_extract_source' => ['nullable', 'string', 'max:60'],
            'items.*.keywords' => ['nullable', 'array'],
            'items.*.extra_fields_schema' => ['nullable', 'array'],
        ]);

        $version = $this->summaryService->updateChecklistSchema($versionId, $validated['items']);

        return $this->success(
            data: [
                'id' => $version->id,
                'version_code' => $version->version_code,
                'evidence_checklist_schema' => $version->evidence_checklist_schema,
            ],
            message: 'Cập nhật cấu trúc danh mục minh chứng cho phiên bản tiêu chí thành công'
        );
    }

    public function indexByApplication(string $applicationId): JsonResponse
    {
        $this->assertCanRead();
        $this->applicationService->getApplicationById($applicationId);

        $evidences = EvidenceModel::with([
            'currentVersion',
            'indicators',
            'application.product',
            'versions.uploader',
            'verifiedUser',
            'uploader',
        ])->withCount('reusedCopies')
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
            'evidence_type' => ['sometimes', 'string', Rule::in(EvidenceChecklistSchemaRegistry::ALLOWED_EVIDENCE_TYPES)],
            'semantic_tag' => ['nullable', 'string', 'max:100'],
            'legal_reference' => ['nullable', 'string', 'max:150'],
            'metadata' => ['nullable', 'array'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date', 'after_or_equal:valid_from'],
        ]);

        $evidence = $this->versionService->getEvidenceById($id);
        if ($evidence->application) {
            $evidence->application->toDomainEntity()->assertEditable();
        }

        $before = $evidence->toArray();
        $evidence->update($validated);
        $evidence->refresh();

        $this->auditService->log(
            action: 'OCOP_EVIDENCE_METADATA_UPDATED',
            entityType: 'Evidence',
            entityId: $evidence->id,
            before: $before,
            after: $evidence->toArray(),
            cooperativeId: $evidence->cooperative_id
        );

        $evidence->load(['currentVersion', 'versions.uploader', 'indicators', 'application.product', 'uploader', 'verifiedUser', 'reusedCopies.application']);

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
