import React, { useEffect, useState } from 'react';
import { BookOpen, Edit3, Loader2, X } from 'lucide-react';
import type { CriteriaFrameworkItem, CriteriaFrameworkPayload } from '../../api/criteriaApi';

interface CriteriaFrameworkModalProps {
  isOpen: boolean;
  mode: 'CREATE' | 'EDIT';
  initialFramework?: CriteriaFrameworkItem | null;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (payload: CriteriaFrameworkPayload) => void;
}

export const CriteriaFrameworkModal: React.FC<CriteriaFrameworkModalProps> = ({
  isOpen,
  mode,
  initialFramework,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [legalDoc, setLegalDoc] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'EDIT' && initialFramework) {
      setCode(initialFramework.code || '');
      setName(initialFramework.name || '');
      setLegalDoc(initialFramework.legal_document_number || '');
      setEffectiveFrom(initialFramework.effective_from || '');
      setEffectiveTo(initialFramework.effective_to || '');
      setDescription(initialFramework.description || '');
    } else {
      const year = new Date().getFullYear();
      setCode(`OCOP-QD-${year}`);
      setName('');
      setLegalDoc('');
      setEffectiveFrom(new Date().toISOString().slice(0, 10));
      setEffectiveTo('');
      setDescription('');
    }
  }, [isOpen, mode, initialFramework]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || (mode === 'CREATE' && !code.trim())) return;
    onSubmit({
      ...(mode === 'CREATE' ? { code: code.trim() } : {}),
      name: name.trim(),
      legal_document_number: legalDoc.trim() || null,
      effective_from: effectiveFrom || null,
      effective_to: effectiveTo || null,
      description: description.trim() || null,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {mode === 'CREATE' ? (
              <BookOpen className="w-4 h-4 text-emerald-400" />
            ) : (
              <Edit3 className="w-4 h-4 text-amber-400" />
            )}
            <h3 className="text-sm font-black">
              {mode === 'CREATE'
                ? 'Tạo Bộ Tiêu Chí Tổng Thể OCOP (Theo Quyết định Nhà nước)'
                : 'Cập nhật Thông tin Bộ Tiêu Chí Tổng Thể'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 leading-relaxed">
            Một <b>Bộ tiêu chí tổng thể</b> đại diện cho 1 Quyết định của Nhà nước (VD: QĐ 148/QĐ-TTg, QĐ 1489/QĐ-TTg). Sau khi tạo, bạn có thể <b>nhập 1 lần file Word tổng</b> hoặc <b>nhập lẻ từng bộ sản phẩm nhiều lần</b> (không giới hạn số bộ sản phẩm) vào chung bộ này.
          </div>

          {errorMessage && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-bold">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700">
                Mã bộ tổng thể <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                disabled={mode === 'EDIT'}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: OCOP-QD1489-2025"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs disabled:bg-slate-100 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700">Số hiệu Quyết định / Văn bản</label>
              <input
                type="text"
                value={legalDoc}
                onChange={(e) => setLegalDoc(e.target.value)}
                placeholder="VD: 1489/QĐ-TTg"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              Tên Bộ tiêu chí tổng thể <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Bộ tiêu chí Quốc gia OCOP theo QĐ 1489/QĐ-TTg (2025)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700">Hiệu lực từ ngày</label>
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700">Hết hiệu lực (nếu có)</label>
              <input
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">Ghi chú / Phạm vi thay đổi</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="VD: Sửa đổi quy trình phân cấp đánh giá 2 cấp (Tỉnh & Trung ương)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'CREATE' ? 'Tạo Bộ tiêu chí tổng thể' : 'Lưu cập nhật'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
