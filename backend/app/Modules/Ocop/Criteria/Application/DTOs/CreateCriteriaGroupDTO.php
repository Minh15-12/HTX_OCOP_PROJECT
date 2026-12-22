<?php

namespace Modules\Ocop\Criteria\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class CreateCriteriaGroupDTO extends BaseDTO
{
    public function __construct(
        public readonly string $criteriaVersionId,
        public readonly string $code,
        public readonly string $name,
        public readonly ?string $description = null,
        public readonly ?int $displayOrder = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            criteriaVersionId: (string) ($data['criteria_version_id'] ?? ''),
            code: (string) ($data['code'] ?? ''),
            name: (string) ($data['name'] ?? ''),
            description: isset($data['description']) ? (string) $data['description'] : null,
            displayOrder: array_key_exists('display_order', $data) && $data['display_order'] !== null
                ? (int) $data['display_order']
                : null
        );
    }
}
