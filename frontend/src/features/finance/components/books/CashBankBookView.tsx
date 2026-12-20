import React from 'react';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { CashBookLedgerResult } from '@/services/financeApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashBankBookViewProps {
  data?: CashBookLedgerResult;
  isLoading: boolean;
}

export const CashBankBookView: React.FC<CashBankBookViewProps> = ({ data, isLoading }) => {
  if (isLoading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang tổng hợp Sổ quỹ / Sổ tiền gửi chuẩn TT 71/2024...</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        Chưa có dữ liệu sổ quỹ cho khoảng thời gian đang chọn.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary & GL Reconciliation Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
          <span className="text-[10.5px] font-bold uppercase text-slate-500">Số dư đầu kỳ</span>
          <p className="font-mono font-black text-slate-900 mt-0.5">{money(data.opening_balance)}</p>
        </div>
        <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
          <span className="text-[10.5px] font-bold uppercase text-emerald-700">Tổng thu trong kỳ</span>
          <p className="font-mono font-black text-emerald-700 mt-0.5">+{money(data.total_receipt)}</p>
        </div>
        <div className="bg-rose-50/70 p-3 rounded-xl border border-rose-200">
          <span className="text-[10.5px] font-bold uppercase text-rose-700">Tổng chi trong kỳ</span>
          <p className="font-mono font-black text-rose-700 mt-0.5">-{money(data.total_payment)}</p>
        </div>
        <div className="bg-blue-50/70 p-3 rounded-xl border border-blue-200">
          <span className="text-[10.5px] font-bold uppercase text-blue-700">Số dư cuối kỳ</span>
          <p className="font-mono font-black text-blue-900 mt-0.5">{money(data.closing_balance)}</p>
        </div>
        <div
          className={`p-3 rounded-xl border ${
            data.is_reconciled
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <span className="text-[10.5px] font-bold uppercase flex items-center gap-1">
            {data.is_reconciled ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            )}
            Đối chiếu Sổ cái TK {data.account_code}
          </span>
          <p className="font-mono font-black mt-0.5">{money(data.gl_closing_balance)}</p>
          <p className="text-[10px] font-semibold mt-0.5">
            {data.is_reconciled ? 'Khớp tuyệt đối (Lệch 0 ₫)' : `Chênh lệch: ${money(data.reconciliation_diff)}`}
          </p>
        </div>
      </div>

      {/* Standard TT 71/2024 Book Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl print:overflow-visible">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
            <tr>
              <th className="py-2.5 px-3 whitespace-nowrap">Ngày ghi sổ</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Số phiếu Thu</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Số phiếu Chi</th>
              <th className="py-2.5 px-3 min-w-[200px]">Diễn giải &amp; Đối tác</th>
              <th className="py-2.5 px-3 whitespace-nowrap">TK đối ứng</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Số tiền Thu</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Số tiền Chi</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Số tồn lũy kế</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr className="bg-slate-50 font-bold text-slate-700">
              <td colSpan={7} className="py-2 px-3">
                Số dư đầu kỳ chuyển sang {data.date_from ? `(Trước ngày ${data.date_from})` : ''}
              </td>
              <td className="py-2 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                {money(data.opening_balance)}
              </td>
            </tr>

            {data.entries.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                  Không có chứng từ phát sinh trong kỳ đang chọn.
                </td>
              </tr>
            ) : (
              data.entries.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 break-inside-avoid">
                  <td className="py-2 px-3 font-mono whitespace-nowrap">{row.transaction_date}</td>
                  <td className="py-2 px-3 font-mono font-bold text-emerald-700 whitespace-nowrap">
                    {row.receipt_voucher || '—'}
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-rose-700 whitespace-nowrap">
                    {row.payment_voucher || '—'}
                  </td>
                  <td className="py-2 px-3 break-words whitespace-normal">
                    <div className="font-bold text-slate-900">{row.payer_payee}</div>
                    <div className="text-[11px] text-slate-500">{row.description || row.category}</div>
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                    {row.contra_accounts.length > 0 ? row.contra_accounts.join(', ') : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                    {row.receipt_amount > 0 ? money(row.receipt_amount) : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                    {row.payment_amount > 0 ? money(row.payment_amount) : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                    {money(row.running_balance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
            <tr>
              <td colSpan={5} className="py-2.5 px-3 uppercase text-[11px]">
                Cộng phát sinh trong kỳ &amp; Số dư cuối kỳ ({data.entries_count} chứng từ)
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-emerald-800 whitespace-nowrap">
                {money(data.total_receipt)}
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-rose-800 whitespace-nowrap">
                {money(data.total_payment)}
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-blue-900 whitespace-nowrap">
                {money(data.closing_balance)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
