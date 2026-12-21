<?php

namespace Modules\Finance\Application\Services;

use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Domain\Services\CashFlowClassifier;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Report\Application\Services\FinancialStatementService;

class SurplusReconciliationService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly CashTransactionService $cashTransactionService,
        private readonly FinancialStatementService $financialStatementService
    ) {}

    public function buildPreview(int $financialYear, ?string $cooperativeId = null): array
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;

        $transactions = CashTransactionModel::query()
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->whereYear('transaction_date', $financialYear)
            ->orderBy('transaction_date', 'desc')
            ->get();

        $operatingIncomeTotal = 0.0;
        $operatingExpenseTotal = 0.0;
        $debtCollectionTotal = 0.0;
        $debtPaymentTotal = 0.0;
        $excludedCapitalTotal = 0.0;
        $excludedSurplusPayoutTotal = 0.0;

        $operatingIncomeGroups = [];
        $operatingExpenseGroups = [];
        $debtItems = [];
        $excludedItems = [];

        $unpostedCount = 0;
        $unpostedIncomeTotal = 0.0;
        $unpostedExpenseTotal = 0.0;
        $unpostedVouchers = [];

        foreach ($transactions as $tx) {
            $normalizedType = CashFlowClassifier::normalizeTransactionType((string) $tx->transaction_type);
            $amount = (float) $tx->amount;
            $category = (string) ($tx->category ?: 'KHAC');
            $voucherSummary = [
                'id' => $tx->id,
                'voucher_number' => $tx->voucher_number,
                'transaction_date' => $tx->transaction_date?->format('Y-m-d'),
                'transaction_type' => $normalizedType,
                'category' => $category,
                'amount' => $amount,
                'description' => $tx->description,
                'status' => $tx->status,
            ];

            if ($tx->status === 'REVERSED' || $tx->reversal_of_id !== null) {
                continue;
            }

            if ($tx->status !== 'POSTED') {
                $unpostedCount++;
                if ($normalizedType === 'INCOME') {
                    $unpostedIncomeTotal += $amount;
                } else {
                    $unpostedExpenseTotal += $amount;
                }
                if (count($unpostedVouchers) < 15) {
                    $unpostedVouchers[] = $voucherSummary;
                }
                continue;
            }

            $group = CashFlowClassifier::classify($normalizedType, $category, $tx->description);

            if ($group === CashFlowClassifier::GROUP_CAPITAL_EQUITY) {
                $excludedCapitalTotal += $amount;
                if (count($excludedItems) < 20) {
                    $excludedItems[] = array_merge($voucherSummary, ['exclusion_reason' => 'Góp vốn điều lệ (không phải doanh thu)']);
                }
                continue;
            }

            if ($group === CashFlowClassifier::GROUP_SURPLUS_PAYOUT) {
                $excludedSurplusPayoutTotal += $amount;
                if (count($excludedItems) < 20) {
                    $excludedItems[] = array_merge($voucherSummary, ['exclusion_reason' => 'Chi phân phối thặng dư kỳ trước']);
                }
                continue;
            }

            if ($group === CashFlowClassifier::GROUP_DEBT_SETTLEMENT) {
                if ($normalizedType === 'INCOME') {
                    $debtCollectionTotal += $amount;
                } else {
                    $debtPaymentTotal += $amount;
                }
                if (count($debtItems) < 20) {
                    $debtItems[] = $voucherSummary;
                }
                continue;
            }

            // OPERATING
            if ($normalizedType === 'INCOME') {
                $operatingIncomeTotal += $amount;
                $this->appendCategoryGroup($operatingIncomeGroups, $category, $amount, $voucherSummary);
            } else {
                $operatingExpenseTotal += $amount;
                $this->appendCategoryGroup($operatingExpenseGroups, $category, $amount, $voucherSummary);
            }
        }

        $openReceivablesYear = (float) ReceivablePayableModel::query()
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->where('debt_type', 'RECEIVABLE')
            ->where('status', '!=', 'SETTLED')
            ->whereYear('created_at', $financialYear)
            ->sum('outstanding_amount');

        $openPayablesYear = (float) ReceivablePayableModel::query()
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->where('debt_type', 'PAYABLE')
            ->where('status', '!=', 'SETTLED')
            ->whereYear('created_at', $financialYear)
            ->sum('outstanding_amount');

        // Member open receivables eligible for auto-deduction
        $memberOpenReceivablesQuery = ReceivablePayableModel::query()
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->where('debt_type', 'RECEIVABLE')
            ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED', 'OVERDUE'])
            ->where('outstanding_amount', '>', 0)
            ->where(function ($q) {
                $q->where('counterparty_type', 'MEMBER')->orWhereNotNull('member_id');
            });

        $memberOpenReceivablesTotal = round((float) (clone $memberOpenReceivablesQuery)->sum('outstanding_amount'), 2);
        $memberOpenReceivablesCount = (int) (clone $memberOpenReceivablesQuery)->count();

        $cashBreakdown = $this->cashTransactionService->calculateCashBalanceBreakdown($coopId);
        $currentCashBalance = $cashBreakdown['total'];

        // Accrual-basis ledger reconciliation from TT 71/2024 B01-HTX & B02-HTX
        $statements = $this->financialStatementService->generateStatements(
            year: $financialYear,
            cooperativeId: $coopId,
            asOfDate: sprintf('%04d-12-31', $financialYear)
        );
        $b02 = $statements['b02_htx'] ?? [];
        $b01 = $statements['b01_htx'] ?? [];
        $hasLedgerEntries = ($statements['accounting_mode'] ?? '') === 'DOUBLE_ENTRY_LEDGER';

        $internalRevenue = round((float) ($b02['internal']['revenue'] ?? 0.0), 2);
        $internalExpense = round((float) ($b02['internal']['expense'] ?? 0.0), 2);
        $internalSurplus = round((float) ($b02['internal']['surplus'] ?? 0.0), 2);
        $externalRevenue = round((float) ($b02['external']['revenue'] ?? 0.0), 2);
        $externalExpense = round((float) ($b02['external']['expense'] ?? 0.0), 2);
        $externalSurplus = round((float) ($b02['external']['surplus'] ?? 0.0), 2);

        $corporateTaxRate = (float) config('htx.legal.external_corporate_tax_rate', 20.0);
        $estimatedCorporateTax = $externalSurplus > 0
            ? round($externalSurplus * ($corporateTaxRate / 100.0), 2)
            : 0.0;
        $ledgerNetBeforeTax = round($internalSurplus + $externalSurplus, 2);
        $ledgerNetAfterTax = round(max(0.0, $ledgerNetBeforeTax - $estimatedCorporateTax), 2);
        $undistributed421Balance = round((float) ($b01['undistributed_surplus_421'] ?? 0.0), 2);

        $minReserveRate = (float) config('htx.legal.min_surplus_reserve_rate', 5.0);
        $minServiceWeight = (float) config('htx.legal.min_surplus_service_usage_weight', 51.0);

        $netOperatingSurplus = round($operatingIncomeTotal - $operatingExpenseTotal, 2);
        $netDebtCashflow = round($debtCollectionTotal - $debtPaymentTotal, 2);
        $rawComputedSurplus = round($netOperatingSurplus + $netDebtCashflow, 2);
        $systemComputedSurplus = max(0.0, $rawComputedSurplus);
        $recommendedReserveAmount = round($systemComputedSurplus * ($minReserveRate / 100.0), 2);
        $recommendedDistributableSurplus = round($systemComputedSurplus - $recommendedReserveAmount, 2);

        return [
            'financial_year' => $financialYear,
            'cooperative_id' => $coopId,
            'operating_income_total' => round($operatingIncomeTotal, 2),
            'operating_expense_total' => round($operatingExpenseTotal, 2),
            'net_operating_surplus' => $netOperatingSurplus,
            'debt_collection_total' => round($debtCollectionTotal, 2),
            'debt_payment_total' => round($debtPaymentTotal, 2),
            'net_debt_cashflow' => $netDebtCashflow,
            'raw_computed_surplus' => $rawComputedSurplus,
            'system_computed_surplus' => $systemComputedSurplus,
            'min_service_usage_weight' => $minServiceWeight,
            'min_reserve_fund_rate' => $minReserveRate,
            'recommended_reserve_rate' => $minReserveRate,
            'recommended_reserve_amount' => $recommendedReserveAmount,
            'recommended_distributable_surplus' => $recommendedDistributableSurplus,
            'current_cash_balance' => round($currentCashBalance, 2),
            'cash_balance_breakdown' => $cashBreakdown,
            'ledger_reconciliation' => [
                'has_ledger_entries' => $hasLedgerEntries,
                'accounting_mode' => $statements['accounting_mode'] ?? 'CASHBOOK_SUBSIDIARY',
                'internal_revenue' => $internalRevenue,
                'internal_expense' => $internalExpense,
                'internal_surplus' => $internalSurplus,
                'external_revenue' => $externalRevenue,
                'external_expense' => $externalExpense,
                'external_surplus' => $externalSurplus,
                'corporate_tax_rate' => $corporateTaxRate,
                'estimated_corporate_tax' => $estimatedCorporateTax,
                'ledger_net_surplus_before_tax' => $ledgerNetBeforeTax,
                'ledger_net_surplus_after_tax' => $ledgerNetAfterTax,
                'undistributed_surplus_421_balance' => $undistributed421Balance,
            ],
            'member_open_receivables_total' => $memberOpenReceivablesTotal,
            'member_open_receivables_count' => $memberOpenReceivablesCount,
            'excluded_capital_total' => round($excludedCapitalTotal, 2),
            'excluded_surplus_payout_total' => round($excludedSurplusPayoutTotal, 2),
            'open_receivables_year' => round($openReceivablesYear, 2),
            'open_payables_year' => round($openPayablesYear, 2),
            'unposted_count' => $unpostedCount,
            'unposted_income_total' => round($unpostedIncomeTotal, 2),
            'unposted_expense_total' => round($unpostedExpenseTotal, 2),
            'operating_income_breakdown' => array_values($operatingIncomeGroups),
            'operating_expense_breakdown' => array_values($operatingExpenseGroups),
            'debt_items' => $debtItems,
            'excluded_items' => $excludedItems,
            'unposted_vouchers' => $unpostedVouchers,
            'generated_at' => now()->toIso8601String(),
        ];
    }

    private function appendCategoryGroup(array &$groups, string $category, float $amount, array $voucherSummary): void
    {
        if (!isset($groups[$category])) {
            $groups[$category] = [
                'category' => $category,
                'label' => CashFlowClassifier::categoryLabel($category),
                'count' => 0,
                'total' => 0.0,
                'vouchers' => [],
            ];
        }

        $groups[$category]['count']++;
        $groups[$category]['total'] = round($groups[$category]['total'] + $amount, 2);
        if (count($groups[$category]['vouchers']) < 10) {
            $groups[$category]['vouchers'][] = $voucherSummary;
        }
    }
}
