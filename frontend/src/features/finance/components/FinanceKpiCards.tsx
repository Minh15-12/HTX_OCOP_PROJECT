import React from 'react';
import { Wallet, TrendingUp, TrendingDown, Receipt, Loader2 } from 'lucide-react';
import { PeriodSummary } from '@/services/financeApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface FinanceKpiCardsProps {
  cashBalance: number;
  cashBreakdown: { cash_111: number; bank_112: number; total: number } | null;
  periodSummary: PeriodSummary | null;
  apiKpis: {
    total_income: number;
    total_expense: number;
    net_balance: number;
  } | null;
  pendingReceivables: number;
  pendingPayables: number;
  overdueReceivable: number;
  openPeriodsCount: number;
  isLoadingCash: boolean;
}

export const FinanceKpiCards: React.FC<FinanceKpiCardsProps> = ({
  cashBalance,
  cashBreakdown,
  periodSummary,
  apiKpis,
  pendingReceivables,
  pendingPayables,
  overdueReceivable,
  openPeriodsCount,
  isLoadingCash,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500">Số dư quỹ hiện tại</span>
          <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
            <Wallet className="w-4 h-4" />
          </span>
        </div>
        {isLoadingCash ? (
          <Loader2 className="w-5 h-5 text-emerald-600 animate-spin mt-2" />
        ) : (
          <>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-1.5">
              {money(cashBalance)}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 font-mono">
              TM (111): {money(cashBreakdown?.cash_111 ?? 0)} • NH (112): {money(cashBreakdown?.bank_112 ?? 0)}
            </p>
          </>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500">Thu / Chi trong kỳ đang xem</span>
          <span className="p-1.5 rounded-lg bg-blue-100 text-blue-700">
            <TrendingUp className="w-4 h-4" />
          </span>
        </div>
        <div className="text-base font-black font-mono text-emerald-700 mt-1.5">
          +{money(periodSummary?.period_income ?? apiKpis?.total_income ?? 0)}
        </div>
        <div className="text-sm font-black font-mono text-rose-600 mt-0.5">
          -{money(periodSummary?.period_expense ?? apiKpis?.total_expense ?? 0)}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500">Nợ Phải Thu (TK 131)</span>
          <span className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
            <Receipt className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black font-mono text-amber-700 mt-1.5">
          {money(pendingReceivables)}
        </div>
        <p className="text-[11px] text-slate-500 mt-1">
          Quá hạn: {money(overdueReceivable)}
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500">Nợ Phải Trả (TK 331 / 336)</span>
          <span className="p-1.5 rounded-lg bg-rose-100 text-rose-700">
            <TrendingDown className="w-4 h-4" />
          </span>
        </div>
        <div className="text-2xl font-black font-mono text-rose-700 mt-1.5">
          {money(pendingPayables)}
        </div>
        <p className="text-[11px] text-slate-500 mt-1">
          Kỳ kế toán đang mở: {openPeriodsCount} kỳ
        </p>
      </div>
    </div>
  );
};
