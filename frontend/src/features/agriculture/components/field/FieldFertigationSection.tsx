import React, { useMemo } from 'react';
import { Droplets } from 'lucide-react';
import { Material } from '@/types/inventory';

interface FieldFertigationSectionProps {
  warehouseMaterials: Material[];
  materialsLoading?: boolean;
  materialsError?: boolean;
  onRetryMaterials?: () => void;
  fertMaterialId: string;
  onSelectFertMaterial: (id: string) => void;
  fertQuantityApplied: string;
  onChangeFertQuantityApplied: (v: string) => void;
  fertUnit: string;
  onChangeFertUnit: (v: string) => void;
  fertIsExternalPurchase: boolean;
  onChangeFertIsExternalPurchase: (v: boolean) => void;
  ecSolution: string;
  onChangeEcSolution: (v: string) => void;
  ecDrain: string;
  onChangeEcDrain: (v: string) => void;
  phSolution: string;
  onChangePhSolution: (v: string) => void;
  tankCompositionA: string;
  onChangeTankCompositionA: (v: string) => void;
  tankCompositionB: string;
  onChangeTankCompositionB: (v: string) => void;
}

export const FieldFertigationSection: React.FC<FieldFertigationSectionProps> = ({
  warehouseMaterials,
  materialsLoading = false,
  materialsError = false,
  onRetryMaterials,
  fertMaterialId,
  onSelectFertMaterial,
  fertQuantityApplied,
  onChangeFertQuantityApplied,
  fertUnit,
  onChangeFertUnit,
  fertIsExternalPurchase,
  onChangeFertIsExternalPurchase,
  ecSolution,
  onChangeEcSolution,
  ecDrain,
  onChangeEcDrain,
  phSolution,
  onChangePhSolution,
  tankCompositionA,
  onChangeTankCompositionA,
  tankCompositionB,
  onChangeTankCompositionB,
}) => {
  const fertilizerMaterials = useMemo(() => {
    const filtered = warehouseMaterials.filter((m) => {
      const cat = String(m.rawCategory || m.category || '').toUpperCase();
      return cat.includes('FERTILIZER') || cat.includes('PHÂN');
    });
    return filtered.length > 0 ? filtered : warehouseMaterials;
  }, [warehouseMaterials]);

  const selectedMat = warehouseMaterials.find((m) => m.id === fertMaterialId);
  const unitOptions = Array.from(
    new Set([fertUnit, selectedMat?.usageUnit, selectedMat?.unit, 'kg', 'g', 'Lít', 'ml', 'bao', 'gói', 'chai'].filter(Boolean) as string[])
  );

  return (
    <div className="p-4.5 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-4">
      <div className="flex items-center gap-2 text-teal-900 border-b border-teal-200/60 pb-2.5">
        <Droplets className="w-4 h-4 text-teal-700" />
        <h4 className="text-xs font-black uppercase tracking-wider">
          Dinh dưỡng &amp; Phân bón Tưới nhỏ giọt (Fertigation)
        </h4>
      </div>

      {/* Chọn phân bón chuẩn kho HTX */}
      <div className="p-3 bg-white rounded-xl border border-teal-200/80 space-y-2.5">
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">
            Chọn Phân bón từ Danh mục Kho HTX (để đối soát cuối vụ)
          </label>
          {materialsError && (
            <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
              <span>Không thể tải danh mục phân bón từ Kho HTX.</span>
              {onRetryMaterials && (
                <button
                  type="button"
                  onClick={onRetryMaterials}
                  className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold text-[10.5px] shrink-0 cursor-pointer"
                >
                  Tải lại
                </button>
              )}
            </div>
          )}
          <select
            value={fertMaterialId}
            disabled={materialsLoading}
            onChange={(e) => onSelectFertMaterial(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60"
          >
            <option value="">
              {materialsLoading
                ? '-- Đang tải danh mục phân bón Kho HTX... --'
                : materialsError
                ? '-- Không tải được danh mục Kho HTX (chọn tự mua ngoài bên dưới) --'
                : '-- Chọn phân bón từ kho HTX (tùy chọn hoặc tự mua ngoài) --'}
            </option>
            {fertilizerMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                [{m.code}] {m.name} — ĐVT kho: {m.unit} (Tồn: {m.stockQty})
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={fertIsExternalPurchase}
              onChange={(e) => onChangeFertIsExternalPurchase(e.target.checked)}
              className="w-3.5 h-3.5 accent-amber-600 rounded"
            />
            <span>Phân bón tự mua ngoài (không đối trừ vào kho HTX)</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-teal-900 mb-1">Số lượng sử dụng</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={fertQuantityApplied}
              onChange={(e) => onChangeFertQuantityApplied(e.target.value)}
              placeholder="VD: 500 hoặc 2.5"
              className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-teal-900 mb-1">Đơn vị tính</label>
            <select
              value={fertUnit}
              onChange={(e) => onChangeFertUnit(e.target.value)}
              className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            >
              {unitOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">EC Dung dịch tưới (mS/cm)</label>
          <input
            type="number"
            step="0.01"
            value={ecSolution}
            onChange={(e) => onChangeEcSolution(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="2.20"
          />
          <span className="text-[10px] text-teal-700 mt-0.5 block">Chuẩn: 1.8 - 2.5</span>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">EC Nước thoát Drain (mS/cm)</label>
          <input
            type="number"
            step="0.01"
            value={ecDrain}
            onChange={(e) => onChangeEcDrain(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="1.15"
          />
          <span className="text-[10px] text-teal-700 mt-0.5 block">Chuẩn: &lt; 1.5</span>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">Độ pH Dung dịch</label>
          <input
            type="number"
            step="0.01"
            value={phSolution}
            onChange={(e) => onChangePhSolution(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="6.00"
          />
          <span className="text-[10px] text-teal-700 mt-0.5 block">Chuẩn: 5.8 - 6.2</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">Công thức Thùng A (Canxi + Sắt)</label>
          <input
            type="text"
            value={tankCompositionA}
            onChange={(e) => onChangeTankCompositionA(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">Công thức Thùng B (NPK + Magie + Vi lượng)</label>
          <input
            type="text"
            value={tankCompositionB}
            onChange={(e) => onChangeTankCompositionB(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
          />
        </div>
      </div>
    </div>
  );
};
