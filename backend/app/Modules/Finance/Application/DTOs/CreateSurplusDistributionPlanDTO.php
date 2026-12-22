<?php

namespace Modules\Finance\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class CreateSurplusDistributionPlanDTO extends BaseDTO
{
    public function __construct(
        public readonly int $financialYear,
        public readonly float $totalSurplus,
        public readonly float $distributableSurplus,
        public readonly float $capitalWeight = 30.0,
        public readonly float $serviceUsageWeight = 70.0,
        public readonly ?string $customPlanCode = null,
        public readonly ?string $cooperativeId = null,
        public readonly bool $isManualOverride = false,
        public readonly ?string $adjustmentReason = null,
        public readonly ?float $reserveFundRate = null,
        public readonly float $developmentFundRate = 0.0,
        public readonly float $welfareFundRate = 0.0,
        public readonly ?float $internalServiceSurplus = null,
        public readonly ?float $externalServiceSurplus = null,
        public readonly float $corporateTaxAmount = 0.0,
        public readonly string $accountingBasis = 'CASH_FLOW',
        public readonly bool $autoDeductOverdueDebt = false,
        public readonly ?string $resolutionNumber = null,
        public readonly ?string $resolutionDate = null
    ) {}
}
