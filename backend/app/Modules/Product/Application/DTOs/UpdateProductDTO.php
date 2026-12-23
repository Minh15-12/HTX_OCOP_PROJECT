<?php

namespace Modules\Product\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class UpdateProductDTO extends BaseDTO
{
    public function __construct(
        public readonly ?string $productName = null,
        public readonly ?string $category = null,
        public readonly ?string $productGroupCode = null,
        public readonly ?array $specification = null,
        public readonly ?string $brand = null,
        public readonly ?string $pucCode = null,
        public readonly ?string $productionUnitId = null,
        public readonly ?array $productionUnitIds = null,
        public readonly ?string $farmPlotId = null,
        public readonly ?array $farmPlotIds = null,
        public readonly ?string $gtinBarcode = null,
        public readonly ?string $standardApplied = null,
        public readonly ?string $productStory = null,
        public readonly ?string $ocopStatus = null,
        public readonly ?string $decisionNumber = null,
        public readonly ?string $decisionDate = null,
        public readonly ?string $expiryDate = null,
        public readonly ?string $dossierId = null,
        public readonly ?array $qualityInformation = null,
        public readonly ?string $status = null,
        public readonly bool $hasProductionUnitId = false,
        public readonly bool $hasProductionUnitIds = false,
        public readonly bool $hasFarmPlotId = false,
        public readonly bool $hasFarmPlotIds = false,
        public readonly bool $hasProductGroupCode = false
    ) {}
}
