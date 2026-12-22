import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Tag,
  User,
  CreditCard,
  FileText,
  BookOpen,
  RotateCcw,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { CashTransaction } from '@/services/financeApi';
import { resolveTransactionDoubleEntry } from '../../../utils/accountingEntryHelper';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashTransactionTabAccountingProps {
  transaction: CashTransaction;
}

export const CashTransactionTabAccounting: React.FC<CashTransactionTabAccountingProps> = ({
  transaction,
}) => {
  const isIncome = transaction.transactionType === 'INCOME';
  const isCash111 = transaction.fundChannel !== 'BANK_112';
  const doubleEntry = resolveTransactionDoubleEntry(transaction);

  return (
    <div className="space-y-4">
      <div
        className={`p-4 rounded-xl border ${
          transaction.status === 'REVERSED'
            ? 'bg-slate-50 border-slate-300'
            : isIncome
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-rose-50/70 border-rose-200'
        } flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-2xs shrink-0 ${
              transaction.status === 'REVERSED'
                ? 'bg-slate-200 text-slate-600'
                : isIncome
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            {transaction.status === 'REVERSED' ? (
              <RotateCcw className="w-5 h-5" />
            ) : isIncome ? (
              <ArrowDownLeft className="w-5 h-5" />
            ) : (
              <ArrowUpRight className="w-5 h-5" />
            )}
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              {transaction.status === 'REVERSED'
                ? 'Chứng từ đã lập bút toán đảo'
                : isIncome
                ? 'Thu tiền vào quỹ'
                : 'Chi tiền ra khỏi quỹ'}
            </span>
            <p
              className={`text-xl font-black font-mono mt-0.5 ${
                transaction.status === 'REVERSED'
                  ? 'line-through text-slate-500'
                  : isIncome
                  ? 'text-emerald-700'
                  : 'text-rose-700'
              }`}
            >
              {isIncome ? '+' : '-'}
              {money(transaction.amount)}
            </p>
          </div>
        </div>
        <div className="text-right text-xs">
          <span className="text-slate-500">Kênh quỹ (TT 71/2024):</span>
          <p className="font-bold text-slate-800 mt-0.5">
            {isCash111 ? 'TK 111 - Tiền mặt' : 'TK 112 - Ngân hàng'}
          </p>
          {transaction.runningBalance !== null && transaction.runningBalance !== undefined && (
            <p className="text-[10.5px] font-mono text-emerald-700 mt-0.5">
              Tồn sau GD: {money(transaction.runningBalance)}
            </p>
          )}
        </div>
      </div>

      {/* Real Double Entry Ledger Lines (or exact TT 71/2024 preview for DRAFT/APPROVED) */}
      <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-slate-800 border-b border-slate-200 pb-2">
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
            <span>Hạch toán Kế toán Kép (Thông tư 71/2024/TT-BTC)</span>
          </div>
          {doubleEntry.isPostedLedger ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="w-3 h-3" />
              {doubleEntry.entryNumber || 'Đã ghi Sổ cái'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
              <Clock className="w-3 h-3" />
              Dự kiến khi ghi sổ ({transaction.status})
            </span>
          )}
        </div>

        <div className="overflow-x-auto bg-white rounded-lg border border-slate-200">
          <table className="w-full text-left border-collapse text-[11.5px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <th className="py-2 px-2.5">Tài khoản</th>
                <th className="py-2 px-2.5">Tên tài khoản</th>
                <th className="py-2 px-2.5 text-right">Phát sinh Nợ</th>
                <th className="py-2 px-2.5 text-right">Phát sinh Có</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doubleEntry.lines.map((line, idx) => (
                <tr key={`${line.account_code}-${idx}`}>
                  <td className="py-2 px-2.5 font-mono font-black text-slate-900 whitespace-nowrap">
                    TK {line.account_code}
                  </td>
                  <td className="py-2 px-2.5 text-slate-700 break-words whitespace-normal">
                    {line.account_name}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                    {line.debit_amount > 0 ? money(line.debit_amount) : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                    {line.credit_amount > 0 ? money(line.credit_amount) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Metadata Details */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
        <div className="p-3 flex items-center justify-between gap-2">
          <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
            <Calendar className="w-3.5 h-3.5 text-slate-400" /> Ngày chứng từ
          </span>
          <span className="font-mono font-bold text-slate-800">{transaction.transactionDate}</span>
        </div>

        <div className="p-3 flex items-center justify-between gap-2">
          <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
            <Tag className="w-3.5 h-3.5 text-slate-400" /> Khoản mục thu/chi
          </span>
          <span className="font-bold text-slate-900 break-words text-right">{transaction.category}</span>
        </div>

        <div className="p-3 flex items-center justify-between gap-2">
          <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
            <User className="w-3.5 h-3.5 text-slate-400" /> Đối tác / Xã viên
          </span>
          <span className="font-bold text-slate-800 break-words text-right">
            {transaction.personName}{' '}
            <span className="text-[10.5px] font-semibold text-slate-500">
              ({transaction.counterpartyScope === 'INTERNAL_MEMBER' ? 'Nội bộ xã viên' : 'Ngoài HTX'})
            </span>
          </span>
        </div>

        <div className="p-3 flex items-center justify-between gap-2">
          <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
            <CreditCard className="w-3.5 h-3.5 text-slate-400" /> Hình thức
          </span>
          <span className="font-bold text-slate-800">
            {transaction.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản ngân hàng' : 'Tiền mặt'}
          </span>
        </div>

        <div className="p-3 flex flex-col gap-1">
          <span className="text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-400" /> Diễn giải chi tiết
          </span>
          <p className="text-slate-800 font-medium bg-slate-50 p-2 rounded-lg border border-slate-100 mt-1 break-words whitespace-normal">
            {transaction.description || 'Không có ghi chú mô tả chi tiết.'}
          </p>
        </div>
      </div>
    </div>
  );
};
