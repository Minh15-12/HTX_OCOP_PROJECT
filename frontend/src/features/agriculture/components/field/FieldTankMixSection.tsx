import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Trash2,
  Lock,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  Loader2,
} from 'lucide-react';
import type {
  AgrochemicalIngredient,
  FarmingLogItem,
  TankMixCheckResult,
} from '@/types/agriculture';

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
}) => {
  const [openCalcIdx, setOpenCalcIdx] = useState<Record<number, boolean>>({});

  // Filter warehouse materials specifically for spraying (BVTV/PESTICIDE) unless none match
  const sprayMaterials = useMemo(() => {
    const filtered = warehouseMaterials.filter((m: any) => {
      const cat = String(m.rawCategory || m.category || '').toUpperCase();
      return cat.includes('PESTICIDE') || cat.includes('BVTV') || cat.includes('THUỐC') || cat.includes('SINH HỌC');
    });
    return filtered.length > 0 ? filtered : warehouseMaterials;
  }, [warehouseMaterials]);

  // Dynamic suggestion pills from versioned database catalog
  const quickSuggestions = useMemo(() => {
    return catalogIngredients
      .filter((ing) => ing.regulatory_status === 'ALLOWED' && ['CHEMICAL', 'BIO', 'MINERAL'].includes(ing.category))
      .slice(0, 6);
  }, [catalogIngredients]);

  const effectiveMaxPhi = Math.max(maxPhiDays, compatibilityResult?.max_phi_days || 0);

  return (
    <div className="p-4.5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/60 pb-2.5">
        <div className="flex items-center gap-2 text-rose-950">
          <ShieldAlert className="w-4 h-4 text-rose-700" />
          <h4 className="text-xs font-black uppercase tracking-wider">
            Thành phần Phối trộn Bình phun (Tank-Mix) &bull; Tự kiểm tra thuốc cấm &amp; xung đột
          </h4>
        </div>
        <button
          type="button"
          onClick={onAddItem}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold transition shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm thuốc phối trộn</span>
        </button>
      </div>

      {onChangeWaterVolumeLiters && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-white/80 border border-rose-200/80 text-xs">
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
              Tổng thể tích nước pha bình (Lít)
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
              <strong>Nguyên tắc An toàn:</strong> Hệ thống tự động lấy{' '}
              <strong className="underline">MAX(PHI)</strong> theo danh mục HTX &amp; kiểm tra tương kỵ bình pha W-A-L-E-S.
            </span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {tankMixItems.map((item, idx) => {
          const selectedMat = warehouseMaterials.find((m: any) => m.id === item.material_id);
          const lockSafetyFields = isMemberRole && Boolean(item.material_id) && !item.is_external_purchase;
          const unitOptions = getCompatibleUnits(selectedMat, item.unit);
          const showCalc = Boolean(openCalcIdx[idx]);

          return (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-white border border-rose-200/90 shadow-2xs space-y-2.5 relative"
            >
              <div className="flex items-center justify-between text-xs font-black text-rose-900">
                <div className="flex items-center gap-2">
                  <span>Thành phần #{idx + 1}</span>
                  {item.is_external_purchase && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                      Mua ngoài (Cần ảnh nhãn chai)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOpenCalcIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10.5px] font-bold border border-indigo-200 cursor-pointer"
                  >
                    <Calculator className="w-3 h-3" />
                    <span>Tính theo bình</span>
                  </button>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Chọn thuốc từ Kho HTX (hoặc nhập tay nếu tự mua) *
                  </label>
                  {materialsError && (
                    <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
                      <span>Không thể tải danh mục thuốc từ Kho HTX.</span>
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
                    className="w-full rounded-lg border border-rose-200 bg-rose-50/40 px-2.5 py-1.5 text-xs font-bold text-slate-800 mb-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {materialsLoading
                        ? '-- Đang tải danh mục thuốc Kho HTX... --'
                        : materialsError
                        ? '-- Không tải được danh mục thuốc Kho HTX (nhập tay bên dưới) --'
                        : sprayMaterials.length === 0
                        ? '-- Kho HTX chưa có thuốc BVTV (nhập tay bên dưới nếu tự mua) --'
                        : '-- Chọn thuốc BVTV từ Kho HTX --'}
                    </option>
                    {sprayMaterials.map((m: any) => {
                      const restricted = m.regulatoryStatus === 'REGULATORY_RESTRICTED';
                      return (
                        <option key={m.id} value={m.id} disabled={restricted}>
                          {restricted ? '⛔ [ĐÌNH CHỈ] ' : ''}
                          {m.name} {m.phiDays ? `(PHI: ${m.phiDays}d)` : ''} — Tồn: {m.stockQty ?? 0} {m.unit}
                        </option>
                      );
                    })}
                  </select>

                  <input
                    type="text"
                    value={item.material_name}
                    onChange={(e) => {
                      onUpdateItem(idx, 'material_name', e.target.value);
                      if (item.material_id) onUpdateItem(idx, 'material_id', '');
                    }}
                    placeholder="Tên thuốc thương mại..."
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5">
                    <div className="relative">
                      <input
                        type="text"
                        value={item.active_ingredient || ''}
                        readOnly={lockSafetyFields}
                        onChange={(e) => onUpdateItem(idx, 'active_ingredient', e.target.value)}
                        placeholder="Hoạt chất (VD: Spinetoram)"
                        className={`w-full rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          lockSafetyFields
                            ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed pr-6'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      />
                      {lockSafetyFields && <Lock className="w-3 h-3 text-slate-400 absolute right-2 top-1.5" />}
                    </div>
                    <input
                      type="text"
                      value={item.resistance_group || ''}
                      readOnly={lockSafetyFields}
                      onChange={(e) => onUpdateItem(idx, 'resistance_group', e.target.value)}
                      placeholder="Nhóm IRAC/FRAC (VD: IRAC 5)"
                      className={`w-full rounded-lg border px-2.5 py-1 text-[11px] font-mono ${
                        lockSafetyFields ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-200 text-indigo-800'
                      }`}
                    />
                  </div>

                  <label className="flex items-center gap-1.5 mt-1.5 text-[10.5px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(item.is_external_purchase)}
                      onChange={(e) => {
                        onUpdateItem(idx, 'is_external_purchase', e.target.checked);
                        if (e.target.checked) onUpdateItem(idx, 'material_id', '');
                      }}
                      className="w-3.5 h-3.5 accent-amber-600 rounded"
                    />
                    <span>Thuốc tự mua ngoài HTX (chuyển kỹ sư ICS kiểm định &amp; chuẩn hóa)</span>
                  </label>

                  {quickSuggestions.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap mt-1.5">
                      <span className="text-[9.5px] font-bold text-rose-800">Danh mục chuẩn:</span>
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
                          className="text-[9.5px] px-1.5 py-0.5 rounded border bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300 font-medium transition cursor-pointer"
                        >
                          {dict.canonical_name} ({dict.default_phi_days}d)
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1 flex items-center gap-1">
                    <span>Cách ly PHI (Ngày)</span>
                    {lockSafetyFields && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="number"
                    min="0"
                    readOnly={lockSafetyFields}
                    value={item.phi_days ?? 0}
                    onChange={(e) => onUpdateItem(idx, 'phi_days', parseInt(e.target.value, 10) || 0)}
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono font-bold ${
                      lockSafetyFields
                        ? 'border-slate-200 bg-slate-100 text-rose-700 cursor-not-allowed'
                        : 'border-slate-200 text-rose-700 bg-white'
                    }`}
                  />
                  {lockSafetyFields && (
                    <span className="text-[9.5px] text-slate-400 mt-0.5 block">Khóa an toàn theo danh mục HTX</span>
                  )}
                </div>
              </div>

              {showCalc && (
                <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="text-[10px] text-indigo-800 font-bold block">Liều / 1 bình ({item.unit})</span>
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
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-indigo-800 font-bold block">Số bình phun</span>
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
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-indigo-800 font-bold block">Dung tích bình (L)</span>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={item.tank_capacity_liters ?? 20}
                      onChange={(e) => onUpdateItem(idx, 'tank_capacity_liters', parseFloat(e.target.value) || 20)}
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 font-mono font-bold"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="text-[10px] text-slate-400 block">Tổng lượng dùng *</span>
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
                  <select
                    value={item.unit}
                    onChange={(e) => onUpdateItem(idx, 'unit', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2 py-1 font-bold bg-white"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Số lô (Lot)</span>
                  <input
                    type="text"
                    value={item.material_lot_number || ''}
                    onChange={(e) => onUpdateItem(idx, 'material_lot_number', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2 py-1 font-mono text-[10px]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live 3-Tier Compatibility & W-A-L-E-S Panel */}
      {(isCheckingCompatibility || compatibilityResult) && (
        <div
          className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
            compatibilityResult?.overall_severity === 'PROHIBITED' ||
            compatibilityResult?.overall_severity === 'CRITICAL_CONFLICT'
              ? 'bg-rose-100/80 border-rose-400 text-rose-950'
              : compatibilityResult?.overall_severity === 'CAUTION'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-emerald-50 border-emerald-300 text-emerald-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-black">
            <div className="flex items-center gap-1.5">
              {isCheckingCompatibility ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : compatibilityResult?.overall_severity === 'SAFE' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ) : compatibilityResult?.overall_severity === 'CAUTION' ? (
                <AlertTriangle className="w-4 h-4 text-amber-700" />
              ) : (
                <FlaskConical className="w-4 h-4 text-rose-700" />
              )}
              <span>
                {isCheckingCompatibility
                  ? 'Đang kiểm tra tương thích bình pha & lịch sử thửa...'
                  : compatibilityResult?.overall_severity === 'PROHIBITED'
                  ? 'CẤM SỬ DỤNG / HOẠT CHẤT BỊ ĐÌNH CHỈ'
                  : compatibilityResult?.overall_severity === 'CRITICAL_CONFLICT'
                  ? 'XUNG ĐỘT NGHIÊM TRỌNG (MỨC ĐỎ) — Không được trộn chung bình!'
                  : compatibilityResult?.overall_severity === 'CAUTION'
                  ? 'LƯU Ý PHỐI TRỘN (MỨC VÀNG) — Cần thử Jar Test & đúng thứ tự pha'
                  : 'Hỗn hợp An toàn & Tương thích'}
              </span>
            </div>
            {compatibilityResult?.catalog_version && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/70 border border-current/20">
                {compatibilityResult.catalog_version.version_code}
              </span>
            )}
          </div>

          {compatibilityResult?.warnings && compatibilityResult.warnings.length > 0 && (
            <ul className="space-y-1.5 text-[11px]">
              {compatibilityResult.warnings.map((w, i) => (
                <li key={i} className="p-2 rounded-xl bg-white/85 border border-current/15 break-words whitespace-normal">
                  <strong className="font-bold">[{w.pair.join(' × ')}]</strong> {w.reason}
                  {w.recommendation && <div className="text-slate-600 mt-0.5">→ {w.recommendation}</div>}
                </li>
              ))}
            </ul>
          )}

          {compatibilityResult &&
            (compatibilityResult.overall_severity === 'PROHIBITED' ||
              compatibilityResult.overall_severity === 'CRITICAL_CONFLICT' ||
              compatibilityResult.overall_severity === 'CAUTION') && (
              <div className="p-2.5 rounded-xl bg-white/95 border border-current/25 text-[11px] leading-relaxed break-words whitespace-normal">
                <strong className="font-black block mb-0.5">Hướng dẫn xử lý cho bà con:</strong>
                {compatibilityResult.overall_severity === 'PROHIBITED' && (
                  <span>
                    Bấm nút xóa <strong>(×)</strong> ở dòng thuốc bị cấm hoặc chọn lại đúng thuốc được phép trong danh mục HTX trước khi gửi nhật ký.
                  </span>
                )}
                {compatibilityResult.overall_severity === 'CRITICAL_CONFLICT' && (
                  <span>
                    Không trộn chung 2 thuốc này vào cùng một bình. Hãy <strong>tách ra phun làm 2 lần/2 ngày riêng</strong>, hoặc bấm nút xóa để chọn thuốc thay thế an toàn.
                  </span>
                )}
                {compatibilityResult.overall_severity === 'CAUTION' && (
                  <span>
                    Nên pha thử lượng nhỏ trong cốc nước (<strong>Jar Test</strong>) 1–2 phút xem có kết tủa/vón cục không, sau đó pha lần lượt theo đúng thứ tự bên dưới.
                  </span>
                )}
              </div>
            )}

          {compatibilityResult?.wales_order && compatibilityResult.wales_order.length >= 2 && (
            <div className="pt-1.5 border-t border-current/15 text-[11px] space-y-1.5">
              <div>
                <strong className="block">Thứ tự hòa thuốc chuẩn W-A-L-E-S (từ trái qua phải):</strong>
                <span className="text-[10.5px] opacity-85 block">
                  W: Cốm hòa nước &bull; A: Bột thấm nước &bull; L: Sữa/Lỏng &bull; E: Nhũ dầu &bull; S: Bám dính
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {compatibilityResult.wales_order.map((step, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white font-bold border border-slate-200 text-slate-800 break-words whitespace-normal"
                  >
                    <span className="px-1 rounded bg-slate-800 text-white font-mono text-[10px]">{step.code}</span>
                    <span>{step.material_name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="p-3 rounded-xl bg-white/90 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-rose-950">
          Thời gian cách ly bình phun ({tankMixItems.length} thành phần &bull; MAX PHI):
        </span>
        <span className="font-mono font-black text-rose-700 bg-rose-100 px-2.5 py-1 rounded-lg">
          {effectiveMaxPhi} ngày &bull; Thu hoạch an toàn: {safeHarvestDate}
        </span>
      </div>
    </div>
  );
};
