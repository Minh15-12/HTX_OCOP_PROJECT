import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Trash2,
  Lock,
  Calculator,
  Package,
  Store,
  Clock,
  CheckCircle2,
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
    new Set(
      [currentUnit, selectedMat?.usageUnit, selectedMat?.unit, 'ml', 'Lít', 'g', 'Kg', 'Chai', 'Gói'].filter(
        Boolean
      ) as string[]
    )
  );
}

/**
 * Tra cứu số ngày cách ly gợi ý của 1 vật tư Kho HTX:
 * Ưu tiên phiDays khai báo trên kho, nếu thiếu thì đối chiếu thêm Kho Tri thức Nông dược.
 */
function resolveWarehouseMaterialPhi(
  mat: any,
  catalogIngredients: AgrochemicalIngredient[]
): { phiDays: number; activeIngredient: string; resistanceGroup: string } {
  const matchedDict = catalogIngredients.find(
    (ing) =>
      (mat.activeIngredientId && ing.id === mat.activeIngredientId) ||
      (mat.activeIngredient &&
        ing.canonical_name.toLowerCase() === String(mat.activeIngredient).toLowerCase().trim()) ||
      (mat.name && String(mat.name).toLowerCase().includes(ing.canonical_name.toLowerCase()))
  );

  const explicitPhi = mat.phiDays !== undefined && mat.phiDays !== null ? Number(mat.phiDays) : undefined;
  const resolvedPhi =
    explicitPhi !== undefined && !Number.isNaN(explicitPhi)
      ? Math.max(explicitPhi, matchedDict?.default_phi_days ?? 0)
      : matchedDict?.default_phi_days ?? 0;

  return {
    phiDays: resolvedPhi,
    activeIngredient: mat.activeIngredient || matchedDict?.canonical_name || '',
    resistanceGroup: mat.resistanceGroup || matchedDict?.resistance_group || '',
  };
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
  const [manualModeIdx, setManualModeIdx] = useState<Record<number, boolean>>({});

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
              Chọn đúng nguồn thuốc (Kho HTX hoặc Mua ngoài) — hệ thống tự kiểm tra thuốc cấm, xung đột &amp; ngày cách ly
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
          const isExternalMode =
            Boolean(item.is_external_purchase) ||
            Boolean(manualModeIdx[idx]) ||
            (!item.material_id && Boolean(item.material_name || item.active_ingredient));
          const isWarehouseSelected = !isExternalMode && Boolean(item.material_id);
          const lockSafetyFields = isMemberRole && isWarehouseSelected;
          const unitOptions = getCompatibleUnits(selectedMat, item.unit);
          const showCalc = Boolean(openCalcIdx[idx]);
          const resolvedServerItem = compatibilityResult?.resolved_items?.[idx];
          const itemEffectivePhi = Math.max(Number(item.phi_days ?? 0), Number(resolvedServerItem?.server_phi_days ?? 0));

          const switchToWarehouse = () => {
            setManualModeIdx((prev) => ({ ...prev, [idx]: false }));
            onUpdateItem(idx, 'is_external_purchase', false);
            if (!item.material_id) {
              onUpdateItem(idx, 'material_name', '');
              onUpdateItem(idx, 'active_ingredient', '');
              onUpdateItem(idx, 'resistance_group', '');
              onUpdateItem(idx, 'phi_days', 0);
            }
          };

          const switchToExternal = () => {
            setManualModeIdx((prev) => ({ ...prev, [idx]: true }));
            onUpdateItem(idx, 'is_external_purchase', true);
            if (item.material_id) {
              onUpdateItem(idx, 'material_id', '');
            }
          };

          return (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-white border border-rose-200/90 shadow-2xs space-y-3 relative"
            >
              {/* Header dòng thuốc */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-rose-950">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900">Thuốc #{idx + 1}</span>
                  {isExternalMode ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                      Mua ngoài tiệm (Cần chụp ảnh nhãn chai)
                    </span>
                  ) : isWarehouseSelected ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200">
                      Đã khớp Kho HTX
                    </span>
                  ) : null}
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

              {/* BỘ CHUYỂN 2 NGUỒN THUỐC LOẠI TRỪ NHAU (CHỈ CHỌN 1 TRONG 2) */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-slate-600">Nguồn thuốc này lấy ở đâu?</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={switchToWarehouse}
                    className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                      !isExternalMode
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-black shadow-2xs ring-2 ring-emerald-500/15'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-600 font-bold'
                    }`}
                  >
                    <Package className={`w-4 h-4 shrink-0 ${!isExternalMode ? 'text-emerald-700' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <div className="text-xs leading-tight">Lấy từ Kho HTX (Khuyên dùng)</div>
                      <div className="text-[10.5px] font-normal text-slate-500 leading-snug">
                        Tự điền hoạt chất &amp; số ngày cách ly chuẩn
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={switchToExternal}
                    className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                      isExternalMode
                        ? 'border-amber-600 bg-amber-50 text-amber-950 font-black shadow-2xs ring-2 ring-amber-500/15'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-600 font-bold'
                    }`}
                  >
                    <Store className={`w-4 h-4 shrink-0 ${isExternalMode ? 'text-amber-700' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <div className="text-xs leading-tight">Tự mua ngoài tiệm (Nhập tay)</div>
                      <div className="text-[10.5px] font-normal text-slate-500 leading-snug">
                        Gõ theo nhãn chai &amp; chụp ảnh vỏ thuốc
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-2">
                  {/* CHẾ ĐỘ 1: CHỌN TỪ KHO HTX */}
                  {!isExternalMode ? (
                    <>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Chọn thuốc có sẵn trong Kho HTX <span className="text-rose-500">*</span>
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
                            onUpdateItem(idx, 'material_name', '');
                            onUpdateItem(idx, 'active_ingredient', '');
                            onUpdateItem(idx, 'resistance_group', '');
                            onUpdateItem(idx, 'phi_days', 0);
                            return;
                          }
                          const resolved = resolveWarehouseMaterialPhi(mat, catalogIngredients);
                          onUpdateItem(idx, 'material_id', mat.id);
                          onUpdateItem(idx, 'material_name', mat.name);
                          onUpdateItem(idx, 'active_ingredient', resolved.activeIngredient);
                          onUpdateItem(idx, 'resistance_group', resolved.resistanceGroup);
                          onUpdateItem(idx, 'unit', mat.usageUnit || mat.unit || 'ml');
                          onUpdateItem(idx, 'phi_days', resolved.phiDays);
                          onUpdateItem(idx, 'is_external_purchase', false);
                        }}
                        className="w-full rounded-xl border border-emerald-300 bg-emerald-50/30 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="">
                          {materialsLoading
                            ? '-- Đang tải danh mục thuốc Kho HTX... --'
                            : materialsError
                            ? '-- Không tải được Kho HTX (chuyển sang "Tự mua ngoài tiệm") --'
                            : sprayMaterials.length === 0
                            ? '-- Kho HTX chưa có thuốc (chuyển sang "Tự mua ngoài tiệm") --'
                            : '-- Chọn thuốc từ Kho HTX --'}
                        </option>
                        {sprayMaterials.map((m: any) => {
                          const restricted = m.regulatoryStatus === 'REGULATORY_RESTRICTED';
                          const resolved = resolveWarehouseMaterialPhi(m, catalogIngredients);
                          const phiHint =
                            resolved.phiDays > 0
                              ? `Cách ly ${resolved.phiDays} ngày`
                              : 'Không cần cách ly (0 ngày)';
                          return (
                            <option key={m.id} value={m.id} disabled={restricted}>
                              {restricted ? '⛔ [ĐÌNH CHỈ] ' : ''}
                              {m.name} — {phiHint} • Kho còn: {m.stockQty ?? 0} {formatFarmerUnitLabel(m.unit)}
                            </option>
                          );
                        })}
                      </select>

                      {/* Thẻ gợi ý hoạt chất & cách ly ngay sau khi chọn thuốc từ Kho HTX */}
                      {isWarehouseSelected ? (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                            <span className="break-words whitespace-normal">
                              <strong>Hoạt chất:</strong> {item.active_ingredient || 'Theo danh mục Kho HTX'}
                              {!isMemberRole && item.resistance_group ? ` • Nhóm: ${item.resistance_group}` : ''}
                            </span>
                            <span className="text-[10.5px] font-bold text-emerald-700 inline-flex items-center gap-1 shrink-0">
                              <Lock className="w-3 h-3" />
                              Tự điền theo Kho HTX
                            </span>
                          </div>
                          {itemEffectivePhi > 0 ? (
                            <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 font-bold flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>
                                Gợi ý cách ly từ Kho HTX: Đợi ít nhất <strong>{itemEffectivePhi} ngày</strong> sau phun mới được thu hoạch.
                              </span>
                            </div>
                          ) : (
                            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>
                                Chế phẩm sinh học / không cần cách ly (<strong>0 ngày</strong>) — không khóa ngày thu hoạch.
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Khi chọn thuốc ở trên, hệ thống sẽ tự điền hoạt chất và gợi ý số ngày cách ly theo chuẩn Kho HTX. Nếu thuốc bạn phun không có trong danh sách, hãy bấm <strong>&ldquo;Tự mua ngoài tiệm (Nhập tay)&rdquo;</strong> ở trên.
                        </p>
                      )}
                    </>
                  ) : (
                    /* CHẾ ĐỘ 2: TỰ MUA NGOÀI TIỆM (NHẬP TAY) */
                    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                      <p className="text-[11px] text-amber-950 font-medium leading-relaxed">
                        Gõ đúng tên thuốc và tên hoạt chất in trên vỏ chai/gói (để hệ thống kiểm tra thuốc cấm &amp; xung đột), rồi chụp ảnh rõ nhãn chai ở Bước 4.
                      </p>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Tên thuốc in trên vỏ chai / gói <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={item.material_name}
                          onChange={(e) => {
                            onUpdateItem(idx, 'material_name', e.target.value);
                            if (item.material_id) onUpdateItem(idx, 'material_id', '');
                          }}
                          placeholder="VD: Radiant 60SC, Amistar Top..."
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      <div className={isMemberRole ? 'space-y-1.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-2'}>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Tên hoạt chất ghi trên nhãn (nếu có)
                          </label>
                          <input
                            type="text"
                            value={item.active_ingredient || ''}
                            onChange={(e) => onUpdateItem(idx, 'active_ingredient', e.target.value)}
                            placeholder="VD: Abamectin, Spinetoram..."
                            className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                          />
                        </div>

                        {/* Chỉ hiện ô mã IRAC/FRAC cho kỹ sư / quản trị — không làm rối nông dân */}
                        {!isMemberRole && (
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Mã nhóm IRAC / FRAC (tùy chọn)
                            </label>
                            <input
                              type="text"
                              value={item.resistance_group || ''}
                              onChange={(e) => onUpdateItem(idx, 'resistance_group', e.target.value)}
                              placeholder="VD: IRAC 5, FRAC 11"
                              className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-mono text-indigo-900 outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                        )}
                      </div>

                      {/* Chip chọn nhanh hoạt chất để bà con không phải gõ tiếng Anh */}
                      {quickSuggestions.length > 0 && (
                        <div className="space-y-1 pt-0.5">
                          <span className="text-[10.5px] font-bold text-amber-900 block">
                            Chạm chọn nhanh hoạt chất phổ biến (tự điền ngày cách ly gợi ý):
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {quickSuggestions.map((dict) => (
                              <button
                                key={dict.id}
                                type="button"
                                onClick={() => {
                                  if (!item.material_name?.trim()) {
                                    onUpdateItem(idx, 'material_name', dict.canonical_name);
                                  }
                                  onUpdateItem(idx, 'active_ingredient', dict.canonical_name);
                                  onUpdateItem(idx, 'resistance_group', dict.resistance_group || '');
                                  onUpdateItem(idx, 'phi_days', dict.default_phi_days);
                                }}
                                className="text-[10.5px] px-2 py-0.5 rounded-lg border bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold transition cursor-pointer"
                              >
                                {dict.canonical_name} (Đợi {dict.default_phi_days} ngày)
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* CỘT PHẢI: SỐ NGÀY ĐỢI MỚI ĐƯỢC HÁI (PHI) */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700 flex items-center gap-1">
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
                  {!lockSafetyFields && isExternalMode && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {[0, 3, 7, 14].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onUpdateItem(idx, 'phi_days', d)}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border cursor-pointer ${
                            Number(item.phi_days ?? 0) === d
                              ? 'bg-rose-700 text-white border-rose-700'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50'
                          }`}
                        >
                          {d} ngày
                        </button>
                      ))}
                    </div>
                  )}
                  <span className="text-[10.5px] text-slate-500 block leading-snug">
                    {lockSafetyFields
                      ? 'Hệ thống tự điền & khóa theo chuẩn Kho HTX'
                      : isExternalMode
                      ? 'Ghi đúng số ngày cách ly in trên nhãn chai thuốc'
                      : 'Tự động cập nhật ngay khi bạn chọn thuốc từ Kho HTX'}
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
