import React, { useState } from 'react';
import { Calculator, AlertTriangle, ChevronDown, ChevronUp, Info, Loader2, BookOpen, Wallet } from 'lucide-react';
import { SurplusCategoryBreakdown, SurplusReconciliationPreview } from '@/services/memberService';

interface SurplusReconciliationPreviewPanelProps {
  financialYear: number;
  preview?: SurplusReconciliationPreview;
  isLoading: boolean;
  isError: boolean;
  accountingBasis: 'CASH_FLOW' | 'DOUBLE_ENTRY_LEDGER';
  onSelectBasis: (basis: 'CASH_FLOW' | 'DOUBLE_ENTRY_LEDGER') => void;
}

const formatMoney = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const SurplusReconciliationPreviewPanel: React.FC<SurplusReconciliationPreviewPanelProps> = ({
  financialYear,
  preview,
  isLoading,
  isError,
  accountingBasis,
  onSelectBasis,
}) => {
  const [expandedGroup, setExpandedGroup] = useState<'income' | 'expense' | null>(null);

  const renderBreakdownList = (items: SurplusCategoryBreakdown[], isIncome: boolean) => {
    if (!items || items.length === 0) {
      return <p className="text-[11px] text-slate-400 italic py-1">Chưa có chứng từ đã ghi sổ trong năm {financialYear}.</p>;
    }
    return (
      <div className="space-y-1.5 mt-2">
        {items.map((g) => (
          <div key={g.category} className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-[11px]">
            <div className="flex items-center justify-between font-bold text-slate-700 gap-2">
              <span className="break-words">{g.label} ({g.count} phiếu)</span>
              <span className={`shrink-0 font-mono ${isIncome ? 'text-emerald-700' : 'text-rose-700'}`}>
                {isIncome ? '+' : '-'}{formatMoney(g.total)}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 break-words">
              Chứng từ: {g.vouchers.map((v) => v.voucher_number).join(', ')}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const ledger = preview?.ledger_reconciliation;
  const cashBreak = preview?.cash_balance_breakdown;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
          <Calculator className="w-4 h-4 text-emerald-600" />
          <span>Đối chiếu nguồn hình thành thặng dư năm {financialYear}</span>
        </div>
        {isLoading && <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />}
      </div>

      {/* Basis switcher: Double-entry Ledger (TT 71/2024) vs Cash Flow */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-xl text-[11px]">
        <button
          type="button"
          onClick={() => onSelectBasis('DOUBLE_ENTRY_LEDGER')}
          className={`py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            accountingBasis === 'DOUBLE_ENTRY_LEDGER'
              ? 'bg-white text-emerald-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> Sổ cái B02-HTX (TT 71)
        </button>
        <button
          type="button"
          onClick={() => onSelectBasis('CASH_FLOW')}
          className={`py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            accountingBasis === 'CASH_FLOW'
              ? 'bg-white text-blue-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-3.5 h-3.5" /> Sổ quỹ Thu–Chi
        </button>
      </div>

      {isError ? (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          Không thể tải dữ liệu đối chiếu. Vui lòng thử lại hoặc bật công tắc điều chỉnh thủ công.
        </div>
      ) : preview ? (
        <div className="space-y-2 text-xs">
          {accountingBasis === 'DOUBLE_ENTRY_LEDGER' && ledger ? (
            <>
              {!ledger.has_ledger_entries && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
                  Năm {financialYear} chưa có bút toán Sổ cái kép (TK 511/632/642); số liệu đang lấy theo sổ phụ Thu–Chi.
                </div>
              )}
              <div className="bg-white border border-emerald-200/80 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between font-bold text-slate-700">
                  <span>1. Giao dịch Nội bộ (Thành viên — Miễn TNDN)</span>
                  <span className="font-mono text-emerald-700">{formatMoney(ledger.internal_surplus)}</span>
                </div>
                <div className="text-[10.5px] text-slate-400 flex justify-between">
                  <span>DT: {formatMoney(ledger.internal_revenue)}</span>
                  <span>CP: {formatMoney(ledger.internal_expense)}</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between font-bold text-slate-700">
                  <span>2. Giao dịch Bên ngoài (Khách hàng ngoài HTX)</span>
                  <span className="font-mono text-blue-700">{formatMoney(ledger.external_surplus)}</span>
                </div>
                <div className="text-[10.5px] text-slate-400 flex justify-between">
                  <span>DT: {formatMoney(ledger.external_revenue)}</span>
                  <span>CP: {formatMoney(ledger.external_expense)}</span>
                </div>
                {ledger.estimated_corporate_tax > 0 && (
                  <div className="text-[10.5px] text-rose-700 font-semibold flex justify-between pt-1 border-t border-slate-100">
                    <span>Thuế TNDN ước tính ({ledger.corporate_tax_rate}% phần bên ngoài):</span>
                    <span className="font-mono">-{formatMoney(ledger.estimated_corporate_tax)}</span>
                  </div>
                )}
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                <span className="font-extrabold text-emerald-900">(=) Thặng dư sau thuế (B02-HTX)</span>
                <span className="font-mono text-sm font-black text-emerald-800">
                  {formatMoney(ledger.ledger_net_surplus_after_tax)}
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-600">Số dư TK 421 lũy kế trên B01-HTX:</span>
                <span className={`font-mono font-extrabold ${ledger.undistributed_surplus_421_balance >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatMoney(ledger.undistributed_surplus_421_balance)}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                <button
                  type="button"
                  onClick={() => setExpandedGroup(expandedGroup === 'income' ? null : 'income')}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-bold text-slate-700">(+) Thu hoạt động SXKD &amp; Dịch vụ</span>
                  <span className="flex items-center gap-1 font-mono font-extrabold text-emerald-700">
                    +{formatMoney(preview.operating_income_total)}
                    {expandedGroup === 'income' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>
                {expandedGroup === 'income' && renderBreakdownList(preview.operating_income_breakdown, true)}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                <button
                  type="button"
                  onClick={() => setExpandedGroup(expandedGroup === 'expense' ? null : 'expense')}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-bold text-slate-700">(-) Chi phí SXKD &amp; Quyết toán thu mua</span>
                  <span className="flex items-center gap-1 font-mono font-extrabold text-rose-700">
                    -{formatMoney(preview.operating_expense_total)}
                    {expandedGroup === 'expense' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </span>
                </button>
                {expandedGroup === 'expense' && renderBreakdownList(preview.operating_expense_breakdown, false)}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-700 block">(+/-) Thu/Chi thanh toán công nợ</span>
                  <span className="text-[10px] text-slate-400">
                    Thu nợ: {formatMoney(preview.debt_collection_total)} • Trả nợ: {formatMoney(preview.debt_payment_total)}
                  </span>
                </div>
                <span className={`font-mono font-extrabold ${preview.net_debt_cashflow >= 0 ? 'text-blue-700' : 'text-amber-700'}`}>
                  {preview.net_debt_cashflow >= 0 ? '+' : ''}{formatMoney(preview.net_debt_cashflow)}
                </span>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                <span className="font-extrabold text-emerald-900">(=) Tổng Thặng dư theo Sổ quỹ</span>
                <span className="font-mono text-sm font-black text-emerald-800">
                  {formatMoney(preview.system_computed_surplus)}
                </span>
              </div>
            </>
          )}

          {/* Cash Channels & Controls */}
          <div className="p-2.5 bg-slate-100/80 rounded-xl space-y-1 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5 font-bold text-slate-700">
              <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Số dư quỹ thực tế &amp; công nợ xã viên:</span>
            </div>
            <div className="flex justify-between">
              <span>• Quỹ tiền mặt (TK 111):</span>
              <span className="font-mono font-bold text-slate-900">{formatMoney(cashBreak?.cash_111 ?? preview.current_cash_balance)}</span>
            </div>
            <div className="flex justify-between">
              <span>• Tiền gửi ngân hàng (TK 112):</span>
              <span className="font-mono font-bold text-blue-800">{formatMoney(cashBreak?.bank_112 ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>• Công nợ vật tư xã viên chưa thu ({preview.member_open_receivables_count ?? 0} khoản):</span>
              <span className="font-mono font-semibold text-amber-700">{formatMoney(preview.member_open_receivables_total ?? preview.open_receivables_year)}</span>
            </div>
            <div className="flex justify-between">
              <span>• Góp vốn / Chi thặng dư cũ đã loại trừ:</span>
              <span className="font-mono font-semibold">{formatMoney(preview.excluded_capital_total + preview.excluded_surplus_payout_total)}</span>
            </div>
          </div>

          {preview.unposted_count > 0 && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Hiện còn <strong>{preview.unposted_count} phiếu thu/chi</strong> năm {financialYear} ở trạng thái Nháp/Chờ ghi sổ (chưa cộng vào thặng dư).
              </span>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
