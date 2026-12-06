<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;

class AccountingPeriodService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listPeriods(?string $cooperativeId = null): Collection
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;

        return AccountingPeriodModel::query()
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->orderBy('start_date', 'desc')
            ->get();
    }

    public function openPeriod(string $periodCode, string $startDate, string $endDate, ?string $cooperativeId = null): AccountingPeriodModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;
        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi mở kỳ kế toán', 'TENANT_REQUIRED', null, 400);
        }

        if ($startDate > $endDate) {
            throw new DomainException('Ngày bắt đầu kỳ kế toán không được lớn hơn ngày kết thúc', 'INVALID_PERIOD_DATES', null, 422);
        }

        $duplicateCode = AccountingPeriodModel::where('cooperative_id', $coopId)
            ->where('period_code', $periodCode)
            ->exists();
        if ($duplicateCode) {
            throw new DomainException("Mã kỳ kế toán [{$periodCode}] đã tồn tại", 'DUPLICATE_PERIOD_CODE', null, 409);
        }

        $overlap = AccountingPeriodModel::where('cooperative_id', $coopId)
            ->where('start_date', '<=', $endDate)
            ->where('end_date', '>=', $startDate)
            ->exists();
        if ($overlap) {
            throw new DomainException('Khoảng thời gian của kỳ kế toán bị chồng lấn với kỳ đã có', 'OVERLAPPING_ACCOUNTING_PERIOD', null, 422);
        }

        $period = AccountingPeriodModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'period_code' => strtoupper(trim($periodCode)),
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => 'OPEN',
        ]);

        $this->auditService->log(
            action: 'ACCOUNTING_PERIOD_OPENED',
            entityType: 'AccountingPeriod',
            entityId: $period->id,
            after: $period->toArray(),
            cooperativeId: $coopId
        );

        return $period;
    }

    public function closePeriod(string $periodId): AccountingPeriodModel
    {
        $query = AccountingPeriodModel::query();
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $period = $query->where('id', $periodId)->first();
        if (!$period) {
            throw new DomainException('Kỳ kế toán không tồn tại', 'ACCOUNTING_PERIOD_NOT_FOUND', null, 404);
        }

        if ($period->status === 'CLOSED') {
            return $period;
        }

        return DB::transaction(function () use ($period) {
            $locked = AccountingPeriodModel::where('id', $period->id)->lockForUpdate()->first();
            if ($locked->status === 'CLOSED') {
                return $locked;
            }

            $locked->update([
                'status' => 'CLOSED',
                'closed_by' => auth()->check() ? auth()->id() : null,
                'closed_at' => now(),
            ]);

            $this->auditService->log(
                action: 'ACCOUNTING_PERIOD_CLOSED',
                entityType: 'AccountingPeriod',
                entityId: $locked->id,
                before: ['status' => 'OPEN'],
                after: ['status' => 'CLOSED', 'closed_at' => $locked->closed_at?->toIso8601String()],
                cooperativeId: $locked->cooperative_id
            );

            return $locked->fresh();
        });
    }

    /**
     * Blocks backdated financial/stock/settlement postings if the target date falls inside a CLOSED period.
     */
    public function assertPostingDateOpen(?string $cooperativeId, string $postingDate): ?AccountingPeriodModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;
        if (empty($coopId)) {
            return null;
        }

        $date = substr($postingDate, 0, 10);

        $period = AccountingPeriodModel::where('cooperative_id', $coopId)
            ->where('start_date', '<=', $date)
            ->where('end_date', '>=', $date)
            ->first();

        if ($period && $period->status === 'CLOSED') {
            throw new DomainException(
                "Kỳ kế toán [{$period->period_code}] chứa ngày [{$date}] đã khóa sổ (CLOSED). Không thể hạch toán hoặc phát sinh giao dịch vào kỳ đã khóa!",
                'ACCOUNTING_PERIOD_CLOSED',
                ['period_id' => $period->id, 'period_code' => $period->period_code, 'posting_date' => $date],
                422
            );
        }

        return $period;
    }
}
