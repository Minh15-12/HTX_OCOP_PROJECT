import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Trash2,
  Lock,
  Calculator,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  AgrochemicalIngredient,
  FarmingLogItem,
  TankMixCheckResult,
} from '@/types/agriculture';
import { formatFarmerUnitLabel, formatVietnamDate } from './fieldActivityConfig';
import { FieldTankMixSafetyPanel } from './FieldTankMixSafetyPanel';

interface FieldTankMixSectionProps {
  tankMixItems: FarmingLogItem[];
  warehouseMaterials: any[];
  materialsLoading?: boolean;
  materialsError?: boolean;
  onRetryMaterials?: () => void;
  catalogIngredients?: AgrochemicalIngredient[];
  maxPhiDays: number;
  safeHarvestDate: string;
  waterVolumeLiters?: string;
  onChangeWaterVolumeLiters?: (v: string) => void;
  compatibilityResult?: TankMixCheckResult | null;
  isCheckingCompatibility?: boolean;
  isMemberRole?: boolean;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onUpdateItem: (index: number, field: keyof FarmingLogItem, value: any) => void;
  onOpenConflictAction?: (branch: 'SPLIT' | 'INCIDENT') => void;
  onRemoveProhibitedItems?: () => void;
}

function getCompatibleUnits(selectedMat: any, currentUnit?: string): string[] {
  const base = String(selectedMat?.usageUnit || selectedMat?.unit || currentUnit || '').toLowerCase();
  if (['ml', 'lít', 'lit', 'l', 'cc'].includes(base)) {
    return Array.from(new Set([currentUnit, selectedMat?.usageUnit, 'ml', 'Lít'].filter(Boolean) as string[]));
  }
  if (['g', 'kg', 'gr', 'gram', 'gói', 'goi'].includes(base)) {
    return Array.from(new Set([currentUnit, selectedMat?.usageUnit, 'g', 'Kg', 'Gói'].filter(Boolean) as string[]));
  }
  return Array.from(
    new Set([currentUnit, selectedMat?.usageUnit, selectedMat?.unit, 'ml', 'Lít', 'g', 'Kg', 'Chai', 'Gói'].filter(Boolean) as string[])
  );
}

export const FieldTankMixSection: React.FC<FieldTankMixSectionProps> = ({
  tankMixItems,
  warehouseMaterials,
  materialsLoading = false,
  materialsError = false,
  onRetryMaterials,
  catalogIngredients = [],
  maxPhiDays,
  safeHarvestDate,
  waterVolumeLiters,
  onChangeWaterVolumeLiters,
  compatibilityResult,
  isCheckingCompatibility = false,
  isMemberRole = false,
  onAddItem,
  onRemoveItem,
  onUpdateItem,
  onOpenConflictAction,
  onRemoveProhibitedItems,
}) => {
  const [openCalcIdx, setOpenCalcIdx] = useState<Record<number, boolean>>({});
  const [openManualIdx, setOpenManualIdx] = useState<Record<number, boolean>>({});

  const sprayMaterials = useMemo(() => {
    const filtered = warehouseMaterials.filter((m: any) => {
      const cat = String(m.rawCategory || m.category || '').toUpperCase();
      return cat.includes('PESTICIDE') || cat.includes('BVTV') || cat.includes('THUỐC') || cat.includes('SINH HỌC');
    });
    return filtered.length > 0 ? filtered : warehouseMaterials;
  }, [warehouseMaterials]);

  const quickSuggestions = useMemo(() => {
    return catalogIngredients
      .filter((ing) => ing.regulatory_status === 'ALLOWED' && ['CHEMICAL', 'BIO', 'MINERAL'].includes(ing.category))
      .slice(0, 6);
  }, [catalogIngredients]);

  const effectiveMaxPhi = Math.max(maxPhiDays, compatibilityResult?.max_phi_days || 0);

  return (
    <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/70 pb-2.5">
        <div className="flex items-center gap-2 text-rose-950">
          <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider">Thuốc trừ sâu / bệnh đã phun</h4>
            <p className="text-[11px] text-rose-800/90 font-medium">
              Tự kiểm tra thuốc cấm, xung đột khi pha chung nhiều loại &amp; số ngày phải đợi mới được hái
            </p>
          </div>
        </div>
      </div>

      {/* Lượng nước pha bình */}
      {onChangeWaterVolumeLiters && (
        <div className="p-3 rounded-xl bg-white/90 border border-rose-200/80 flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
          <div className="sm:w-52 shrink-0">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Lượng nước pha bình (Lít)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={waterVolumeLiters ?? ''}
              onChange={(e) => onChangeWaterVolumeLiters(e.target.value)}
              placeholder="VD: 200 lít"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 font-semibold mr-1">Chọn nhanh:</span>
            {['20', '100', '200', '400'].map((vol) => (
              <button
                key={vol}
                type="button"
                onClick={() => onChangeWaterVolumeLiters(vol)}
                className={`px-2.5 py-1 rounded-lg font-bold border transition cursor-pointer ${
                  waterVolumeLiters === vol
                    ? 'bg-rose-700 text-white border-rose-700'
                    : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                }`}
              >
                {vol} Lít
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Danh sách các loại thuốc trong bình phun */}
      <div className="space-y-3">
        {tankMixItems.map((item, idx) => {
          const selectedMat = warehouseMaterials.find((m: any) => m.id === item.material_id);
          const lockSafetyFields = isMemberRole && Boolean(item.material_id) && !item.is_external_purchase;
          const unitOptions = getCompatibleUnits(selectedMat, item.unit);
          const showCalc = Boolean(openCalcIdx[idx]);
          // Chỉ hiện các ô nhập tay kỹ thuật khi: tự mua ngoài, HOẶC bà con bấm "Nhập tay", HOẶC đã có chữ nhập tay không thuộc Kho HTX
          const isWarehouseSelected = Boolean(item.material_id) && !item.is_external_purchase;
          const showManualFields =
            Boolean(item.is_external_purchase) ||
            Boolean(openManualIdx[idx]) ||
            (!isWarehouseSelected && Boolean(item.material_name || item.active_ingredient));

          return (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-white border border-rose-200/90 shadow-2xs space-y-3 relative"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-rose-950">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900">Thuốc #{idx + 1}</span>
                  {item.is_external_purchase && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                      Mua ngoài tiệm (Cần chụp ảnh nhãn chai)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOpenCalcIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold border border-indigo-200 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Tính theo số bình</span>
                  </button>
                  {tankMixItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveItem(idx)}
                      aria-label={`Xóa thuốc thứ ${idx + 1}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Bỏ</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Chọn thuốc từ Kho HTX <span className="text-rose-500">*</span>
                  </label>
                  {materialsError && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
                      <span>Không tải được danh mục thuốc Kho HTX.</span>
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
                    value={item.material_id || ''}
                    disabled={materialsLoading || sprayMaterials.length === 0}
                    onChange={(e) => {
                      const mat = sprayMaterials.find((m: any) => m.id === e.target.value);
                      if (!mat) {
                        onUpdateItem(idx, 'material_id', '');
                        return;
                      }
                      onUpdateItem(idx, 'material_id', mat.id);
                      onUpdateItem(idx, 'material_name', mat.name);
                      onUpdateItem(idx, 'active_ingredient', mat.activeIngredient || '');
                      onUpdateItem(idx, 'resistance_group', mat.resistanceGroup || '');
                      onUpdateItem(idx, 'unit', mat.usageUnit || mat.unit || 'ml');
                      onUpdateItem(idx, 'phi_days', mat.phiDays ?? 0);
                      onUpdateItem(idx, 'is_external_purchase', false);
                    }}
                    className="w-full rounded-xl border border-rose-300 bg-rose-50/30 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {materialsLoading
                        ? '-- Đang tải danh mục thuốc Kho HTX... --'
                        : materialsError
                        ? '-- Không tải được Kho HTX (bấm nhập tay bên dưới) --'
                        : sprayMaterials.length === 0
                        ? '-- Kho HTX chưa có thuốc (bấm nhập tay bên dưới) --'
                        : '-- Chọn thuốc từ Kho HTX --'}
                    </option>
                    {sprayMaterials.map((m: any) => {
                      const restricted = m.regulatoryStatus === 'REGULATORY_RESTRICTED';
                      return (
                        <option key={m.id} value={m.id} disabled={restricted}>
                          {restricted ? '⛔ [ĐÌNH CHỈ] ' : ''}
                          {m.name} {m.phiDays ? `(Đợi ${m.phiDays} ngày)` : ''} — Kho còn: {m.stockQty ?? 0}{' '}
                          {formatFarmerUnitLabel(m.unit)}
                        </option>
                      );
                    })}
                  </select>

                  {/* Nếu đã chọn từ Kho HTX -> hiện dòng tóm tắt gọn gàng thay vì bắt nhìn 3 ô kỹ thuật */}
                  {isWarehouseSelected && (
                    <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <span className="break-words whitespace-normal">
                        <strong>Hoạt chất:</strong> {item.active_ingredient || 'Theo danh mục HTX'}
                        {item.resistance_group ? ` • Nhóm: ${item.resistance_group}` : ''}
                      </span>
                      <span className="text-[10.5px] font-bold text-emerald-700 inline-flex items-center gap-1 shrink-0">
                        <Lock className="w-3 h-3" />
                        Tự điền theo Kho HTX
                      </span>
                    </div>
                  )}

                  {/* Nút tick thuốc mua ngoài hoặc mở ô tự nhập tên thuốc */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-700 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(item.is_external_purchase)}
                        onChange={(e) => {
                          onUpdateItem(idx, 'is_external_purchase', e.target.checked);
                          if (e.target.checked) {
                            onUpdateItem(idx, 'material_id', '');
                            setOpenManualIdx((prev) => ({ ...prev, [idx]: true }));
                          }
                        }}
                        className="w-3.5 h-3.5 accent-amber-600 rounded"
                      />
                      <span>Tôi tự mua thuốc ngoài tiệm (chụp ảnh nhãn để kỹ thuật xác nhận)</span>
                    </label>

                    {!item.is_external_purchase && (
                      <button
                        type="button"
                        onClick={() => setOpenManualIdx((prev) => ({ ...prev, [idx]: !showManualFields }))}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                      >
                        <span>{showManualFields ? 'Ẩn ô nhập tay' : 'Nhập tay tên thuốc / hoạt chất'}</span>
                        {showManualFields ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  {/* Khối nhập tay (chỉ mở khi mua ngoài hoặc bấm mở) */}
                  {showManualFields && (
                    <div className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-2">
                      <input
                        type="text"
                        value={item.material_name}
                        onChange={(e) => {
                          onUpdateItem(idx, 'material_name', e.target.value);
                          if (item.material_id) onUpdateItem(idx, 'material_id', '');
                        }}
                        placeholder="Tên thuốc in trên vỏ chai / gói..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="relative">
                          <input
                            type="text"
                            value={item.active_ingredient || ''}
                            readOnly={lockSafetyFields}
                            onChange={(e) => onUpdateItem(idx, 'active_ingredient', e.target.value)}
                            placeholder="Tên hoạt chất trên nhãn (VD: Abamectin)"
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                              lockSafetyFields
                                ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed pr-6'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          />
                          {lockSafetyFields && <Lock className="w-3 h-3 text-slate-400 absolute right-2 top-2" />}
                        </div>
                        <input
                          type="text"
                          value={item.resistance_group || ''}
                          readOnly={lockSafetyFields}
                          onChange={(e) => onUpdateItem(idx, 'resistance_group', e.target.value)}
                          placeholder="Mã nhóm thuốc nếu biết (không bắt buộc)"
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-mono ${
                            lockSafetyFields
                              ? 'border-slate-200 bg-slate-100 text-slate-600'
                              : 'border-slate-300 bg-white text-indigo-800'
                          }`}
                        />
                      </div>
                    </div>
                  )}

                  {/* Gợi ý thuốc phổ biến */}
                  {quickSuggestions.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-[10.5px] font-bold text-slate-500">Chọn nhanh thuốc phổ biến:</span>
                      {quickSuggestions.map((dict) => (
                        <button
                          key={dict.id}
                          type="button"
                          onClick={() => {
                            const matchedMat = sprayMaterials.find(
                              (m: any) =>
                                m.regulatoryStatus !== 'REGULATORY_RESTRICTED' &&
                                (m.activeIngredientId === dict.id ||
                                  m.name?.toLowerCase().includes(dict.canonical_name.toLowerCase()) ||
                                  (m.activeIngredient || '').toLowerCase().includes(dict.canonical_name.toLowerCase()))
                            );
                            onUpdateItem(idx, 'material_id', matchedMat?.id || '');
                            onUpdateItem(idx, 'material_name', matchedMat?.name || dict.canonical_name);
                            onUpdateItem(idx, 'active_ingredient', dict.canonical_name);
                            onUpdateItem(idx, 'resistance_group', dict.resistance_group || matchedMat?.resistanceGroup || '');
                            onUpdateItem(idx, 'phi_days', matchedMat?.phiDays ?? dict.default_phi_days);
                            if (matchedMat?.usageUnit || matchedMat?.unit) {
                              onUpdateItem(idx, 'unit', matchedMat.usageUnit || matchedMat.unit);
                            }
                          }}
                          className="text-[10.5px] px-2 py-0.5 rounded-lg border bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold transition cursor-pointer"
                        >
                          {dict.canonical_name} (Đợi {dict.default_phi_days} ngày)
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Số ngày phải đợi mới được hái */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <span>Số ngày đợi mới được hái</span>
                    {lockSafetyFields && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="number"
                    min="0"
                    readOnly={lockSafetyFields}
                    value={item.phi_days ?? 0}
                    onChange={(e) => onUpdateItem(idx, 'phi_days', parseInt(e.target.value, 10) || 0)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-mono font-black ${
                      lockSafetyFields
                        ? 'border-slate-200 bg-slate-100 text-rose-700 cursor-not-allowed'
                        : 'border-slate-300 text-rose-700 bg-white'
                    }`}
                  />
                  <span className="text-[10.5px] text-slate-500 mt-1 block leading-snug">
                    {lockSafetyFields
                      ? 'Hệ thống tự khóa theo nhãn chuẩn Kho HTX'
                      : 'Ghi đúng số ngày cách ly in trên nhãn chai'}
                  </span>
                </div>
              </div>

              {/* Máy tính liều theo số bình */}
              {showCalc && (
                <div className="p-3 rounded-xl bg-indigo-50/75 border border-indigo-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                  <div>
                    <span className="text-[10.5px] text-indigo-900 font-bold block mb-1">
                      Lượng thuốc cho 1 bình ({formatFarmerUnitLabel(item.unit)})
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={item.dose_per_tank ?? ''}
                      onChange={(e) => {
                        const dose = parseFloat(e.target.value) || 0;
                        const tanks = Number(item.tank_count || 1);
                        onUpdateItem(idx, 'dose_per_tank', dose);
                        if (dose > 0 && tanks > 0) {
                          onUpdateItem(idx, 'quantity_applied', Number((dose * tanks).toFixed(2)));
                        }
                      }}
                      placeholder="VD: 25"
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[10.5px] text-indigo-900 font-bold block mb-1">Tổng số bình đã phun</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={item.tank_count ?? ''}
                      onChange={(e) => {
                        const tanks = parseFloat(e.target.value) || 0;
                        const dose = Number(item.dose_per_tank || 0);
                        onUpdateItem(idx, 'tank_count', tanks);
                        if (dose > 0 && tanks > 0) {
                          onUpdateItem(idx, 'quantity_applied', Number((dose * tanks).toFixed(2)));
                        }
                      }}
                      placeholder="VD: 4"
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[10.5px] text-indigo-900 font-bold block mb-1">Mỗi bình mấy lít nước?</span>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={item.tank_capacity_liters ?? 20}
                      onChange={(e) => onUpdateItem(idx, 'tank_capacity_liters', parseFloat(e.target.value) || 20)}
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 font-mono font-bold"
                    />
                  </div>
                </div>
              )}

              {/* Lượng dùng, Đơn vị & Số lô */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">
                    Tổng lượng thuốc đã dùng <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={item.quantity_applied}
                    onChange={(e) => onUpdateItem(idx, 'quantity_applied', parseFloat(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Đơn vị</label>
                  <select
                    value={item.unit}
                    onChange={(e) => onUpdateItem(idx, 'unit', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-bold bg-white text-slate-800"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>
                        {formatFarmerUnitLabel(u)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Số lô trên vỏ chai (nếu có)</label>
                  <input
                    type="text"
                    value={item.material_lot_number || ''}
                    onChange={(e) => onUpdateItem(idx, 'material_lot_number', e.target.value)}
                    placeholder="VD: LOT-2026-01"
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>
          );
        })}

        {/* Nút to, rõ để thêm thuốc pha chung ngay bên dưới */}
        {tankMixItems.length < 4 && (
          <button
            type="button"
            onClick={onAddItem}
            className="w-full py-2.5 px-4 rounded-xl border-2 border-dashed border-rose-300 bg-white/80 hover:bg-rose-100/60 text-rose-800 font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Pha thêm thuốc khác vào chung bình (tối đa 4 loại)</span>
          </button>
        )}
      </div>

      {/* Bảng Đèn Giao Thông Kiểm Tra An Toàn — LUÔN HIỂN THỊ */}
      <FieldTankMixSafetyPanel
        compatibilityResult={compatibilityResult}
        isCheckingCompatibility={isCheckingCompatibility}
        effectiveMaxPhi={effectiveMaxPhi}
        safeHarvestDate={safeHarvestDate}
        itemCount={tankMixItems.length}
        onOpenConflictAction={onOpenConflictAction}
        onRemoveProhibitedItems={onRemoveProhibitedItems}
      />

      {/* Dòng tóm tắt ngày hái an toàn rõ ràng */}
      <div className="p-3 rounded-xl bg-white/95 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-rose-950">
          Ngày được phép hái bán an toàn ({tankMixItems.length} loại thuốc):
        </span>
        <span className="font-mono font-black text-rose-700 bg-rose-100 px-2.5 py-1 rounded-lg">
          Đợi {effectiveMaxPhi} ngày &bull; Từ ngày {formatVietnamDate(safeHarvestDate)}
        </span>
      </div>
    </div>
  );
};
