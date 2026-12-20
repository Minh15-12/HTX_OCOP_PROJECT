<?php

namespace Modules\Ocop\Evidence\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;
use Modules\Ocop\Evidence\Domain\Support\EvidenceChecklistSchemaRegistry;

class Evidence
{
    public const ALLOWED_TYPES = EvidenceChecklistSchemaRegistry::ALLOWED_EVIDENCE_TYPES;

    public function __construct(
        public readonly string $id,
        public readonly ?string $applicationId,
        public readonly string $title,
        public readonly string $evidenceType,
        public readonly string $sourceType = 'UPLOAD',
        public string $status = 'ACTIVE',
        public ?string $currentVersionId = null,
        public ?string $verifiedBy = null,
        public ?string $verifiedAt = null,
        public readonly ?string $cooperativeId = null,
        public readonly ?string $validFrom = null,
        public readonly ?string $validTo = null,
        public ?string $rejectionReason = null
    ) {
        if (trim($this->title) === '') {
            throw new DomainException('Tiêu đề minh chứng không được để trống', 'EMPTY_EVIDENCE_TITLE');
        }
        if (!in_array($this->evidenceType, self::ALLOWED_TYPES, true)) {
            throw new DomainException("Loại minh chứng [{$this->evidenceType}] không hợp lệ", 'INVALID_EVIDENCE_TYPE');
        }
        if ($this->validFrom && $this->validTo && $this->validTo < $this->validFrom) {
            throw new DomainException(
                'Ngày hết hạn phải lớn hơn hoặc bằng ngày hiệu lực',
                'INVALID_VALIDITY_RANGE',
                null,
                400
            );
        }
    }

    public function verify(string $verifiedBy): void
    {
        $this->status = 'VERIFIED';
        $this->verifiedBy = $verifiedBy;
        $this->verifiedAt = now()->toIso8601String();
        $this->rejectionReason = null;
    }

    public function reject(string $verifiedBy, string $reason): void
    {
        if (trim($reason) === '') {
            throw new DomainException('Lý do từ chối minh chứng không được để trống', 'REJECTION_REASON_REQUIRED', null, 400);
        }

        $this->status = 'REJECTED';
        $this->verifiedBy = $verifiedBy;
        $this->verifiedAt = now()->toIso8601String();
        $this->rejectionReason = trim($reason);
    }
}
