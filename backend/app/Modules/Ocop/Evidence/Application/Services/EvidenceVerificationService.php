<?php

namespace Modules\Ocop\Evidence\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Gate;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Evidence\Application\DTOs\VerifyEvidenceDTO;
use Modules\Ocop\Evidence\Domain\Entities\Evidence;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;

class EvidenceVerificationService
{
    public function __construct(
        private readonly EvidenceVersionService $versionService,
        private readonly AuditService $auditService
    ) {}

    public function verifyOrReject(VerifyEvidenceDTO $dto): EvidenceModel
    {
        $evidence = $this->versionService->getEvidenceById($dto->evidenceId);
        $before = $evidence->toArray();

        $domainEntity = new Evidence(
            id: $evidence->id,
            applicationId: $evidence->application_id,
            title: $evidence->title,
            evidenceType: $evidence->evidence_type,
            sourceType: $evidence->source_type,
            status: $evidence->status,
            currentVersionId: $evidence->current_version_id,
            verifiedBy: $evidence->verified_by,
            verifiedAt: $evidence->verified_at?->toIso8601String()
        );

        $user = auth()->user();
        $verifierId = $user?->id ?: 'SYSTEM';

        if ($user) {
            if (!Gate::allows('OCOP_EVIDENCE.VERIFY') && !$user->hasRole('SYSTEM_ADMIN')) {
                $allowedVerifyRoles = [
                    'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR',
                    'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER',
                    'COUNCIL_MEMBER', 'COUNCIL_SECRETARY',
                    'COOP_ADMIN',
                ];
                $hasVerifyRole = false;
                foreach ($allowedVerifyRoles as $role) {
                    if ($user->hasRole($role)) {
                        $hasVerifyRole = true;
                        break;
                    }
                }
                if (!$hasVerifyRole) {
                    throw new DomainException(
                        'Vai trò của bạn không có thẩm quyền xác minh hoặc từ chối minh chứng',
                        'FORBIDDEN_ROLE',
                        null,
                        403
                    );
                }
            }

            // Separation of Duties: uploader cannot self-verify their own evidence
            $uploaderId = $evidence->uploaded_by ?: $evidence->currentVersion?->uploaded_by;
            if ($dto->status === 'VERIFIED' && !empty($uploaderId) && (string) $uploaderId === (string) $user->id) {
                throw new DomainException(
                    'Người tải lên minh chứng không được tự xác minh chính minh chứng đó (vi phạm phân tách trách nhiệm)',
                    'FORBIDDEN_SELF_VERIFICATION',
                    null,
                    403
                );
            }
        }

        if ($dto->status === 'VERIFIED') {
            $domainEntity->verify($verifierId);
            $action = 'EVIDENCE_VERIFIED';
        } else {
            $domainEntity->reject($verifierId, $dto->reason ?? '');
            $action = 'EVIDENCE_REJECTED';
        }

        $evidence->update([
            'status' => $domainEntity->status,
            'verified_by' => $domainEntity->verifiedBy,
            'verified_at' => $domainEntity->verifiedAt,
            'rejection_reason' => $domainEntity->rejectionReason,
        ]);

        if ($evidence->currentVersion) {
            $evidence->currentVersion->update(['status' => $domainEntity->status]);
        }

        $coopId = $evidence->cooperative_id ?: $evidence->application?->cooperative_id;

        $this->auditService->log(
            action: $action,
            entityType: 'Evidence',
            entityId: $evidence->id,
            before: $before,
            after: array_merge($evidence->toArray(), ['reason' => $dto->reason]),
            cooperativeId: $coopId
        );

        return $evidence->fresh(['currentVersion', 'versions.uploader', 'verifiedUser', 'indicators', 'application']);
    }
}
