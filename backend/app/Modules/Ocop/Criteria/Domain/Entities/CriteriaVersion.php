<?php

namespace Modules\Ocop\Criteria\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;

class CriteriaVersion
{
    public function __construct(
        public readonly string $id,
        public readonly string $versionCode,
        public readonly string $name,
        public readonly ?string $effectiveFrom = null,
        public readonly ?string $effectiveTo = null,
        public readonly ?array $sourceReference = null,
        public string $status = 'DRAFT'
    ) {
        if (trim($this->versionCode) === '') {
            throw new DomainException('Mã phiên bản bộ tiêu chí không được để trống', 'EMPTY_VERSION_CODE');
        }
        if (trim($this->name) === '') {
            throw new DomainException('Tên phiên bản bộ tiêu chí không được để trống', 'EMPTY_VERSION_NAME');
        }
    }

    public function isDraft(): bool
    {
        return $this->status === 'DRAFT';
    }

    public function isPublished(): bool
    {
        return $this->status === 'PUBLISHED' || $this->status === 'ACTIVE';
    }

    public function isArchived(): bool
    {
        return $this->status === 'ARCHIVED' || $this->status === 'RETIRED';
    }

    public function assertEditable(): void
    {
        if (!$this->isDraft()) {
            throw new DomainException(
                "Phiên bản bộ tiêu chí đang ở trạng thái {$this->status} và không thể chỉnh sửa",
                'CRITERIA_VERSION_IMMUTABLE',
                null,
                400
            );
        }
    }

    public function assertArchivable(): void
    {
        if (!$this->isPublished()) {
            throw new DomainException(
                'Chỉ phiên bản ở trạng thái PUBLISHED mới có thể lưu trữ (ARCHIVED)',
                'CRITERIA_VERSION_NOT_ARCHIVABLE',
                null,
                400
            );
        }
    }

    public function assertDeletable(): void
    {
        if (!$this->isDraft()) {
            throw new DomainException(
                'Chỉ có thể xóa phiên bản bộ tiêu chí ở trạng thái DRAFT',
                'CRITERIA_VERSION_NOT_DELETABLE',
                null,
                409
            );
        }
    }

    public function publish(float $totalScore): void
    {
        $this->assertEditable();

        if (abs($totalScore - 100.00) > 0.001) {
            throw new DomainException(
                "Tổng điểm tối đa của bộ tiêu chí phải bằng đúng 100.00 (hiện tại: {$totalScore})",
                'TOTAL_SCORE_INVALID',
                null,
                400
            );
        }

        $this->status = 'PUBLISHED';
    }

    public function archive(): void
    {
        $this->assertArchivable();
        $this->status = 'ARCHIVED';
    }

    public function retire(): void
    {
        $this->status = 'ARCHIVED';
    }
}
