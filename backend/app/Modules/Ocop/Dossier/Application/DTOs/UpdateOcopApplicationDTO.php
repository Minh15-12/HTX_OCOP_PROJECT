<?php

namespace Modules\Ocop\Dossier\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class UpdateOcopApplicationDTO extends BaseDTO
{
    public function __construct(
        public readonly ?string $applicationType = null,
        public readonly ?int $targetStar = null,
        public readonly ?int $evalYear = null,
        public readonly ?string $evalBatch = null,
        public readonly ?string $evalLevel = null,
        public readonly ?string $submissionDeadline = null,
        public readonly ?string $communeConfirmationStatus = null,
        public readonly ?string $communeEvidenceId = null,
        public readonly ?array $rawMaterialInfo = null,
        public readonly ?array $extraFields = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            applicationType: isset($data['application_type']) ? (string) $data['application_type'] : null,
            targetStar: isset($data['target_star']) ? (int) $data['target_star'] : null,
            evalYear: isset($data['eval_year']) ? (int) $data['eval_year'] : null,
            evalBatch: isset($data['eval_batch']) ? (string) $data['eval_batch'] : null,
            evalLevel: isset($data['eval_level']) ? (string) $data['eval_level'] : null,
            submissionDeadline: isset($data['submission_deadline']) ? (string) $data['submission_deadline'] : null,
            communeConfirmationStatus: isset($data['commune_confirmation_status']) ? (string) $data['commune_confirmation_status'] : null,
            communeEvidenceId: isset($data['commune_evidence_id']) ? (string) $data['commune_evidence_id'] : null,
            rawMaterialInfo: isset($data['raw_material_info']) && is_array($data['raw_material_info']) ? $data['raw_material_info'] : null,
            extraFields: array_key_exists('extra_fields', $data) && is_array($data['extra_fields']) ? $data['extra_fields'] : null
        );
    }
}
