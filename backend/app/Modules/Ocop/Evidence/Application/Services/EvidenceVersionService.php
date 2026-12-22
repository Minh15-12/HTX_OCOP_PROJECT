<?php

namespace Modules\Ocop\Evidence\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Dossier\Domain\Entities\OcopApplication;
use Modules\Ocop\Evidence\Application\DTOs\ReplaceEvidenceVersionDTO;
use Modules\Ocop\Evidence\Domain\Entities\EvidenceVersion;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;

class EvidenceVersionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly UploadedFileSecurityValidator $fileValidator = new UploadedFileSecurityValidator,
        private readonly ?MalwareScanGuard $malwareScanGuard = null
    ) {}

    public function getEvidenceById(string $id): EvidenceModel
    {
        $evidence = EvidenceModel::withoutTenantScope()->with([
            'application' => fn ($q) => $q->withoutTenantScope()->with('product'),
            'currentVersion',
            'versions.uploader',
            'indicators',
            'verifiedUser',
            'uploader',
            'reusedCopies.application',
        ])->withCount('reusedCopies')->find($id);

        if (!$evidence) {
            throw new DomainException('Minh chứng không tồn tại trong hệ thống', 'EVIDENCE_NOT_FOUND', null, 404);
        }

        $coopId = $evidence->cooperative_id ?: $evidence->application?->cooperative_id;
        if ($this->tenantContext->hasTenant() && (!$coopId || $coopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException('Bạn không có quyền truy cập minh chứng của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        return $evidence;
    }

    public function replaceVersion(ReplaceEvidenceVersionDTO $dto): EvidenceModel
    {
        $evidence = $this->getEvidenceById($dto->evidenceId);
        $app = $evidence->application;
        $coopId = $evidence->cooperative_id ?: $app?->cooperative_id;

        if ($app) {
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

        if (trim($dto->replacementReason) === '') {
            throw new DomainException('Lý do thay thế phiên bản minh chứng không được để trống', 'REPLACEMENT_REASON_REQUIRED', null, 400);
        }

        $file = $dto->file;
        $scanGuard = $this->malwareScanGuard ?? app(MalwareScanGuard::class);
        $scanGuard->assertUploadedFileClean($file, $coopId, 'EvidenceVersion', $evidence->id);

        $validatedFile = $this->fileValidator->validateEvidenceFile($file);
        $mimeType = $validatedFile['mime_type'];
        $fileSize = $validatedFile['file_size'];
        $extension = $validatedFile['extension'];
        $safeOriginalName = $validatedFile['safe_original_name'];
        $uploaderId = auth()->check() ? auth()->id() : null;

        $nextVersionNumber = (int) $evidence->versions()->max('version_number') + 1;

        new EvidenceVersion(
            id: (string) Str::uuid(),
            evidenceId: $evidence->id,
            versionNumber: $nextVersionNumber,
            fileReference: 'temp',
            fileName: $safeOriginalName,
            checksum: 'temp',
            mimeType: $mimeType,
            fileSize: $fileSize,
            uploadedBy: $uploaderId ?: 'SYSTEM',
            replacementReason: $dto->replacementReason
        );

        $checksum = hash_file('sha256', $file->getRealPath());

        $folder = $app ? "evidences/{$app->id}" : "evidences/vault/{$coopId}";
        $storagePath = "{$folder}/".(string) Str::uuid().".{$extension}";
        $disk = config('filesystems.evidence_disk', 'local');
        Storage::disk($disk)->put($storagePath, file_get_contents($file->getRealPath()));

        // Mark prior active/verified versions as SUPERSEDED (keep REJECTED intact per BR-VERSION-002)
        EvidenceVersionModel::where('evidence_id', $evidence->id)
            ->whereIn('status', ['ACTIVE', 'VERIFIED'])
            ->update(['status' => 'SUPERSEDED']);

        $newVersion = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $evidence->id,
            'version_number' => $nextVersionNumber,
            'file_reference' => $storagePath,
            'file_name' => $safeOriginalName,
            'checksum' => $checksum,
            'mime_type' => $mimeType,
            'file_size' => $fileSize,
            'uploaded_by' => $uploaderId ?: 'SYSTEM',
            'uploaded_at' => now(),
            'replacement_reason' => $dto->replacementReason,
            'status' => 'ACTIVE',
        ]);

        $before = $evidence->toArray();
        $updates = [
            'current_version_id' => $newVersion->id,
            'status' => 'ACTIVE',
            'verified_by' => null,
            'verified_at' => null,
            'rejection_reason' => null,
            'uploaded_by' => $uploaderId ?: $evidence->uploaded_by,
        ];
        if ($dto->validFrom !== null) {
            $updates['valid_from'] = $dto->validFrom;
        }
        if ($dto->validTo !== null) {
            $updates['valid_to'] = $dto->validTo;
        }
        if ($dto->legalReference !== null) {
            $updates['legal_reference'] = $dto->legalReference;
        }

        $evidence->update($updates);

        $this->auditService->log(
            action: 'EVIDENCE_REPLACED',
            entityType: 'Evidence',
            entityId: $evidence->id,
            before: $before,
            after: $evidence->toArray(),
            cooperativeId: $coopId
        );

        return $evidence->fresh(['currentVersion', 'versions.uploader', 'indicators', 'application']);
    }
}
