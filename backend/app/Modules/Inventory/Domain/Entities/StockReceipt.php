<?php

namespace Modules\Inventory\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;

class StockReceipt
{
    public function __construct(
        public readonly string $id,
        public readonly string $cooperativeId,
        public readonly string $receiptNumber,
        public readonly string $receiptDate,
        public string $status = 'DRAFT',
        public readonly float $totalAmount = 0.0,
        public readonly ?array $supplierInformation = null,
        public readonly ?array $evidenceReference = null,
        public readonly ?string $createdBy = null,
        public ?string $approvedBy = null
    ) {}

    public function submit(): void
    {
        if ($this->status !== 'DRAFT') {
            throw new DomainException('Chỉ phiếu nhập kho ở trạng thái DRAFT mới có thể gửi duyệt', 'INVALID_RECEIPT_STATE');
        }
        $this->status = 'SUBMITTED';
    }

    public function approve(string $userId): void
    {
        if ($this->status === 'APPROVED') {
            return; // Idempotent approval
        }
        if ($this->status !== 'SUBMITTED') {
            throw new DomainException('Phiếu nhập kho phải được gửi duyệt (SUBMITTED) trước khi phê duyệt', 'INVALID_RECEIPT_STATE', null, 422);
        }
        $this->status = 'APPROVED';
        $this->approvedBy = $userId;
    }

    public function cancel(): void
    {
        if (!in_array($this->status, ['DRAFT', 'SUBMITTED'], true)) {
            throw new DomainException('Chỉ có thể hủy phiếu nhập kho chưa phê duyệt (DRAFT/SUBMITTED)', 'INVALID_RECEIPT_STATE', null, 422);
        }
        $this->status = 'CANCELLED';
    }
}
