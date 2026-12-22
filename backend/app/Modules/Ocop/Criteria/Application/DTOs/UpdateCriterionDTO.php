<?php

namespace Modules\Ocop\Criteria\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class UpdateCriterionDTO extends BaseDTO
{
    public function __construct(
        public readonly ?string $code = null,
        public readonly ?string $name = null,
        public readonly ?string $description = null,
        public readonly ?float $maxScore = null,
        public readonly ?bool $mandatory = null,
        public readonly ?int $displayOrder = null
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            code: isset($data['code']) ? trim((string) $data['code']) : null,
            name: isset($data['name']) ? trim((string) $data['name']) : null,
            description: array_key_exists('description', $data) ? ($data['description'] !== null ? (string) $data['description'] : null) : null,
            maxScore: isset($data['max_score']) ? (float) $data['max_score'] : null,
            mandatory: isset($data['mandatory']) ? (bool) $data['mandatory'] : null,
            displayOrder: isset($data['display_order']) ? (int) $data['display_order'] : null
        );
    }
}
