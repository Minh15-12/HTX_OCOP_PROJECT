<?php

namespace Modules\Product\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class CreateProductDTO extends BaseDTO
{
    public function __construct(
        public readonly string $productCode,
        public readonly string $productName,
        public readonly string $category,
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
        public readonly ?string $ocopStatus = 'CANDIDATE',
        public readonly ?string $decisionNumber = null,
        public readonly ?string $decisionDate = null,
        public readonly ?string $expiryDate = null,
        public readonly ?string $dossierId = null,
        public readonly ?array $qualityInformation = null,
        public readonly ?string $cooperativeId = null
    ) {}
}
