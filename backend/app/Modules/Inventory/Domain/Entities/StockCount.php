<?php

namespace Modules\Inventory\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;

class StockCount
{
    public function __construct(
        public readonly string $id,
        public readonly string $cooperativeId,
        public readonly string $countNumber,
        public readonly string $countDate,
        public string $status = 'DRAFT',
        public readonly ?array $scope = null,
        public readonly ?string $reason = null,
        public readonly ?string $createdBy = null,
        public ?string $approvedBy = null
    ) {}

    public function complete(): void
    {
        if ($this->status !== 'DRAFT') {
            throw new DomainException('Chỉ phiếu kiểm kê ở trạng thái DRAFT mới có thể hoàn thành', 'INVALID_COUNT_STATE');
        }
        $this->status = 'COMPLETED';
    }

    public function approve(string $userId): void
    {
        if ($this->status === 'APPROVED') {
            return; // Idempotent approval
        }
        if ($this->status !== 'COMPLETED') {
            throw new DomainException('Phiếu kiểm kê phải được hoàn thành kiểm đếm (COMPLETED) trước khi phê duyệt', 'INVALID_COUNT_STATE', null, 422);
        }
        $this->status = 'APPROVED';
        $this->approvedBy = $userId;
    }

    public function cancel(): void
    {
        if (!in_array($this->status, ['DRAFT', 'COMPLETED'], true)) {
            throw new DomainException('Chỉ có thể hủy phiếu kiểm kê chưa phê duyệt chốt sổ', 'INVALID_COUNT_STATE', null, 422);
        }
        $this->status = 'CANCELLED';
    }
}
