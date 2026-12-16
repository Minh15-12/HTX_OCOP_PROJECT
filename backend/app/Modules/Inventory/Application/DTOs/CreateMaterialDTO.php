<?php

namespace Modules\Inventory\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class CreateMaterialDTO extends BaseDTO
{
    public function __construct(
        public readonly string $sku,
        public readonly string $name,
        public readonly string $category,
        public readonly string $unit,
        public readonly ?array $safetyInformation = null,
        public readonly float $reorderThreshold = 0.0,
        public readonly ?string $cooperativeId = null,
        public readonly ?string $accountCode = null,
        public readonly ?bool $isDurableTool = null,
        public readonly ?string $usageUnit = null,
        public readonly float $conversionFactor = 1.0,
        public readonly ?string $activeIngredientId = null
    ) {}
}
