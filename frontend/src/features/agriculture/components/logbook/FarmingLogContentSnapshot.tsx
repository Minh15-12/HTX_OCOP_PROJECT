import React, { useState } from 'react';
import {
  Camera,
  MapPin,
  FileText,
  Package,
  Droplets,
  Bug,
  Search,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  ZoomIn,
  Mic,
  ExternalLink,
  Calendar,
  User,
  CheckCircle2,
  Scissors,
  Wheat,
  Sprout,
  Shovel,
  Calculator,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { resolveFarmingLogPhotoUrls } from '@/services/farmingLogApi';
import {
  formatFarmerUnitLabel,
  formatMethodVietnamese,
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
  isCleanPestDensity,
} from '../field/fieldActivityConfig';
import { FieldPhotoLightbox } from '../field/FieldPhotoLightbox';

interface FarmingLogContentSnapshotProps {
  log: FarmingLog;
  compact?: boolean;
  showHeader?: boolean;
  hidePhotos?: boolean;
  idPrefix?: string;
  onSelectPhotoExternal?: (url: string) => void;
}

export const FarmingLogContentSnapshot: React.FC<FarmingLogContentSnapshotProps> = ({
  log,
  compact = false,
  showHeader = false,
  hidePhotos = false,
  idPrefix = 'ics-section',
}) => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const checks = log.precheck_results?.checks || [];
  const checkByCode = new Map(checks.map((c) => [c.code, c]));

  const hasDuplicatePhoto =
    Boolean(log.attachments?.some((a) => a.is_duplicate_hash)) ||
    checkByCode.get('photo_evidence')?.status === 'FAIL';
  const gpsFlag = checkByCode.get('gps_boundary');
  const isGpsAlert = gpsFlag?.status === 'FAIL' || log.is_gps_verified === false;
  const isBackdatedAlert = Boolean(log.is_backdated) || checkByCode.get('timestamp_grace')?.status === 'FAIL';
  const compatFlag = checkByCode.get('banned_and_compatibility');
  const matFlag = checkByCode.get('material_identity');
  const doseFlag = checkByCode.get('stock_quota_reconciliation') || checkByCode.get('dosage_sanity');
  const phiFlag = checkByCode.get('phi_and_harvest_conflict');

  const hasMaterialIssue =
    compatFlag?.status === 'FAIL' ||
    compatFlag?.status === 'WARN' ||
    matFlag?.status === 'WARN' ||
    matFlag?.status === 'FAIL' ||
    doseFlag?.status === 'WARN' ||
    doseFlag?.status === 'FAIL' ||
    phiFlag?.status === 'FAIL' ||
    Boolean(log.compatibility_warnings && log.compatibility_warnings.length > 0);

  const isMaterialCritical =
    compatFlag?.status === 'FAIL' ||
    doseFlag?.status === 'FAIL' ||
    phiFlag?.status === 'FAIL' ||
    log.compatibility_status === 'CRITICAL_CONFLICT' ||
    log.compatibility_status === 'PROHIBITED';

  const actType = (log.activity_type || 'CARE').toUpperCase();
  const actMeta = ACTIVITY_TYPES_META[log.activity_type];
  const friendlyActLabel = getActivityFriendlyLabel(log.activity_type, actMeta?.label);
  const actIcon = getActivityIcon(log.activity_type);

  const photos = resolveFarmingLogPhotoUrls(log);
  const items = Array.isArray(log.items) ? log.items : [];
  const hasGps = Boolean(log.gps_latitude && log.gps_longitude);
  const googleMapsUrl = hasGps ? `https://www.google.com/maps?q=${log.gps_latitude},${log.gps_longitude}` : null;

  const isSpraying = actType === 'SPRAYING' || actType === 'PEST_CONTROL';
  const isFertilization = actType === 'FERTILIZATION' || actType === 'FERTILIZING';
  const isIrrigation = actType === 'IRRIGATION';
  const isScouting = actType === 'IPM_SCOUTING' || actType === 'MONITORING';
  const isBiocontrol = actType === 'BIOCONTROL';
  const isLandPrep = actType === 'LAND_PREPARATION' || actType === 'SOIL_TILLAGE' || actType === 'SUBSTRATE_MIXING';
  const isPlanting = actType === 'PLANTING';
  const isCare = actType === 'CARE' || actType === 'PRUNING';
  const isHarvest = actType === 'HARVEST';

  const hasTankMixOrMaterial = items.length > 0 || Boolean(log.material_name);
  const hasFertMetrics = Boolean(
    log.ec_solution ||
      log.ec_drain ||
      log.ph_solution ||
      (log.tank_composition && (log.tank_composition.tank_a || log.tank_composition.tank_b))
  );
  const cleanPest = isCleanPestDensity(log.pest_density, log.pest_target);

  return (
    <div className={compact ? 'space-y-2.5 text-xs' : 'space-y-3.5 text-xs'}>
      {/* PHẦN 1: THỬA ĐẤT, NGÀY LÀM & CÔNG VIỆC (Đồng bộ 1:1 Bước 1 ngoài đồng) */}
      {showHeader && (
        <div
          className={`p-3.5 rounded-2xl border-2 ${
            isBackdatedAlert ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">1. Thửa đất</span>
              <span className="font-mono font-black text-slate-900 text-xs">{log.plot_code || '—'}</span>
              {log.plot_name && log.plot_name !== log.plot_code && (
                <span className="block text-[10.5px] text-slate-500 break-words">{log.plot_name}</span>
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Ngày làm</span>
              <span className="font-mono font-black text-slate-900 inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                {formatVietnamDate(log.activity_date)}
              </span>
              {isBackdatedAlert && (
                <span className="block text-[10px] font-black text-amber-800 mt-0.5">⚠ Ghi lùi &gt;48h</span>
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Công việc</span>
              <span className="font-black text-emerald-900 inline-flex items-center gap-1 break-words">
                <span>{actIcon}</span>
                <span>{friendlyActLabel}</span>
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Người ghi</span>
              <span className="font-bold text-slate-800 inline-flex items-center gap-1 break-words">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {log.performer_name || 'Xã viên'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PHẦN 2: CHI TIẾT CÔNG VIỆC ĐÚNG THEO 1 TRONG 9 HOẠT ĐỘNG NGOÀI ĐỒNG */}
      <div
        id={`${idPrefix}-materials`}
        className={`p-3.5 rounded-2xl border-2 space-y-2.5 ${
          isMaterialCritical
            ? 'bg-rose-50/75 border-rose-400'
            : hasMaterialIssue
            ? 'bg-amber-50/75 border-amber-400'
            : isSpraying
            ? 'bg-rose-50/35 border-rose-200'
            : isFertilization
            ? 'bg-emerald-50/45 border-emerald-200'
            : isIrrigation
            ? 'bg-sky-50/55 border-sky-200'
            : isScouting
            ? 'bg-purple-50/55 border-purple-200'
            : isBiocontrol
            ? 'bg-teal-50/55 border-teal-200'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70">
          <div className="font-black text-slate-900 flex items-center gap-1.5">
            {isSpraying && <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />}
            {isFertilization && <Sprout className="w-4 h-4 text-emerald-700 shrink-0" />}
            {isIrrigation && <Droplets className="w-4 h-4 text-sky-700 shrink-0" />}
            {isScouting && <Search className="w-4 h-4 text-purple-700 shrink-0" />}
            {isBiocontrol && <Bug className="w-4 h-4 text-teal-700 shrink-0" />}
            {isLandPrep && <Shovel className="w-4 h-4 text-amber-700 shrink-0" />}
            {isPlanting && <Sprout className="w-4 h-4 text-emerald-700 shrink-0" />}
            {isCare && <Scissors className="w-4 h-4 text-sky-700 shrink-0" />}
            {isHarvest && <Wheat className="w-4 h-4 text-amber-700 shrink-0" />}
            {!isSpraying &&
              !isFertilization &&
              !isIrrigation &&
              !isScouting &&
              !isBiocontrol &&
              !isLandPrep &&
              !isPlanting &&
              !isCare &&
              !isHarvest && <Package className="w-4 h-4 text-emerald-700 shrink-0" />}
            <span>
              2. Chi tiết {friendlyActLabel.toLowerCase()}
              {isSpraying && items.length > 0 ? ` (${items.length} loại thuốc)` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {log.water_volume_liters !== undefined && log.water_volume_liters !== null && log.water_volume_liters > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-300 font-bold text-[10.5px]">
                💧 {isSpraying ? 'Nước pha bình' : 'Lượng nước'}: {log.water_volume_liters.toLocaleString('vi-VN')} Lít
              </span>
            )}
            {log.phi_days && log.phi_days > 0 ? (
              <span
                className={`px-2 py-0.5 rounded-full font-black text-[10.5px] border ${
                  phiFlag?.status === 'FAIL'
                    ? 'bg-rose-600 text-white border-rose-700'
                    : 'bg-amber-100 text-amber-950 border-amber-300'
                }`}
              >
                ⏳ Cách ly {log.phi_days} ngày (Hái từ: {formatVietnamDate(log.safe_harvest_date)})
              </span>
            ) : isSpraying ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10.5px]">
                ✓ 0 ngày cách ly
              </span>
            ) : null}
          </div>
        </div>

        {/* 2A. PHUN THUỐC BVTV / TANK-MIX */}
        {items.length > 0 && (
          <div className="space-y-2">
            {items.map((it, idx) => {
              const isExt = Boolean(it.is_external_purchase || it.is_unknown_material);
              const hasTankCalc = Boolean(it.dose_per_tank && it.tank_count);
              return (
                <div
                  key={it.id || idx}
                  className={`p-2.5 rounded-xl border flex flex-wrap items-start justify-between gap-2 ${
                    isExt ? 'bg-amber-50/90 border-amber-300' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-1 min-w-[200px] flex-1">
                    <div className="font-black text-slate-900 flex items-center gap-1.5 flex-wrap break-words whitespace-normal">
                      <span>
                        Thuốc #{idx + 1}: {it.material_name || it.item_name || 'Thuốc / Vật tư'}
                      </span>
                      {isExt ? (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-200 text-amber-950">
                          Tự mua ngoài tiệm
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Kho HTX
                        </span>
                      )}
                      {it.is_unknown_material && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                          Chưa có trong Từ điển HTX
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 break-words whitespace-normal">
                      Hoạt chất: <strong className="text-slate-800">{it.active_ingredient || 'Chưa ghi rõ'}</strong>
                      {it.resistance_group ? ` • Nhóm ${it.resistance_group}` : ''}
                      {it.material_lot_number ? ` • Số lô: ${it.material_lot_number}` : ''}
                      {it.material_export_slip_code ? ` • Phiếu kho: ${it.material_export_slip_code}` : ''}
                    </div>
                    {hasTankCalc && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-[10.5px] font-bold text-sky-900">
                        <Calculator className="w-3 h-3 shrink-0" />
                        <span>
                          Pha theo bình: {it.dose_per_tank} {formatFarmerUnitLabel(it.unit)}/bình × {it.tank_count} bình
                          {it.tank_capacity_liters ? ` (bình ${it.tank_capacity_liters} Lít)` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <div className="font-mono font-black text-slate-900 text-xs">
                      {it.quantity_applied} {formatFarmerUnitLabel(it.unit)}
                    </div>
                    <div className="text-[10.5px] font-bold text-rose-700">
                      {it.phi_days && it.phi_days > 0 ? `Cách ly ${it.phi_days} ngày` : '0 ngày cách ly'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 2B. VẬT TƯ ĐƠN (PHÂN BÓN / VÔI / CÂY GIỐNG) */}
        {items.length === 0 && log.material_name && (
          <div
            className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
              log.is_external_purchase ? 'bg-amber-50/90 border-amber-300' : 'bg-white border-emerald-200'
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="font-black text-slate-900 flex items-center gap-1.5 flex-wrap break-words whitespace-normal">
                <span>{log.material_name}</span>
                {log.is_external_purchase ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-200 text-amber-950">
                    Tự mua ngoài tiệm
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    Kho HTX
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600">
                {log.material_lot_number || log.material_batch_number
                  ? `Số lô: ${log.material_lot_number || log.material_batch_number}`
                  : 'Vật tư canh tác theo mùa vụ'}
                {log.material_export_slip_code ? ` • Phiếu kho: ${log.material_export_slip_code}` : ''}
              </div>
            </div>
            <div className="font-mono font-black text-emerald-900 shrink-0">
              {log.quantity_applied !== null && log.quantity_applied !== undefined
                ? `${log.quantity_applied} ${formatFarmerUnitLabel(log.unit)}`
                : '—'}
            </div>
          </div>
        )}

        {/* 2C. CÁCH BÓN / CÁCH TƯỚI & THÔNG SỐ NHÀ MÀNG EC/pH */}
        {(log.fertigation_method || hasFertMetrics || isIrrigation) && (
          <div className="p-2.5 rounded-xl bg-white border border-teal-200/80 space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2.5 text-teal-950">
              {log.fertigation_method && (
                <span className="inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-lg bg-teal-50 border border-teal-200">
                  <Droplets className="w-3.5 h-3.5 text-teal-700" />
                  {isIrrigation ? 'Cách tưới:' : 'Cách bón:'}{' '}
                  {formatMethodVietnamese(log.fertigation_method, log.activity_type)}
                </span>
              )}
              {isIrrigation && !log.fertigation_method && !log.water_volume_liters && (
                <span className="text-slate-600 font-medium">Tưới nước giữ ẩm định kỳ cho thửa đất.</span>
              )}
              {log.ec_solution !== undefined && log.ec_solution !== null && (
                <span className="font-mono font-bold px-2 py-0.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200">
                  EC tưới: {log.ec_solution} mS/cm
                </span>
              )}
              {log.ec_drain !== undefined && log.ec_drain !== null && (
                <span className="font-mono font-bold px-2 py-0.5 rounded-lg bg-purple-50 text-purple-900 border border-purple-200">
                  EC thoát: {log.ec_drain} mS/cm
                </span>
              )}
              {log.ph_solution !== undefined && log.ph_solution !== null && (
                <span className="font-mono font-bold px-2 py-0.5 rounded-lg bg-teal-50 text-teal-900 border border-teal-200">
                  pH: {log.ph_solution}
                </span>
              )}
            </div>
            {log.tank_composition && (log.tank_composition.tank_a || log.tank_composition.tank_b) && (
              <div className="text-slate-700 break-words whitespace-normal bg-slate-50 p-2 rounded-lg border border-slate-200/80">
                {log.tank_composition.tank_a && (
                  <span className="mr-3 inline-block">
                    <strong className="text-teal-900">Thùng A (Canxi/Sắt):</strong>{' '}
                    {typeof log.tank_composition.tank_a === 'string'
                      ? log.tank_composition.tank_a
                      : JSON.stringify(log.tank_composition.tank_a)}
                  </span>
                )}
                {log.tank_composition.tank_b && (
                  <span className="inline-block">
                    <strong className="text-teal-900">Thùng B (NPK/Vi lượng):</strong>{' '}
                    {typeof log.tank_composition.tank_b === 'string'
                      ? log.tank_composition.tank_b
                      : JSON.stringify(log.tank_composition.tank_b)}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2D. THĂM VƯỜN & SÂU BỆNH (IPM_SCOUTING) */}
        {(log.pest_target || log.pest_density || isScouting) && (
          <div
            className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11.5px] ${
              cleanPest
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-white border-purple-200 text-purple-950'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 break-words whitespace-normal">
              {cleanPest ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Search className="w-4 h-4 text-purple-700 shrink-0" />
              )}
              <span>
                <strong>Kết quả thăm vườn:</strong>{' '}
                {log.pest_target || (cleanPest ? 'Vườn khỏe, không phát hiện sâu bệnh' : 'Kiểm tra sâu bệnh định kỳ')}
              </span>
            </div>
            {log.pest_density && (
              <span
                className={`px-2 py-0.5 rounded-full border font-bold text-[10.5px] shrink-0 ${
                  cleanPest
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                Mức độ: {log.pest_density}
              </span>
            )}
          </div>
        )}

        {/* 2E. THẢ THIÊN ĐỊCH (BIOCONTROL) */}
        {(log.biocontrol_agent_name || isBiocontrol) && (
          <div className="p-2.5 rounded-xl bg-white border border-teal-200 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-teal-950">
            <div className="flex items-center gap-2 min-w-0 break-words whitespace-normal">
              <Bug className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                <strong>Thiên địch đã thả:</strong> {log.biocontrol_agent_name || 'Chế phẩm sinh học / Thiên địch'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {log.biocontrol_release_rate && (
                <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 font-bold text-[10.5px]">
                  Mật độ: {log.biocontrol_release_rate}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[10.5px]">
                Ngưng thuốc hóa học 21 ngày
              </span>
            </div>
          </div>
        )}

        {/* 2F. CÁC CÔNG VIỆC KHÔNG DÙNG VẬT TƯ (CHĂM SÓC / LÀM ĐẤT / TRỒNG CÂY / THU HOẠCH) */}
        {!hasTankMixOrMaterial && !log.fertigation_method && !hasFertMetrics && !isIrrigation && !isScouting && !isBiocontrol && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11.5px] text-slate-700 flex items-center justify-between gap-2">
            <span>
              {isHarvest
                ? 'Ghi nhận đợt thu hoạch tại ruộng (không phát sinh vật tư hóa chất).'
                : isCare
                ? 'Công việc chăm sóc thủ công ngoài vườn (tỉa cành, quấn dây, làm cỏ, vệ sinh nhà màng).'
                : isLandPrep
                ? 'Làm đất, lên luống hoặc vệ sinh giá thể (không ghi nhận xuất vật tư kèm theo).'
                : isPlanting
                ? 'Xuống giống / trồng cây trên thửa (không ghi nhận xuất vật tư từ kho kèm theo).'
                : 'Công việc canh tác không sử dụng vật tư hóa chất.'}
            </span>
            {isHarvest && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10.5px] shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" /> Đạt an toàn PHI
              </span>
            )}
          </div>
        )}

        {/* 2G. CẢNH BÁO TƯƠNG THÍCH THUỐC & GIẢI TRÌNH SỰ CỐ CỦA NÔNG DÂN */}
        {log.compatibility_warnings && log.compatibility_warnings.length > 0 && (
          <div className="p-2.5 rounded-xl bg-rose-100/80 border border-rose-300 text-rose-950 space-y-1.5 text-[11px]">
            <div className="font-black flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Cảnh báo an toàn bình phun ({log.compatibility_warnings.length}):</span>
              </span>
              {log.requires_kcs_lab && (
                <span className="px-2 py-0.5 rounded-md bg-rose-700 text-white text-[10px] font-black">
                  BẮT BUỘC LẤY MẪU KCS
                </span>
              )}
            </div>
            {log.compatibility_warnings.map((w, i) => (
              <div key={i} className="break-words whitespace-normal">
                &bull; <strong>{w.pair?.join(' + ') || w.rule_code}:</strong> {w.reason}
              </div>
            ))}
            {log.conflict_acknowledgement_note && (
              <div className="mt-1 p-2 rounded-lg bg-white border border-rose-200 text-slate-800 break-words whitespace-normal">
                <strong className="text-rose-800">Giải trình thực địa của nông dân: </strong>
                {log.conflict_acknowledgement_note}
              </div>
            )}
          </div>
        )}
      </div>

      {/* PHẦN 3: VỊ TRÍ RUỘNG (GPS) & ẢNH CHỤP HIỆN TRƯỜNG (Đồng bộ 1:1 Bước 3 ngoài đồng) */}
      <div className={hidePhotos ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
        {/* Ảnh hiện trường (ẩn khi Cột 3 của Khung Ngang 3 Vùng đã hiển thị ảnh phóng to) */}
        {!hidePhotos && (
          <div
            id={`${idPrefix}-photos`}
            className={`p-3 rounded-2xl border-2 space-y-2 ${
              hasDuplicatePhoto ? 'bg-rose-50/80 border-rose-400' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-black text-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-emerald-600" />
                <span>3a. Ảnh hiện trường ({photos.length})</span>
              </span>
              {photos.length > 0 && (
                <span className="text-[10.5px] font-medium text-slate-500">Chạm ảnh để phóng to</span>
              )}
            </div>

            {hasDuplicatePhoto && (
              <div className="p-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[11px] break-words whitespace-normal">
                ⛔ CẢNH BÁO TRÙNG MÃ BĂM SHA-256! Ảnh này trùng với nhật ký khác trong HTX.
              </div>
            )}

            {photos.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {photos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setLightboxIdx(i)}
                    aria-label={`Phóng to ảnh hiện trường ${i + 1}`}
                    className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-slate-300 hover:border-emerald-500 transition cursor-zoom-in shrink-0"
                  >
                    <img src={src} alt={`Minh chứng ${i + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                      <ZoomIn className="w-2.5 h-2.5" />
                      <span>Phóng to</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-slate-400 italic text-[11px] block">Không đính kèm hình ảnh</span>
            )}
          </div>
        )}

        {/* Vị trí GPS & Cách ly */}
        <div
          id={`${idPrefix}-gps`}
          className={`p-3 rounded-2xl border-2 space-y-2 ${
            isGpsAlert ? 'bg-rose-50/80 border-rose-400' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="font-black text-slate-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>3b. Vị trí ruộng &amp; Cách ly</span>
            </span>
            {isGpsAlert && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300 inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Cần soi GPS
              </span>
            )}
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1 text-[11px]">
            <div>
              Tọa độ:{' '}
              <span className="font-mono font-bold">
                {hasGps ? `${log.gps_latitude?.toFixed(5)}, ${log.gps_longitude?.toFixed(5)}` : 'Chưa gắn GPS'}
              </span>
            </div>
            <div>
              Cách mép thửa:{' '}
              <strong className={isGpsAlert ? 'text-rose-700' : 'text-emerald-700'}>
                {hasGps ? `${log.gps_distance_to_edge_meters ?? 0} m` : '—'}
              </strong>
              {isGpsAlert && gpsFlag?.detail ? (
                <span className="text-rose-700 block mt-0.5 break-words whitespace-normal">{gpsFlag.detail}</span>
              ) : null}
            </div>
            <div>
              Cách ly PHI: <strong>{log.phi_days || 0} ngày</strong>{' '}
              {log.phi_days && log.phi_days > 0 ? (
                <span>
                  (Hái từ: <strong>{formatVietnamDate(log.safe_harvest_date)}</strong>)
                </span>
              ) : (
                <span className="text-emerald-700 font-semibold">(An toàn thu hoạch)</span>
              )}
            </div>
            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-bold pt-0.5"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Mở trên Google Maps</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* PHẦN 4: GHI CHÚ CÔNG VIỆC & GIỌNG NÓI (Đồng bộ 1:1 Bước 4 ngoài đồng) */}
      <div
        id={`${idPrefix}-description`}
        className={`p-3 rounded-2xl border-2 space-y-2 ${
          isBackdatedAlert ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-black text-slate-800 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>4. Ghi chú nông dân đã viết ngoài đồng</span>
          </div>
          {isBackdatedAlert && (
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              Ghi lùi ngày vượt 48h
            </span>
          )}
        </div>

        <p className="text-slate-900 font-semibold leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 break-words whitespace-normal">
          {log.description?.trim() ? (
            log.description
          ) : (
            <span className="italic text-slate-400 font-normal">Nông dân không ghi thêm mô tả tự do.</span>
          )}
        </p>

        {log.voice_raw_text && (
          <div className="p-2 rounded-xl bg-sky-50/70 border border-sky-200 text-sky-950 text-[11px] flex items-start gap-1.5">
            <Mic className="w-3.5 h-3.5 text-sky-700 shrink-0 mt-0.5" />
            <div className="break-words whitespace-normal">
              <span className="font-bold">Ghi âm giọng nói ngoài ruộng: </span>
              <span>“{log.voice_raw_text}”</span>
            </div>
          </div>
        )}
      </div>

      <FieldPhotoLightbox
        photos={photos}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        title={`Ảnh minh chứng — Thửa ${log.plot_code || ''} (${friendlyActLabel})`}
      />
    </div>
  );
};
