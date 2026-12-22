<?php

namespace Modules\Report\Application\Services;

use Illuminate\Support\Facades\DB;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;

class FinancialStatementService
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    /**
     * Sinh bộ Báo cáo Tài chính theo Thông tư 71/2024/TT-BTC (B01-HTX, B02-HTX, B03-HTX).
     */
    public function generateStatements(?int $year = null, ?string $cooperativeId = null, ?string $asOfDate = null): array
    {
        $year = $year ?: (int) now()->format('Y');
        $asOfDate = $asOfDate ?: "{$year}-12-31";
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : $cooperativeId;

        $journalExistsQuery = JournalEntryModel::query()
            ->withoutTenantScope()
            ->where('status', 'POSTED')
            ->whereDate('posting_date', '<=', $asOfDate)
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId));

        if ($journalExistsQuery->exists()) {
            return $this->buildFromJournalLedger($year, $coopId, $asOfDate);
        }

        return $this->buildFromCashbookSubsidiary($year, $coopId, $asOfDate);
    }

    private function buildFromJournalLedger(int $year, ?string $coopId, string $asOfDate): array
    {
        // B01-HTX (Bảng cân đối kế toán): Số dư lũy kế đến hết ngày báo cáo ($asOfDate)
        $cumulativeRows = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'jl.journal_entry_id', '=', 'je.id')
            ->where('je.status', 'POSTED')
            ->when($coopId, fn ($q) => $q->where('je.cooperative_id', $coopId))
            ->whereDate('je.posting_date', '<=', $asOfDate)
            ->select(
                'jl.account_code',
                DB::raw('SUM(jl.debit_amount) as total_debit'),
                DB::raw('SUM(jl.credit_amount) as total_credit')
            )
            ->groupBy('jl.account_code')
            ->get();

        $cumDebit = [];
        $cumCredit = [];
        $cumRevMinusExp = 0.0;

        foreach ($cumulativeRows as $row) {
            $code = $this->resolveControlAccount((string) $row->account_code);
            $debit = (float) $row->total_debit;
            $credit = (float) $row->total_credit;

            $cumDebit[$code] = ($cumDebit[$code] ?? 0.0) + $debit;
            $cumCredit[$code] = ($cumCredit[$code] ?? 0.0) + $credit;

            if ($code === '511') {
                $cumRevMinusExp += ($credit - $debit);
            } elseif (in_array($code, ['632', '642'], true)) {
                $cumRevMinusExp -= ($debit - $credit);
            } elseif ($code === '911') {
                $cumRevMinusExp += ($credit - $debit);
            }
        }

        // B02-HTX & B03-HTX & Trial Balance (Số phát sinh từ đầu năm $year đến hết ngày $asOfDate)
        $periodStart = sprintf('%04d-01-01', $year);
        $periodRows = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'jl.journal_entry_id', '=', 'je.id')
            ->where('je.status', 'POSTED')
            ->when($coopId, fn ($q) => $q->where('je.cooperative_id', $coopId))
            ->whereDate('je.posting_date', '>=', $periodStart)
            ->whereDate('je.posting_date', '<=', $asOfDate)
            ->select(
                'jl.account_code',
                'jl.partner_scope',
                'je.source_type',
                DB::raw('SUM(jl.debit_amount) as total_debit'),
                DB::raw('SUM(jl.credit_amount) as total_credit')
            )
            ->groupBy('jl.account_code', 'jl.partner_scope', 'je.source_type')
            ->get();

        $periodDebit = [];
        $periodCredit = [];
        $internalRevenue = 0.0;
        $externalRevenue = 0.0;
        $internalExpense = 0.0;
        $externalExpense = 0.0;
        $trialDebit = '0.00';
        $trialCredit = '0.00';

        foreach ($periodRows as $row) {
            $code = $this->resolveControlAccount((string) $row->account_code);
            $debit = (float) $row->total_debit;
            $credit = (float) $row->total_credit;
            $isYearEndClosing = strtoupper((string) ($row->source_type ?? '')) === 'YEAR_END_CLOSING';
            $isExternal = $this->isExternalPartnerScope($row->partner_scope);

            $periodDebit[$code] = ($periodDebit[$code] ?? 0.0) + $debit;
            $periodCredit[$code] = ($periodCredit[$code] ?? 0.0) + $credit;

            $trialDebit = $this->addMoney($trialDebit, number_format($debit, 2, '.', ''));
            $trialCredit = $this->addMoney($trialCredit, number_format($credit, 2, '.', ''));

            if ($isYearEndClosing) {
                continue;
            }

            if ($code === '511') {
                $netRev = $credit - $debit;
                if ($isExternal) {
                    $externalRevenue += $netRev;
                } else {
                    $internalRevenue += $netRev;
                }
            }

            if (in_array($code, ['632', '642'], true)) {
                $netExp = $debit - $credit;
                if ($isExternal) {
                    $externalExpense += $netExp;
                } else {
                    $internalExpense += $netExp;
                }
            }
        }

        $debitNet = fn (string $code): float => round(($cumDebit[$code] ?? 0.0) - ($cumCredit[$code] ?? 0.0), 2);
        $creditNet = fn (string $code): float => round(($cumCredit[$code] ?? 0.0) - ($cumDebit[$code] ?? 0.0), 2);

        $cash111 = $debitNet('111');
        $bank112 = $debitNet('112');
        $otherReceivables138 = $debitNet('138');
        $receivables = round($debitNet('131') + $debitNet('136') + $otherReceivables138, 2);
        $inventory = round($debitNet('152') + $debitNet('156'), 2);
        $intangible213 = $debitNet('213');
        $totalAssets = round($cash111 + $bank112 + $receivables + $inventory + $intangible213, 2);

        $payables = round($creditNet('331') + $creditNet('336') + $creditNet('338'), 2);
        $equity411 = $creditNet('411');
        $reserve414 = $creditNet('414');
        $internalSurplus = round($internalRevenue - $internalExpense, 2);
        $externalSurplus = round($externalRevenue - $externalExpense, 2);
        $totalSurplus = round($internalSurplus + $externalSurplus, 2);
        $undistributed421 = round($creditNet('421') + $cumRevMinusExp, 2);
        $totalLiabilitiesAndEquity = round($payables + $equity411 + $reserve414 + $undistributed421, 2);

        $cashInflow = round(($periodDebit['111'] ?? 0.0) + ($periodDebit['112'] ?? 0.0), 2);
        $cashOutflow = round(($periodCredit['111'] ?? 0.0) + ($periodCredit['112'] ?? 0.0), 2);

        return [
            'standard' => 'Thông tư 71/2024/TT-BTC',
            'accounting_mode' => 'DOUBLE_ENTRY_LEDGER',
            'financial_year' => $year,
            'as_of_date' => $asOfDate,
            'cooperative_id' => $coopId,
            'b01_htx' => [
                'cash_111' => $cash111,
                'bank_112' => $bank112,
                'receivables_131_136' => $receivables,
                'other_receivables_138' => $otherReceivables138,
                'inventory_152_156' => $inventory,
                'intangible_assets_213' => $intangible213,
                'total_assets' => $totalAssets,
                'payables_331_336' => $payables,
                'equity_411' => $equity411,
                'reserve_fund_414' => $reserve414,
                'undistributed_surplus_421' => $undistributed421,
                'total_liabilities_and_equity' => $totalLiabilitiesAndEquity,
            ],
            'b02_htx' => [
                'internal' => [
                    'revenue' => round($internalRevenue, 2),
                    'expense' => round($internalExpense, 2),
                    'surplus' => $internalSurplus,
                ],
                'external' => [
                    'revenue' => round($externalRevenue, 2),
                    'expense' => round($externalExpense, 2),
                    'surplus' => $externalSurplus,
                ],
                'total_revenue' => round($internalRevenue + $externalRevenue, 2),
                'total_expense' => round($internalExpense + $externalExpense, 2),
                'total_surplus' => $totalSurplus,
            ],
            'b03_htx' => [
                'total_inflow' => $cashInflow,
                'total_outflow' => $cashOutflow,
                'net_cashflow' => round($cashInflow - $cashOutflow, 2),
            ],
            'trial_balance' => [
                'total_debit' => (float) $trialDebit,
                'total_credit' => (float) $trialCredit,
                'is_balanced' => bccomp($trialDebit, $trialCredit, 2) === 0,
                'b01_equation_balanced' => abs($totalAssets - $totalLiabilitiesAndEquity) < 1.0,
            ],
        ];
    }

    private function buildFromCashbookSubsidiary(int $year, ?string $coopId, string $asOfDate): array
    {
        $periodStart = sprintf('%04d-01-01', $year);
        $cashCumBase = CashTransactionModel::query()
            ->where('status', 'POSTED')
            ->whereNull('reversal_of_id')
            ->whereDate('transaction_date', '<=', $asOfDate);
        $cashPeriodBase = CashTransactionModel::query()
            ->where('status', 'POSTED')
            ->whereNull('reversal_of_id')
            ->whereDate('transaction_date', '>=', $periodStart)
            ->whereDate('transaction_date', '<=', $asOfDate);
        $debtBase = ReceivablePayableModel::query()->whereNotIn('status', ['PAID', 'SETTLED', 'CANCELLED', 'WRITTEN_OFF']);
        $capBase = CapitalContributionModel::query()
            ->whereIn('status', ['PAID', 'COMPLETED', 'APPROVED'])
            ->whereDate('transaction_date', '<=', $asOfDate);

        if ($coopId) {
            $cashCumBase->where('cooperative_id', $coopId);
            $cashPeriodBase->where('cooperative_id', $coopId);
            $debtBase->where('cooperative_id', $coopId);
            $capBase->whereHas('member', fn ($q) => $q->where('cooperative_id', $coopId));
        }

        $cash111CumIn = (float) (clone $cashCumBase)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        })->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $cash111CumOut = (float) (clone $cashCumBase)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        })->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $bank112CumIn = (float) (clone $cashCumBase)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $bank112CumOut = (float) (clone $cashCumBase)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        $cash111Balance = round($cash111CumIn - $cash111CumOut, 2);
        $bank112Balance = round($bank112CumIn - $bank112CumOut, 2);

        $cash111In = (float) (clone $cashPeriodBase)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        })->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $cash111Out = (float) (clone $cashPeriodBase)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        })->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $bank112In = (float) (clone $cashPeriodBase)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $bank112Out = (float) (clone $cashPeriodBase)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        $nonOperatingCategories = [
            'CAPITAL_CONTRIBUTION',
            'GOP_VON',
            'THU_GOP_VON',
            'PROFIT_DISTRIBUTION',
            'CHIA_THANG_DU',
            'THANH_TOAN_CONG_NO',
            'THU_NO',
            'TRA_NO',
        ];
        $pnlQuery = (clone $cashPeriodBase)->whereNotIn(DB::raw("UPPER(COALESCE(category, ''))"), $nonOperatingCategories);

        $internalIncome = (float) (clone $pnlQuery)->where('counterparty_scope', 'INTERNAL_MEMBER')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $internalExpense = (float) (clone $pnlQuery)->where('counterparty_scope', 'INTERNAL_MEMBER')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $externalIncome = (float) (clone $pnlQuery)->where('counterparty_scope', 'EXTERNAL_NON_MEMBER')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $externalExpense = (float) (clone $pnlQuery)->where('counterparty_scope', 'EXTERNAL_NON_MEMBER')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        $totalReceivables = (float) (clone $debtBase)->where('debt_type', 'RECEIVABLE')->sum('outstanding_amount');
        $totalPayables = (float) (clone $debtBase)->where('debt_type', 'PAYABLE')->sum('outstanding_amount');
        $totalCapital = (float) $capBase->sum('amount');

        return [
            'standard' => 'Thông tư 71/2024/TT-BTC',
            'accounting_mode' => 'CASHBOOK_SUBSIDIARY',
            'financial_year' => $year,
            'as_of_date' => $asOfDate,
            'cooperative_id' => $coopId,
            'b01_htx' => [
                'cash_111' => $cash111Balance,
                'bank_112' => $bank112Balance,
                'receivables_131_136' => $totalReceivables,
                'inventory_152_156' => 0.0,
                'intangible_assets_213' => 0.0,
                'total_assets' => round($cash111Balance + $bank112Balance + $totalReceivables, 2),
                'payables_331_336' => $totalPayables,
                'equity_411' => $totalCapital,
                'reserve_fund_414' => 0.0,
                'undistributed_surplus_421' => 0.0,
                'total_liabilities_and_equity' => round($totalPayables + $totalCapital, 2),
            ],
            'b02_htx' => [
                'internal' => [
                    'revenue' => $internalIncome,
                    'expense' => $internalExpense,
                    'surplus' => round($internalIncome - $internalExpense, 2),
                ],
                'external' => [
                    'revenue' => $externalIncome,
                    'expense' => $externalExpense,
                    'surplus' => round($externalIncome - $externalExpense, 2),
                ],
                'total_surplus' => round(($internalIncome - $internalExpense) + ($externalIncome - $externalExpense), 2),
            ],
            'b03_htx' => [
                'total_inflow' => round($cash111In + $bank112In, 2),
                'total_outflow' => round($cash111Out + $bank112Out, 2),
                'net_cashflow' => round(($cash111In + $bank112In) - ($cash111Out + $bank112Out), 2),
            ],
        ];
    }

    private function resolveControlAccount(string $accountCode): string
    {
        $normalized = preg_replace('/\s+/', '', trim($accountCode)) ?: '';
        if (strlen($normalized) >= 3) {
            return substr($normalized, 0, 3);
        }

        return $normalized;
    }

    private function isExternalPartnerScope(?string $partnerScope): bool
    {
        return in_array(strtoupper(trim((string) $partnerScope)), ['EXTERNAL_NON_MEMBER', 'EXTERNAL'], true);
    }

    private function addMoney(string $a, string $b): string
    {
        if (function_exists('bcadd')) {
            return bcadd($a, $b, 2);
        }

        return number_format(((float) $a) + ((float) $b), 2, '.', '');
    }
}
