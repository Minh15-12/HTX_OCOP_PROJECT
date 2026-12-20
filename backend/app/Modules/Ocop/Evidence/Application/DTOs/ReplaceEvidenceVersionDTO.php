<?php

namespace Modules\Ocop\Evidence\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;
use Illuminate\Http\UploadedFile;

class ReplaceEvidenceVersionDTO extends BaseDTO
{
    public function __construct(
        public readonly string $evidenceId,
        public readonly string $replacementReason,
        public readonly UploadedFile $file,
        public readonly ?string $validFrom = null,
        public readonly ?string $validTo = null,
        public readonly ?string $legalReference = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            evidenceId: (string) ($data['evidence_id'] ?? ''),
            replacementReason: (string) ($data['replacement_reason'] ?? ''),
            file: $data['file'],
            validFrom: !empty($data['valid_from']) ? (string) $data['valid_from'] : null,
            validTo: !empty($data['valid_to']) ? (string) $data['valid_to'] : null,
            legalReference: !empty($data['legal_reference']) ? (string) $data['legal_reference'] : null
        );
    }
}
