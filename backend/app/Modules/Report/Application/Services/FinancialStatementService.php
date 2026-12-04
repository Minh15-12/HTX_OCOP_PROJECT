<?php

namespace Modules\Report\Application\Services;

use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;

class FinancialStatementService
{
    public function __construct(
        private readonly TenantContext $tenantContext
    ) {}

    /**
     * Sinh bộ Báo cáo Tài chính theo Thông tư 71/2024/TT-BTC (B01-HTX, B02-HTX, B03-HTX, B09-HTX, F01-HTX).
     */
    public function generateStatements(?int $year = null): array
    {
        $year = $year ?: (int) now()->format('Y');
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;

        $cashBase = CashTransactionModel::query()->where('status', 'POSTED')->whereYear('transaction_date', $year);
        $debtBase = ReceivablePayableModel::query()->where('status', '!=', 'SETTLED');
        $capBase = CapitalContributionModel::query()->where('status', 'PAID');

        if ($coopId) {
            $cashBase->where('cooperative_id', $coopId);
            $debtBase->where('cooperative_id', $coopId);
            $capBase->whereHas('member', fn ($q) => $q->where('cooperative_id', $coopId));
        }

        $cash111In = (float) (clone $cashBase)->where('fund_channel', 'CASH_111')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $cash111Out = (float) (clone $cashBase)->where('fund_channel', 'CASH_111')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $bank112In = (float) (clone $cashBase)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $bank112Out = (float) (clone $cashBase)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        $cash111Balance = $cash111In - $cash111Out;
        $bank112Balance = $bank112In - $bank112Out;

        $internalIncome = (float) (clone $cashBase)->where('counterparty_scope', 'INTERNAL_MEMBER')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $internalExpense = (float) (clone $cashBase)->where('counterparty_scope', 'INTERNAL_MEMBER')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $externalIncome = (float) (clone $cashBase)->where('counterparty_scope', 'EXTERNAL_NON_MEMBER')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $externalExpense = (float) (clone $cashBase)->where('counterparty_scope', 'EXTERNAL_NON_MEMBER')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        $totalReceivables = (float) (clone $debtBase)->where('debt_type', 'RECEIVABLE')->sum('outstanding_amount');
        $totalPayables = (float) (clone $debtBase)->where('debt_type', 'PAYABLE')->sum('outstanding_amount');
        $totalCapital = (float) $capBase->sum('amount');

        return [
            'standard' => 'Thông tư 71/2024/TT-BTC',
            'financial_year' => $year,
            'cooperative_id' => $coopId,
            'b01_htx' => [
                'cash_111' => $cash111Balance,
                'bank_112' => $bank112Balance,
                'receivables_131_136' => $totalReceivables,
                'total_assets' => $cash111Balance + $bank112Balance + $totalReceivables,
                'payables_331_336' => $totalPayables,
                'equity_411' => $totalCapital,
                'total_liabilities_and_equity' => $totalPayables + $totalCapital,
            ],
            'b02_htx' => [
                'internal' => [
                    'revenue' => $internalIncome,
                    'expense' => $internalExpense,
                    'surplus' => $internalIncome - $internalExpense,
                ],
                'external' => [
                    'revenue' => $externalIncome,
                    'expense' => $externalExpense,
                    'surplus' => $externalIncome - $externalExpense,
                ],
                'total_surplus' => ($internalIncome - $internalExpense) + ($externalIncome - $externalExpense),
            ],
            'b03_htx' => [
                'total_inflow' => $cash111In + $bank112In,
                'total_outflow' => $cash111Out + $bank112Out,
                'net_cashflow' => ($cash111In + $bank112In) - ($cash111Out + $bank112Out),
            ],
        ];
    }
}
