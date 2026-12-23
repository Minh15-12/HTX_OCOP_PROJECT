<?php

namespace Modules\Ocop\Dossier\Domain\Entities;

use App\Shared\Domain\Exceptions\DomainException;

class OcopApplication
{
    public function __construct(
        public readonly string $id,
        public readonly string $cooperativeId,
        public readonly string $productId,
        public readonly string $criteriaVersionId,
        public readonly string $applicationNumber,
        public readonly string $applicationType = 'NEW', // NEW, RE_EVALUATION, UPGRADE
        public string $status = 'DRAFT',
        public ?string $submittedAt = null,
        public ?string $completedAt = null
    ) {
        if (trim($this->applicationNumber) === '') {
            throw new DomainException('Mã số hồ sơ OCOP không được để trống', 'EMPTY_APPLICATION_NUMBER');
        }
    }

    public function isEditable(): bool
    {
        return in_array($this->status, ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION'], true);
    }

    public function assertEditable(): void
    {
        if (!$this->isEditable()) {
            throw new DomainException(
                'Hồ sơ OCOP đã ở trạng thái khóa (đã nộp/đang xử lý) và không thể chỉnh sửa',
                'DOSSIER_READ_ONLY_LOCKED',
                null,
                400
            );
        }
    }

    public function assertSubmittable(): void
    {
        if (!in_array($this->status, ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION', 'READY_FOR_SUBMISSION'], true)) {
            throw new DomainException(
                'Hồ sơ OCOP đã ở trạng thái khóa (đã nộp/đang xử lý) và không thể nộp lại',
                'DOSSIER_READ_ONLY_LOCKED',
                null,
                400
            );
        }
    }

    public function assertCanDelete(): void
    {
        if (!$this->isEditable()) {
            throw new DomainException(
                'Hồ sơ OCOP đã nộp hoặc đang được Hội đồng OCOP thẩm định, không được phép xóa theo quy định QĐ 148/QĐ-TTg',
                'DOSSIER_CANNOT_BE_DELETED',
                null,
                400
            );
        }
    }

    public function assertCanSubmit(int $totalIndicatorsCount, int $assessedIndicatorsCount, array $blockers = []): void
    {
        if ($totalIndicatorsCount <= 0 || $assessedIndicatorsCount < $totalIndicatorsCount) {
            throw new DomainException(
                "Hồ sơ chưa hoàn thành tự đánh giá đủ 100% chỉ tiêu theo quy chuẩn QĐ 148 (đã đánh giá: {$assessedIndicatorsCount}/{$totalIndicatorsCount})",
                'INCOMPLETE_SELF_ASSESSMENT',
                null,
                400
            );
        }

        if (!empty($blockers)) {
            throw new DomainException(
                $blockers[0],
                'DOSSIER_SUBMISSION_BLOCKED',
                ['blockers' => $blockers],
                422
            );
        }
    }

    public function markSelfAssessing(): void
    {
        $this->assertEditable();
        if ($this->status === 'DRAFT') {
            $this->status = 'SELF_ASSESSING';
        }
    }

    public function markReadyForSubmission(int $totalIndicatorsCount, int $assessedIndicatorsCount, array $blockers = []): void
    {
        $this->assertEditable();
        $this->assertCanSubmit($totalIndicatorsCount, $assessedIndicatorsCount, $blockers);
        $this->status = 'READY_FOR_SUBMISSION';
    }

    public function submit(int $totalIndicatorsCount, int $assessedIndicatorsCount, array $blockers = []): void
    {
        $this->assertSubmittable();
        $this->assertCanSubmit($totalIndicatorsCount, $assessedIndicatorsCount, $blockers);
        $this->status = 'SUBMITTED';
        $this->submittedAt = now()->toIso8601String();
    }
}
