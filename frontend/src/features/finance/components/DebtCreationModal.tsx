import React, { useState, useEffect } from 'react';
import { X, Receipt } from 'lucide-react';
import { Member } from '@/types/memberTypes';
import { getVietnamDateString } from '@/utils/formatters';

export interface DebtCreationFormData {
  debt_type: 'RECEIVABLE' | 'PAYABLE';
  counterparty_type: 'MEMBER' | 'CUSTOMER' | 'SUPPLIER' | 'OTHER';
  counterparty_name: string;
  counterparty_id?: string;
  original_amount: number;
  due_date?: string;
  description?: string;
}

interface DebtCreationModalProps {
  isOpen: boolean;
  members: Member[];
  onClose: () => void;
  onSubmit: (formData: DebtCreationFormData) => void;
  isSubmitting?: boolean;
}

export const DebtCreationModal: React.FC<DebtCreationModalProps> = ({
  isOpen,
  members,
  onClose,
  onSubmit,
  isSubmitting = false,
}) => {
  const [formData, setFormData] = useState<DebtCreationFormData>({
    debt_type: 'RECEIVABLE',
    counterparty_type: 'MEMBER',
    counterparty_name: '',
    counterparty_id: '',
    original_amount: 0,
    due_date: getVietnamDateString(),
    description: '',
  });

  useEffect(() => {
    if (isOpen) {
      setFormData({
        debt_type: 'RECEIVABLE',
        counterparty_type: 'MEMBER',
        counterparty_name: members[0]?.full_name || '',
        counterparty_id: members[0]?.id || '',
        original_amount: 0,
        due_date: getVietnamDateString(),
        description: '',
      });
    }
  }, [isOpen, members]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      counterparty_id:
        formData.counterparty_type === 'MEMBER' && formData.counterparty_id
          ? formData.counterparty_id
          : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-100">
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-amber-100 text-amber-800">
              <Receipt className="w-4 h-4" />
            </span>
            <h3 className="text-base font-extrabold text-slate-900">Ghi Nhận Khoản Công Nợ</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Loại công nợ *</label>
              <select
                value={formData.debt_type}
                onChange={(e) => setFormData({ ...formData, debt_type: e.target.value as any })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-slate-50"
              >
                <option value="RECEIVABLE">Phải thu (TK 131)</option>
                <option value="PAYABLE">Phải trả NCC (TK 331)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Đối tượng *</label>
              <select
                value={formData.counterparty_type}
                onChange={(e) => setFormData({ ...formData, counterparty_type: e.target.value as any })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-slate-50"
              >
                <option value="MEMBER">Xã viên HTX</option>
                <option value="SUPPLIER">Nhà cung cấp vật tư</option>
                <option value="CUSTOMER">Khách hàng / Thương lái</option>
                <option value="OTHER">Đối tác khác</option>
              </select>
            </div>
          </div>

          {formData.counterparty_type === 'MEMBER' && members.length > 0 ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chọn xã viên *</label>
              <select
                value={formData.counterparty_id || ''}
                onChange={(e) => {
                  const m = members.find((item) => item.id === e.target.value);
                  setFormData({
                    ...formData,
                    counterparty_id: e.target.value,
                    counterparty_name: m?.full_name || '',
                  });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-slate-50"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tên đối tượng *</label>
              <input
                type="text"
                required
                value={formData.counterparty_name}
                onChange={(e) => setFormData({ ...formData, counterparty_name: e.target.value })}
                placeholder="VD: Công ty Phân bón Bình Điền..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Số tiền gốc (VNĐ) *</label>
              <input
                type="number"
                required
                min={1000}
                value={formData.original_amount || ''}
                onChange={(e) => setFormData({ ...formData, original_amount: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Hạn thanh toán</label>
              <input
                type="date"
                value={formData.due_date || ''}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Nội dung / Diễn giải</label>
            <textarea
              rows={2}
              value={formData.description || ''}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl"
              placeholder="Ghi chú hợp đồng / lô vật tư..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600">
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting || formData.original_amount <= 0}
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl disabled:opacity-50"
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu công nợ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
