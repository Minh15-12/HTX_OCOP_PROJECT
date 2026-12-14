import React, { useEffect, useMemo, useState } from 'react';
import { Droplets, ChevronDown, ChevronUp } from 'lucide-react';
import { Material } from '@/types/inventory';
import { FERTIGATION_METHOD_OPTIONS, formatFarmerUnitLabel } from './fieldActivityConfig';

interface FieldFertigationSectionProps {
  warehouseMaterials: Material[];
  materialsLoading?: boolean;
  materialsError?: boolean;
  onRetryMaterials?: () => void;
  fertigationMethod: 'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR';
  onChangeFertigationMethod: (v: 'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR') => void;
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
  fertigationMethod,
  onChangeFertigationMethod,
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
  const hasAdvancedValues = Boolean(
    ecSolution || ecDrain || phSolution || tankCompositionA.trim() || tankCompositionB.trim()
  );
  const [showGreenhouseMetrics, setShowGreenhouseMetrics] = useState<boolean>(
    fertigationMethod === 'DRIP_EMITTER' || hasAdvancedValues
  );

  // Tự mở phần máy đo nhà màng khi chọn Tưới nhỏ giọt, và thu gọn khi chuyển về Bón gốc/Phun lá (nếu chưa nhập số liệu)
  useEffect(() => {
    if (fertigationMethod === 'DRIP_EMITTER') {
      setShowGreenhouseMetrics(true);
    } else if (!hasAdvancedValues) {
      setShowGreenhouseMetrics(false);
    }
  }, [fertigationMethod, hasAdvancedValues]);

  const fertilizerMaterials = useMemo(() => {
    const filtered = warehouseMaterials.filter((m) => {
      const cat = String(m.rawCategory || m.category || '').toUpperCase();
      return cat.includes('FERTILIZER') || cat.includes('PHÂN');
    });
    return filtered.length > 0 ? filtered : warehouseMaterials;
  }, [warehouseMaterials]);

  const selectedMat = warehouseMaterials.find((m) => m.id === fertMaterialId);
  const unitOptions = Array.from(
    new Set(
      [fertUnit, selectedMat?.usageUnit, selectedMat?.unit, 'kg', 'g', 'Lít', 'ml', 'bao', 'gói', 'chai'].filter(
        Boolean
      ) as string[]
    )
  );

  return (
    <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-4">
      <div className="flex items-center gap-2 text-teal-950 border-b border-teal-200/70 pb-2.5">
        <Droplets className="w-4 h-4 text-teal-700" />
        <h4 className="text-xs font-black uppercase tracking-wider">Thông tin bón phân</h4>
      </div>

      {/* Chọn cách bón bằng 3 nút to dễ hiểu */}
      <div>
        <label className="block text-[11.5px] font-bold text-teal-950 mb-1.5">Cách bón phân</label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {FERTIGATION_METHOD_OPTIONS.map((opt) => {
            const active = fertigationMethod === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeFertigationMethod(opt.value)}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-white text-teal-950 shadow-xs ring-2 ring-teal-500/20'
                    : 'border-teal-200/80 bg-white/70 hover:bg-white text-slate-700'
                }`}
              >
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <span>{opt.icon}</span>
                  <span>{opt.label}</span>
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chọn phân bón chuẩn kho HTX */}
      <div className="p-3.5 bg-white rounded-xl border border-teal-200/80 space-y-3">
        <div>
          <label className="block text-[11.5px] font-bold text-teal-950 mb-1">
            Chọn loại phân bón từ Kho HTX (để cộng sổ cuối vụ)
          </label>
          {materialsError && (
            <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
              <span>Không tải được danh mục phân bón từ Kho HTX.</span>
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
                ? '-- Không tải được danh mục Kho HTX (tick tự mua ngoài bên dưới) --'
                : '-- Chọn loại phân bón từ Kho HTX --'}
            </option>
            {fertilizerMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — {formatFarmerUnitLabel(m.unit)} (Kho còn: {m.stockQty ?? 0})
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 mt-2 text-[11.5px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={fertIsExternalPurchase}
              onChange={(e) => onChangeFertIsExternalPurchase(e.target.checked)}
              className="w-3.5 h-3.5 accent-amber-600 rounded"
            />
            <span>Phân bón tự mua ngoài tiệm (không trừ kho HTX — cần chụp ảnh bao bì)</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11.5px] font-bold text-teal-950 mb-1">Số lượng đã bón</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={fertQuantityApplied}
              onChange={(e) => onChangeFertQuantityApplied(e.target.value)}
              placeholder="VD: 2 hoặc 5.5"
              className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-bold text-teal-950 mb-1">Đơn vị tính</label>
            <select
              value={fertUnit}
              onChange={(e) => onChangeFertUnit(e.target.value)}
              className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            >
              {unitOptions.map((u) => (
                <option key={u} value={u}>
                  {formatFarmerUnitLabel(u)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Thu gọn phần thông số máy đo nhà màng (EC / pH / Thùng A-B) */}
      <div className="rounded-xl border border-teal-200/90 bg-white/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowGreenhouseMetrics((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-bold text-teal-900 hover:bg-teal-50/70 transition cursor-pointer"
        >
          <span>
            Ghi thêm thông số máy đo nhà màng (EC, độ pH, Thùng A/B —{' '}
            <span className="font-normal text-teal-700">không bắt buộc nếu bón gốc</span>)
          </span>
          {showGreenhouseMetrics ? (
            <ChevronUp className="w-4 h-4 text-teal-700 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-teal-700 shrink-0" />
          )}
        </button>

        {showGreenhouseMetrics && (
          <div className="px-3.5 pb-3.5 pt-2 border-t border-teal-100 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-teal-900 mb-1">
                  Độ dinh dưỡng nước tưới (EC)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={ecSolution}
                  onChange={(e) => onChangeEcSolution(e.target.value)}
                  className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="2.20"
                />
                <span className="text-[10.5px] text-teal-700 mt-0.5 block">Mức chuẩn: 1.8 – 2.5</span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-teal-900 mb-1">
                  Độ dinh dưỡng nước thoát (EC)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={ecDrain}
                  onChange={(e) => onChangeEcDrain(e.target.value)}
                  className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="1.15"
                />
                <span className="text-[10.5px] text-teal-700 mt-0.5 block">Mức chuẩn: dưới 1.5</span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-teal-900 mb-1">Độ pH nước tưới</label>
                <input
                  type="number"
                  step="0.01"
                  value={phSolution}
                  onChange={(e) => onChangePhSolution(e.target.value)}
                  className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="6.00"
                />
                <span className="text-[10.5px] text-teal-700 mt-0.5 block">Mức chuẩn: 5.8 – 6.2</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-teal-900 mb-1">
                  Pha Thùng A (Canxi + Sắt — nếu có)
                </label>
                <input
                  type="text"
                  value={tankCompositionA}
                  onChange={(e) => onChangeTankCompositionA(e.target.value)}
                  placeholder="VD: 5kg Canxi Nitrat + 150g Sắt"
                  className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-teal-900 mb-1">
                  Pha Thùng B (NPK + Magie + Vi lượng — nếu có)
                </label>
                <input
                  type="text"
                  value={tankCompositionB}
                  onChange={(e) => onChangeTankCompositionB(e.target.value)}
                  placeholder="VD: 4kg NPK + 2kg Magie Sunfat"
                  className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
