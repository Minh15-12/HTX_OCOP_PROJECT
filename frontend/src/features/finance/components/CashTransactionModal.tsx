import React, { useMemo, useState } from 'react';
import { X, ArrowDownLeft, ArrowUpRight, AlertTriangle, BookOpen } from 'lucide-react';
import { Member } from '@/types/memberTypes';
import { getVietnamDateString } from '@/utils/formatters';
import { buildPreviewJournalLines } from '../utils/accountingEntryHelper';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashTransactionModalProps {
  isOpen: boolean;
  members: Member[];
  cashBreakdown?: { cash_111: number; bank_112: number; total: number } | null;
  onClose: () => void;
  onSubmit: (formData: {
    transaction_type: 'INCOME' | 'EXPENSE';
    transaction_date: string;
    category: string;
    amount: number;
    description: string;
    person_name: string;
    member_id?: string;
    payment_method: 'CASH' | 'BANK_TRANSFER';
    fund_channel: 'CASH_111' | 'BANK_112';
    counterparty_scope: 'INTERNAL_MEMBER' | 'EXTERNAL_NON_MEMBER';
  }) => void;
  isSubmitting?: boolean;
}

export const CashTransactionModal: React.FC<CashTransactionModalProps> = ({
  isOpen,
  members,
  cashBreakdown,
  onClose,
  onSubmit,
  isSubmitting = false,
}) => {
  const [formData, setFormData] = useState({
    transaction_type: 'INCOME' as 'INCOME' | 'EXPENSE',
    transaction_date: getVietnamDateString(),
    category: 'BAN_NONG_SAN',
    amount: 0,
    description: '',
    person_name: '',
    member_id: '',
    payment_method: 'BANK_TRANSFER' as 'CASH' | 'BANK_TRANSFER',
    counterparty_scope: 'EXTERNAL_NON_MEMBER' as 'INTERNAL_MEMBER' | 'EXTERNAL_NON_MEMBER',
  });

  React.useEffect(() => {
    if (isOpen) {
      setFormData({
        transaction_type: 'INCOME',
        transaction_date: getVietnamDateString(),
        category: 'BAN_NONG_SAN',
        amount: 0,
        description: '',
        person_name: '',
        member_id: '',
        payment_method: 'BANK_TRANSFER',
        counterparty_scope: 'EXTERNAL_NON_MEMBER',
      });
    }
  }, [isOpen]);

  const fundChannel: 'CASH_111' | 'BANK_112' =
    formData.payment_method === 'BANK_TRANSFER' ? 'BANK_112' : 'CASH_111';

  const previewLines = useMemo(
    () =>
      buildPreviewJournalLines({
        transactionType: formData.transaction_type,
        fundChannel,
        category: formData.category,
        counterpartyScope: formData.counterparty_scope,
        amount: formData.amount,
      }),
    [formData.transaction_type, fundChannel, formData.category, formData.counterparty_scope, formData.amount]
  );

  const availableChannelBalance = cashBreakdown
    ? fundChannel === 'BANK_112'
      ? cashBreakdown.bank_112
      : cashBreakdown.cash_111
    : null;
  const exceedsBalance =
    formData.transaction_type === 'EXPENSE' &&
    availableChannelBalance !== null &&
    formData.amount > availableChannelBalance;

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      fund_channel: fundChannel,
    });
  };

  const isIncome = formData.transaction_type === 'INCOME';

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <div className="flex items-center gap-2">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isIncome ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}
            >
              {isIncome ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Lập Phiếu Thu / Chi Quỹ HTX
              </h3>
              <p className="text-xs text-slate-500">
                Lập chứng từ Nháp (DRAFT) → Phê duyệt (SoD) → Ghi sổ cái kép TT 71/2024
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Loại phiếu *</label>
              <select
                value={formData.transaction_type}
                onChange={(e) => {
                  const nextType = e.target.value as 'INCOME' | 'EXPENSE';
                  setFormData({
                    ...formData,
                    transaction_type: nextType,
                    category: nextType === 'INCOME' ? 'BAN_NONG_SAN' : 'CHI_PHI_VAN_HANH',
                  });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-slate-50 focus:bg-white text-xs"
              >
                <option value="INCOME">Phiếu Thu (Tiền vào quỹ)</option>
                <option value="EXPENSE">Phiếu Chi (Tiền ra khỏi quỹ)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày lập phiếu *</label>
              <input
                type="date"
                value={formData.transaction_date}
                onChange={(e) => setFormData({ ...formData, transaction_date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-800 bg-slate-50 focus:bg-white text-xs"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chọn nhanh Xã viên (tùy chọn)</label>
              <select
                value={formData.member_id}
                onChange={(e) => {
                  const mId = e.target.value;
                  const found = members.find((m) => m.id === mId);
                  setFormData({
                    ...formData,
                    member_id: mId,
                    person_name: found ? `${found.full_name} (${found.member_code})` : formData.person_name,
                    counterparty_scope: mId ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER',
                  });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-700 bg-slate-50 focus:bg-white text-xs"
              >
                <option value="">-- Không gắn xã viên --</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Phạm vi giao dịch (B02-HTX) *</label>
              <select
                value={formData.counterparty_scope}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    counterparty_scope: e.target.value as 'INTERNAL_MEMBER' | 'EXTERNAL_NON_MEMBER',
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700 bg-slate-50 focus:bg-white text-xs"
              >
                <option value="INTERNAL_MEMBER">Nội bộ (Thành viên / Xã viên HTX)</option>
                <option value="EXTERNAL_NON_MEMBER">Bên ngoài (Khách hàng / NCC ngoài HTX)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Hạng mục giao dịch *</label>
            <input
              type="text"
              list="htx-cash-categories"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              placeholder="Chọn hoặc nhập: BAN_NONG_SAN, MUA_VAT_TU, CHI_PHI_VAN_HANH..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium bg-slate-50 focus:bg-white text-xs"
              required
            />
            <datalist id="htx-cash-categories">
              <option value="BAN_NONG_SAN">Thu bán nông sản &amp; sản phẩm OCOP (TK 511)</option>
              <option value="PHI_DICH_VU_HTX">Thu phí dịch vụ hỗ trợ tiêu thụ HTX (TK 511)</option>
              <option value="MUA_VAT_TU">Chi mua vật tư nông nghiệp nhập kho (TK 152)</option>
              <option value="CHI_PHI_VAN_HANH">Chi phí vận hành, quản lý &amp; kiểm nghiệm (TK 642)</option>
              <option value="QUYET_TOAN_MUA_VU">Chi quyết toán thu mua nông sản xã viên (TK 336)</option>
              <option value="THANH_TOAN_CONG_NO">Thu / Chi thanh toán công nợ (TK 131/136/331/336)</option>
              <option value="GOP_VON">Thu góp vốn điều lệ thành viên (TK 411 — Loại trừ khỏi B02)</option>
            </datalist>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Số tiền (VNĐ) *</label>
              <input
                type="number"
                min="1000"
                step="1000"
                value={formData.amount || ''}
                onChange={(e) => setFormData({ ...formData, amount: Number(e.target.value) })}
                placeholder="VD: 15000000"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-black text-emerald-800 text-sm bg-slate-50 focus:bg-white font-mono"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Kênh quỹ / Thanh toán *</label>
              <select
                value={formData.payment_method}
                onChange={(e) =>
                  setFormData({ ...formData, payment_method: e.target.value as 'CASH' | 'BANK_TRANSFER' })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-slate-50 focus:bg-white text-xs"
              >
                <option value="BANK_TRANSFER">Chuyển khoản ngân hàng (TK 112)</option>
                <option value="CASH">Tiền mặt tại quỹ HTX (TK 111)</option>
              </select>
              {availableChannelBalance !== null && (
                <p className="text-[10.5px] font-mono text-slate-500 mt-1">
                  Số dư khả dụng {fundChannel === 'BANK_112' ? 'TK 112' : 'TK 111'}:{' '}
                  <strong className="text-slate-800">{money(availableChannelBalance)}</strong>
                </p>
              )}
            </div>
          </div>

          {exceedsBalance && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 flex items-start gap-2 text-[11.5px] text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong>Cảnh báo vượt số dư quỹ khả dụng!</strong> Số tiền chi ({money(formData.amount)}) lớn hơn
                tồn hiện tại của {fundChannel === 'BANK_112' ? 'TK 112' : 'TK 111'} (
                {money(availableChannelBalance || 0)}). Hệ thống sẽ chặn khi ghi sổ để ngăn âm quỹ.
              </div>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Đối tác / Người nộp hoặc nhận *</label>
            <input
              type="text"
              value={formData.person_name}
              onChange={(e) => setFormData({ ...formData, person_name: e.target.value })}
              placeholder="Tên xã viên, doanh nghiệp hoặc nhà cung cấp"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium bg-slate-50 focus:bg-white text-xs"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Mô tả / Diễn giải kế toán</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={2}
              placeholder="Ghi rõ nội dung giao dịch, số hóa đơn/hợp đồng kèm theo..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          {/* Live Preview Double-Entry TT 71/2024 */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-700 text-[11px]">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>Dự kiến định khoản khi Ghi sổ (TT 71/2024/TT-BTC)</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {previewLines.map((line, i) => {
                const isDebitSide =
                  line.debit_amount > 0 || (line.debit_amount === 0 && line.credit_amount === 0 && i === 0);
                return (
                  <div key={i} className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span
                      className={`font-bold text-[10px] uppercase ${
                        isDebitSide ? 'text-emerald-700' : 'text-blue-700'
                      }`}
                    >
                      {isDebitSide ? 'Ghi Nợ' : 'Ghi Có'}
                    </span>
                    <div className="font-mono font-black text-slate-900">TK {line.account_code}</div>
                    <div className="text-[10.5px] text-slate-500 break-words whitespace-normal">
                      {line.account_name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-emerald-700 text-white rounded-xl font-bold hover:bg-emerald-800 shadow-xs text-xs transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu Phiếu Nháp'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
