import React from 'react';
import { Loader2 } from 'lucide-react';
import { AccountLedgerResult } from '@/services/financeApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface AccountLedgerViewProps {
  data?: AccountLedgerResult;
  isLoading: boolean;
}

export const AccountLedgerView: React.FC<AccountLedgerViewProps> = ({ data, isLoading }) => {
  if (isLoading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang trích xuất Sổ chi tiết tài khoản TT 71/2024...</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        Chọn một tài khoản kế toán để xem chi tiết phát sinh Nợ / Có.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
          <span className="text-[10.5px] font-bold uppercase text-slate-500">Số dư đầu kỳ</span>
          <p className="font-mono font-black text-slate-900 mt-0.5">
            {data.opening_debit > 0
              ? `Nợ ${money(data.opening_debit)}`
              : data.opening_credit > 0
              ? `Có ${money(data.opening_credit)}`
              : '0 ₫'}
          </p>
        </div>
        <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
          <span className="text-[10.5px] font-bold uppercase text-emerald-700">Phát sinh Nợ trong kỳ</span>
          <p className="font-mono font-black text-emerald-700 mt-0.5">{money(data.period_debit)}</p>
        </div>
        <div className="bg-blue-50/70 p-3 rounded-xl border border-blue-200">
          <span className="text-[10.5px] font-bold uppercase text-blue-700">Phát sinh Có trong kỳ</span>
          <p className="font-mono font-black text-blue-700 mt-0.5">{money(data.period_credit)}</p>
        </div>
        <div className="bg-slate-900 text-white p-3 rounded-xl">
          <span className="text-[10.5px] font-bold uppercase text-emerald-300">Số dư cuối kỳ</span>
          <p className="font-mono font-black mt-0.5">
            {data.closing_debit > 0
              ? `Nợ ${money(data.closing_debit)}`
              : data.closing_credit > 0
              ? `Có ${money(data.closing_credit)}`
              : '0 ₫'}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl print:overflow-visible">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
            <tr>
              <th className="py-2.5 px-3 whitespace-nowrap">Ngày ghi sổ</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Số bút toán</th>
              <th className="py-2.5 px-3 min-w-[200px]">Diễn giải nghiệp vụ</th>
              <th className="py-2.5 px-3 whitespace-nowrap">TK đối ứng</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Đối tượng / Xã viên</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Phát sinh Nợ</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Phát sinh Có</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Dư Nợ</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Dư Có</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr className="bg-slate-50 font-bold text-slate-700">
              <td colSpan={7} className="py-2 px-3">
                Số dư đầu kỳ TK {data.account.account_code} — {data.account.account_name}
              </td>
              <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                {data.opening_debit > 0 ? money(data.opening_debit) : '—'}
              </td>
              <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                {data.opening_credit > 0 ? money(data.opening_credit) : '—'}
              </td>
            </tr>

            {data.entries.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400 italic">
                  Không có bút toán phát sinh cho tài khoản TK {data.account.account_code} trong kỳ đang chọn.
                </td>
              </tr>
            ) : (
              data.entries.map((row) => (
                <tr key={row.line_id} className="hover:bg-slate-50/70 break-inside-avoid">
                  <td className="py-2 px-3 font-mono whitespace-nowrap">{row.posting_date}</td>
                  <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                    {row.entry_number}
                  </td>
                  <td className="py-2 px-3 break-words whitespace-normal text-slate-700">
                    {row.description}
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                    {row.contra_accounts.length > 0 ? row.contra_accounts.join(', ') : '—'}
                  </td>
                  <td className="py-2 px-3 break-words whitespace-normal text-slate-600">
                    {row.member_name || (row.partner_scope === 'INTERNAL_MEMBER' ? 'Nội bộ HTX' : 'Ngoài HTX')}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                    {row.debit_amount > 0 ? money(row.debit_amount) : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                    {row.credit_amount > 0 ? money(row.credit_amount) : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {row.running_debit > 0 ? money(row.running_debit) : '—'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {row.running_credit > 0 ? money(row.running_credit) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
            <tr>
              <td colSpan={5} className="py-2.5 px-3 uppercase text-[11px]">
                Cộng phát sinh &amp; Số dư cuối kỳ ({data.entries_count} dòng bút toán)
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-emerald-800 whitespace-nowrap">
                {money(data.period_debit)}
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-blue-800 whitespace-nowrap">
                {money(data.period_credit)}
              </td>
              <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                {data.closing_debit > 0 ? money(data.closing_debit) : '0 ₫'}
              </td>
              <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                {data.closing_credit > 0 ? money(data.closing_credit) : '0 ₫'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
