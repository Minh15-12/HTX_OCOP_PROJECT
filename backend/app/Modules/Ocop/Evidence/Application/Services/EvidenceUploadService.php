<?php

namespace Modules\Ocop\Evidence\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Application\Services\OcopApplicationService;
use Modules\Ocop\Dossier\Domain\Entities\OcopApplication;
use Modules\Ocop\Evidence\Application\DTOs\UploadEvidenceDTO;
use Modules\Ocop\Evidence\Domain\Entities\Evidence;
use Modules\Ocop\Evidence\Domain\Entities\EvidenceVersion;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceLinkModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;

class EvidenceUploadService
{
    public function __construct(
        private readonly OcopApplicationService $applicationService,
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly UploadedFileSecurityValidator $fileValidator = new UploadedFileSecurityValidator,
        private readonly ?MalwareScanGuard $malwareScanGuard = null
    ) {}

    public function uploadEvidence(UploadEvidenceDTO $dto): EvidenceModel
    {
        $app = null;
        if ($dto->applicationId) {
            $app = $this->applicationService->getApplicationById($dto->applicationId);
            $domainApp = new OcopApplication(
                id: $app->id,
                cooperativeId: $app->cooperative_id,
                productId: $app->product_id,
                criteriaVersionId: $app->criteria_version_id,
                applicationNumber: $app->application_number,
                applicationType: $app->application_type,
                status: $app->status
            );
            $domainApp->assertEditable();
            $cooperativeId = $app->cooperative_id;
        } else {
            $cooperativeId = $this->tenantContext->getCooperativeId();
            if (empty($cooperativeId)) {
                throw new DomainException('Cần xác định Hợp tác xã trước khi tải lên Kho minh chứng', 'TENANT_REQUIRED', null, 400);
            }
        }

        $file = $dto->file;
        $scanGuard = $this->malwareScanGuard ?? app(MalwareScanGuard::class);
        $scanGuard->assertUploadedFileClean($file, $cooperativeId, 'Evidence', $app?->id);

        $validatedFile = $this->fileValidator->validateEvidenceFile($file);
        $mimeType = $validatedFile['mime_type'];
        $fileSize = $validatedFile['file_size'];
        $extension = $validatedFile['extension'];
        $safeOriginalName = $validatedFile['safe_original_name'];
        $uploaderId = auth()->check() ? auth()->id() : null;

        // Validate MIME type & file size invariants via Domain Entity construct check
        new EvidenceVersion(
            id: (string) Str::uuid(),
            evidenceId: (string) Str::uuid(),
            versionNumber: 1,
            fileReference: 'temp',
            fileName: $safeOriginalName,
            checksum: 'temp',
            mimeType: $mimeType,
            fileSize: $fileSize,
            uploadedBy: $uploaderId ?: 'SYSTEM'
        );

        $domainEvidence = new Evidence(
            id: (string) Str::uuid(),
            applicationId: $app?->id,
            title: $dto->title,
            evidenceType: $dto->evidenceType,
            sourceType: 'UPLOAD',
            status: 'ACTIVE',
            cooperativeId: $cooperativeId,
            validFrom: $dto->validFrom,
            validTo: $dto->validTo
        );

        // Calculate SHA-256 checksum
        $checksum = hash_file('sha256', $file->getRealPath());

        // Store file in private storage disk with canonical verified extension & UUID key
        $folder = $app ? "evidences/{$app->id}" : "evidences/vault/{$cooperativeId}";
        $storagePath = "{$folder}/".(string) Str::uuid().".{$extension}";
        $disk = config('filesystems.evidence_disk', 'local');
        Storage::disk($disk)->put($storagePath, file_get_contents($file->getRealPath()));

        $evidenceModel = EvidenceModel::create([
            'id' => $domainEvidence->id,
            'cooperative_id' => $cooperativeId,
            'application_id' => $domainEvidence->applicationId,
            'title' => $domainEvidence->title,
            'evidence_type' => $domainEvidence->evidenceType,
            'semantic_tag' => $dto->semanticTag ?: $this->deriveSemanticTag($dto->evidenceType, $dto->title),
            'legal_reference' => $dto->legalReference,
            'metadata' => $dto->metadata,
            'source_type' => $domainEvidence->sourceType,
            'status' => $domainEvidence->status,
            'valid_from' => $domainEvidence->validFrom,
            'valid_to' => $domainEvidence->validTo,
            'uploaded_by' => $uploaderId,
        ]);

        $versionModel = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $evidenceModel->id,
            'version_number' => 1,
            'file_reference' => $storagePath,
            'file_name' => $safeOriginalName,
            'checksum' => $checksum,
            'mime_type' => $mimeType,
            'file_size' => $fileSize,
            'uploaded_by' => $uploaderId ?: 'SYSTEM',
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
        ]);

        $evidenceModel->update(['current_version_id' => $versionModel->id]);

        if ($dto->indicatorId) {
            $indicator = $this->resolveIndicator($dto->indicatorId, $app?->criteria_version_id);
            if ($indicator) {
                EvidenceLinkModel::firstOrCreate(
                    ['evidence_id' => $evidenceModel->id, 'indicator_id' => $indicator->id],
                    ['relevance' => 'HIGH', 'created_by' => $uploaderId ?: 'SYSTEM', 'created_at' => now()]
                );
            }
        }

        $this->auditService->log(
            action: 'EVIDENCE_UPLOADED',
            entityType: 'Evidence',
            entityId: $evidenceModel->id,
            after: $evidenceModel->toArray(),
            cooperativeId: $cooperativeId
        );

        return $evidenceModel->load(['currentVersion', 'versions.uploader', 'indicators', 'application.product', 'uploader']);
    }

    public function attachFromVault(string $applicationId, string $sourceEvidenceId, ?string $indicatorId = null, ?string $note = null): EvidenceModel
    {
        $app = $this->applicationService->getApplicationById($applicationId);
        $domainApp = new OcopApplication(
            id: $app->id,
            cooperativeId: $app->cooperative_id,
            productId: $app->product_id,
            criteriaVersionId: $app->criteria_version_id,
            applicationNumber: $app->application_number,
            applicationType: $app->application_type,
            status: $app->status
        );
        $domainApp->assertEditable();

        $source = EvidenceModel::withoutTenantScope()->with(['currentVersion', 'indicators', 'application' => fn ($q) => $q->withoutTenantScope()])->find($sourceEvidenceId);
        if (!$source) {
            throw new DomainException('Tài liệu nguồn trong Kho minh chứng không tồn tại', 'EVIDENCE_NOT_FOUND', null, 404);
        }

        $sourceCoopId = $source->cooperative_id ?: $source->application?->cooperative_id;
        if (!$sourceCoopId || $sourceCoopId !== $app->cooperative_id) {
            throw new DomainException('Bạn không có quyền sử dụng minh chứng của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        $sourceVer = $source->currentVersion;
        if (!$sourceVer) {
            throw new DomainException('Tài liệu nguồn chưa có phiên bản file vật lý', 'EVIDENCE_FILE_MISSING', null, 400);
        }

        $actorId = auth()->check() ? auth()->id() : null;

        $attached = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $app->cooperative_id,
            'application_id' => $app->id,
            'source_evidence_id' => $source->id,
            'title' => $source->title,
            'evidence_type' => $source->evidence_type,
            'semantic_tag' => $source->semantic_tag,
            'legal_reference' => $source->legal_reference,
            'metadata' => $source->metadata,
            'source_type' => 'VAULT_ATTACH',
            'status' => 'ACTIVE',
            'valid_from' => $source->valid_from,
            'valid_to' => $source->valid_to,
            'uploaded_by' => $actorId,
        ]);

        $versionModel = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $attached->id,
            'version_number' => 1,
            'file_reference' => $sourceVer->file_reference,
            'file_name' => $sourceVer->file_name,
            'checksum' => $sourceVer->checksum,
            'mime_type' => $sourceVer->mime_type,
            'file_size' => $sourceVer->file_size,
            'uploaded_by' => $actorId ?: $sourceVer->uploaded_by,
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
            'extracted_snapshot' => $sourceVer->extracted_snapshot,
        ]);

        $attached->update(['current_version_id' => $versionModel->id]);

        $targetIndicatorCodeOrId = $indicatorId ?: $source->indicators->first()?->id;
        if ($targetIndicatorCodeOrId) {
            $indicator = $this->resolveIndicator($targetIndicatorCodeOrId, $app->criteria_version_id);
            if ($indicator) {
                EvidenceLinkModel::firstOrCreate(
                    ['evidence_id' => $attached->id, 'indicator_id' => $indicator->id],
                    ['relevance' => 'HIGH', 'note' => $note, 'created_by' => $actorId ?: 'SYSTEM', 'created_at' => now()]
                );
            }
        } elseif (!empty($source->semantic_tag) && !empty($app->criteria_version_id)) {
            // Policy-agnostic auto-mapping: match source semantic_tag to indicators in the target dossier's criteria version
            $tagUpper = strtoupper((string) $source->semantic_tag);
            $versionIndicators = IndicatorModel::whereHas('criterion.group', function ($q) use ($app) {
                $q->where('criteria_version_id', $app->criteria_version_id);
            })->get();

            foreach ($versionIndicators as $ind) {
                $reqTags = array_map('strtoupper', (array) ($ind->required_evidence_tags ?? []));
                if (in_array($tagUpper, $reqTags, true)) {
                    EvidenceLinkModel::firstOrCreate(
                        ['evidence_id' => $attached->id, 'indicator_id' => $ind->id],
                        ['relevance' => 'HIGH', 'note' => $note ?: 'Tự động ánh xạ theo semantic_tag từ Kho dùng chung', 'created_by' => $actorId ?: 'SYSTEM', 'created_at' => now()]
                    );
                }
            }
        }

        $this->auditService->log(
            action: 'EVIDENCE_ATTACHED_FROM_VAULT',
            entityType: 'Evidence',
            entityId: $attached->id,
            after: $attached->toArray(),
            cooperativeId: $app->cooperative_id
        );

        return $attached->load(['currentVersion', 'versions.uploader', 'indicators', 'application.product', 'uploader']);
    }

    public function deleteEvidence(string $evidenceId): void
    {
        $evidence = EvidenceModel::withoutTenantScope()
            ->with([
                'application' => fn ($q) => $q->withoutTenantScope(),
                'versions',
                'indicators',
            ])
            ->find($evidenceId);

        if (!$evidence) {
            throw new DomainException('Minh chứng không tồn tại trong hệ thống', 'EVIDENCE_NOT_FOUND', null, 404);
        }

        $coopId = $evidence->cooperative_id ?: $evidence->application?->cooperative_id;
        if ($this->tenantContext->hasTenant() && (!$coopId || $coopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException('Bạn không có quyền xóa minh chứng của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        if ($evidence->application) {
            $app = $evidence->application;
            $domainApp = new OcopApplication(
                id: $app->id,
                cooperativeId: $app->cooperative_id,
                productId: $app->product_id,
                criteriaVersionId: $app->criteria_version_id,
                applicationNumber: $app->application_number,
                applicationType: $app->application_type,
                status: $app->status
            );
            $domainApp->assertEditable();
        }

        // Prevent deleting vault evidence currently referenced by a submitted/locked dossier copy
        $lockedDerivativeExists = EvidenceModel::withoutTenantScope()
            ->where('source_evidence_id', $evidence->id)
            ->whereHas('application', fn ($q) => $q->withoutGlobalScope('tenant')->whereNotIn('status', ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION']))
            ->exists();
        if ($lockedDerivativeExists) {
            throw new DomainException(
                'Minh chứng đang được đính kèm trong hồ sơ OCOP đã nộp/khóa, không thể xóa.',
                'EVIDENCE_LOCKED_IN_SUBMITTED_DOSSIER',
                null,
                409
            );
        }

        $before = $evidence->toArray();
        $filesToDelete = [];

        DB::transaction(function () use ($evidence, $before, $coopId, &$filesToDelete): void {
            foreach ($evidence->versions as $version) {
                if (!empty($version->file_reference)) {
                    $stillReferenced = EvidenceVersionModel::where('file_reference', $version->file_reference)
                        ->where('evidence_id', '!=', $evidence->id)
                        ->exists();
                    if (!$stillReferenced) {
                        $filesToDelete[] = $version->file_reference;
                    }
                }
            }

            EvidenceLinkModel::where('evidence_id', $evidence->id)->delete();
            $evidence->update(['current_version_id' => null]);
            EvidenceVersionModel::where('evidence_id', $evidence->id)->delete();
            $evidence->delete();

            $this->auditService->log(
                action: 'EVIDENCE_DELETED',
                entityType: 'Evidence',
                entityId: $evidence->id,
                before: $before,
                cooperativeId: $coopId
            );
        });

        $disk = config('filesystems.evidence_disk', 'local');
        foreach ($filesToDelete as $fileRef) {
            Storage::disk($disk)->delete($fileRef);
        }
    }

    private function resolveIndicator(string $indicatorIdOrCode, ?string $criteriaVersionId): ?IndicatorModel
    {
        $query = IndicatorModel::query();
        if ($criteriaVersionId) {
            $query->whereHas('criterion.group', function ($q) use ($criteriaVersionId) {
                $q->where('criteria_version_id', $criteriaVersionId);
            });
        }

        return Str::isUuid($indicatorIdOrCode)
            ? (clone $query)->where('id', $indicatorIdOrCode)->first()
            : (clone $query)->where('code', $indicatorIdOrCode)->first();
    }

    /**
     * Tag ngữ nghĩa mặc định theo loại minh chứng; dùng để lọc/ghép chỉ tiêu mà không đoán cứng mã TC-*.
     */
    private function deriveSemanticTag(string $evidenceType, ?string $title): ?string
    {
        $type = strtoupper(trim($evidenceType));
        $mapping = [
            'CERTIFICATE' => 'QUALITY_CERTIFICATE',
            'LAB_REPORT' => 'LAB_TEST_RESULT',
            'PROCESS_PHOTO' => 'PROCESS_RECORD',
            'LEGAL_DOCUMENT' => 'LEGAL_DOCUMENT',
        ];

        return $mapping[$type] ?? null;
    }
}
