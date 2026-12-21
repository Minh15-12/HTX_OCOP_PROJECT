<?php

namespace Modules\Finance\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;

class SurplusDistributionPlan
{
    public const STATUS_DRAFT = 'DRAFT';

    public const STATUS_SUBMITTED = 'SUBMITTED';

    public const STATUS_APPROVED = 'APPROVED';

    public const STATUS_REJECTED = 'REJECTED';

    public const STATUS_EXECUTED = 'EXECUTED';

    public const STATUS_CANCELLED = 'CANCELLED';

    public function __construct(
        public readonly string $id,
        public readonly string $cooperativeId,
        public readonly string $planCode,
        public readonly int $financialYear,
        public readonly float $totalSurplus,
        public readonly float $distributableSurplus,
        public readonly float $capitalWeight = 30.0,
        public readonly float $serviceUsageWeight = 70.0,
        public string $status = self::STATUS_DRAFT,
        public readonly ?string $createdBy = null,
        public ?string $approvedBy = null
    ) {
        if ($this->totalSurplus <= 0) {
            throw new DomainException('Tổng thặng dư phải lớn hơn 0', 'INVALID_TOTAL_SURPLUS', null, 422);
        }
        if ($this->distributableSurplus <= 0 || $this->distributableSurplus > $this->totalSurplus) {
            throw new DomainException('Thặng dư được phép phân phối không hợp lệ', 'INVALID_DISTRIBUTABLE_SURPLUS', null, 422);
        }
        if (abs(($this->capitalWeight + $this->serviceUsageWeight) - 100.0) > 0.01) {
            throw new DomainException('Tổng trọng số phân phối theo Vốn và Dịch vụ phải bằng 100%', 'INVALID_WEIGHT_SUM', null, 422);
        }
    }

    public function assertEditable(): void
    {
        if (!in_array($this->status, [self::STATUS_DRAFT, self::STATUS_REJECTED], true)) {
            throw new DomainException(
                'Chỉ phương án ở trạng thái DRAFT hoặc REJECTED mới được chỉnh sửa hoặc tính lại',
                'INVALID_PLAN_STATE',
                null,
                422
            );
        }
    }

    public function submit(): void
    {
        if (!in_array($this->status, [self::STATUS_DRAFT, self::STATUS_REJECTED], true)) {
            throw new DomainException(
                'Chỉ phương án phân phối DRAFT hoặc REJECTED mới có thể gửi duyệt',
                'INVALID_PLAN_STATE',
                null,
                422
            );
        }
        $this->status = self::STATUS_SUBMITTED;
    }

    public function approve(string $userId): void
    {
        if ($this->status === self::STATUS_APPROVED) {
            return;
        }
        if ($this->status !== self::STATUS_SUBMITTED) {
            throw new DomainException('Phương án phân phối phải ở trạng thái SUBMITTED mới được duyệt', 'INVALID_PLAN_STATE', null, 422);
        }
        if ($this->createdBy !== null && $userId !== 'SYSTEM' && $this->createdBy === $userId) {
            throw new DomainException(
                'Vi phạm nguyên tắc Bất kiêm nhiệm (SoD): Người lập phương án không được tự phê duyệt!',
                'SEPARATION_OF_DUTIES_VIOLATION',
                null,
                403
            );
        }
        $this->status = self::STATUS_APPROVED;
        $this->approvedBy = $userId;
    }

    public function reject(string $userId, string $reason): void
    {
        if ($this->status !== self::STATUS_SUBMITTED) {
            throw new DomainException('Chỉ có thể từ chối phương án đang ở trạng thái SUBMITTED', 'INVALID_PLAN_STATE', null, 422);
        }
        if (trim($reason) === '') {
            throw new DomainException('Vui lòng nhập lý do từ chối phương án phân phối thặng dư', 'REJECTION_REASON_REQUIRED', null, 422);
        }
        if ($this->createdBy !== null && $userId !== 'SYSTEM' && $this->createdBy === $userId) {
            throw new DomainException(
                'Vi phạm nguyên tắc Bất kiêm nhiệm (SoD): Người lập phương án không được tự duyệt/từ chối phương án của chính mình!',
                'SEPARATION_OF_DUTIES_VIOLATION',
                null,
                403
            );
        }
        $this->status = self::STATUS_REJECTED;
    }

    public function cancel(string $reason): void
    {
        if (!in_array($this->status, [self::STATUS_DRAFT, self::STATUS_REJECTED], true)) {
            throw new DomainException(
                'Chỉ phương án ở trạng thái DRAFT hoặc REJECTED mới được phép hủy. Phương án đã duyệt hoặc đã thực thi bị khóa bất biến.',
                'INVALID_PLAN_STATE',
                null,
                422
            );
        }
        if (trim($reason) === '') {
            throw new DomainException('Vui lòng nhập lý do hủy phương án phân phối thặng dư', 'CANCELLATION_REASON_REQUIRED', null, 422);
        }
        $this->status = self::STATUS_CANCELLED;
    }
}
