<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\Services\ReceivablePayableService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;

class HarvestSettlementService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly ReceivablePayableService $receivablePayableService,
        private readonly AuditService $auditService
    ) {}

    /**
     * Aggregate Grade A and Grade B harvest quantities for a crop season
     * and settle member payout after deducting warehouse credit advance (debt offset).
     */
    public function settleSeasonHarvests(
        string $seasonId,
        string $memberId,
        float $gradeAPrice = 35000,
        float $gradeBPrice = 25000,
        float $serviceFeeRate = 0.025,
        string $fundChannel = 'CASH_111'
    ): array {
        $season = CropSeasonModel::with([
            'productionUnit' => fn ($q) => $q->withoutTenantScope(),
        ])->find($seasonId);
        if (!$season) {
            throw new DomainException('Không tìm thấy thông tin mùa vụ canh tác', 'SEASON_NOT_FOUND', null, 404);
        }

        $coopId = $season->productionUnit?->cooperative_id;
        if (!$coopId || ($this->tenantContext->hasTenant() && $coopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException('Bạn không có quyền quyết toán mùa vụ của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        $member = MemberModel::withoutTenantScope()->find($memberId);
        if (!$member) {
            throw new DomainException('Xã viên không tồn tại trong hệ thống', 'MEMBER_NOT_FOUND', null, 404);
        }
        if ($member->cooperative_id !== $coopId) {
            throw new DomainException('Xã viên không thuộc Hợp tác xã của mùa vụ này', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        // Identify plots assigned to the member in this production unit
        $assignedPlotIds = MemberPlotAssignmentModel::where('member_id', $memberId)->pluck('plot_id');

        if ($assignedPlotIds->isEmpty()) {
            throw new DomainException('Xã viên không được phân công canh tác thửa đất nào trong mùa vụ này', 'ERR_MEMBER_NO_ASSIGNED_PLOTS', null, 400);
        }

        return DB::transaction(function () use (
            $season,
            $seasonId,
            $memberId,
            $coopId,
            $assignedPlotIds,
            $gradeAPrice,
            $gradeBPrice,
            $serviceFeeRate,
            $fundChannel
        ) {
            // Lock matching harvests inside transaction to eliminate concurrency double-settlement
            $harvests = HarvestModel::where('crop_season_id', $seasonId)
                ->whereIn('plot_id', $assignedPlotIds)
                ->lockForUpdate()
                ->get();

            if ($harvests->isEmpty()) {
                throw new DomainException('Không có đợt thu hoạch nào của xã viên trong mùa vụ này', 'ERR_NO_HARVESTS_FOUND', null, 400);
            }

            $unsettledHarvests = $harvests->filter(fn ($h) => empty($h->quality_information['is_settled']));
            $supplementalHarvests = $harvests->filter(function ($h) {
                $qi = $h->quality_information ?? [];

                return !empty($qi['is_settled'])
                    && ((float) ($qi['withheld_excess_kg'] ?? 0) > 0)
                    && empty($qi['withheld_excess_settled'])
                    && $h->quota_audit_status === 'APPROVED';
            });

            if ($unsettledHarvests->isEmpty() && $supplementalHarvests->isEmpty()) {
                throw new DomainException('Tất cả các đợt thu hoạch của xã viên trong mùa vụ này đã được quyết toán trước đó', 'ERR_HARVESTS_ALREADY_SETTLED', null, 400);
            }

            $totalGradeA = 0.0;
            $totalGradeB = 0.0;
            $totalReject = 0.0;
            $totalHeldExcessKg = 0.0;
            $grossProduceValue = 0.0;
            $harvestPayloads = [];

            foreach ($unsettledHarvests as $h) {
                $hGradeA = (float) $h->grade_a_kg;
                $hGradeB = (float) $h->grade_b_kg;
                $hReject = (float) $h->reject_kg;
                $excessHeld = 0.0;
                $excessFromA = 0.0;
                $excessFromB = 0.0;

                // Option B anti-fraud quota hold: withhold unapproved excess quantity
                if ($h->is_over_quota && in_array($h->quota_audit_status, ['NEEDS_RECONCILIATION', 'REJECTED'], true)) {
                    $excessHeld = max(0.0, (float) ($h->quota_excess_kg ?? 0));
                    $totalHeldExcessKg += $excessHeld;

                    $excessFromB = min($hGradeB, $excessHeld);
                    $hGradeB -= $excessFromB;
                    $remainingExcess = $excessHeld - $excessFromB;
                    if ($remainingExcess > 0) {
                        $excessFromA = min($hGradeA, $remainingExcess);
                        $hGradeA = max(0.0, $hGradeA - $excessFromA);
                    }
                }

                $harvestGross = round(($hGradeA * $gradeAPrice) + ($hGradeB * $gradeBPrice), 2);
                $totalGradeA += $hGradeA;
                $totalGradeB += $hGradeB;
                $totalReject += $hReject;
                $grossProduceValue += $harvestGross;

                $harvestPayloads[] = [
                    'model' => $h,
                    'mode' => 'INITIAL',
                    'gross_value' => $harvestGross,
                    'withheld_excess_kg' => round($excessHeld, 2),
                    'withheld_excess_grade_a_kg' => round($excessFromA, 2),
                    'withheld_excess_grade_b_kg' => round($excessFromB, 2),
                ];
            }

            foreach ($supplementalHarvests as $h) {
                $qi = $h->quality_information ?? [];
                $supA = (float) ($qi['withheld_excess_grade_a_kg'] ?? 0);
                $supB = (float) ($qi['withheld_excess_grade_b_kg'] ?? ($qi['withheld_excess_kg'] ?? 0));
                $usePriceA = (float) ($qi['settled_grade_a_price'] ?? $gradeAPrice);
                $usePriceB = (float) ($qi['settled_grade_b_price'] ?? $gradeBPrice);
                $supGross = round(($supA * $usePriceA) + ($supB * $usePriceB), 2);

                $totalGradeA += $supA;
                $totalGradeB += $supB;
                $grossProduceValue += $supGross;

                $harvestPayloads[] = [
                    'model' => $h,
                    'mode' => 'SUPPLEMENTAL',
                    'gross_value' => $supGross,
                ];
            }

            $grossProduceValue = round($grossProduceValue, 2);
            if ($grossProduceValue <= 0) {
                throw new DomainException('Giá trị nông sản thu mua không hợp lệ hoặc không có sản lượng đạt tiêu chuẩn', 'ERR_FINANCE_INVALID_SETTLEMENT', null, 400);
            }

            $batchId = (string) Str::uuid();
            $settlementResult = $this->receivablePayableService->offsetHarvestDebt(
                memberId: $memberId,
                harvestProduceValue: $grossProduceValue,
                serviceFeeRate: $serviceFeeRate,
                cooperativeId: $coopId,
                settlementBatchId: $batchId,
                fundChannel: $fundChannel,
                cropSeasonId: $seasonId,
                seasonName: $season->name,
                strictCashCheck: true
            );

            $settledAt = now()->toIso8601String();
            foreach ($harvestPayloads as $entry) {
                /** @var HarvestModel $h */
                $h = $entry['model'];
                $qualityInfo = $h->quality_information ?? [];

                if ($entry['mode'] === 'INITIAL') {
                    $qualityInfo['is_settled'] = true;
                    $qualityInfo['settled_at'] = $settledAt;
                    $qualityInfo['settlement_batch_id'] = $batchId;
                    $qualityInfo['settled_grade_a_price'] = $gradeAPrice;
                    $qualityInfo['settled_grade_b_price'] = $gradeBPrice;
                    $qualityInfo['settled_gross_value'] = $entry['gross_value'];
                    $qualityInfo['withheld_excess_kg'] = $entry['withheld_excess_kg'];
                    $qualityInfo['withheld_excess_grade_a_kg'] = $entry['withheld_excess_grade_a_kg'];
                    $qualityInfo['withheld_excess_grade_b_kg'] = $entry['withheld_excess_grade_b_kg'];
                    $qualityInfo['withheld_excess_settled'] = $entry['withheld_excess_kg'] <= 0;
                } else {
                    $qualityInfo['withheld_excess_settled'] = true;
                    $qualityInfo['supplemental_settled_at'] = $settledAt;
                    $qualityInfo['supplemental_settlement_batch_id'] = $batchId;
                    $qualityInfo['supplemental_gross_value'] = $entry['gross_value'];
                    $qualityInfo['settled_gross_value'] = round(((float) ($qualityInfo['settled_gross_value'] ?? 0)) + $entry['gross_value'], 2);
                }

                $h->update(['quality_information' => $qualityInfo]);
            }

            $this->auditService->log(
                action: 'SEASON_HARVEST_SETTLEMENT_COMPLETED',
                entityType: 'CropSeason',
                entityId: $seasonId,
                after: [
                    'member_id' => $memberId,
                    'settlement_batch_id' => $batchId,
                    'total_grade_a_kg' => round($totalGradeA, 2),
                    'total_grade_b_kg' => round($totalGradeB, 2),
                    'total_reject_kg' => round($totalReject, 2),
                    'gross_produce_value' => $grossProduceValue,
                    'settlement' => $settlementResult,
                ],
                cooperativeId: $coopId
            );

            return [
                'settlement_batch_id' => $batchId,
                'season_id' => $seasonId,
                'member_id' => $memberId,
                'season_name' => $season->name,
                'harvest_count' => count($harvestPayloads),
                'total_grade_a_kg' => round($totalGradeA, 2),
                'total_grade_b_kg' => round($totalGradeB, 2),
                'total_reject_kg' => round($totalReject, 2),
                'grade_a_price' => $gradeAPrice,
                'grade_b_price' => $gradeBPrice,
                'gross_produce_value' => $grossProduceValue,
                'withheld_excess_kg' => round($totalHeldExcessKg, 2),
                'service_fee' => $settlementResult['service_fee'],
                'total_debt_offset' => $settlementResult['total_debt_offset'],
                'net_payout' => $settlementResult['net_payout'],
                'remaining_member_debt' => $settlementResult['remaining_member_debt'],
            ];
        });
    }

    /**
     * Supplemental payout once BKS approves an over-quota harvest that was partially withheld during initial settlement.
     */
    public function settleSupplementalWithheldHarvest(
        string $harvestId,
        ?float $gradeAPrice = null,
        ?float $gradeBPrice = null,
        float $serviceFeeRate = 0.025,
        string $fundChannel = 'CASH_111'
    ): array {
        $harvest = HarvestModel::with([
            'cropSeason.productionUnit' => fn ($q) => $q->withoutTenantScope(),
        ])->find($harvestId);
        if (!$harvest) {
            throw new DomainException('Không tìm thấy đợt thu hoạch để quyết toán bổ sung', 'HARVEST_NOT_FOUND', null, 404);
        }

        $coopId = $harvest->cropSeason?->productionUnit?->cooperative_id;
        if (!$coopId || ($this->tenantContext->hasTenant() && $coopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException('Bạn không có quyền quyết toán thu hoạch của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        $assignment = MemberPlotAssignmentModel::where('plot_id', $harvest->plot_id)->first();
        if (!$assignment) {
            throw new DomainException('Thửa đất thu hoạch chưa được gán cho xã viên phụ trách', 'ERR_MEMBER_NO_ASSIGNED_PLOTS', null, 400);
        }

        return DB::transaction(function () use ($harvestId, $assignment, $coopId, $gradeAPrice, $gradeBPrice, $serviceFeeRate, $fundChannel) {
            $locked = HarvestModel::with('cropSeason')->where('id', $harvestId)->lockForUpdate()->first();
            $qi = $locked->quality_information ?? [];

            if (empty($qi['is_settled'])) {
                throw new DomainException('Đợt thu hoạch này chưa được quyết toán lần đầu, vui lòng quyết toán mùa vụ bình thường', 'INITIAL_SETTLEMENT_REQUIRED', null, 422);
            }

            if ($locked->quota_audit_status !== 'APPROVED') {
                throw new DomainException('Sản lượng vượt trần chưa được Ban kiểm soát phê duyệt (APPROVED)', 'QUOTA_AUDIT_NOT_APPROVED', null, 422);
            }

            $withheldKg = (float) ($qi['withheld_excess_kg'] ?? 0);
            if ($withheldKg <= 0 || !empty($qi['withheld_excess_settled'])) {
                throw new DomainException('Không còn sản lượng tạm giữ nào cần quyết toán bổ sung cho đợt thu hoạch này', 'NO_WITHHELD_EXCESS_PENDING', null, 422);
            }

            $supA = (float) ($qi['withheld_excess_grade_a_kg'] ?? 0);
            $supB = (float) ($qi['withheld_excess_grade_b_kg'] ?? $withheldKg);
            $priceA = $gradeAPrice ?? (float) ($qi['settled_grade_a_price'] ?? 35000);
            $priceB = $gradeBPrice ?? (float) ($qi['settled_grade_b_price'] ?? 25000);
            $supplementalGross = round(($supA * $priceA) + ($supB * $priceB), 2);

            if ($supplementalGross <= 0) {
                throw new DomainException('Giá trị quyết toán bổ sung phải lớn hơn 0', 'ERR_FINANCE_INVALID_SETTLEMENT', null, 400);
            }

            $batchId = (string) Str::uuid();
            $settlementResult = $this->receivablePayableService->offsetHarvestDebt(
                memberId: $assignment->member_id,
                harvestProduceValue: $supplementalGross,
                serviceFeeRate: $serviceFeeRate,
                cooperativeId: $coopId,
                settlementBatchId: $batchId,
                fundChannel: $fundChannel,
                cropSeasonId: $locked->crop_season_id,
                seasonName: $locked->cropSeason?->name,
                strictCashCheck: true
            );

            $qi['withheld_excess_settled'] = true;
            $qi['supplemental_settled_at'] = now()->toIso8601String();
            $qi['supplemental_settlement_batch_id'] = $batchId;
            $qi['supplemental_gross_value'] = $supplementalGross;
            $qi['settled_gross_value'] = round(((float) ($qi['settled_gross_value'] ?? 0)) + $supplementalGross, 2);
            $locked->update(['quality_information' => $qi]);

            $this->auditService->log(
                action: 'HARVEST_SUPPLEMENTAL_SETTLEMENT_COMPLETED',
                entityType: 'Harvest',
                entityId: $locked->id,
                after: [
                    'settlement_batch_id' => $batchId,
                    'member_id' => $assignment->member_id,
                    'released_excess_kg' => $withheldKg,
                    'supplemental_gross_value' => $supplementalGross,
                    'settlement' => $settlementResult,
                ],
                cooperativeId: $coopId
            );

            return [
                'settlement_batch_id' => $batchId,
                'harvest_id' => $locked->id,
                'member_id' => $assignment->member_id,
                'released_excess_kg' => $withheldKg,
                'gross_produce_value' => $supplementalGross,
                'service_fee' => $settlementResult['service_fee'],
                'total_debt_offset' => $settlementResult['total_debt_offset'],
                'net_payout' => $settlementResult['net_payout'],
                'remaining_member_debt' => $settlementResult['remaining_member_debt'],
            ];
        });
    }

    public function listSeasonSettlements(array $filters = []): array
    {
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;

        $dateFrom = !empty($filters['date_from']) ? (string) $filters['date_from'] : null;
        $dateTo = !empty($filters['date_to']) ? (string) $filters['date_to'] : null;
        if (!empty($filters['year']) && !$dateFrom && !$dateTo) {
            $year = (int) $filters['year'];
            if ($year >= 2000 && $year <= 2100) {
                $dateFrom = sprintf('%04d-01-01', $year);
                $dateTo = sprintf('%04d-12-31', $year);
            }
        }

        $cashQuery = CashTransactionModel::with('member')
            ->where('category', 'QUYET_TOAN_MUA_VU')
            ->where('transaction_type', 'EXPENSE')
            ->whereNull('reversal_of_id');

        if (!empty($filters['status'])) {
            $cashQuery->where('status', $filters['status']);
        } else {
            $cashQuery->where('status', 'POSTED');
        }

        if ($coopId) {
            $cashQuery->where('cooperative_id', $coopId);
        }
        if (!empty($filters['member_id'])) {
            $cashQuery->where('member_id', $filters['member_id']);
        }
        if ($dateFrom) {
            $cashQuery->where('transaction_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $cashQuery->where('transaction_date', '<=', $dateTo);
        }

        $cashTxs = $cashQuery->orderBy('transaction_date', 'desc')->get();
        $txIds = $cashTxs->pluck('id')->all();
        $batchIds = $cashTxs->map(fn ($tx) => $tx->evidence_reference['settlement_batch_id'] ?? null)->filter()->all();

        if (empty($txIds) && empty($batchIds)) {
            $linkedDebtSettlements = collect();
        } else {
            $linkedDebtSettlements = DebtSettlementModel::with('debt')
                ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
                ->where(function ($q) use ($txIds, $batchIds) {
                    if (!empty($txIds)) {
                        $q->whereIn('cash_transaction_id', $txIds);
                    }
                    if (!empty($batchIds)) {
                        $q->orWhereIn('settlement_batch_id', $batchIds);
                    }
                })
                ->get();
        }

        $results = collect();

        foreach ($cashTxs as $tx) {
            $memberInfo = is_array($tx->member?->identity_information) ? $tx->member->identity_information : [];
            $evRef = is_array($tx->evidence_reference) ? $tx->evidence_reference : [];
            $batchId = $evRef['settlement_batch_id'] ?? null;

            $linkedDebts = $linkedDebtSettlements->filter(function ($ds) use ($tx, $batchId) {
                return $ds->cash_transaction_id === $tx->id || ($batchId && $ds->settlement_batch_id === $batchId);
            });

            $debtOffset = isset($evRef['debt_offset'])
                ? (float) $evRef['debt_offset']
                : (float) $linkedDebts->sum('amount');
            $netPayout = (float) $tx->amount;
            $feeRate = isset($evRef['service_fee_rate']) ? (float) $evRef['service_fee_rate'] : 0.025;
            $fee = isset($evRef['service_fee'])
                ? (float) $evRef['service_fee']
                : ($feeRate < 1 ? round(($netPayout + $debtOffset) * ($feeRate / max(0.0001, 1 - $feeRate)), 2) : 0.0);
            $gross = isset($evRef['gross_produce_value'])
                ? (float) $evRef['gross_produce_value']
                : round($netPayout + $debtOffset + $fee, 2);
            $firstDebt = $linkedDebts->first();

            $results->push([
                'id' => $tx->id,
                'settlement_batch_id' => $batchId,
                'settlement_date' => $tx->transaction_date ? (is_string($tx->transaction_date) ? $tx->transaction_date : $tx->transaction_date->format('Y-m-d')) : date('Y-m-d'),
                'amount' => $netPayout > 0 ? $netPayout : $debtOffset,
                'gross_amount' => $gross,
                'debt_offset' => $debtOffset,
                'service_fee' => $fee,
                'service_fee_rate' => $feeRate,
                'net_payout' => $netPayout,
                'fund_channel' => $tx->fund_channel ?? ($evRef['fund_channel'] ?? 'CASH_111'),
                'payment_method' => 'HARVEST_OFFSET',
                'note' => $tx->description,
                'debt_code' => $firstDebt?->debt?->debt_code ?? 'KHONG-NO',
                'crop_season_id' => $evRef['crop_season_id'] ?? ($firstDebt?->debt?->crop_season_id ?? null),
                'season_name' => $evRef['season_name'] ?? null,
                'member_id' => $tx->member_id,
                'member_name' => $tx->member?->full_name ?? ($memberInfo['full_name'] ?? 'Xã viên HTX'),
                'bank_name' => $memberInfo['bank_name'] ?? null,
                'bank_account' => $memberInfo['bank_account'] ?? null,
                'voucher_number' => $tx->voucher_number ?? 'PC-QT-001',
                'status' => $tx->status ?? 'POSTED',
            ]);
        }

        // Also include 100%-debt-offset harvest settlements where net_payout = 0 (cash_transaction_id is NULL)
        $offsetOnlyQuery = DebtSettlementModel::with('debt')
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->where('settlement_type', 'HARVEST_OFFSET')
            ->whereNull('cash_transaction_id')
            ->where('status', !empty($filters['status']) ? $filters['status'] : 'POSTED');

        if ($dateFrom) {
            $offsetOnlyQuery->where('settlement_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $offsetOnlyQuery->where('settlement_date', '<=', $dateTo);
        }

        $offsetOnlySettlements = $offsetOnlyQuery
            ->orderBy('settlement_date', 'desc')
            ->get()
            ->groupBy(fn ($ds) => $ds->settlement_batch_id ?: $ds->id);

        $offsetMemberIds = $offsetOnlySettlements
            ->map(fn ($group) => $group->first()?->debt?->counterparty_type === 'MEMBER' ? $group->first()->debt->counterparty_id : null)
            ->filter()
            ->unique()
            ->values()
            ->all();
        $offsetMembersById = empty($offsetMemberIds)
            ? collect()
            : MemberModel::whereIn('id', $offsetMemberIds)->get()->keyBy('id');

        foreach ($offsetOnlySettlements as $groupKey => $group) {
            if ($batchIds && in_array($groupKey, $batchIds, true)) {
                continue;
            }
            $first = $group->first();
            $ref = is_array($first->reference) ? $first->reference : [];
            $debtOffset = isset($ref['debt_offset']) ? (float) $ref['debt_offset'] : (float) $group->sum('amount');
            $feeRate = isset($ref['service_fee_rate']) ? (float) $ref['service_fee_rate'] : 0.025;
            $fee = isset($ref['service_fee']) ? (float) $ref['service_fee'] : round($debtOffset * ($feeRate / max(0.0001, 1 - $feeRate)), 2);
            $gross = isset($ref['gross_produce_value']) ? (float) $ref['gross_produce_value'] : round($debtOffset + $fee, 2);

            $memberId = $first->debt?->counterparty_type === 'MEMBER' ? $first->debt->counterparty_id : null;
            if (!empty($filters['member_id']) && $memberId !== $filters['member_id']) {
                continue;
            }
            $member = $memberId ? $offsetMembersById->get($memberId) : null;
            $memberInfo = is_array($member?->identity_information) ? $member->identity_information : [];

            $results->push([
                'id' => $first->id,
                'settlement_batch_id' => $first->settlement_batch_id,
                'settlement_date' => $first->settlement_date?->format('Y-m-d') ?? date('Y-m-d'),
                'amount' => $debtOffset,
                'gross_amount' => $gross,
                'debt_offset' => $debtOffset,
                'service_fee' => $fee,
                'service_fee_rate' => $feeRate,
                'net_payout' => 0.0,
                'fund_channel' => $ref['fund_channel'] ?? 'CASH_111',
                'payment_method' => 'HARVEST_OFFSET',
                'note' => $first->note ?: 'Cấn trừ toàn bộ sang công nợ vật tư (Thực nhận 0 đ)',
                'debt_code' => $first->debt?->debt_code ?? 'CAN-TRU-NO',
                'crop_season_id' => $ref['crop_season_id'] ?? ($first->debt?->crop_season_id ?? null),
                'season_name' => $ref['season_name'] ?? null,
                'member_id' => $memberId,
                'member_name' => $member?->full_name ?? ($memberInfo['full_name'] ?? $first->debt?->counterparty_name ?? 'Xã viên HTX'),
                'bank_name' => $memberInfo['bank_name'] ?? null,
                'bank_account' => $memberInfo['bank_account'] ?? null,
                'voucher_number' => 'CT-QT-'.strtoupper(substr(str_replace('-', '', (string) $groupKey), 0, 6)),
                'status' => $first->status ?? 'POSTED',
            ]);
        }

        if (!empty($filters['crop_season_id'])) {
            $seasonFilter = (string) $filters['crop_season_id'];
            $results = $results->filter(fn ($row) => ($row['crop_season_id'] ?? null) === $seasonFilter);
        }

        if (!empty($filters['search'])) {
            $needle = mb_strtolower(trim((string) $filters['search']));
            $results = $results->filter(function ($row) use ($needle) {
                return str_contains(mb_strtolower((string) ($row['member_name'] ?? '')), $needle)
                    || str_contains(mb_strtolower((string) ($row['voucher_number'] ?? '')), $needle)
                    || str_contains(mb_strtolower((string) ($row['debt_code'] ?? '')), $needle)
                    || str_contains(mb_strtolower((string) ($row['season_name'] ?? '')), $needle);
            });
        }

        return $results->sortByDesc('settlement_date')->values()->toArray();
    }

    /**
     * Quyết toán hàng loạt nhiều xã viên trong cùng một mùa vụ.
     * Mỗi xã viên chạy trong transaction riêng của settleSeasonHarvests để cô lập lỗi (VD: không đủ quỹ hoặc đã quyết toán).
     *
     * @param  array<int, string>  $memberIds
     */
    public function settleSeasonBatch(
        string $seasonId,
        array $memberIds,
        float $gradeAPrice = 35000,
        float $gradeBPrice = 25000,
        float $serviceFeeRate = 0.025,
        string $fundChannel = 'CASH_111'
    ): array {
        $uniqueMemberIds = array_values(array_unique(array_filter($memberIds)));
        $membersMap = MemberModel::withoutTenantScope()
            ->whereIn('id', $uniqueMemberIds)
            ->get(['id', 'member_code', 'identity_information'])
            ->keyBy('id');

        $succeeded = [];
        $failed = [];
        $totals = [
            'requested_count' => count($uniqueMemberIds),
            'succeeded_count' => 0,
            'failed_count' => 0,
            'total_grade_a_kg' => 0.0,
            'total_grade_b_kg' => 0.0,
            'gross_produce_value' => 0.0,
            'service_fee' => 0.0,
            'total_debt_offset' => 0.0,
            'net_payout' => 0.0,
        ];

        foreach ($uniqueMemberIds as $mId) {
            $member = $membersMap->get($mId);
            $memberName = $member?->identity_information['full_name'] ?? $member?->member_code ?? $mId;
            $memberCode = $member?->member_code ?? '';

            try {
                $res = $this->settleSeasonHarvests(
                    seasonId: $seasonId,
                    memberId: $mId,
                    gradeAPrice: $gradeAPrice,
                    gradeBPrice: $gradeBPrice,
                    serviceFeeRate: $serviceFeeRate,
                    fundChannel: $fundChannel
                );

                $succeeded[] = array_merge($res, [
                    'member_id' => $mId,
                    'member_code' => $memberCode,
                    'member_name' => $memberName,
                ]);

                $totals['succeeded_count']++;
                $totals['total_grade_a_kg'] = round($totals['total_grade_a_kg'] + (float) ($res['total_grade_a_kg'] ?? 0), 2);
                $totals['total_grade_b_kg'] = round($totals['total_grade_b_kg'] + (float) ($res['total_grade_b_kg'] ?? 0), 2);
                $totals['gross_produce_value'] = round($totals['gross_produce_value'] + (float) ($res['gross_produce_value'] ?? 0), 2);
                $totals['service_fee'] = round($totals['service_fee'] + (float) ($res['service_fee'] ?? 0), 2);
                $totals['total_debt_offset'] = round($totals['total_debt_offset'] + (float) ($res['total_debt_offset'] ?? 0), 2);
                $totals['net_payout'] = round($totals['net_payout'] + (float) ($res['net_payout'] ?? 0), 2);
            } catch (\Throwable $e) {
                $failed[] = [
                    'member_id' => $mId,
                    'member_code' => $memberCode,
                    'member_name' => $memberName,
                    'error_code' => $e instanceof DomainException ? $e->getErrorCode() : 'SETTLEMENT_ERROR',
                    'message' => $e->getMessage(),
                ];
                $totals['failed_count']++;
            }
        }

        return [
            'season_id' => $seasonId,
            'fund_channel' => $fundChannel,
            'totals' => $totals,
            'succeeded' => $succeeded,
            'failed' => $failed,
        ];
    }
}
