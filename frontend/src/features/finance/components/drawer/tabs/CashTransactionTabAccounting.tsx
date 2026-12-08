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
} from 'lucide-react';
import { CashTransaction } from '@/services/financeApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashTransactionTabAccountingProps {
  transaction: CashTransaction;
}

const CATEGORY_ACCOUNT_MAP: Record<string, { account: string; label: string }> = {
  BAN_HANG_NONG_SAN: { account: '511', label: 'Doanh thu bán nông sản / dịch vụ (TK 511)' },
  THU_NO_VAT_TU: { account: '131', label: 'Thu hồi công nợ phải thu xã viên (TK 131)' },
  GOP_VON_DIEU_LE: { account: '411', label: 'Nhận vốn góp của thành viên HTX (TK 411)' },
  NHAP_VAT_TU: { account: '152', label: 'Mua vật tư nông nghiệp nhập kho (TK 152)' },
  QUYET_TOAN_MUA_VU: { account: '331 / 336', label: 'Thanh toán thu mua / cấn trừ mùa vụ' },
  CHI_PHI_QUAN_LY: { account: '642', label: 'Chi phí quản lý Hợp tác xã (TK 642)' },
};

export const CashTransactionTabAccounting: React.FC<CashTransactionTabAccountingProps> = ({
  transaction,
}) => {
  const isIncome = transaction.transactionType === 'INCOME';
  const isCash111 = transaction.fundChannel !== 'BANK_112';
  const cashAcc = isCash111 ? '1111' : '1121';
  const mappedCounterpart = CATEGORY_ACCOUNT_MAP[transaction.category] || {
    account: isIncome ? '131 / 511 / 711' : '331 / 642 / 811',
    label: isIncome ? 'Doanh thu / Thu hồi công nợ' : 'Chi phí hoạt động / Thanh toán NCC',
  };

  return (
    <div className="space-y-4">
      <div
        className={`p-4 rounded-xl border ${
          transaction.status === 'REVERSED'
            ? 'bg-slate-50 border-slate-300'
            : isIncome
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-rose-50/70 border-rose-200'
        } flex items-center justify-between`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-2xs ${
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
            {isCash111 ? 'TK 1111 - Tiền mặt' : 'TK 1121 - Ngân hàng'}
          </p>
        </div>
      </div>

      {/* Double Entry Account Preview per TT 71/2024/TT-BTC */}
      <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs">
        <div className="flex items-center justify-between font-bold text-slate-800 border-b border-slate-200 pb-2">
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
            <span>Hạch toán Kế toán Kép (Thông tư 71/2024/TT-BTC)</span>
          </div>
          <span className="text-[10.5px] font-mono text-slate-500">
            {transaction.status === 'POSTED' ? 'Đã ghi Sổ Cái' : `Trạng thái: ${transaction.status}`}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
            <span className="text-[10.5px] font-bold text-slate-400 uppercase">Tài khoản Nợ</span>
            <p className="font-mono font-bold text-slate-900">
              TK {isIncome ? cashAcc : mappedCounterpart.account}
            </p>
            <p className="text-[11px] text-slate-500 break-words whitespace-normal">
              {isIncome ? (isCash111 ? 'Tiền mặt tại quỹ HTX' : 'Tiền gửi ngân hàng') : mappedCounterpart.label}
            </p>
          </div>

          <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
            <span className="text-[10.5px] font-bold text-slate-400 uppercase">Tài khoản Có</span>
            <p className="font-mono font-bold text-slate-900">
              TK {isIncome ? mappedCounterpart.account : cashAcc}
            </p>
            <p className="text-[11px] text-slate-500 break-words whitespace-normal">
              {isIncome ? mappedCounterpart.label : (isCash111 ? 'Tiền mặt tại quỹ HTX' : 'Tiền gửi ngân hàng')}
            </p>
          </div>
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
          <span className="font-bold text-slate-800 break-words text-right">{transaction.personName}</span>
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
