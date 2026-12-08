import React from 'react';
import { ShieldAlert, Plus, Trash2 } from 'lucide-react';
import type { FarmingLogItem } from '@/types/agriculture';
import { PESTICIDE_PHI_DICTIONARY } from '../../data/pesticidePhiDictionary';

interface FieldTankMixSectionProps {
  tankMixItems: FarmingLogItem[];
  warehouseMaterials: any[];
  maxPhiDays: number;
  safeHarvestDate: string;
  waterVolumeLiters?: string;
  onChangeWaterVolumeLiters?: (v: string) => void;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onUpdateItem: (index: number, field: keyof FarmingLogItem, value: any) => void;
}

export const FieldTankMixSection: React.FC<FieldTankMixSectionProps> = ({
  tankMixItems,
  warehouseMaterials,
  maxPhiDays,
  safeHarvestDate,
  waterVolumeLiters,
  onChangeWaterVolumeLiters,
  onAddItem,
  onRemoveItem,
  onUpdateItem,
}) => {
  return (
    <div className="p-4.5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/60 pb-2.5">
        <div className="flex items-center gap-2 text-rose-950">
          <ShieldAlert className="w-4 h-4 text-rose-700" />
          <h4 className="text-xs font-black uppercase tracking-wider">
            Thành phần Phối trộn Bình phun (Tank-Mix) &bull; Chuẩn VietGAP
          </h4>
        </div>
        <button
          type="button"
          onClick={onAddItem}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold transition shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm thuốc/phân phối trộn</span>
        </button>
      </div>

      {onChangeWaterVolumeLiters && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-white/80 border border-rose-200/80 text-xs">
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
              Thể tích nước pha bình hỗn hợp (Lít)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={waterVolumeLiters ?? ''}
              onChange={(e) => onChangeWaterVolumeLiters(e.target.value)}
              placeholder="VD: 200"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800"
            />
          </div>
          <div className="flex items-center text-[11px] text-rose-900 leading-relaxed">
            <span>
              <strong>Nguyên tắc Tank-Mix:</strong> Khi bơm phối trộn nhiều loại thuốc cùng lúc, hệ thống tự động lấy{' '}
              <strong className="underline">MAX(PHI)</strong> làm thời gian cách ly an toàn chung và đối soát tồn kho từng loại.
            </span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {tankMixItems.map((item, idx) => (
          <div
            key={idx}
            className="p-3.5 rounded-xl bg-white border border-rose-200/90 shadow-2xs space-y-2.5 relative"
          >
            <div className="flex items-center justify-between text-xs font-black text-rose-900">
              <span>Thành phần #{idx + 1}:</span>
              {tankMixItems.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemoveItem(idx)}
                  aria-label={`Xóa thành phần thứ ${idx + 1}`}
                  className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Tên thuốc / Hoạt chất / Chọn từ Kho vật tư HTX *
                </label>
                {warehouseMaterials.length > 0 && (
                  <select
                    value={item.material_id || ''}
                    onChange={(e) => {
                      const mat = warehouseMaterials.find((m: any) => m.id === e.target.value);
                      if (!mat) {
                        onUpdateItem(idx, 'material_id', '');
                        return;
                      }
                      onUpdateItem(idx, 'material_id', mat.id);
                      onUpdateItem(idx, 'material_name', mat.name);
                      onUpdateItem(idx, 'active_ingredient', (mat as any).activeIngredient || '');
                      onUpdateItem(idx, 'unit', mat.usageUnit || mat.unit || 'Lít');
                      onUpdateItem(idx, 'phi_days', (mat as any).phiDays || 0);
                    }}
                    className="w-full rounded-lg border border-rose-200 bg-rose-50/40 px-2.5 py-1.5 text-xs font-bold text-slate-800 mb-1.5"
                  >
                    <option value="">-- Chọn thuốc/vật tư từ Kho HTX (hoặc nhập tay bên dưới) --</option>
                    {warehouseMaterials.map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.phiDays ? `(PHI: ${m.phiDays} ngày)` : ''} — Tồn: {m.stockQty ?? 0} {m.unit}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={item.material_name}
                  onChange={(e) => {
                    onUpdateItem(idx, 'material_name', e.target.value);
                    if (item.material_id) onUpdateItem(idx, 'material_id', '');
                  }}
                  placeholder="Nhập tên thuốc thương mại hoặc hoạt chất..."
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5">
                  <input
                    type="text"
                    value={item.active_ingredient || ''}
                    onChange={(e) => onUpdateItem(idx, 'active_ingredient', e.target.value)}
                    placeholder="Hoạt chất chính (VD: Azoxystrobin)"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                  />
                  <input
                    type="text"
                    value={item.resistance_group || ''}
                    onChange={(e) => onUpdateItem(idx, 'resistance_group', e.target.value)}
                    placeholder="Nhóm IRAC/FRAC (VD: IRAC 6)"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-mono text-indigo-800"
                  />
                </div>
                <label className="flex items-center gap-1.5 mt-1.5 text-[10.5px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(item.is_external_purchase)}
                    onChange={(e) => onUpdateItem(idx, 'is_external_purchase', e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600 rounded"
                  />
                  <span>Vật tư tự mua ngoài (không đối trừ vào kho HTX)</span>
                </label>
                <div className="flex items-center gap-1 flex-wrap mt-1.5">
                  <span className="text-[9.5px] font-bold text-rose-800">Gợi ý VietGAP:</span>
                  {PESTICIDE_PHI_DICTIONARY.slice(0, 5).map((dict) => (
                    <button
                      key={dict.name}
                      type="button"
                      onClick={() => {
                        const matchedMat = warehouseMaterials.find(
                          (m: any) =>
                            m.name?.toLowerCase().includes(dict.name.toLowerCase()) ||
                            (m as any).activeIngredient?.toLowerCase().includes(dict.name.toLowerCase())
                        );
                        onUpdateItem(idx, 'material_id', matchedMat?.id || '');
                        onUpdateItem(idx, 'material_name', matchedMat?.name || dict.name);
                        onUpdateItem(idx, 'active_ingredient', dict.name);
                        onUpdateItem(idx, 'phi_days', dict.phiDays);
                      }}
                      className="text-[9.5px] px-1.5 py-0.5 rounded border bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300 font-medium transition cursor-pointer"
                    >
                      {dict.name} ({dict.phiDays} ngày)
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Thời gian cách ly PHI (Ngày)</label>
                <input
                  type="number"
                  min="0"
                  value={item.phi_days ?? 0}
                  onChange={(e) => onUpdateItem(idx, 'phi_days', parseInt(e.target.value, 10) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono font-bold text-rose-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div>
                <span className="text-[10px] text-slate-400 block">Số lượng *</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={item.quantity_applied}
                  onChange={(e) => onUpdateItem(idx, 'quantity_applied', parseFloat(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-2 py-1 font-mono font-bold"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Đơn vị</span>
                {(() => {
                  const mat = warehouseMaterials.find((m: any) => m.id === item.material_id);
                  const opts = Array.from(
                    new Set([item.unit, mat?.usageUnit, mat?.unit, 'Lít', 'ml', 'Kg', 'g', 'Chai', 'Gói', 'Bao'].filter(Boolean) as string[])
                  );
                  return (
                    <select
                      value={item.unit}
                      onChange={(e) => onUpdateItem(idx, 'unit', e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 font-bold bg-white"
                    >
                      {opts.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Số lô bao bì (Lot)</span>
                <input
                  type="text"
                  value={item.material_lot_number || ''}
                  onChange={(e) => onUpdateItem(idx, 'material_lot_number', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2 py-1 font-mono text-[10px]"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="p-3 rounded-xl bg-white/90 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-rose-950">
          Thời gian cách ly tổng thể bình phun ({tankMixItems.length} thành phần &bull; MAX PHI):
        </span>
        <span className="font-mono font-black text-rose-700 bg-rose-100 px-2.5 py-1 rounded-lg">
          {maxPhiDays} ngày &bull; Thu hoạch an toàn: {safeHarvestDate}
        </span>
      </div>
    </div>
  );
};
