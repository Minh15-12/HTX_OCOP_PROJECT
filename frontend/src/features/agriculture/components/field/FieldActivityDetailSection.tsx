import React, { useMemo } from 'react';
import {
  Droplets,
  Search,
  Bug,
  Shovel,
  Sprout,
  Scissors,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import type { ActivityType, TankMixCheckResult } from '@/types/agriculture';
import type { Material } from '@/types/inventory';
import {
  BIOCONTROL_AGENT_PRESETS,
  CARE_CHIPS,
  COMMON_PEST_CHIPS,
  IRRIGATION_METHOD_OPTIONS,
  LAND_PREP_CHIPS,
  PEST_DENSITY_OPTIONS,
  PLANTING_CHIPS,
  formatFarmerUnitLabel,
  formatVietnamDate,
} from './fieldActivityConfig';

interface FieldActivityDetailSectionProps {
  activityType: ActivityType;
  warehouseMaterials: Material[];
  materialsLoading?: boolean;
  materialsError?: boolean;
  onRetryMaterials?: () => void;
  // Irrigation
  irrigationMethod: 'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR';
  onChangeIrrigationMethod: (v: 'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR') => void;
  waterVolumeLiters: string;
  onChangeWaterVolumeLiters: (v: string) => void;
  // IPM Scouting
  pestTarget: string;
  onChangePestTarget: (v: string) => void;
  pestDensity: string;
  onChangePestDensity: (v: string) => void;
  // Biocontrol
  biocontrolAgentName: string;
  onChangeBiocontrolAgentName: (v: string) => void;
  biocontrolReleaseRate: string;
  onChangeBiocontrolReleaseRate: (v: string) => void;
  compatResult?: TankMixCheckResult | null;
  isCheckingCompat?: boolean;
  // Optional warehouse material for LAND_PREPARATION / PLANTING
  prepMaterialId: string;
  onSelectPrepMaterial: (id: string) => void;
  prepQuantity: string;
  onChangePrepQuantity: (v: string) => void;
  prepUnit: string;
  onChangePrepUnit: (v: string) => void;
  prepIsExternal: boolean;
  onChangePrepIsExternal: (v: boolean) => void;
  // Harvest status
  isPlotQuarantined?: boolean;
  quarantineSafeDate?: string;
  quarantineDaysRemaining?: number;
  selectedPlotCode: string;
  onNavigateHarvests?: () => void;
  // Quick chip append into description
  description: string;
  onAppendDescriptionChip: (text: string) => void;
}

export const FieldActivityDetailSection: React.FC<FieldActivityDetailSectionProps> = ({
  activityType,
  warehouseMaterials,
  materialsLoading = false,
  materialsError = false,
  onRetryMaterials,
  irrigationMethod,
  onChangeIrrigationMethod,
  waterVolumeLiters,
  onChangeWaterVolumeLiters,
  pestTarget,
  onChangePestTarget,
  pestDensity,
  onChangePestDensity,
  biocontrolAgentName,
  onChangeBiocontrolAgentName,
  biocontrolReleaseRate,
  onChangeBiocontrolReleaseRate,
  compatResult,
  isCheckingCompat = false,
  prepMaterialId,
  onSelectPrepMaterial,
  prepQuantity,
  onChangePrepQuantity,
  prepUnit,
  onChangePrepUnit,
  prepIsExternal,
  onChangePrepIsExternal,
  isPlotQuarantined = false,
  quarantineSafeDate,
  quarantineDaysRemaining,
  selectedPlotCode,
  onNavigateHarvests,
  description,
  onAppendDescriptionChip,
}) => {
  const prepMaterials = useMemo(() => {
    const filtered = warehouseMaterials.filter((m) => {
      const cat = String(m.rawCategory || m.category || '').toUpperCase();
      if (activityType === 'PLANTING') {
        return cat.includes('SEED') || cat.includes('GIỐNG') || cat.includes('CÂY');
      }
      return (
        cat.includes('SUBSTRATE') ||
        cat.includes('GIÁ THỂ') ||
        cat.includes('VÔI') ||
        cat.includes('FERTILIZER') ||
        cat.includes('PHÂN') ||
        cat.includes('OTHER')
      );
    });
    return filtered.length > 0 ? filtered : warehouseMaterials;
  }, [warehouseMaterials, activityType]);

  const selectedPrepMat = warehouseMaterials.find((m) => m.id === prepMaterialId);
  const prepUnitOptions = Array.from(
    new Set(
      [prepUnit, selectedPrepMat?.usageUnit, selectedPrepMat?.unit, 'kg', 'bao', 'cây', 'khay', 'gói', 'Lít'].filter(
        Boolean
      ) as string[]
    )
  );

  // 1. TƯỚI NƯỚC (IRRIGATION)
  if (activityType === 'IRRIGATION') {
    return (
      <div className="p-4 rounded-2xl bg-sky-50/75 border border-sky-200 space-y-3.5">
        <div className="flex items-center gap-2 text-sky-950 border-b border-sky-200/70 pb-2">
          <Droplets className="w-4 h-4 text-sky-700" />
          <h4 className="text-xs font-black uppercase tracking-wider">Thông tin tưới nước</h4>
        </div>

        <div>
          <label className="block text-[11.5px] font-bold text-sky-950 mb-1.5">Cách tưới ngoài vườn</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {IRRIGATION_METHOD_OPTIONS.map((opt) => {
              const active = irrigationMethod === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeIrrigationMethod(opt.value)}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'border-sky-600 bg-white text-sky-950 shadow-xs ring-2 ring-sky-500/20'
                      : 'border-sky-200/80 bg-white/70 hover:bg-white text-slate-700'
                  }`}
                >
                  <div className="text-xs font-extrabold">{opt.label}</div>
                  <div className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">{opt.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[11.5px] font-bold text-sky-950 mb-1">
            Lượng nước đã tưới ước tính (Lít — không bắt buộc)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min="0"
              step="10"
              value={waterVolumeLiters}
              onChange={(e) => onChangeWaterVolumeLiters(e.target.value)}
              placeholder="VD: 500"
              className="w-40 rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500"
            />
            {['200', '500', '1000', '2000'].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => onChangeWaterVolumeLiters(val)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                  waterVolumeLiters === val
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-white text-sky-900 border-sky-200 hover:bg-sky-100'
                }`}
              >
                {Number(val).toLocaleString('vi-VN')} Lít
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2. THĂM VƯỜN & KIỂM TRA SÂU BỆNH (IPM_SCOUTING)
  if (activityType === 'IPM_SCOUTING') {
    const isHealthy = pestTarget === 'Không phát hiện sâu bệnh';
    return (
      <div className="p-4 rounded-2xl bg-purple-50/75 border border-purple-200 space-y-3.5">
        <div className="flex items-center gap-2 text-purple-950 border-b border-purple-200/70 pb-2">
          <Search className="w-4 h-4 text-purple-700" />
          <h4 className="text-xs font-black uppercase tracking-wider">Kết quả thăm vườn &amp; kiểm tra sâu bệnh</h4>
        </div>

        <div className="space-y-2">
          <label className="block text-[11.5px] font-bold text-purple-950">
            Hôm nay kiểm tra vườn thấy tình trạng thế nào?
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onChangePestTarget('Không phát hiện sâu bệnh');
                onChangePestDensity('Không có (Vườn sạch)');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                isHealthy
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
              }`}
            >
              ✅ Vườn khỏe, chưa thấy sâu bệnh
            </button>
            {COMMON_PEST_CHIPS.map((pest) => {
              const selected = pestTarget === pest;
              return (
                <button
                  key={pest}
                  type="button"
                  onClick={() => {
                    onChangePestTarget(pest);
                    if (!pestDensity || pestDensity === 'Không có (Vườn sạch)') {
                      onChangePestDensity('Ít / Mới chớm (< 5%)');
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    selected
                      ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                      : 'bg-white text-slate-700 border-purple-200 hover:bg-purple-100'
                  }`}
                >
                  {pest}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={pestTarget}
            onChange={(e) => onChangePestTarget(e.target.value)}
            placeholder="Hoặc gõ tên sâu / bệnh khác vừa phát hiện..."
            className="w-full rounded-xl border border-purple-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        {!isHealthy && (
          <div>
            <label className="block text-[11.5px] font-bold text-purple-950 mb-1.5">Mức độ xuất hiện</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PEST_DENSITY_OPTIONS.map((opt) => {
                const active = pestDensity === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangePestDensity(opt.value)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                      active
                        ? opt.tone === 'rose'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : opt.tone === 'orange'
                          ? 'bg-orange-600 text-white border-orange-600'
                          : opt.tone === 'amber'
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3. THẢ THIÊN ĐỊCH (BIOCONTROL)
  if (activityType === 'BIOCONTROL') {
    const hasWarnings = Boolean(compatResult?.warnings && compatResult.warnings.length > 0);
    return (
      <div className="p-4 rounded-2xl bg-teal-50/75 border border-teal-200 space-y-3.5">
        <div className="flex items-center gap-2 text-teal-950 border-b border-teal-200/70 pb-2">
          <Bug className="w-4 h-4 text-teal-700" />
          <h4 className="text-xs font-black uppercase tracking-wider">Thông tin thả thiên địch (sinh học)</h4>
        </div>

        {/* Kiểm tra an toàn lịch phun 21 ngày (luôn hiện rõ ràng) */}
        <div
          className={`p-3 rounded-xl border text-xs ${
            isCheckingCompat
              ? 'bg-white border-teal-200 text-teal-900'
              : hasWarnings
              ? 'bg-amber-50 border-amber-400 text-amber-950'
              : 'bg-emerald-50 border-emerald-300 text-emerald-950'
          }`}
        >
          <div className="font-black flex items-center gap-1.5">
            {isCheckingCompat ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-teal-700 shrink-0" />
                <span>Đang kiểm tra lịch phun thuốc 21 ngày gần đây trên thửa {selectedPlotCode}...</span>
              </>
            ) : hasWarnings ? (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Cảnh báo: Thửa đất vừa phun thuốc hóa học gần đây — cẩn thận chết thiên địch!</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>An toàn thả thiên địch — Không thấy lần phun hóa học gây hại nào trong 21 ngày gần đây.</span>
              </>
            )}
          </div>
          {hasWarnings && (
            <ul className="mt-2 space-y-1 text-[11.5px]">
              {compatResult!.warnings.map((w, idx) => (
                <li key={idx} className="p-2 rounded-lg bg-white/90 border border-amber-200 break-words whitespace-normal">
                  <div className="font-semibold text-amber-950">&bull; {w.reason}</div>
                  {w.recommendation && <div className="text-slate-600 mt-0.5">→ Nên làm: {w.recommendation}</div>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-[11.5px] font-bold text-teal-950">Loại thiên địch đã thả</label>
          <div className="flex flex-wrap gap-1.5">
            {BIOCONTROL_AGENT_PRESETS.map((agent) => (
              <button
                key={agent}
                type="button"
                onClick={() => onChangeBiocontrolAgentName(agent)}
                className={`px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold border transition cursor-pointer ${
                  biocontrolAgentName === agent
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-teal-200 hover:bg-teal-100'
                }`}
              >
                {agent}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={biocontrolAgentName}
            onChange={(e) => onChangeBiocontrolAgentName(e.target.value)}
            placeholder="Hoặc gõ tên loại thiên địch khác..."
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div>
          <label className="block text-[11.5px] font-bold text-teal-950 mb-1">
            Số lượng / Mật độ thả (không bắt buộc)
          </label>
          <input
            type="text"
            value={biocontrolReleaseRate}
            onChange={(e) => onChangeBiocontrolReleaseRate(e.target.value)}
            placeholder="VD: 5 gói / 1.000 m² hoặc 200 gói toàn vườn"
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>
    );
  }

  // 4. LÀM ĐẤT & GIÁ THỂ / TRỒNG CÂY XUỐNG GIỐNG
  if (activityType === 'LAND_PREPARATION' || activityType === 'PLANTING') {
    const isPlanting = activityType === 'PLANTING';
    const chips = isPlanting ? PLANTING_CHIPS : LAND_PREP_CHIPS;
    return (
      <div
        className={`p-4 rounded-2xl border space-y-3.5 ${
          isPlanting ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/70 border-amber-200'
        }`}
      >
        <div
          className={`flex items-center gap-2 border-b pb-2 ${
            isPlanting ? 'text-emerald-950 border-emerald-200/70' : 'text-amber-950 border-amber-200/70'
          }`}
        >
          {isPlanting ? <Sprout className="w-4 h-4 text-emerald-700" /> : <Shovel className="w-4 h-4 text-amber-700" />}
          <h4 className="text-xs font-black uppercase tracking-wider">
            {isPlanting ? 'Thông tin trồng cây / xuống giống' : 'Thông tin làm đất & xử lý giá thể'}
          </h4>
        </div>

        <div>
          <label className="block text-[11.5px] font-bold text-slate-700 mb-1.5">
            Chạm chọn nhanh việc vừa làm (tự thêm vào ghi chú)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip) => {
              const active = description.includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onAppendDescriptionChip(chip)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              {isPlanting
                ? 'Chọn giống cây / hạt giống từ Kho HTX (nếu có)'
                : 'Chọn vôi / giá thể / vật tư cải tạo đất từ Kho HTX (nếu có)'}
            </label>
            {materialsError && (
              <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center justify-between gap-2">
                <span>Không tải được danh mục Kho HTX.</span>
                {onRetryMaterials && (
                  <button
                    type="button"
                    onClick={onRetryMaterials}
                    className="px-2 py-0.5 rounded bg-rose-700 text-white font-bold text-[10.5px] cursor-pointer"
                  >
                    Tải lại
                  </button>
                )}
              </div>
            )}
            <select
              value={prepMaterialId}
              disabled={materialsLoading}
              onChange={(e) => onSelectPrepMaterial(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
            >
              <option value="">
                {materialsLoading
                  ? '-- Đang tải danh mục Kho HTX... --'
                  : '-- Không dùng vật tư kho (hoặc tự chuẩn bị) --'}
              </option>
              {prepMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {formatFarmerUnitLabel(m.unit)} (Còn: {m.stockQty ?? 0})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={prepIsExternal}
                onChange={(e) => onChangePrepIsExternal(e.target.checked)}
                className="w-3.5 h-3.5 accent-amber-600 rounded"
              />
              <span>Tự mua ngoài tiệm (cần chụp ảnh bao bì / hóa đơn)</span>
            </label>
          </div>

          {(prepMaterialId || prepIsExternal) && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Số lượng dùng</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={prepQuantity}
                  onChange={(e) => onChangePrepQuantity(e.target.value)}
                  placeholder="VD: 10"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Đơn vị</label>
                <select
                  value={prepUnit}
                  onChange={(e) => onChangePrepUnit(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                >
                  {prepUnitOptions.map((u) => (
                    <option key={u} value={u}>
                      {formatFarmerUnitLabel(u)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. CHĂM SÓC & TỈA CÀNH (CARE)
  if (activityType === 'CARE') {
    return (
      <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-2.5">
        <div className="flex items-center gap-2 text-sky-950 border-b border-sky-200/70 pb-2">
          <Scissors className="w-4 h-4 text-sky-700" />
          <h4 className="text-xs font-black uppercase tracking-wider">Công việc chăm sóc &amp; tỉa cành</h4>
        </div>
        <p className="text-[11.5px] text-slate-600">
          Chạm chọn các việc bạn vừa làm ngoài vườn (có thể chọn nhiều mục):
        </p>
        <div className="flex flex-wrap gap-1.5">
          {CARE_CHIPS.map((chip) => {
            const active = description.includes(chip);
            return (
              <button
                key={chip}
                type="button"
                onClick={() => onAppendDescriptionChip(chip)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                    : 'bg-white text-slate-700 border-sky-200 hover:bg-sky-100'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {chip}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 6. THU HOẠCH (HARVEST)
  if (activityType === 'HARVEST') {
    return (
      <div
        className={`p-4 rounded-2xl border space-y-2.5 ${
          isPlotQuarantined ? 'bg-rose-50 border-rose-300 text-rose-950' : 'bg-emerald-50 border-emerald-200 text-emerald-950'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-black text-xs">
            {isPlotQuarantined ? (
              <>
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Chưa được thu hoạch — Thửa {selectedPlotCode} đang trong ngày cách ly thuốc</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Thửa {selectedPlotCode} đã an toàn — Có thể thu hoạch hôm nay</span>
              </>
            )}
          </div>
          {!isPlotQuarantined && onNavigateHarvests && (
            <button
              type="button"
              onClick={onNavigateHarvests}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition cursor-pointer"
            >
              <span>Mở màn Cân lô thu hoạch</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <p className="text-[11.5px] leading-relaxed break-words whitespace-normal">
          {isPlotQuarantined
            ? `Còn ${quarantineDaysRemaining ?? 0} ngày cách ly${
                quarantineSafeDate ? ` (được phép hái từ ngày ${formatVietnamDate(quarantineSafeDate)})` : ''
              }. Hệ thống tạm khóa ghi nhận thu hoạch để bảo đảm an toàn thực phẩm.`
            : 'Bạn có thể ghi nhanh nhật ký đợt hái tại đây (chất lượng quả, số sọt) rồi đưa hàng về kho HTX cân nhập lô.'}
        </p>
      </div>
    );
  }

  return null;
};
