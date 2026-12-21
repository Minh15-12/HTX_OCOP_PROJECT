<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\DTOs\CreateSurplusDistributionPlanDTO;
use Modules\Finance\Domain\Entities\SurplusDistributionPlan;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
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

        if ($plan->status !== SurplusDistributionPlan::STATUS_APPROVED) {
            throw new DomainException('Chỉ có thể thực thi chi trả / tái đầu tư khi phương án đã được phê duyệt', 'INVALID_PLAN_STATUS', null, 400);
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

            // Pre-pass: compute total cash payout and batch-level reinvestment totals so 30% cap is order-independent
            $totalCashPayout = 0.0;
            $plannedBatchReinvestTotal = 0.0;
            $plannedBatchAssociateReinvest = 0.0;
            $plannedReinvestByMember = [];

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
                if ($resolveIsReinvest($alloc, $member)) {
                    $plannedBatchReinvestTotal += $amount;
                    $plannedReinvestByMember[$member->id] = ($plannedReinvestByMember[$member->id] ?? 0.0) + $amount;
                    if (in_array($member->member_type, $associateTypes, true)) {
                        $plannedBatchAssociateReinvest += $amount;
                    }
                } else {
                    $totalCashPayout += $amount;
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
            $actorId = auth()->check() ? auth()->id() : null;

            foreach ($allocations as $alloc) {
                $member = $alloc->member;
                if (!$member || (float) $alloc->total_allocated_amount <= 0) {
                    continue;
                }

                $payoutAmount = (float) $alloc->total_allocated_amount;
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

                    $reinvestTotal += $payoutAmount;

                    if ($bonusCreditRate > 0) {
                        $newCreditLimit = round((float) ($member->credit_limit ?? 0) + ($payoutAmount * $bonusCreditRate), 2);
                        $member->update(['credit_limit' => $newCreditLimit]);
                    }

                    $alloc->update([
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
                        ],
                        'created_by' => $actorId,
                        'approved_by' => $lockedPlan->approved_by ?? $actorId,
                    ]);

                    $executedCashTotal += $payoutAmount;

                    $alloc->update([
                        'reinvest_as_capital' => false,
                        'net_payout_amount' => $payoutAmount,
                        'payout_channel' => $fundChannel,
                        'payout_voucher_number' => $voucherNo,
                        'reinvest_certificate_code' => null,
                    ]);
                }
            }

            $reserveAmount = max(0.0, round((float) $lockedPlan->total_surplus - (float) $lockedPlan->distributable_surplus, 2));
            $this->journalPostingService->postSurplusDistribution(
                plan: $lockedPlan,
                reserveAmount: $reserveAmount,
                cashPayoutTotal: round($executedCashTotal, 2),
                reinvestTotal: round($reinvestTotal, 2),
                fundChannel: $fundChannel
            );

            $lockedPlan->update([
                'status' => SurplusDistributionPlan::STATUS_EXECUTED,
                'executed_by' => $actorId,
                'executed_at' => now(),
                'executed_fund_channel' => $executedCashTotal > 0 ? $fundChannel : 'REINVEST_CAPITAL',
            ]);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_EXECUTED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: [
                    'status' => $lockedPlan->status,
                    'executed_by' => $actorId,
                    'fund_channel' => $fundChannel,
                    'cash_payout_total' => round($executedCashTotal, 2),
                    'reinvest_total' => round($reinvestTotal, 2),
                ],
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver', 'rejector', 'canceller', 'executor']);
        });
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
