<?php

namespace Modules\Ocop\Dossier\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class CreateOcopApplicationDTO extends BaseDTO
{
    public function __construct(
        public readonly string $productId,
        public readonly string $criteriaVersionId,
        public readonly string $applicationType = 'NEW',
        public readonly ?string $customApplicationNumber = null,
        public readonly int $targetStar = 4,
        public readonly ?int $evalYear = null,
        public readonly ?string $evalBatch = null,
        public readonly string $evalLevel = 'PROVINCE',
        public readonly ?string $submissionDeadline = null,
        public readonly ?array $rawMaterialInfo = null,
        public readonly ?array $extraFields = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            productId: (string) ($data['product_id'] ?? ''),
            criteriaVersionId: (string) ($data['criteria_version_id'] ?? ''),
            applicationType: isset($data['application_type']) ? (string) $data['application_type'] : 'NEW',
            customApplicationNumber: isset($data['application_number']) ? (string) $data['application_number'] : null,
            targetStar: isset($data['target_star']) ? (int) $data['target_star'] : 4,
            evalYear: isset($data['eval_year']) ? (int) $data['eval_year'] : (int) date('Y'),
            evalBatch: isset($data['eval_batch']) ? (string) $data['eval_batch'] : null,
            evalLevel: isset($data['eval_level']) ? (string) $data['eval_level'] : 'PROVINCE',
            submissionDeadline: isset($data['submission_deadline']) ? (string) $data['submission_deadline'] : null,
            rawMaterialInfo: isset($data['raw_material_info']) && is_array($data['raw_material_info']) ? $data['raw_material_info'] : null,
            extraFields: isset($data['extra_fields']) && is_array($data['extra_fields']) ? $data['extra_fields'] : null
        );
    }
}
