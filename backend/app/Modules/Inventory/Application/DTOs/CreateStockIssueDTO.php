<?php

namespace Modules\Inventory\Application\DTOs;

use App\Shared\Application\DTOs\BaseDTO;

class CreateStockIssueDTO extends BaseDTO
{
    /**
     * @param  StockIssueLineDTO[]  $lines
     */
    public function __construct(
        public readonly string $issueDate,
        public readonly array $lines,
        public readonly ?string $memberId = null,
        public readonly ?string $cropSeasonId = null,
        public readonly ?string $purpose = null,
        public readonly ?string $customIssueNumber = null,
        public readonly ?string $cooperativeId = null,
        public readonly bool $isCredit = false,
        public readonly ?string $warehouseId = null,
        public readonly ?string $issueType = null,
        public readonly string $fundChannel = 'CASH_111',
        public readonly bool $autoSubmit = false
    ) {}
}
