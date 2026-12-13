<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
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
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;

class SurplusDistributionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly SurplusReconciliationService $reconciliationService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function listPlans(array $filters = [], int $perPage = 15, string $sort = '-financial_year'): LengthAwarePaginator
    {
        $query = SurplusDistributionPlanModel::with(['cooperative', 'creator', 'approver', 'allocations.member']);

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
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('financial_year', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getPlanById(string $id): SurplusDistributionPlanModel
    {
        $query = SurplusDistributionPlanModel::with(['cooperative', 'creator', 'approver', 'allocations.member']);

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

        $planCode = $dto->customPlanCode ?: strtoupper("PADP-{$dto->financialYear}-".Str::random(4));

        $exists = SurplusDistributionPlanModel::where('cooperative_id', $coopId)
            ->where('financial_year', $dto->financialYear)
            ->exists();

        if ($exists) {
            throw new DomainException("Phương án phân phối thặng dư năm {$dto->financialYear} đã tồn tại cho Hợp tác xã", 'DUPLICATE_SURPLUS_PLAN', null, 409);
        }

        $reconciliationPreview = $this->reconciliationService->buildPreview($dto->financialYear, $coopId);
        $systemComputedSurplus = (float) ($reconciliationPreview['system_computed_surplus'] ?? 0.0);
        $unallocatedAmount = round(max(0.0, $dto->totalSurplus - $dto->distributableSurplus), 2);
        $reserveFundRate = $dto->reserveFundRate ?? ($dto->totalSurplus > 0 ? round(($unallocatedAmount / $dto->totalSurplus) * 100, 2) : $minReserveRate);

        $domainEntity = new SurplusDistributionPlan(
            id: (string) Str::uuid(),
            cooperativeId: $coopId,
            planCode: $planCode,
            financialYear: $dto->financialYear,
            totalSurplus: $dto->totalSurplus,
            distributableSurplus: $dto->distributableSurplus,
            capitalWeight: $dto->capitalWeight,
            serviceUsageWeight: $dto->serviceUsageWeight,
            status: 'DRAFT',
            createdBy: auth()->check() ? auth()->id() : null
        );

        return DB::transaction(function () use ($domainEntity, $coopId, $dto, $reconciliationPreview, $systemComputedSurplus, $unallocatedAmount, $reserveFundRate) {
            $plan = SurplusDistributionPlanModel::create([
                'id' => $domainEntity->id,
                'cooperative_id' => $domainEntity->cooperativeId,
                'plan_code' => $domainEntity->planCode,
                'financial_year' => $domainEntity->financialYear,
                'total_surplus' => $domainEntity->totalSurplus,
                'system_computed_surplus' => $systemComputedSurplus,
                'is_manual_override' => $dto->isManualOverride,
                'adjustment_reason' => $dto->adjustmentReason,
                'unallocated_common_fund_amount' => $unallocatedAmount,
                'reserve_fund_rate' => $reserveFundRate,
                'distributable_surplus' => $domainEntity->distributableSurplus,
                'capital_weight' => $domainEntity->capitalWeight,
                'service_usage_weight' => $domainEntity->serviceUsageWeight,
                'patronage_distribution_rate' => $domainEntity->serviceUsageWeight,
                'source_result_reference' => $reconciliationPreview,
                'status' => $domainEntity->status,
                'created_by' => $domainEntity->createdBy,
            ]);

            $activeMembers = MemberModel::where('cooperative_id', $coopId)
                ->where('status', 'ACTIVE')
                ->orderBy('created_at')
                ->orderBy('id')
                ->get();

            if ($activeMembers->isEmpty()) {
                throw new DomainException('Hợp tác xã chưa có xã viên ACTIVE để phân phối thặng dư', 'NO_ACTIVE_MEMBERS', null, 400);
            }

            $memberIds = $activeMembers->pluck('id')->all();

            // Batch-load capital contributions and input material issues (avoids N+1)
            $capByMember = CapitalContributionModel::whereIn('member_id', $memberIds)
                ->where('status', 'PAID')
                ->select('member_id', DB::raw('SUM(amount) as total_cap'))
                ->groupBy('member_id')
                ->pluck('total_cap', 'member_id');

            $materialSvcByMember = StockIssueModel::where('cooperative_id', $coopId)
                ->whereIn('member_id', $memberIds)
                ->where('status', 'APPROVED')
                ->whereYear('issue_date', $domainEntity->financialYear)
                ->select('member_id', DB::raw('SUM(total_amount) as total_mat_svc'))
                ->groupBy('member_id')
                ->pluck('total_mat_svc', 'member_id');

            $assignmentsByPlot = MemberPlotAssignmentModel::whereIn('member_id', $memberIds)
                ->get(['member_id', 'plot_id']);
            $allPlotIds = $assignmentsByPlot->pluck('plot_id')->unique()->values()->all();
            $harvestsByPlot = $allPlotIds !== []
                ? HarvestModel::whereIn('plot_id', $allPlotIds)
                    ->whereYear('harvest_date', $domainEntity->financialYear)
                    ->get()
                    ->groupBy('plot_id')
                : collect();

            $memberCapitals = [];
            $memberServices = [];
            $totalCoopCapital = 0.0;
            $totalCoopService = 0.0;

            foreach ($activeMembers as $m) {
                $cap = (float) ($capByMember[$m->id] ?? 0.0);
                $materialSvc = (float) ($materialSvcByMember[$m->id] ?? 0.0);

                $plotIds = $assignmentsByPlot->where('member_id', $m->id)->pluck('plot_id')->unique();
                $produceSvc = 0.0;
                foreach ($plotIds as $plotId) {
                    foreach ($harvestsByPlot->get($plotId, collect()) as $h) {
                        if (!empty($h->quality_information['settled_gross_value'])) {
                            $produceSvc += (float) $h->quality_information['settled_gross_value'];
                        } else {
                            $hGradeA = (float) $h->grade_a_kg;
                            $hGradeB = (float) $h->grade_b_kg;
                            if ($h->is_over_quota && in_array($h->quota_audit_status, ['NEEDS_RECONCILIATION', 'REJECTED'], true)) {
                                $excess = max(0.0, (float) ($h->quota_excess_kg ?? 0));
                                $fromB = min($hGradeB, $excess);
                                $hGradeB -= $fromB;
                                $rem = $excess - $fromB;
                                if ($rem > 0) {
                                    $hGradeA = max(0.0, $hGradeA - $rem);
                                }
                            }
                            $produceSvc += ($hGradeA * 35000.0) + ($hGradeB * 25000.0);
                        }
                    }
                }

                $svc = $materialSvc + $produceSvc;

                $memberCapitals[$m->id] = $cap;
                $memberServices[$m->id] = $svc;

                $totalCoopCapital += $cap;
                $totalCoopService += $svc;
            }

            $capPool = round($domainEntity->distributableSurplus * ($domainEntity->capitalWeight / 100.0), 2);
            $svcPool = round($domainEntity->distributableSurplus - $capPool, 2);

            $memberCount = $activeMembers->count();
            $computedAllocations = [];
            $sumCapShares = 0.0;
            $sumSvcShares = 0.0;

            foreach ($activeMembers as $idx => $m) {
                $mCap = $memberCapitals[$m->id];
                $mSvc = $memberServices[$m->id];

                $capShare = $totalCoopCapital > 0
                    ? round($capPool * ($mCap / $totalCoopCapital), 2)
                    : round($capPool / max(1, $memberCount), 2);

                $svcShare = $totalCoopService > 0
                    ? round($svcPool * ($mSvc / $totalCoopService), 2)
                    : round($svcPool / max(1, $memberCount), 2);

                $sumCapShares += $capShare;
                $sumSvcShares += $svcShare;

                $computedAllocations[] = [
                    'member' => $m,
                    'mCap' => $mCap,
                    'mSvc' => $mSvc,
                    'capShare' => $capShare,
                    'svcShare' => $svcShare,
                ];
            }

            // Reconcile any +/- 0.01 rounding residual on the final allocation so total equals distributableSurplus exactly
            $capResidual = round($capPool - $sumCapShares, 2);
            $svcResidual = round($svcPool - $sumSvcShares, 2);
            if ($memberCount > 0 && (abs($capResidual) >= 0.01 || abs($svcResidual) >= 0.01)) {
                $lastIdx = $memberCount - 1;
                $computedAllocations[$lastIdx]['capShare'] = max(0.0, round($computedAllocations[$lastIdx]['capShare'] + $capResidual, 2));
                $computedAllocations[$lastIdx]['svcShare'] = max(0.0, round($computedAllocations[$lastIdx]['svcShare'] + $svcResidual, 2));
            }

            foreach ($computedAllocations as $item) {
                $totalAllocated = round($item['capShare'] + $item['svcShare'], 2);

                SurplusDistributionAllocationModel::create([
                    'id' => (string) Str::uuid(),
                    'plan_id' => $plan->id,
                    'member_id' => $item['member']->id,
                    'capital_contribution_snapshot' => $item['mCap'],
                    'service_usage_snapshot' => $item['mSvc'],
                    'capital_share_amount' => $item['capShare'],
                    'service_share_amount' => $item['svcShare'],
                    'total_allocated_amount' => $totalAllocated,
                    'debt_deduction' => 0.00,
                    'net_payout_amount' => $totalAllocated,
                    'reinvest_as_capital' => false,
                ]);
            }

            $this->auditService->log(
                action: 'SURPLUS_PLAN_CREATED',
                entityType: 'SurplusDistributionPlan',
                entityId: $plan->id,
                after: $plan->toArray(),
                cooperativeId: $coopId
            );

            return $plan->load(['allocations.member', 'creator']);
        });
    }

    public function submitPlan(string $id): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        $domainEntity = new SurplusDistributionPlan(
            id: $plan->id,
            cooperativeId: $plan->cooperative_id,
            planCode: $plan->plan_code,
            financialYear: $plan->financial_year,
            totalSurplus: (float) $plan->total_surplus,
            distributableSurplus: (float) $plan->distributable_surplus,
            capitalWeight: (float) $plan->capital_weight,
            serviceUsageWeight: (float) $plan->service_usage_weight,
            status: $plan->status
        );

        $domainEntity->submit();
        $plan->update(['status' => $domainEntity->status]);

        $this->auditService->log(
            action: 'SURPLUS_PLAN_SUBMITTED',
            entityType: 'SurplusDistributionPlan',
            entityId: $plan->id,
            after: $plan->toArray(),
            cooperativeId: $plan->cooperative_id
        );

        return $plan->fresh(['allocations.member', 'creator']);
    }

    public function approvePlan(string $id): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        if ($plan->status === 'APPROVED') {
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

            if ($lockedPlan->status === 'APPROVED') {
                return $lockedPlan->fresh(['allocations.member', 'creator', 'approver']);
            }

            $domainEntity = new SurplusDistributionPlan(
                id: $lockedPlan->id,
                cooperativeId: $lockedPlan->cooperative_id,
                planCode: $lockedPlan->plan_code,
                financialYear: $lockedPlan->financial_year,
                totalSurplus: (float) $lockedPlan->total_surplus,
                distributableSurplus: (float) $lockedPlan->distributable_surplus,
                capitalWeight: (float) $lockedPlan->capital_weight,
                serviceUsageWeight: (float) $lockedPlan->service_usage_weight,
                status: $lockedPlan->status,
                createdBy: $lockedPlan->created_by,
                approvedBy: $lockedPlan->approved_by
            );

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

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver']);
        });
    }

    public function executePlan(string $id, array $options = []): SurplusDistributionPlanModel
    {
        $plan = $this->getPlanById($id);

        if ($plan->status === 'EXECUTED') {
            return $plan; // Idempotent
        }

        if ($plan->status !== 'APPROVED') {
            throw new DomainException('Chỉ có thể thực thi chi trả / tái đầu tư khi phương án đã được phê duyệt', 'INVALID_PLAN_STATUS', null, 400);
        }

        return DB::transaction(function () use ($plan, $options) {
            $lockedPlan = SurplusDistributionPlanModel::where('id', $plan->id)->lockForUpdate()->first();
            if ($lockedPlan->status === 'EXECUTED') {
                return $lockedPlan->fresh(['allocations.member', 'creator', 'approver']);
            }

            $postingDate = now()->toDateString();
            $this->accountingPeriodService->assertPostingDateOpen($lockedPlan->cooperative_id, $postingDate);

            $coop = CooperativeModel::where('id', $lockedPlan->cooperative_id)->lockForUpdate()->first();
            $charterCapital = (float) ($coop?->charter_capital ?? 0);
            $maxCapitalPercent = (float) config('htx.legal.member_capital_max_percent', 30.0);
            $associateTypes = ['ASSOCIATED', 'ASSOCIATE', 'CAPITAL_ASSOCIATE', 'LIEN_KET', 'LIEN_KET_GOP_VON'];

            $allocations = $lockedPlan->allocations()->with(['member' => fn ($q) => $q->withTrashed()])->get();

            $resolveIsReinvest = function ($alloc, $member) use ($options): bool {
                // Terminated or soft-deleted members cannot reinvest as share capital; settle via cash payout
                if ($member->status === 'TERMINATED' || (method_exists($member, 'trashed') && $member->trashed())) {
                    return false;
                }
                if (isset($options['reinvest_member_ids']) && is_array($options['reinvest_member_ids'])) {
                    return in_array($alloc->member_id, $options['reinvest_member_ids']);
                }
                if (isset($options['reinvest_as_capital'])) {
                    return (bool) $options['reinvest_as_capital'];
                }

                return (bool) $alloc->reinvest_as_capital;
            };

            // Pre-calculate total cash payout required to prevent negative cash balance (TT 71/2024/TT-BTC)
            $totalCashPayout = 0.0;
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
                if ((float) $alloc->total_allocated_amount <= 0) {
                    continue;
                }
                if (!$resolveIsReinvest($alloc, $member)) {
                    $totalCashPayout += (float) $alloc->total_allocated_amount;
                }
            }

            $fundChannel = strtoupper((string) ($options['fund_channel'] ?? 'CASH_111')) === 'BANK_112' ? 'BANK_112' : 'CASH_111';

            if ($totalCashPayout > 0) {
                $channelQuery = CashTransactionModel::where('cooperative_id', $lockedPlan->cooperative_id)
                    ->where('status', 'POSTED')
                    ->whereNull('reversal_of_id')
                    ->when(
                        $fundChannel === 'BANK_112',
                        fn ($q) => $q->where('fund_channel', 'BANK_112'),
                        fn ($q) => $q->where(fn ($sub) => $sub->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel'))
                    );

                $income = (float) (clone $channelQuery)->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
                $expense = (float) (clone $channelQuery)->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
                $currentCashBalance = $income - $expense;

                if ($currentCashBalance < $totalCashPayout) {
                    $channelLabel = $fundChannel === 'BANK_112' ? 'tài khoản ngân hàng (TK 112)' : 'quỹ tiền mặt (TK 111)';
                    throw new DomainException(
                        "Số dư {$channelLabel} hiện tại (".number_format($currentCashBalance, 0, ',', '.').' đ) không đủ để chi trả thặng dư tiền mặt ('.number_format($totalCashPayout, 0, ',', '.').' đ). Vui lòng nạp quỹ hoặc chuyển xã viên sang tái đầu tư vốn!',
                        'INSUFFICIENT_CASH_BALANCE',
                        null,
                        422
                    );
                }
            }

            $existingCoopPaidCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($lockedPlan) {
                $q->where('cooperative_id', $lockedPlan->cooperative_id);
            })->where('status', 'PAID')->sum('amount');

            $existingAssociateCapital = (float) CapitalContributionModel::whereHas('member', function ($q) use ($lockedPlan, $associateTypes) {
                $q->where('cooperative_id', $lockedPlan->cooperative_id)
                    ->whereIn('member_type', $associateTypes);
            })->where('status', 'PAID')->sum('amount');

            $reinvestTotal = 0.0;
            $associateReinvestTotal = 0.0;
            $executedCashTotal = 0.0;

            foreach ($allocations as $alloc) {
                $member = $alloc->member;
                if (!$member || (float) $alloc->total_allocated_amount <= 0) {
                    continue;
                }

                $payoutAmount = (float) $alloc->total_allocated_amount;
                $reinvest = $resolveIsReinvest($alloc, $member);

                if ($reinvest) {
                    $memberCurrentPaid = (float) CapitalContributionModel::where('member_id', $member->id)
                        ->where('status', 'PAID')
                        ->lockForUpdate()
                        ->get(['amount'])
                        ->sum('amount');
                    $projectedMemberPaid = $memberCurrentPaid + $payoutAmount;
                    $projectedCoopPaid = $existingCoopPaidCapital + $reinvestTotal + $payoutAmount;
                    $capDenominator = $charterCapital > 0
                        ? max($charterCapital, $projectedCoopPaid)
                        : $projectedCoopPaid;

                    if ($capDenominator > 0 && $projectedCoopPaid > $projectedMemberPaid && (($projectedMemberPaid / $capDenominator) * 100.0) > $maxCapitalPercent) {
                        $ratio = round(($projectedMemberPaid / $capDenominator) * 100, 2);
                        throw new DomainException(
                            "Tái đầu tư thặng dư làm tỷ lệ vốn góp của xã viên [{$member->member_code}] đạt {$ratio}%, vượt trần {$maxCapitalPercent}% theo Điều 74 Luật HTX 2023!",
                            'ERR_CAPITAL_EXCEED_LIMIT',
                            ['member_id' => $member->id, 'projected_ratio' => $ratio],
                            422
                        );
                    }

                    if (in_array($member->member_type, $associateTypes, true)) {
                        $projectedAssociateTotal = $existingAssociateCapital + $associateReinvestTotal + $payoutAmount;
                        if ($capDenominator > 0 && $projectedCoopPaid > $projectedAssociateTotal && (($projectedAssociateTotal / $capDenominator) * 100.0) > $maxCapitalPercent) {
                            $ratio = round(($projectedAssociateTotal / $capDenominator) * 100, 2);
                            throw new DomainException(
                                "Tái đầu tư thặng dư làm tổng vốn nhóm Thành viên liên kết đạt {$ratio}%, vượt trần {$maxCapitalPercent}% theo Luật HTX 2023!",
                                'ERR_ASSOCIATE_GROUP_CAPITAL_EXCEED_LIMIT',
                                ['member_id' => $member->id, 'projected_ratio' => $ratio],
                                422
                            );
                        }
                        $associateReinvestTotal += $payoutAmount;
                    }

                    // Option A: REINVEST AS CAPITAL CONTRIBUTION -> Closes circle back to Stage 1!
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

                    // Increase member credit limit by 50% of reinvested capital
                    $newCreditLimit = (float) ($member->credit_limit ?? 0) + ($payoutAmount * 0.5);
                    $member->update(['credit_limit' => $newCreditLimit]);

                    $alloc->update([
                        'reinvest_as_capital' => true,
                        'net_payout_amount' => 0.00,
                    ]);
                } else {
                    // Option B: CASH PAYOUT -> Records Cash Expense in Cashbook
                    $voucherNo = strtoupper("PC-TD-{$lockedPlan->financial_year}-".Str::random(4));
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
                        'created_by' => auth()->check() ? auth()->id() : null,
                        'approved_by' => $lockedPlan->approved_by ?? (auth()->check() ? auth()->id() : null),
                    ]);

                    $executedCashTotal += $payoutAmount;

                    $alloc->update([
                        'reinvest_as_capital' => false,
                        'net_payout_amount' => $payoutAmount,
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

            $lockedPlan->update(['status' => 'EXECUTED']);

            $this->auditService->log(
                action: 'SURPLUS_PLAN_EXECUTED',
                entityType: 'SurplusDistributionPlan',
                entityId: $lockedPlan->id,
                after: $lockedPlan->toArray(),
                cooperativeId: $lockedPlan->cooperative_id
            );

            return $lockedPlan->fresh(['allocations.member', 'creator', 'approver']);
        });
    }
}
