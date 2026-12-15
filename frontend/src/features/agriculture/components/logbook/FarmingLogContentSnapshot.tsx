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
  ZoomIn,
  Mic,
  ExternalLink,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import {
  formatFarmerUnitLabel,
  formatVietnamDate,
} from '../field/fieldActivityConfig';
import { FieldPhotoLightbox } from '../field/FieldPhotoLightbox';

interface FarmingLogContentSnapshotProps {
  log: FarmingLog;
  compact?: boolean;
  onSelectPhotoExternal?: (url: string) => void;
}

const METHOD_VI_LABELS: Record<string, string> = {
  DRENCH: 'Bón gốc / Tưới gốc',
  DRIP_EMITTER: 'Tưới nhỏ giọt',
  FOLIAR: 'Phun qua lá / Phun mưa',
};

export const FarmingLogContentSnapshot: React.FC<FarmingLogContentSnapshotProps> = ({
  log,
  compact = false,
  onSelectPhotoExternal,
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
  const doseFlag = checkByCode.get('dosage_sanity');
  const hasMaterialIssue =
    compatFlag?.status === 'FAIL' ||
    compatFlag?.status === 'WARN' ||
    matFlag?.status === 'WARN' ||
    matFlag?.status === 'FAIL' ||
    doseFlag?.status === 'WARN' ||
    doseFlag?.status === 'FAIL' ||
    Boolean(log.compatibility_warnings && log.compatibility_warnings.length > 0);

  const photos = Array.isArray(log.attachment_reference) ? log.attachment_reference.filter(Boolean) : [];
  const items = Array.isArray(log.items) ? log.items : [];
  const hasGps = Boolean(log.gps_latitude && log.gps_longitude);
  const googleMapsUrl = hasGps
    ? `https://www.google.com/maps?q=${log.gps_latitude},${log.gps_longitude}`
    : null;

  const hasFertDetails =
    Boolean(log.fertigation_method) ||
    Boolean(log.ec_solution) ||
    Boolean(log.ec_drain) ||
    Boolean(log.ph_solution) ||
    Boolean(log.tank_composition) ||
    Boolean(log.water_volume_liters);

  return (
    <div className={compact ? 'space-y-2.5 text-xs' : 'space-y-3.5 text-xs'}>
      {/* 1. Nội dung chính nông dân ghi (Lời ghi chú + Giọng nói) */}
      <div
        id="ics-section-description"
        className={`p-3.5 rounded-2xl border space-y-1.5 ${
          isBackdatedAlert ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-50/90 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-black text-slate-800 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Nội dung nông dân đã ghi ngoài đồng</span>
          </div>
          {isBackdatedAlert && (
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-rose-100 text-rose-800 border border-rose-300">
              ⚠️ Ghi lùi ngày (vượt ngưỡng cho phép)
            </span>
          )}
        </div>

        <p className="text-[12.5px] text-slate-900 font-semibold leading-relaxed bg-white px-3 py-2 rounded-xl border border-slate-200/80 break-words whitespace-normal">
          {log.description?.trim() ? (
            log.description
          ) : (
            <span className="text-slate-400 italic font-normal">Nông dân không nhập thêm lời ghi chú</span>
          )}
        </p>

        {log.voice_raw_text && (
          <div className="text-[11px] text-slate-600 flex items-start gap-1.5 px-1">
            <Mic className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
            <span className="break-words whitespace-normal">
              <strong>Bản ghi âm gốc:</strong> &ldquo;{log.voice_raw_text}&rdquo;
            </span>
          </div>
        )}
      </div>

      {/* 2. Thuốc BVTV / Vật tư & Chi tiết chuyên biệt theo công việc (Tô màu ngay nếu có cảnh báo) */}
      {(items.length > 0 ||
        log.material_name ||
        hasFertDetails ||
        log.pest_target ||
        log.biocontrol_agent_name) && (
        <div
          id="ics-section-materials"
          className={`p-3.5 rounded-2xl border-2 space-y-2.5 ${
            compatFlag?.status === 'FAIL'
              ? 'bg-rose-50/75 border-rose-400'
              : hasMaterialIssue
              ? 'bg-amber-50/70 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-slate-900 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {items.length > 0
                  ? `Thuốc / Vật tư sử dụng (${items.length} loại)`
                  : log.pest_target
                  ? 'Kết quả thăm vườn & sâu bệnh'
                  : log.biocontrol_agent_name
                  ? 'Thông tin thả thiên địch'
                  : 'Vật tư & Thông số thực hiện'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {log.water_volume_liters ? (
                <span className="px-2 py-0.5 rounded-lg bg-sky-50 text-sky-900 border border-sky-200 text-[10.5px] font-bold">
                  💧 Nước: {log.water_volume_liters} Lít
                </span>
              ) : null}
              {log.phi_days && log.phi_days > 0 ? (
                <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-950 border border-amber-300 text-[10.5px] font-black">
                  ⏱️ Cách ly {log.phi_days} ngày (An toàn: {formatVietnamDate(log.safe_harvest_date)})
                </span>
              ) : null}
            </div>
          </div>

          {/* 2a. Bảng thuốc BVTV / phối trộn */}
          {items.length > 0 && (
            <div className="space-y-1.5">
              {items.map((it, idx) => {
                const name = it.material_name || it.item_name || 'Vật tư';
                const isExternal = Boolean(it.is_external_purchase) || Boolean(it.is_unknown_material);
                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      isExternal ? 'bg-amber-50/90 border-amber-300' : 'bg-slate-50/80 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-slate-900 break-words whitespace-normal">
                          #{idx + 1}. {name}
                        </span>
                        {isExternal ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-200 text-amber-950">
                            Mua ngoài tiệm
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Kho HTX
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 break-words whitespace-normal">
                        Hoạt chất: <strong>{it.active_ingredient || 'Chưa ghi rõ'}</strong>
                        {it.resistance_group ? ` • Nhóm ${it.resistance_group}` : ''}
                        {it.material_lot_number ? ` • Lô: ${it.material_lot_number}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="font-mono font-black text-slate-900">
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

          {/* 2b. Vật tư đơn (Phân bón / Vôi / Giống) */}
          {items.length === 0 && log.material_name && (
            <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-black text-slate-900 break-words whitespace-normal">{log.material_name}</div>
                <div className="text-[11px] text-slate-600">
                  {log.is_external_purchase ? 'Tự mua ngoài tiệm' : 'Xuất từ Kho HTX'}
                  {log.material_batch_number ? ` • Lô: ${log.material_batch_number}` : ''}
                </div>
              </div>
              <div className="font-mono font-black text-emerald-900 shrink-0">
                {log.quantity_applied ?? '—'} {formatFarmerUnitLabel(log.unit)}
              </div>
            </div>
          )}

          {/* 2c. Cách bón / Tưới & Thông số nhà màng EC/pH */}
          {hasFertDetails && (
            <div className="p-2.5 rounded-xl bg-teal-50/60 border border-teal-200 space-y-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-3 text-teal-950">
                {log.fertigation_method && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Droplets className="w-3.5 h-3.5 text-teal-700" />
                    Cách thực hiện: {METHOD_VI_LABELS[log.fertigation_method] || log.fertigation_method}
                  </span>
                )}
                {log.ec_solution !== undefined && log.ec_solution !== null && (
                  <span className="font-mono font-bold">EC tưới: {log.ec_solution}</span>
                )}
                {log.ec_drain !== undefined && log.ec_drain !== null && (
                  <span className="font-mono font-bold">EC thoát: {log.ec_drain}</span>
                )}
                {log.ph_solution !== undefined && log.ph_solution !== null && (
                  <span className="font-mono font-bold">pH: {log.ph_solution}</span>
                )}
              </div>
              {log.tank_composition && (log.tank_composition.tank_a || log.tank_composition.tank_b) && (
                <div className="text-slate-700 break-words whitespace-normal">
                  {log.tank_composition.tank_a && (
                    <span className="mr-3">
                      <strong>Thùng A:</strong> {String(log.tank_composition.tank_a)}
                    </span>
                  )}
                  {log.tank_composition.tank_b && (
                    <span>
                      <strong>Thùng B:</strong> {String(log.tank_composition.tank_b)}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2d. Thăm vườn & Sâu bệnh */}
          {log.pest_target && (
            <div className="p-2.5 rounded-xl bg-purple-50/70 border border-purple-200 flex flex-wrap items-center gap-2 text-[11.5px] text-purple-950">
              <Search className="w-4 h-4 text-purple-700 shrink-0" />
              <span>
                <strong>Sâu bệnh ghi nhận:</strong> {log.pest_target}
              </span>
              {log.pest_density && (
                <span className="px-2 py-0.5 rounded-full bg-white border border-purple-200 font-bold text-[10.5px]">
                  Mức độ: {log.pest_density}
                </span>
              )}
            </div>
          )}

          {/* 2e. Thả thiên địch */}
          {log.biocontrol_agent_name && (
            <div className="p-2.5 rounded-xl bg-teal-50/70 border border-teal-200 flex flex-wrap items-center gap-2 text-[11.5px] text-teal-950">
              <Bug className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                <strong>Thiên địch đã thả:</strong> {log.biocontrol_agent_name}
              </span>
              {log.biocontrol_release_rate && (
                <span className="px-2 py-0.5 rounded-full bg-white border border-teal-200 font-bold text-[10.5px]">
                  Mật độ: {log.biocontrol_release_rate}
                </span>
              )}
            </div>
          )}

          {/* 2f. Cảnh báo xung đột pha chung & giải trình sự cố của nông dân */}
          {log.compatibility_warnings && log.compatibility_warnings.length > 0 && (
            <div className="p-2.5 rounded-xl bg-rose-100/80 border border-rose-300 text-rose-950 space-y-1 text-[11px]">
              <div className="font-black flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Cảnh báo tương thích thuốc ({log.compatibility_warnings.length}):</span>
              </div>
              {log.compatibility_warnings.map((w, i) => (
                <div key={i} className="break-words whitespace-normal">
                  &bull; <strong>{w.pair?.join(' + ')}:</strong> {w.reason}
                </div>
              ))}
              {log.conflict_acknowledgement_note && (
                <div className="mt-1.5 p-2 rounded-lg bg-white border border-rose-200 text-slate-800 break-words whitespace-normal">
                  <strong className="text-rose-800">Giải trình sự cố của nông dân: </strong>
                  {log.conflict_acknowledgement_note}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Ảnh hiện trường & Định vị GPS (Gắn trực tiếp cảnh báo Trùng SHA / Lệch GPS ngay tại chỗ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Ảnh hiện trường */}
        <div
          id="ics-section-photos"
          className={`p-3 rounded-2xl border-2 space-y-2 ${
            hasDuplicatePhoto ? 'bg-rose-50/80 border-rose-400' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-bold text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>Ảnh hiện trường ({photos.length})</span>
            </span>
            {photos.length > 0 && (
              <span className="text-[10.5px] font-medium text-slate-500">Chạm ảnh để phóng to</span>
            )}
          </div>

          {hasDuplicatePhoto && (
            <div className="p-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[11px] break-words whitespace-normal">
              ⛔ CẢNH BÁO TRÙNG MÃ BĂM SHA-256! Ảnh này giống hệt ảnh của nhật ký khác trong HTX.
            </div>
          )}

          {photos.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {photos.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    if (onSelectPhotoExternal) {
                      setLightboxIdx(i);
                    } else {
                      setLightboxIdx(i);
                    }
                  }}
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
            <span className="text-slate-400 italic text-[11px]">Không đính kèm hình ảnh</span>
          )}
        </div>

        {/* Vị trí GPS & Ranh giới */}
        <div
          id="ics-section-gps"
          className={`p-3 rounded-2xl border-2 space-y-2 ${
            isGpsAlert ? 'bg-rose-50/80 border-rose-400' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="font-bold text-slate-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>Vị trí GPS &amp; Cách ly</span>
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
                {log.gps_distance_to_edge_meters ?? 0} m
              </strong>
              {isGpsAlert && gpsFlag?.detail ? (
                <span className="text-rose-700 block mt-0.5 break-words whitespace-normal">{gpsFlag.detail}</span>
              ) : null}
            </div>
            <div>
              Cách ly PHI: <strong>{log.phi_days || 0} ngày</strong> (An toàn:{' '}
              <strong>{formatVietnamDate(log.safe_harvest_date)}</strong>)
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

      <FieldPhotoLightbox
        photos={photos}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        title={`Ảnh minh chứng — Thửa ${log.plot_code || ''}`}
      />
    </div>
  );
};
