import React, { useEffect, useState } from 'react';
import { BookMarked, Loader2, Save, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { TankMixCheckResult } from '@/types/agriculture';
import { COMMON_PEST_TARGET_CHIPS } from '../../../constants/agrochemicalTaxonomy';
import type { SimulatorRow } from './labPresets';

interface SaveLabRecipeModalProps {
  isOpen: boolean;
  rows: SimulatorRow[];
  result: TankMixCheckResult | null;
  tankCapacityLiters: number;
  effectiveMaxPhi: number;
  isSubmitting: boolean;
  errorMsg?: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    target_pest?: string;
    crop_name?: string;
    notes?: string;
  }) => Promise<void>;
}

export const SaveLabRecipeModal: React.FC<SaveLabRecipeModalProps> = ({
  isOpen,
  rows,
  result,
  tankCapacityLiters,
  effectiveMaxPhi,
  isSubmitting,
  errorMsg,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [targetPest, setTargetPest] = useState('');
  const [cropName, setCropName] = useState('Ớt chuông Sweet Palermo');
  const [notes, setNotes] = useState('');
  const [localErr, setLocalErr] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const defaultTitle =
        rows.length > 0
          ? `Bài pha ${rows.map((r) => (r.active_ingredient || r.material_name).split(' ')[0]).join(' + ')}`
          : '';
      setName(defaultTitle);
      setTargetPest('');
      setNotes('');
      setLocalErr(null);
    }
  }, [isOpen, rows]);

  if (!isOpen || !result) return null;

  const isCaution = result.overall_severity === 'CAUTION';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalErr(null);
    if (name.trim().length < 3) {
      setLocalErr('Vui lòng nhập tên công thức tối thiểu 3 ký tự.');
      return;
    }
    await onSubmit({
      name: name.trim(),
      target_pest: targetPest.trim() || undefined,
      crop_name: cropName.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookMarked className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-sm font-black">Lưu thành Công thức Chuẩn HTX</h3>
              <p className="text-[11px] text-slate-300">
                Lưu vào Sổ tay dùng chung trong CSDL cho Kỹ sư &amp; Ban điều hành HTX
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Preview formula summary */}
          <div
            className={`p-3 rounded-xl border space-y-1.5 ${
              isCaution ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-emerald-50 border-emerald-300 text-emerald-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-black">
              <span className="inline-flex items-center gap-1.5">
                {isCaution ? <AlertTriangle className="w-4 h-4 text-amber-600" /> : <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                <span>{isCaution ? 'Mức Đèn Vàng (Thận trọng — Cần Jar-Test)' : 'Mức Đèn Xanh (An toàn phối trộn)'}</span>
              </span>
              <span className="font-mono text-[11px]">
                Bình {tankCapacityLiters}L • PHI {effectiveMaxPhi} ngày
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {rows.map((r) => (
                <span
                  key={r.id}
                  className="px-2 py-0.5 rounded-lg bg-white/90 border border-current/20 font-bold text-[11px] break-words whitespace-normal"
                >
                  {r.material_name || r.active_ingredient} ({r.quantity_applied} {r.unit})
                </span>
              ))}
            </div>
          </div>

          {(localErr || errorMsg) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold">
              {localErr || errorMsg}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-800 mb-1">
              Tên công thức chuẩn <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={180}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Bài pha trị Bọ trĩ nhà màng giai đoạn ra hoa (Sinh học)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">Dịch hại / Bệnh mục tiêu</label>
              <input
                type="text"
                maxLength={120}
                value={targetPest}
                onChange={(e) => setTargetPest(e.target.value)}
                placeholder="VD: Bọ trĩ, Nhện đỏ, Phấn trắng..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-800 mb-1">Cây trồng áp dụng</label>
              <input
                type="text"
                maxLength={120}
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                placeholder="VD: Ớt chuông Sweet Palermo"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Quick pest chips */}
          <div className="flex flex-wrap gap-1">
            {COMMON_PEST_TARGET_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setTargetPest(chip)}
                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border cursor-pointer transition ${
                  targetPest === chip
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          <div>
            <label className="block font-bold text-slate-800 mb-1">
              Hướng dẫn kỹ thuật &amp; Lưu ý phun cho xã viên
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="VD: Phun chiều mát sau 16h, lắc đều bình, phun kỹ mặt dưới lá. Luân phiên nhóm kháng thuốc ở lần phun kế tiếp..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSubmitting ? 'Đang kiểm định & lưu...' : 'Xác nhận Lưu Công thức'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
