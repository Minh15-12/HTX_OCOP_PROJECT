<?php

namespace Modules\Finance\Application\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;

/**
 * Computes deterministic, tenant-scoped member allocations using Largest Remainder (Hamilton) rounding
 * so the sum of member shares always matches distributable_surplus to the exact dong/cent.
 */
class SurplusAllocationCalculator
{
    /**
     * @param  Collection<int, MemberModel>  $activeMembers
     * @return array<int, array{
     *     member: MemberModel,
     *     mCap: float,
     *     mSvc: float,
     *     produceKg: float,
     *     capShare: float,
     *     svcShare: float,
     *     totalAllocated: float,
     *     debtDeduction: float,
     *     netPayout: float
     * }>
     */
    public function calculate(
        string $cooperativeId,
        int $financialYear,
        Collection $activeMembers,
        float $distributableSurplus,
        float $capitalWeight,
        bool $autoDeductOverdueDebt = false
    ): array {
        $memberIds = $activeMembers->pluck('id')->all();
        if ($memberIds === []) {
            return [];
        }

        $capByMember = CapitalContributionModel::whereIn('member_id', $memberIds)
            ->where('status', 'PAID')
            ->select('member_id', DB::raw('SUM(amount) as total_cap'))
            ->groupBy('member_id')
            ->pluck('total_cap', 'member_id');

        $materialSvcByMember = StockIssueModel::where('cooperative_id', $cooperativeId)
            ->whereIn('member_id', $memberIds)
            ->where('status', 'APPROVED')
            ->whereYear('issue_date', $financialYear)
            ->select('member_id', DB::raw('SUM(total_amount) as total_mat_svc'))
            ->groupBy('member_id')
            ->pluck('total_mat_svc', 'member_id');

        $assignments = MemberPlotAssignmentModel::whereIn('member_id', $memberIds)
            ->orderByDesc('start_date')
            ->get(['member_id', 'plot_id', 'start_date', 'end_date', 'status']);

        $allPlotIds = $assignments->pluck('plot_id')->unique()->values()->all();

        // Scope harvests strictly to the current cooperative to guarantee tenant isolation
        $harvestsByPlot = $allPlotIds !== []
            ? HarvestModel::whereIn('plot_id', $allPlotIds)
                ->whereYear('harvest_date', $financialYear)
                ->whereHas('plot.productionUnit', fn ($q) => $q->where('cooperative_id', $cooperativeId))
                ->get()
                ->groupBy('plot_id')
            : collect();

        $gradeAPrice = (float) config('htx.coop_policy.default_grade_a_unit_price', 35000.0);
        $gradeBPrice = (float) config('htx.coop_policy.default_grade_b_unit_price', 25000.0);

        // Assign each harvest record to at most ONE member (prevents double-counting shared/transferred plots)
        $produceValueByMember = array_fill_keys($memberIds, 0.0);
        $produceKgByMember = array_fill_keys($memberIds, 0.0);
        $assignmentsByPlot = $assignments->groupBy('plot_id');

        foreach ($harvestsByPlot as $plotId => $plotHarvests) {
            $plotAssignments = $assignmentsByPlot->get($plotId, collect());
            if ($plotAssignments->isEmpty()) {
                continue;
            }

            foreach ($plotHarvests as $h) {
                $harvestDateStr = $h->harvest_date ? $h->harvest_date->format('Y-m-d') : null;
                $ownerAssignment = $this->resolveHarvestOwnerAssignment($plotAssignments, $harvestDateStr);
                if (!$ownerAssignment) {
                    continue;
                }

                $ownerMemberId = $ownerAssignment->member_id;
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

                $validKg = max(0.0, $hGradeA + $hGradeB);
                $produceKgByMember[$ownerMemberId] = round(($produceKgByMember[$ownerMemberId] ?? 0.0) + $validKg, 2);

                if (!empty($h->quality_information['settled_gross_value'])) {
                    $value = (float) $h->quality_information['settled_gross_value'];
                } else {
                    $value = ($hGradeA * $gradeAPrice) + ($hGradeB * $gradeBPrice);
                }

                $produceValueByMember[$ownerMemberId] = round(($produceValueByMember[$ownerMemberId] ?? 0.0) + $value, 2);
            }
        }

        // Load open receivable debts per member if auto-deduction is enabled
        $openDebtByMember = [];
        if ($autoDeductOverdueDebt) {
            $debts = ReceivablePayableModel::where('cooperative_id', $cooperativeId)
                ->where('debt_type', 'RECEIVABLE')
                ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED', 'OVERDUE'])
                ->where('outstanding_amount', '>', 0)
                ->where(function ($q) use ($memberIds) {
                    $q->whereIn('member_id', $memberIds)->orWhereIn('counterparty_id', $memberIds);
                })
                ->get(['member_id', 'counterparty_id', 'outstanding_amount']);

            foreach ($debts as $debt) {
                $targetId = $debt->member_id ?: $debt->counterparty_id;
                if ($targetId && in_array($targetId, $memberIds, true)) {
                    $openDebtByMember[$targetId] = round(($openDebtByMember[$targetId] ?? 0.0) + (float) $debt->outstanding_amount, 2);
                }
            }
        }

        $memberCapitals = [];
        $memberServices = [];
        $totalCoopCapital = 0.0;
        $totalCoopService = 0.0;

        foreach ($activeMembers as $m) {
            $cap = round((float) ($capByMember[$m->id] ?? 0.0), 2);
            $materialSvc = round((float) ($materialSvcByMember[$m->id] ?? 0.0), 2);
            $produceSvc = round((float) ($produceValueByMember[$m->id] ?? 0.0), 2);
            $svc = round($materialSvc + $produceSvc, 2);

            $memberCapitals[$m->id] = $cap;
            $memberServices[$m->id] = $svc;
            $totalCoopCapital += $cap;
            $totalCoopService += $svc;
        }

        $capPool = round($distributableSurplus * ($capitalWeight / 100.0), 2);
        $svcPool = round($distributableSurplus - $capPool, 2);

        $capShares = $this->allocatePoolLargestRemainder($memberCapitals, $totalCoopCapital, $capPool);
        $svcShares = $this->allocatePoolLargestRemainder($memberServices, $totalCoopService, $svcPool);

        $results = [];
        foreach ($activeMembers as $m) {
            $capShare = $capShares[$m->id] ?? 0.0;
            $svcShare = $svcShares[$m->id] ?? 0.0;
            $totalAllocated = round($capShare + $svcShare, 2);
            $memberDebt = (float) ($openDebtByMember[$m->id] ?? 0.0);
            $debtDeduction = $autoDeductOverdueDebt ? round(min($totalAllocated, $memberDebt), 2) : 0.0;
            $netPayout = round(max(0.0, $totalAllocated - $debtDeduction), 2);

            $results[] = [
                'member' => $m,
                'mCap' => $memberCapitals[$m->id],
                'mSvc' => $memberServices[$m->id],
                'produceKg' => round((float) ($produceKgByMember[$m->id] ?? 0.0), 2),
                'capShare' => $capShare,
                'svcShare' => $svcShare,
                'totalAllocated' => $totalAllocated,
                'debtDeduction' => $debtDeduction,
                'netPayout' => $netPayout,
            ];
        }

        return $results;
    }

    /**
     * Hamilton / Largest Remainder rounding to 2 decimal places (or whole units when pool is whole).
     * Guarantees sum(shares) === $pool exactly without dumping all residual onto the last member.
     *
     * @param  array<string, float>  $weightsById
     * @return array<string, float>
     */
    private function allocatePoolLargestRemainder(array $weightsById, float $totalWeight, float $pool): array
    {
        $count = count($weightsById);
        if ($count === 0) {
            return [];
        }
        if ($pool <= 0.0) {
            return array_fill_keys(array_keys($weightsById), 0.0);
        }

        // Use whole-dong precision (scale=1) if pool has no fractional cents, otherwise 0.01 (scale=100)
        $scale = abs($pool - round($pool, 0)) < 0.001 ? 1 : 100;
        $poolUnits = (int) round($pool * $scale);

        $floors = [];
        $remainders = [];
        $sumFloors = 0;

        foreach ($weightsById as $id => $weight) {
            $ratio = $totalWeight > 0 ? ($weight / $totalWeight) : (1.0 / $count);
            $exactUnits = $poolUnits * $ratio;
            $floorUnits = (int) floor($exactUnits + 1e-9);
            $floors[$id] = $floorUnits;
            $remainders[$id] = $exactUnits - $floorUnits;
            $sumFloors += $floorUnits;
        }

        $residualUnits = $poolUnits - $sumFloors;
        if ($residualUnits > 0) {
            // Sort IDs by largest remainder descending (tie-breaker: higher weight, then stable key order)
            $ids = array_keys($weightsById);
            usort($ids, function (string $a, string $b) use ($remainders, $weightsById): int {
                $diff = $remainders[$b] <=> $remainders[$a];
                if ($diff !== 0) {
                    return $diff;
                }

                return ($weightsById[$b] <=> $weightsById[$a]);
            });

            for ($i = 0; $i < $residualUnits && $i < $count; $i++) {
                $floors[$ids[$i]]++;
            }
        }

        $shares = [];
        foreach ($floors as $id => $units) {
            $shares[$id] = round($units / $scale, 2);
        }

        return $shares;
    }

    /**
     * Picks the single assignment active on the harvest date (preferring ACTIVE status and latest start_date).
     */
    private function resolveHarvestOwnerAssignment(Collection $plotAssignments, ?string $harvestDate): ?MemberPlotAssignmentModel
    {
        if ($harvestDate !== null) {
            $matching = $plotAssignments->filter(function (MemberPlotAssignmentModel $a) use ($harvestDate) {
                $start = $a->start_date ? $a->start_date->format('Y-m-d') : null;
                $end = $a->end_date ? $a->end_date->format('Y-m-d') : null;
                if ($start && $harvestDate < $start) {
                    return false;
                }
                if ($end && $harvestDate > $end) {
                    return false;
                }

                return true;
            });

            if ($matching->isNotEmpty()) {
                $activeMatch = $matching->first(fn ($a) => strtoupper((string) $a->status) === 'ACTIVE');

                return $activeMatch ?: $matching->first();
            }
        }

        $activeFallback = $plotAssignments->first(fn ($a) => strtoupper((string) $a->status) === 'ACTIVE');

        return $activeFallback ?: $plotAssignments->first();
    }
}
