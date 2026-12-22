<?php

namespace Modules\Ocop\Criteria\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class UpdateCriteriaVersionDTO extends BaseDTO
{
    public function __construct(
        public readonly ?string $name = null,
        public readonly ?string $effectiveFrom = null,
        public readonly ?string $effectiveTo = null,
        public readonly ?array $sourceReference = null,
        public readonly ?string $frameworkId = null,
        public readonly ?string $productGroupCode = null,
        public readonly ?array $starThresholds = null,
        public readonly ?array $evidenceChecklistSchema = null,
        public readonly ?array $customFieldsSchema = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            name: isset($data['name']) ? (string) $data['name'] : null,
            effectiveFrom: isset($data['effective_from']) ? (string) $data['effective_from'] : null,
            effectiveTo: isset($data['effective_to']) ? (string) $data['effective_to'] : null,
            sourceReference: isset($data['source_reference']) && is_array($data['source_reference']) ? $data['source_reference'] : null,
            frameworkId: array_key_exists('framework_id', $data) && $data['framework_id'] !== null && trim((string) $data['framework_id']) !== '' ? trim((string) $data['framework_id']) : null,
            productGroupCode: isset($data['product_group_code']) ? (string) $data['product_group_code'] : null,
            starThresholds: isset($data['star_thresholds']) && is_array($data['star_thresholds']) ? $data['star_thresholds'] : null,
            evidenceChecklistSchema: array_key_exists('evidence_checklist_schema', $data) && is_array($data['evidence_checklist_schema']) ? $data['evidence_checklist_schema'] : null,
            customFieldsSchema: array_key_exists('custom_fields_schema', $data) && is_array($data['custom_fields_schema']) ? $data['custom_fields_schema'] : null
        );
    }
}
