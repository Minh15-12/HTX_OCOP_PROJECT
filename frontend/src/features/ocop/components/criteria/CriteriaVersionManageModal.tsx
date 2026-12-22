import React, { useState, useEffect } from 'react';
import { X, Copy, Edit3, Loader2 } from 'lucide-react';
import { CriteriaVersionItem, OCOP_26_SUB_PRODUCT_SETS } from '../../data/criteriaCatalogData';
import { normalizeProductGroupCode } from '../../utils/productGroupCode';

export interface CriteriaVersionFormValues {
  version_code: string;
  name: string;
  effective_from: string;
  effective_to: string;
  product_group_code?: string;
}

interface CriteriaVersionManageModalProps {
  isOpen: boolean;
  mode: 'CLONE' | 'EDIT';
  sourceVersion?: CriteriaVersionItem;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (values: CriteriaVersionFormValues) => void;
}

export const CriteriaVersionManageModal: React.FC<CriteriaVersionManageModalProps> = ({
  isOpen,
  mode,
  sourceVersion,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}) => {
  const [versionCode, setVersionCode] = useState('');
  const [name, setName] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [productGroupCode, setProductGroupCode] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'CLONE') {
      const year = new Date().getFullYear();
      setVersionCode(`${sourceVersion?.version_code || 'OCOP-QD1489'}-COPY-${year}`);
      setName(`Bản sao ${sourceVersion?.name || 'Bộ tiêu chí OCOP'}`);
      setEffectiveFrom(new Date().toISOString().slice(0, 10));
      setEffectiveTo('');
      setProductGroupCode(normalizeProductGroupCode(sourceVersion?.product_group_code) || '');
    } else if (sourceVersion) {
      setVersionCode(sourceVersion.version_code || '');
      setName(sourceVersion.name || '');
      setEffectiveFrom(sourceVersion.effective_from || '');
      setEffectiveTo(sourceVersion.effective_to || '');
      setProductGroupCode(normalizeProductGroupCode(sourceVersion.product_group_code) || '');
    }
  }, [isOpen, mode, sourceVersion]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!versionCode.trim() || !name.trim()) return;
    onSubmit({
      version_code: versionCode.trim(),
      name: name.trim(),
      effective_from: effectiveFrom,
      effective_to: effectiveTo,
      product_group_code: productGroupCode || undefined,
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
            {mode === 'CLONE' ? (
              <Copy className="w-4 h-4 text-emerald-400" />
            ) : (
              <Edit3 className="w-4 h-4 text-amber-400" />
            )}
            <h3 className="text-sm font-black">
              {mode === 'CLONE'
                ? 'Nhân bản Phiên bản Bộ tiêu chí (Tạo Bản nháp)'
                : 'Cập nhật Thông tin Bản nháp Bộ tiêu chí'}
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
          {mode === 'CLONE' && sourceVersion && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
              Sao chép toàn bộ cây Nhóm / Tiêu chí / Chỉ tiêu / Quy tắc điểm từ:{' '}
              <strong className="font-mono">{sourceVersion.version_code}</strong>. Các hồ sơ OCOP đã nộp trước đó vẫn giữ nguyên phiên bản cũ.
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-bold">
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              Mã phiên bản <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              disabled={mode === 'EDIT'}
              value={versionCode}
              onChange={(e) => setVersionCode(e.target.value)}
              placeholder="VD: OCOP-QD1489-2026"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs disabled:bg-slate-100 focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              Tên phiên bản / Văn bản căn cứ <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Bộ tiêu chí OCOP theo QĐ 1489/QĐ-TTg"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">Mã bộ sản phẩm áp dụng (tự do hoặc chọn từ gợi ý)</label>
            <input
              type="text"
              list="ocop-manage-product-group-list"
              value={productGroupCode}
              onChange={(e) => setProductGroupCode(e.target.value.toUpperCase())}
              placeholder="VD: SP01, SP11, SP27 hoặc mã nhóm sản phẩm mới"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
            />
            <datalist id="ocop-manage-product-group-list">
              {OCOP_26_SUB_PRODUCT_SETS.map((sub) => {
                const code = normalizeProductGroupCode(sub.id) || sub.id;
                return (
                  <option key={sub.id} value={code}>
                    {sub.name.replace(/^Bộ sản phẩm:\s*/i, '')}
                  </option>
                );
              })}
            </datalist>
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
              {mode === 'CLONE' ? 'Tạo bản nháp mới' : 'Lưu cập nhật'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
