<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\DTOs\CreateSurplusDistributionPlanDTO;
use Modules\Finance\Domain\Entities\SurplusDistributionPlan;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Finance\Infrastructure\Persistence\Models\SurplusDistributionAllocationModel;
use Modules\Finance\Infrastructure\Persistence\Models\SurplusDistributionPlanModel;

class SurplusDistributionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly SurplusReconciliationService $reconciliationService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService,
        private readonly CashTransactionService $cashTransactionService,
        private readonly SurplusAllocationCalculator $allocationCalculator
    ) {}

    public function listPlans(array $filters = [], int $perPage = 15, string $sort = '-financial_year'): LengthAwarePaginator
    {
        $query = SurplusDistributionPlanModel::with([
            'cooperative',
            'creator',
            'approver',
            'rejector',
            'canceller',
            'executor',
            'allocations.member',
        ]);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['financial_year'])) {
            $query->where('financial_year', (int) $filters['financial_year']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('plan_code', $likeOp, $search);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['financial_year', 'created_at', 'plan_code', 'total_surplus', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection)->orderBy('created_at', 'desc');
        } else {
            $query->orderBy('financial_year', 'desc')->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getPlanById(string $id): SurplusDistributionPlanModel
    {
        $query = SurplusDistributionPlanModel::with([
            'cooperative',
            'creator',
            'approver',
            'rejector',
            'canceller',
            'executor',
            'allocations.member',
        ]);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $plan = $query->where('id', $id)->first();

        if (!$plan) {
            throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
        }

        return $plan;
    }

    public function createPlan(CreateSurplusDistributionPlanDTO $dto): SurplusDistributionPlanModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo phương án phân phối thặng dư', 'TENANT_REQUIRED', null, 400);
        }

        $this->validatePlanLegalRules($dto);

        $planCode = $dto->customPlanCode ?: strtoupper("PADP-{$dto->financialYear}-".Str::random(4));

        // Allow recreating a plan for the same year if prior plans were CANCELLED
        $exists = SurplusDistributionPlanModel::where('cooperative_id', $coopId)
            ->where('financial_year', $dto->financialYear)
            ->where('status', '!=', SurplusDistributionPlan::STATUS_CANCELLED)
            ->exists();

        if ($exists) {
            throw new DomainException("Phương án phân phối thặng dư năm {$dto->financialYear} đã tồn tại cho Hợp tác xã", 'DUPLICATE_SURPLUS_PLAN', null, 409);
        }

        $reconciliationPreview = $this->reconciliationService->buildPreview($dto->financialYear, $coopId);
        $systemComputedSurplus = (float) ($reconciliationPreview['system_computed_surplus'] ?? 0.0);

        $fundMetrics = $this->computeFundAmounts($dto);

        $domainEntity = new SurplusDistributionPlan(
            id: (string) Str::uuid(),
            cooperativeId: $coopId,
            planCode: $planCode,
            financialYear: $dto->financialYear,
            totalSurplus: $dto->totalSurplus,
            distributableSurplus: $dto->distributableSurplus,
            capitalWeight: $dto->capitalWeight,
            serviceUsageWeight: $dto->serviceUsageWeight,
            status: SurplusDistributionPlan::STATUS_DRAFT,
            createdBy: auth()->check() ? auth()->id() : null
        );

        return DB::transaction(function () use ($domainEntity, $coopId, $dto, $reconciliationPreview, $systemComputedSurplus, $fundMetrics) {
            $plan = SurplusDistributionPlanModel::create([
                'id' => $domainEntity->id,
                'cooperative_id' => $domainEntity->cooperativeId,
                'plan_code' => $domainEntity->planCode,
                'resolution_number' => $dto->resolutionNumber,
                'resolution_date' => $dto->resolutionDate,
                'financial_year' => $domainEntity->financialYear,
                'accounting_basis' => $dto->accountingBasis,
                'total_surplus' => $domainEntity->totalSurplus,
                'system_computed_surplus' => $systemComputedSurplus,
                'is_manual_override' => $dto->isManualOverride,
                'adjustment_reason' => $dto->adjustmentReason,
                'internal_service_surplus' => $dto->internalServiceSurplus ?? $domainEntity->distributableSurplus,
                'external_service_surplus' => $dto->externalServiceSurplus ?? 0.00,
                'corporate_tax_amount' => $dto->corporateTaxAmount,
                'unallocated_common_fund_amount' => $fundMetrics['unallocated_amount'],
                'reserve_fund_rate' => $fundMetrics['reserve_fund_rate'],
                'development_fund_rate' => $dto->developmentFundRate,
                'development_fund_amount' => $fundMetrics['development_fund_amount'],
                'welfare_fund_rate' => $dto->welfareFundRate,
                'welfare_fund_amount' => $fundMetrics['welfare_fund_amount'],
                'distributable_surplus' => $domainEntity->distributableSurplus,
                'capital_weight' => $domainEntity->capitalWeight,
                'service_usage_weight' => $domainEntity->serviceUsageWeight,
                'patronage_distribution_rate' => $domainEntity->serviceUsageWeight,
                'auto_deduct_overdue_debt' => $dto->autoDeductOverdueDebt,
                'source_result_reference' => $reconciliationPreview,
                'status' => $domainEntity->status,
                'created_by' => $domainEntity->createdBy,
            ]);

            $this->rebuildPlanAllocations($plan, $coopId);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_CREATED',
                entityType: 'SurplusDistributionPlan',
                entityId: $plan->id,
                after: $plan->toArray(),
                cooperativeId: $coopId
            );

            return $plan->load(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function updatePlan(string $id, CreateSurplusDistributionPlanDTO $dto): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);
        $this->validatePlanLegalRules($dto);

        return DB::transaction(function () use ($plan, $dto) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            $domainEntity = $this->toDomainEntity($lockedPlan);
            $domainEntity->assertEditable();

            $before = $lockedPlan->toArray();
            $reconciliationPreview = $this->reconciliationService->buildPreview($lockedPlan->financial_year, $lockedPlan->cooperative_id);
            $systemComputedSurplus = (float) ($reconciliationPreview['system_computed_surplus'] ?? 0.0);
            $fundMetrics = $this->computeFundAmounts($dto);

            $lockedPlan->update([
                'plan_code' => $dto->customPlanCode ?: $lockedPlan->plan_code,
                'resolution_number' => $dto->resolutionNumber ?? $lockedPlan->resolution_number,
                'resolution_date' => $dto->resolutionDate ?? $lockedPlan->resolution_date,
                'accounting_basis' => $dto->accountingBasis,
                'total_surplus' => $dto->totalSurplus,
                'system_computed_surplus' => $systemComputedSurplus,
                'is_manual_override' => $dto->isManualOverride,
                'adjustment_reason' => $dto->isManualOverride ? $dto->adjustmentReason : null,
                'internal_service_surplus' => $dto->internalServiceSurplus ?? $dto->distributableSurplus,
                'external_service_surplus' => $dto->externalServiceSurplus ?? 0.00,
                'corporate_tax_amount' => $dto->corporateTaxAmount,
                'unallocated_common_fund_amount' => $fundMetrics['unallocated_amount'],
                'reserve_fund_rate' => $fundMetrics['reserve_fund_rate'],
                'development_fund_rate' => $dto->developmentFundRate,
                'development_fund_amount' => $fundMetrics['development_fund_amount'],
                'welfare_fund_rate' => $dto->welfareFundRate,
                'welfare_fund_amount' => $fundMetrics['welfare_fund_amount'],
                'distributable_surplus' => $dto->distributableSurplus,
                'capital_weight' => $dto->capitalWeight,
                'service_usage_weight' => $dto->serviceUsageWeight,
                'patronage_distribution_rate' => $dto->serviceUsageWeight,
                'auto_deduct_overdue_debt' => $dto->autoDeductOverdueDebt,
                'source_result_reference' => $reconciliationPreview,
                'status' => SurplusDistributionPlan::STATUS_DRAFT,
                'rejection_reason' => null,
                'rejected_by' => null,
                'rejected_at' => null,
            ]);

            $this->rebuildPlanAllocations($lockedPlan->fresh(), $lockedPlan->cooperative_id);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_UPDATED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                before: $before,
                after: $lockedPlan->fresh()->toArray(),
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function recalculatePlan(string $id): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        return DB::transaction(function () use ($plan) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            $this->toDomainEntity($lockedPlan)->assertEditable();

            $before = $lockedPlan->toArray();
            $reconciliationPreview = $this->reconciliationService->buildPreview($lockedPlan->financial_year, $lockedPlan->cooperative_id);
            $systemComputedSurplus = (float) ($reconciliationPreview['system_computed_surplus'] ?? 0.0);

            $totalSurplus = (bool) $lockedPlan->is_manual_override
                ? (float) $lockedPlan->total_surplus
                : ($systemComputedSurplus > 0 ? $systemComputedSurplus : (float) $lockedPlan->total_surplus);

            $reserveRate = (float) ($lockedPlan->reserve_fund_rate ?? 5.0);
            $devRate = (float) ($lockedPlan->development_fund_rate ?? 0.0);
            $welfareRate = (float) ($lockedPlan->welfare_fund_rate ?? 0.0);

            $unallocatedAmount = round($totalSurplus * ($reserveRate / 100.0), 2);
            $devAmount = round($totalSurplus * ($devRate / 100.0), 2);
            $welfareAmount = round($totalSurplus * ($welfareRate / 100.0), 2);
            $distributable = round(max(0.0, $totalSurplus - $unallocatedAmount - $devAmount - $welfareAmount), 2);

            if ($distributable <= 0) {
                throw new DomainException('Thặng dư khả dụng sau trích quỹ phải lớn hơn 0 khi tính lại phương án', 'INVALID_DISTRIBUTABLE_SURPLUS', null, 422);
            }

            $lockedPlan->update([
                'total_surplus' => $totalSurplus,
                'system_computed_surplus' => $systemComputedSurplus,
                'unallocated_common_fund_amount' => $unallocatedAmount,
                'development_fund_amount' => $devAmount,
                'welfare_fund_amount' => $welfareAmount,
                'distributable_surplus' => $distributable,
                'source_result_reference' => $reconciliationPreview,
                'status' => SurplusDistributionPlan::STATUS_DRAFT,
            ]);

            $this->rebuildPlanAllocations($lockedPlan->fresh(), $lockedPlan->cooperative_id);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_RECALCULATED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                before: $before,
                after: $lockedPlan->fresh()->toArray(),
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function submitPlan(string $id): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        return DB::transaction(function () use ($plan) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            $domainEntity = $this->toDomainEntity($lockedPlan);
            $domainEntity->submit();

            $lockedPlan->update([
                'status' => $domainEntity->status,
                'rejection_reason' => null,
                'rejected_by' => null,
                'rejected_at' => null,
            ]);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_SUBMITTED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: $lockedPlan->toArray(),
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function approvePlan(string $id): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        if ($plan->status === SurplusDistributionPlan::STATUS_APPROVED) {
            return $plan;
        }

        $approverId = auth()->check() ? auth()->id() : null;

        return DB::transaction(function () use ($plan, $approverId) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            if ($lockedPlan->status === SurplusDistributionPlan::STATUS_APPROVED) {
                return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
            }

            $domainEntity = $this->toDomainEntity($lockedPlan);
            $domainEntity->approve($approverId ?: 'SYSTEM');

            $lockedPlan->update([
                'status' => $domainEntity->status,
                'approved_by' => $approverId,
            ]);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_APPROVED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: $lockedPlan->toArray(),
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function rejectPlan(string $id, string $reason): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);
        $actorId = auth()->check() ? auth()->id() : null;

        return DB::transaction(function () use ($plan, $actorId, $reason) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            $domainEntity = $this->toDomainEntity($lockedPlan);
            $domainEntity->reject($actorId ?: 'SYSTEM', $reason);

            $lockedPlan->update([
                'status' => $domainEntity->status,
                'rejected_by' => $actorId,
                'rejected_at' => now(),
                'rejection_reason' => trim($reason),
            ]);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_REJECTED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: [
                    'status' => $lockedPlan->status,
                    'rejected_by' => $actorId,
                    'rejection_reason' => trim($reason),
                ],
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function cancelPlan(string $id, string $reason): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);
        $actorId = auth()->check() ? auth()->id() : null;

        return DB::transaction(function () use ($plan, $actorId, $reason) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            $domainEntity = $this->toDomainEntity($lockedPlan);
            $domainEntity->cancel($reason);

            $lockedPlan->update([
                'status' => $domainEntity->status,
                'cancelled_by' => $actorId,
                'cancelled_at' => now(),
                'cancellation_reason' => trim($reason),
            ]);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_CANCELLED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: [
                    'status' => $lockedPlan->status,
                    'cancelled_by' => $actorId,
                    'cancellation_reason' => trim($reason),
                ],
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function executePlan(string $id, array $options = []): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        if ($plan->status === SurplusDistributionPlan::STATUS_EXECUTED) {
            return $plan; // Idempotent
        }

        return DB::transaction(function () use ($plan, $options) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)
                ->where('cooperative_id', $plan->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedPlan) {
                throw new DomainException('Phương án phân phối thặng dư không tồn tại', 'SURPLUS_PLAN_NOT_FOUND', null, 404);
            }

            if ($lockedPlan->status === SurplusDistributionPlan::STATUS_EXECUTED) {
                return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
            }

            if ($lockedPlan->status !== SurplusDistributionPlan::STATUS_APPROVED) {
                throw new DomainException('Chỉ có thể thực thi chi trả / tái đầu tư khi phương án đã được phê duyệt', 'INVALID_PLAN_STATUS', null, 400);
            }

            $postingDate = now()->toDateString();
            $this->accountingPeriodService->assertPostingDateOpen($lockedPlan->cooperative_id, $postingDate);

            // Lock cooperative row to serialize concurrent cash disbursements and capital cap checks
            $coop = CooperativeModel::where('id', $lockedPlan->cooperative_id)->lockForUpdate()->first();
            $charterCapital = (float) ($coop?->charter_capital ?? 0);
            $maxCapitalPercent = (float) config('htx.legal.member_capital_max_percent', 30.0);
            $bonusCreditRate = (float) config('htx.coop_policy.reinvest_credit_limit_bonus_rate', 0.5);
            $associateTypes = ['ASSOCIATED', 'ASSOCIATE', 'CAPITAL_ASSOCIATE', 'LIEN_KET', 'LIEN_KET_GOP_VON'];

            $allocations = $lockedPlan->allocations()->with(['member' => fn ($q) => $q->withTrashed()])->get();

            $resolveIsReinvest = function ($alloc, $member) use ($options): bool {
                // Terminated or soft-deleted members cannot reinvest as share capital; settle via cash payout
                if ($member->status === 'TERMINATED' || (method_exists($member, 'trashed') && $member->trashed())) {
                    return false;
                }
                if (isset($options['reinvest_member_ids']) && is_array($options['reinvest_member_ids'])) {
                    return in_array($alloc->member_id, $options['reinvest_member_ids'], true);
                }
                if (isset($options['reinvest_as_capital'])) {
                    return (bool) $options['reinvest_as_capital'];
                }

                return (bool) $alloc->reinvest_as_capital;
            };

            $fundChannel = strtoupper((string) ($options['fund_channel'] ?? 'CASH_111')) === 'BANK_112' ? 'BANK_112' : 'CASH_111';
            $shouldDeductDebt = array_key_exists('auto_deduct_overdue_debt', $options)
                ? (bool) $options['auto_deduct_overdue_debt']
                : (bool) $lockedPlan->auto_deduct_overdue_debt;

            // Lock open member RECEIVABLE debts up-front when debt auto-deduction is enabled
            $lockedDebtsByMember = [];
            if ($shouldDeductDebt) {
                $allocMemberIds = $allocations->pluck('member_id')->unique()->values()->all();
                if ($allocMemberIds !== []) {
                    $allOpenDebts = ReceivablePayableModel::where('cooperative_id', $lockedPlan->cooperative_id)
                        ->where('debt_type', 'RECEIVABLE')
                        ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED', 'OVERDUE'])
                        ->where('outstanding_amount', '>', 0)
                        ->where(function ($q) use ($allocMemberIds) {
                            $q->whereIn('member_id', $allocMemberIds)->orWhereIn('counterparty_id', $allocMemberIds);
                        })
                        ->orderBy('due_date', 'asc')
                        ->orderBy('created_at', 'asc')
                        ->lockForUpdate()
                        ->get();

                    foreach ($allOpenDebts as $debt) {
                        $mId = $debt->member_id ?: $debt->counterparty_id;
                        if ($mId) {
                            $lockedDebtsByMember[$mId][] = $debt;
                        }
                    }
                }
            }

            // Pre-pass: compute planned debt deduction, cash payout and batch-level reinvestment totals
            $totalCashPayout = 0.0;
            $plannedBatchReinvestTotal = 0.0;
            $plannedBatchAssociateReinvest = 0.0;
            $plannedReinvestByMember = [];
            $plannedDebtOffsetByAlloc = [];

            foreach ($allocations as $alloc) {
                $member = $alloc->member;
                if (!$member) {
                    throw new DomainException(
                        "Không tìm thấy hồ sơ xã viên [{$alloc->member_id}] trong bảng phân bổ thặng dư",
                        'SURPLUS_ALLOCATION_MEMBER_MISSING',
                        null,
                        422
                    );
                }
                $amount = (float) $alloc->total_allocated_amount;
                if ($amount <= 0) {
                    continue;
                }

                $plannedDebtDeduction = 0.0;
                if ($shouldDeductDebt && !empty($lockedDebtsByMember[$member->id])) {
                    $memberOpenTotal = array_reduce(
                        $lockedDebtsByMember[$member->id],
                        fn (float $carry, ReceivablePayableModel $d) => $carry + (float) $d->outstanding_amount,
                        0.0
                    );
                    $plannedDebtDeduction = round(min($amount, $memberOpenTotal), 2);
                }
                $plannedDebtOffsetByAlloc[$alloc->id] = $plannedDebtDeduction;
                $remainingAfterDebt = round(max(0.0, $amount - $plannedDebtDeduction), 2);

                if ($remainingAfterDebt <= 0) {
                    continue;
                }

                if ($resolveIsReinvest($alloc, $member)) {
                    $plannedBatchReinvestTotal += $remainingAfterDebt;
                    $plannedReinvestByMember[$member->id] = ($plannedReinvestByMember[$member->id] ?? 0.0) + $remainingAfterDebt;
                    if (in_array($member->member_type, $associateTypes, true)) {
                        $plannedBatchAssociateReinvest += $remainingAfterDebt;
                    }
                } else {
                    $totalCashPayout += $remainingAfterDebt;
                }
            }

            if ($totalCashPayout > 0) {
                $breakdown = $this->cashTransactionService->calculateCashBalanceBreakdown($lockedPlan->cooperative_id);
                $currentChannelBalance = $fundChannel === 'BANK_112' ? $breakdown['bank_112'] : $breakdown['cash_111'];

                if ($currentChannelBalance < $totalCashPayout) {
                    $channelLabel = $fundChannel === 'BANK_112' ? 'tài khoản ngân hàng (TK 112)' : 'quỹ tiền mặt (TK 111)';
                    throw new DomainException(
                        "Số dư {$channelLabel} hiện tại (".number_format($currentChannelBalance, 0, ',', '.').' đ) không đủ để chi trả thặng dư ('.number_format($totalCashPayout, 0, ',', '.').' đ). Vui lòng chọn kênh quỹ khác, nạp quỹ hoặc chuyển xã viên sang tái đầu tư vốn!',
                        'INSUFFICIENT_CASH_BALANCE',
                        null,
                        422
                    );
                }
            }

            // Validate 30% statutory cap (Luật HTX 2023 Điều 74) against FINAL post-batch capital denominator
            if ($plannedBatchReinvestTotal > 0) {
                $existingCoopPaidCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($lockedPlan) {
                    $q->where('cooperative_id', $lockedPlan->cooperative_id);
                })->where('status', 'PAID')->sum('amount');

                $existingAssociateCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($lockedPlan, $associateTypes) {
                    $q->where('cooperative_id', $lockedPlan->cooperative_id)
                        ->whereIn('member_type', $associateTypes);
                })->where('status', 'PAID')->sum('amount');

                $finalCoopPaidCapital = $existingCoopPaidCapital + $plannedBatchReinvestTotal;
                $capDenominator = $charterCapital > 0
                    ? max($charterCapital, $finalCoopPaidCapital)
                    : $finalCoopPaidCapital;

                $reinvestMemberIds = array_keys($plannedReinvestByMember);
                $existingPaidByMember = CapitalContributionModel::whereIn('member_id', $reinvestMemberIds)
                    ->where('status', 'PAID')
                    ->lockForUpdate()
                    ->get(['member_id', 'amount'])
                    ->groupBy('member_id')
                    ->map(fn ($rows) => (float) $rows->sum('amount'));

                foreach ($allocations as $alloc) {
                    $member = $alloc->member;
                    if (!$member || !isset($plannedReinvestByMember[$member->id])) {
                        continue;
                    }
                    $projectedMemberPaid = (float) ($existingPaidByMember[$member->id] ?? 0.0) + $plannedReinvestByMember[$member->id];
                    if ($capDenominator > 0 && $finalCoopPaidCapital > $projectedMemberPaid && (($projectedMemberPaid / $capDenominator) * 100.0) > $maxCapitalPercent) {
                        $ratio = round(($projectedMemberPaid / $capDenominator) * 100, 2);
                        throw new DomainException(
                            "Tái đầu tư thặng dư làm tỷ lệ vốn góp của xã viên [{$member->member_code}] đạt {$ratio}%, vượt trần {$maxCapitalPercent}% theo Điều 74 Luật HTX 2023!",
                            'ERR_CAPITAL_EXCEED_LIMIT',
                            ['member_id' => $member->id, 'projected_ratio' => $ratio],
                            422
                        );
                    }
                }

                if ($plannedBatchAssociateReinvest > 0) {
                    $projectedAssociateTotal = $existingAssociateCapital + $plannedBatchAssociateReinvest;
                    if ($capDenominator > 0 && $finalCoopPaidCapital > $projectedAssociateTotal && (($projectedAssociateTotal / $capDenominator) * 100.0) > $maxCapitalPercent) {
                        $ratio = round(($projectedAssociateTotal / $capDenominator) * 100, 2);
                        throw new DomainException(
                            "Tái đầu tư thặng dư làm tổng vốn nhóm Thành viên liên kết đạt {$ratio}%, vượt trần {$maxCapitalPercent}% theo Luật HTX 2023!",
                            'ERR_ASSOCIATE_GROUP_CAPITAL_EXCEED_LIMIT',
                            ['projected_ratio' => $ratio],
                            422
                        );
                    }
                }
            }

            $reinvestTotal = 0.0;
            $executedCashTotal = 0.0;
            $executedDebtOffsetTotal = 0.0;
            $actorId = auth()->check() ? auth()->id() : null;

            foreach ($allocations as $alloc) {
                $member = $alloc->member;
                if (!$member || (float) $alloc->total_allocated_amount <= 0) {
                    continue;
                }

                $grossAllocated = (float) $alloc->total_allocated_amount;
                $actualDebtOffset = 0.0;

                if ($shouldDeductDebt && !empty($lockedDebtsByMember[$member->id])) {
                    $remainingToOffset = $plannedDebtOffsetByAlloc[$alloc->id] ?? 0.0;
                    foreach ($lockedDebtsByMember[$member->id] as $debtModel) {
                        if ($remainingToOffset <= 0) {
                            break;
                        }
                        $currentOut = (float) $debtModel->outstanding_amount;
                        if ($currentOut <= 0) {
                            continue;
                        }
                        $applied = round(min($currentOut, $remainingToOffset), 2);
                        $newOut = round(max(0.0, $currentOut - $applied), 2);
                        $newStatus = $newOut <= 0 ? 'SETTLED' : 'PARTIALLY_SETTLED';

                        $debtModel->update([
                            'outstanding_amount' => $newOut,
                            'status' => $newStatus,
                        ]);

                        DebtSettlementModel::create([
                            'id' => (string) Str::uuid(),
                            'cooperative_id' => $lockedPlan->cooperative_id,
                            'debt_id' => $debtModel->id,
                            'settlement_type' => 'SURPLUS_OFFSET',
                            'payment_method' => 'SURPLUS_OFFSET',
                            'amount' => $applied,
                            'settlement_date' => $postingDate,
                            'reference_number' => $lockedPlan->plan_code,
                            'note' => "Cấn trừ công nợ từ phân phối thặng dư niên độ {$lockedPlan->financial_year} ({$lockedPlan->plan_code})",
                            'reference' => [
                                'surplus_plan_id' => $lockedPlan->id,
                                'surplus_allocation_id' => $alloc->id,
                            ],
                            'status' => 'POSTED',
                            'created_by' => $actorId,
                            'created_at' => now(),
                        ]);

                        $actualDebtOffset = round($actualDebtOffset + $applied, 2);
                        $remainingToOffset = round($remainingToOffset - $applied, 2);
                    }
                }

                $executedDebtOffsetTotal = round($executedDebtOffsetTotal + $actualDebtOffset, 2);
                $payoutAmount = round(max(0.0, $grossAllocated - $actualDebtOffset), 2);

                if ($payoutAmount <= 0) {
                    $alloc->update([
                        'debt_deduction' => $actualDebtOffset,
                        'net_payout_amount' => 0.00,
                        'reinvest_as_capital' => false,
                        'payout_channel' => 'DEBT_OFFSET_ONLY',
                        'payout_voucher_number' => null,
                        'reinvest_certificate_code' => null,
                    ]);
                    continue;
                }

                $reinvest = $resolveIsReinvest($alloc, $member);

                if ($reinvest) {
                    $certCode = 'GCN-'.date('Y').'-'.strtoupper(Str::random(6));
                    CapitalContributionModel::create([
                        'id' => (string) Str::uuid(),
                        'member_id' => $member->id,
                        'contribution_type' => 'ADDITIONAL',
                        'amount' => $payoutAmount,
                        'actual_amount' => $payoutAmount,
                        'committed_amount' => $member->committed_capital ?: $payoutAmount,
                        'transaction_date' => $postingDate,
                        'value_description' => "Tái đầu tư thặng dư năm {$lockedPlan->financial_year} vào vốn điều lệ HTX",
                        'status' => 'PAID',
                        'certificate_code' => $certCode,
                        'certificate_issue_date' => $postingDate,
                        'issue_count' => 1,
                        'qr_code_url' => 'https://htx.ocop.gov.vn/verify-certificate?code='.$certCode,
                    ]);

                    $reinvestTotal = round($reinvestTotal + $payoutAmount, 2);

                    if ($bonusCreditRate > 0) {
                        $newCreditLimit = round((float) ($member->credit_limit ?? 0) + ($payoutAmount * $bonusCreditRate), 2);
                        $member->update(['credit_limit' => $newCreditLimit]);
                    }

                    $alloc->update([
                        'debt_deduction' => $actualDebtOffset,
                        'reinvest_as_capital' => true,
                        'net_payout_amount' => 0.00,
                        'payout_channel' => 'REINVEST_CAPITAL',
                        'reinvest_certificate_code' => $certCode,
                        'payout_voucher_number' => null,
                    ]);
                } else {
                    $prefix = $fundChannel === 'BANK_112' ? 'PC-TDNH-' : 'PC-TD-';
                    $voucherNo = strtoupper("{$prefix}{$lockedPlan->financial_year}-".Str::random(4));
                    CashTransactionModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $lockedPlan->cooperative_id,
                        'voucher_number' => $voucherNo,
                        'transaction_type' => 'EXPENSE',
                        'fund_channel' => $fundChannel,
                        'counterparty_scope' => 'INTERNAL_MEMBER',
                        'amount' => $payoutAmount,
                        'transaction_date' => $postingDate,
                        'category' => 'PROFIT_DISTRIBUTION',
                        'description' => "Chi trả thặng dư năm {$lockedPlan->financial_year} cho xã viên [{$member->member_code}]",
                        'payer_payee' => $member->identity_information['full_name'] ?? $member->member_code,
                        'member_id' => $member->id,
                        'status' => 'POSTED',
                        'evidence_reference' => [
                            'surplus_plan_id' => $lockedPlan->id,
                            'surplus_allocation_id' => $alloc->id,
                            'fund_channel' => $fundChannel,
                            'debt_deduction' => $actualDebtOffset,
                        ],
                        'created_by' => $actorId,
                        'approved_by' => $lockedPlan->approved_by ?? $actorId,
                    ]);

                    $executedCashTotal = round($executedCashTotal + $payoutAmount, 2);

                    $alloc->update([
                        'debt_deduction' => $actualDebtOffset,
                        'reinvest_as_capital' => false,
                        'net_payout_amount' => $payoutAmount,
                        'payout_channel' => $fundChannel,
                        'payout_voucher_number' => $voucherNo,
                        'reinvest_certificate_code' => null,
                    ]);
                }
            }

            $totalRetention = max(0.0, round((float) $lockedPlan->total_surplus - (float) $lockedPlan->distributable_surplus, 2));
            $welfareAmount = round(min($totalRetention, (float) ($lockedPlan->welfare_fund_amount ?? 0.0)), 2);
            $reserveAndDevAmount = round(max(0.0, $totalRetention - $welfareAmount), 2);

            $this->journalPostingService->postSurplusDistribution(
                plan: $lockedPlan,
                reserveAmount: $reserveAndDevAmount,
                cashPayoutTotal: round($executedCashTotal, 2),
                reinvestTotal: round($reinvestTotal, 2),
                fundChannel: $fundChannel,
                welfareFundAmount: $welfareAmount,
                debtDeductionTotal: round($executedDebtOffsetTotal, 2)
            );

            $lockedPlan->update([
                'status' => SurplusDistributionPlan::STATUS_EXECUTED,
                'executed_by' => $actorId,
                'executed_at' => now(),
                'executed_fund_channel' => $executedCashTotal > 0 ? $fundChannel : ($reinvestTotal > 0 ? 'REINVEST_CAPITAL' : 'DEBT_OFFSET_ONLY'),
            ]);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_EXECUTED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: [
                    'status' => $lockedPlan->status,
                    'executed_by' => $actorId,
                    'fund_channel' => $fundChannel,
                    'reserve_and_dev_amount' => $reserveAndDevAmount,
                    'welfare_fund_amount' => $welfareAmount,
                    'debt_deduction_total' => round($executedDebtOffsetTotal, 2),
                    'cash_payout_total' => round($executedCashTotal, 2),
                    'reinvest_total' => round($reinvestTotal, 2),
                ],
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
    }

    public function uploadResolutionDocument(
        string $id,
        UploadedFile $file,
        ?string $resolutionNumber = null,
        ?string $resolutionDate = null
    ): SurplusDistributionPlanModel {
        $plan = $this->getPlanById($id);

        if ($plan->status === SurplusDistributionPlan::STATUS_CANCELLED) {
            throw new DomainException('Không thể đính kèm Nghị quyết cho phương án đã hủy', 'INVALID_PLAN_STATE', null, 422);
        }

        $validator = app(UploadedFileSecurityValidator::class);
        $meta = $validator->validateEvidenceFile($file, 10 * 1024 * 1024);
        app(MalwareScanGuard::class)->assertUploadedFileClean(
            $file,
            $plan->cooperative_id,
            'SURPLUS_RESOLUTION_UPLOAD'
        );

        $safeExt = $meta['extension'] ?: 'pdf';
        $storedRelative = "surplus_resolutions/{$plan->cooperative_id}/{$plan->id}_".Str::random(8).".{$safeExt}";
        $originalName = $validator->sanitizeFilename($file->getClientOriginalName(), $safeExt);

        $storedDisk = 'local';
        $remoteDisk = (string) config('filesystems.evidence_disk', 's3');
        if ($remoteDisk !== 'local') {
            try {
                Storage::disk($remoteDisk)->put($storedRelative, file_get_contents($file->getRealPath()));
                $storedDisk = $remoteDisk;
            } catch (\Throwable) {
                Storage::disk('local')->put($storedRelative, file_get_contents($file->getRealPath()));
                $storedDisk = 'local';
            }
        } else {
            Storage::disk('local')->put($storedRelative, file_get_contents($file->getRealPath()));
        }

        $updates = [
            'resolution_document_path' => "{$storedDisk}:{$storedRelative}",
            'resolution_document_name' => $originalName,
        ];
        if ($resolutionNumber !== null && trim($resolutionNumber) !== '') {
            $updates['resolution_number'] = trim($resolutionNumber);
        }
        if ($resolutionDate !== null && trim($resolutionDate) !== '') {
            $updates['resolution_date'] = trim($resolutionDate);
        }

        $plan->update($updates);

        $this->auditService->log(
            action: 'SURPLUS_PLAN_RESOLUTION_ATTACHED',
            entityType: 'SurplusDistributionPlan',
            entityId: $plan->id,
            after: [
                'resolution_number' => $plan->resolution_number,
                'resolution_date' => $plan->resolution_date?->format('Y-m-d'),
                'resolution_document_name' => $originalName,
            ],
            cooperativeId: $plan->cooperative_id
        );

        return $plan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
    }

    /**
     * @return array{content: string, filename: string, mime: string}
     */
    public function downloadResolutionDocument(string $id): array
    {
        $plan = $this->getPlanById($id);
        if (empty($plan->resolution_document_path)) {
            throw new DomainException('Phương án chưa đính kèm tệp Nghị quyết Đại hội thành viên', 'RESOLUTION_DOCUMENT_NOT_FOUND', null, 404);
        }

        $rawPath = (string) $plan->resolution_document_path;
        $disk = 'local';
        $relativePath = $rawPath;
        if (str_contains($rawPath, ':')) {
            [$disk, $relativePath] = explode(':', $rawPath, 2);
        }

        $content = null;
        if ($disk !== 'local') {
            try {
                if (Storage::disk($disk)->exists($relativePath)) {
                    $content = Storage::disk($disk)->get($relativePath);
                }
            } catch (\Throwable) {
                // Safe fallback to local disk when MinIO/S3 is offline (Principle E)
            }
        }

        if ($content === null && Storage::disk('local')->exists($relativePath)) {
            $content = Storage::disk('local')->get($relativePath);
        }

        if ($content === null) {
            throw new DomainException('Không tìm thấy tệp Nghị quyết trên kho lưu trữ', 'RESOLUTION_DOCUMENT_MISSING', null, 404);
        }

        $filename = $plan->resolution_document_name ?: basename($relativePath);
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'pdf' => 'application/pdf',
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            default => 'application/octet-stream',
        };

        return [
            'content' => $content,
            'filename' => $filename,
            'mime' => $mime,
        ];
    }

    /**
     * Returns only the authenticated member's own surplus allocations across APPROVED / EXECUTED plans.
     * Strictly tenant-scoped and never exposes other members' financial allocations.
     */
    public function listMyAllocations(): array
    {
        $userId = auth()->id();
        if (!$userId) {
            return [];
        }

        $coopId = $this->tenantContext->hasTenant()
            ? $this->tenantContext->getCooperativeId()
            : (auth()->user()?->cooperative_id ?? null);

        $memberQuery = MemberModel::where('user_id', $userId);
        if ($coopId) {
            $memberQuery->where('cooperative_id', $coopId);
        }
        $member = $memberQuery->first();

        if (!$member) {
            return [];
        }

        $allocations = SurplusDistributionAllocationModel::with(['plan.cooperative', 'member'])
            ->where('member_id', $member->id)
            ->whereHas('plan', function ($q) use ($member) {
                $q->where('cooperative_id', $member->cooperative_id)
                    ->whereIn('status', [
                        SurplusDistributionPlan::STATUS_APPROVED,
                        SurplusDistributionPlan::STATUS_EXECUTED,
                    ]);
            })
            ->get()
            ->sortByDesc(fn ($alloc) => (int) ($alloc->plan?->financial_year ?? 0))
            ->values();

        $info = is_array($member->identity_information) ? $member->identity_information : [];

        return $allocations->map(function (SurplusDistributionAllocationModel $alloc) use ($member, $info) {
            $plan = $alloc->plan;

            return [
                'id' => $alloc->id,
                'plan_id' => $alloc->plan_id,
                'plan_code' => $plan?->plan_code,
                'financial_year' => (int) ($plan?->financial_year ?? 0),
                'plan_status' => $plan?->status,
                'resolution_number' => $plan?->resolution_number,
                'resolution_date' => $plan?->resolution_date?->format('Y-m-d'),
                'cooperative_name' => $plan?->cooperative?->legal_name,
                'service_usage_weight' => (float) ($plan?->service_usage_weight ?? 70),
                'capital_weight' => (float) ($plan?->capital_weight ?? 30),
                'executed_at' => $plan?->executed_at?->toIso8601String(),
                'member_id' => $member->id,
                'member_code' => $member->member_code,
                'member_name' => $info['full_name'] ?? $info['name'] ?? $member->member_code,
                'member_type' => $member->member_type,
                'capital_contribution_snapshot' => (float) $alloc->capital_contribution_snapshot,
                'service_usage_snapshot' => (float) $alloc->service_usage_snapshot,
                'service_usage_produce_kg' => (float) ($alloc->service_usage_produce_kg ?? 0),
                'capital_share_amount' => (float) $alloc->capital_share_amount,
                'service_share_amount' => (float) $alloc->service_share_amount,
                'total_allocated_amount' => (float) $alloc->total_allocated_amount,
                'debt_deduction' => (float) ($alloc->debt_deduction ?? 0),
                'net_payout_amount' => $alloc->net_payout_amount !== null ? (float) $alloc->net_payout_amount : (float) $alloc->total_allocated_amount,
                'reinvest_as_capital' => (bool) $alloc->reinvest_as_capital,
                'payout_channel' => $alloc->payout_channel,
                'payout_voucher_number' => $alloc->payout_voucher_number,
                'reinvest_certificate_code' => $alloc->reinvest_certificate_code,
            ];
        })->all();
    }

    private function validatePlanLegalRules(CreateSurplusDistributionPlanDTO $dto): void
    {
        $minReserveRate = (float) config('htx.legal.min_surplus_reserve_rate', 5.0);
        $maxDistributableRatio = max(0.0, (100.0 - $minReserveRate) / 100.0);

        if ($dto->distributableSurplus > round($dto->totalSurplus * $maxDistributableRatio, 2)) {
            throw new DomainException(
                "Thặng dư phân phối [{$dto->distributableSurplus}] vượt quá phần được phép chia. Phải trích tối thiểu {$minReserveRate}% vào quỹ không chia theo Luật HTX 2023",
                'ERR_FINANCE_INVALID_SURPLUS_PLAN',
                null,
                422
            );
        }

        if (round($dto->capitalWeight + $dto->serviceUsageWeight, 2) != 100.0) {
            throw new DomainException(
                'Tổng tỷ trọng phân phối theo vốn và dịch vụ phải bằng 100%',
                'ERR_FINANCE_INVALID_SURPLUS_PLAN',
                null,
                400
            );
        }

        $minServiceWeight = (float) config('htx.legal.min_surplus_service_usage_weight', 51.0);
        if ($dto->serviceUsageWeight < $minServiceWeight) {
            throw new DomainException(
                "Tỷ trọng phân phối theo mức độ sử dụng dịch vụ [{$dto->serviceUsageWeight}%] không được thấp hơn {$minServiceWeight}% theo Luật Hợp tác xã 2023 Điều 85",
                'ERR_FINANCE_INVALID_SURPLUS_PLAN',
                null,
                422
            );
        }

        $reserveRate = $dto->reserveFundRate ?? $minReserveRate;
        $totalFundRates = round($reserveRate + $dto->developmentFundRate + $dto->welfareFundRate, 2);
        if ($totalFundRates >= 100.0) {
            throw new DomainException(
                "Tổng tỷ lệ trích lập các quỹ ({$totalFundRates}%) phải nhỏ hơn 100% để còn thặng dư phân phối cho xã viên",
                'ERR_FINANCE_INVALID_SURPLUS_PLAN',
                null,
                422
            );
        }
    }

    /**
     * @return array{unallocated_amount: float, reserve_fund_rate: float, development_fund_amount: float, welfare_fund_amount: float}
     */
    private function computeFundAmounts(CreateSurplusDistributionPlanDTO $dto): array
    {
        $minReserveRate = (float) config('htx.legal.min_surplus_reserve_rate', 5.0);
        $totalRetention = round(max(0.0, $dto->totalSurplus - $dto->distributableSurplus), 2);
        $devAmount = round($dto->totalSurplus * ($dto->developmentFundRate / 100.0), 2);
        $welfareAmount = round($dto->totalSurplus * ($dto->welfareFundRate / 100.0), 2);
        $unallocatedAmount = round(max(0.0, $totalRetention - $devAmount - $welfareAmount), 2);
        $reserveFundRate = $dto->reserveFundRate
            ?? ($dto->totalSurplus > 0 ? round(($unallocatedAmount / $dto->totalSurplus) * 100, 2) : $minReserveRate);

        return [
            'unallocated_amount' => $unallocatedAmount,
            'reserve_fund_rate' => $reserveFundRate,
            'development_fund_amount' => $devAmount,
            'welfare_fund_amount' => $welfareAmount,
        ];
    }

    private function rebuildPlanAllocations(SurplusDistributionPlanModel $plan, string $coopId): void
    {
        $activeMembers = MemberModel::where('cooperative_id', $coopId)
            ->where('status', 'ACTIVE')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        if ($activeMembers->isEmpty()) {
            throw new DomainException('Hợp tác xã chưa có xã viên ACTIVE để phân phối thặng dư', 'NO_ACTIVE_MEMBERS', null, 400);
        }

        $computedAllocations = $this->allocationCalculator->calculate(
            cooperativeId: $coopId,
            financialYear: (int) $plan->financial_year,
            activeMembers: $activeMembers,
            distributableSurplus: (float) $plan->distributable_surplus,
            capitalWeight: (float) $plan->capital_weight,
            autoDeductOverdueDebt: (bool) $plan->auto_deduct_overdue_debt
        );

        SurplusDistributionAllocationModel::where('plan_id', $plan->id)->delete();

        foreach ($computedAllocations as $item) {
            SurplusDistributionAllocationModel::create([
                'id' => (string) Str::uuid(),
                'plan_id' => $plan->id,
                'member_id' => $item['member']->id,
                'capital_contribution_snapshot' => $item['mCap'],
                'service_usage_snapshot' => $item['mSvc'],
                'service_usage_produce_kg' => $item['produceKg'],
                'internal_service_usage_value' => $item['mSvc'],
                'capital_share_amount' => $item['capShare'],
                'service_share_amount' => $item['svcShare'],
                'total_allocated_amount' => $item['totalAllocated'],
                'debt_deduction' => $item['debtDeduction'],
                'net_payout_amount' => $item['netPayout'],
                'reinvest_as_capital' => false,
            ]);
        }
    }

    private function toDomainEntity(SurplusDistributionPlanModel $plan): SurplusDistributionPlan
    {
        return new SurplusDistributionPlan(
            id: $plan->id,
            cooperativeId: $plan->cooperative_id,
            planCode: $plan->plan_code,
            financialYear: (int) $plan->financial_year,
            totalSurplus: (float) $plan->total_surplus,
            distributableSurplus: (float) $plan->distributable_surplus,
            capitalWeight: (float) $plan->capital_weight,
            serviceUsageWeight: (float) $plan->service_usage_weight,
            status: $plan->status,
            createdBy: $plan->created_by,
            approvedBy: $plan->approved_by
        );
    }
}
