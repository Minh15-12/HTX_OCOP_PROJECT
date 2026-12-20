<?php

namespace Modules\Ocop\Evidence\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;
use Illuminate\Http\UploadedFile;

class UploadEvidenceDTO extends BaseDTO
{
    public function __construct(
        public readonly ?string $applicationId,
        public readonly string $title,
        public readonly string $evidenceType,
        public readonly UploadedFile $file,
        public readonly ?string $validFrom = null,
        public readonly ?string $validTo = null,
        public readonly ?string $indicatorId = null,
        public readonly ?string $semanticTag = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            applicationId: !empty($data['application_id']) ? (string) $data['application_id'] : null,
            title: (string) ($data['title'] ?? ''),
            evidenceType: (string) ($data['evidence_type'] ?? ''),
            file: $data['file'],
            validFrom: !empty($data['valid_from']) ? (string) $data['valid_from'] : null,
            validTo: !empty($data['valid_to']) ? (string) $data['valid_to'] : null,
            indicatorId: !empty($data['indicator_id']) ? (string) $data['indicator_id'] : null,
            semanticTag: !empty($data['semantic_tag']) ? (string) $data['semantic_tag'] : null
        );
    }
}
