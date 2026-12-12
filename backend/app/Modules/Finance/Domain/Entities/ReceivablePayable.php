<?php

namespace Modules\Finance\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;

class ReceivablePayable
{
    public function __construct(
        public readonly string $id,
        public readonly string $cooperativeId,
        public readonly string $debtCode,
        public readonly string $debtType,
        public readonly string $counterpartyType,
        public readonly string $counterpartyName,
        public readonly float $originalAmount,
        public float $outstandingAmount,
        public readonly string $dueDate,
        public string $status = 'OPEN',
        public readonly ?string $counterpartyId = null,
        public readonly ?string $description = null
    ) {
        if (!in_array($this->debtType, ['RECEIVABLE', 'PAYABLE'], true)) {
            throw new DomainException('Loại công nợ phải là RECEIVABLE hoặc PAYABLE', 'INVALID_DEBT_TYPE');
        }
        if ($this->originalAmount <= 0) {
            throw new DomainException('Số tiền nợ gốc phải lớn hơn 0', 'INVALID_DEBT_AMOUNT');
        }
        if ($this->outstandingAmount < 0 || $this->outstandingAmount > $this->originalAmount) {
            throw new DomainException('Dư nợ còn lại không hợp lệ', 'INVALID_OUTSTANDING_AMOUNT');
        }
    }

    public function applySettlement(float $amount): void
    {
        if (in_array($this->status, ['SETTLED', 'PAID', 'CANCELLED', 'WRITTEN_OFF'], true)) {
            throw new DomainException("Khoản công nợ [{$this->debtCode}] đã đóng ({$this->status}), không thể thanh toán thêm", 'DEBT_ALREADY_CLOSED', null, 422);
        }

        $amountFixed = number_format($amount, 2, '.', '');
        $outstandingFixed = number_format($this->outstandingAmount, 2, '.', '');

        if ((float) $amountFixed <= 0) {
            throw new DomainException('Số tiền thanh toán cấn trừ nợ phải lớn hơn 0', 'INVALID_SETTLEMENT_AMOUNT');
        }

        $compare = function_exists('bccomp')
            ? bccomp($amountFixed, $outstandingFixed, 2)
            : ((float) $amountFixed <=> (float) $outstandingFixed);

        if ($compare > 0) {
            throw new DomainException("Số tiền thanh toán [{$amount}] vượt quá dư nợ còn lại [{$this->outstandingAmount}]", 'OVER_SETTLEMENT_VIOLATION');
        }

        $remainingFixed = function_exists('bcsub')
            ? bcsub($outstandingFixed, $amountFixed, 2)
            : number_format((float) $outstandingFixed - (float) $amountFixed, 2, '.', '');

        $this->outstandingAmount = max(0.0, (float) $remainingFixed);

        $isZero = function_exists('bccomp')
            ? bccomp($remainingFixed, '0.00', 2) <= 0
            : $this->outstandingAmount <= 0.0;

        if ($isZero) {
            $this->outstandingAmount = 0.0;
            $this->status = 'SETTLED';
        } else {
            $this->status = 'PARTIALLY_SETTLED';
        }
    }
}
