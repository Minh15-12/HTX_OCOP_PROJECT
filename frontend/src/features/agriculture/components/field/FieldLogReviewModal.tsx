import React, { useState } from 'react';
import { CheckCircle2, MapPin, Camera, ShieldAlert, Calendar, ArrowLeft, Loader2, ZoomIn } from 'lucide-react';
import type { FarmingLogPayload, TankMixCheckResult } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import {
  formatFarmerUnitLabel,
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from './fieldActivityConfig';
import { FieldPhotoLightbox } from './FieldPhotoLightbox';

interface FieldLogReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmSubmit: () => void;
  payload: FarmingLogPayload | null;
  selectedPlotCode: string;
  maxPhiDays: number;
  safeHarvestDate: string;
  compatResult?: TankMixCheckResult | null;
  distanceToEdge?: number | null;
  isSubmitting: boolean;
}

const METHOD_LABEL: Record<string, string> = {
  DRENCH: 'Bón gốc / Tưới gốc',
  DRIP_EMITTER: 'Tưới nhỏ giọt',
  FOLIAR: 'Phun qua lá / Phun mưa',
};

const SEVERITY_LABEL: Record<string, string> = {
  SAFE: 'Đèn xanh — An toàn',
  CAUTION: 'Đèn vàng — Cần lưu ý khi pha',
  CRITICAL_CONFLICT: 'Đèn đỏ — Có xung đột nghiêm trọng',
  PROHIBITED: 'Đèn đỏ khóa — Có thuốc bị cấm',
};

export const FieldLogReviewModal: React.FC<FieldLogReviewModalProps> = ({
  isOpen,
  onClose,
  onConfirmSubmit,
  payload,
  selectedPlotCode,
  maxPhiDays,
  safeHarvestDate,
  compatResult,
  distanceToEdge,
  isSubmitting,
}) => {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  if (!isOpen || !payload) return null;

  const fallbackMeta = ACTIVITY_TYPES_META[payload.activity_type];
  const activityLabel = getActivityFriendlyLabel(payload.activity_type, fallbackMeta?.label);
  const photoList = Array.isArray(payload.attachment_reference) ? payload.attachment_reference : [];
  const photoCount = photoList.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 bg-emerald-800 text-white">
          <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-300" />
            <span>Kiểm tra lại trước khi gửi sổ Nhật ký</span>
          </h3>
          <p className="text-[11px] text-emerald-100 mt-0.5">
            Xem lại đúng số lượng, loại vật tư và ảnh chụp để tránh phải sửa lại sau.
          </p>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5 text-xs text-slate-800">
          <div className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Thửa đất</span>
              <span className="font-mono font-black text-slate-900">{selectedPlotCode}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Ngày thực hiện</span>
              <span className="font-mono font-bold text-slate-900 inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                {formatVietnamDate(payload.activity_date)}
              </span>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Công việc</span>
              <span className="font-black text-emerald-900 inline-flex items-center gap-1.5">
                <span>{getActivityIcon(payload.activity_type)}</span>
                <span>{activityLabel}</span>
              </span>
            </div>
          </div>

          {payload.items && payload.items.length > 0 && (
            <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
              <div className="font-black text-rose-950 uppercase text-[11px]">
                Thuốc trong bình phun ({payload.items.length} loại)
              </div>
              <ul className="space-y-1.5">
                {payload.items.map((it, i) => (
                  <li
                    key={i}
                    className="flex flex-col gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-rose-100"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 break-words whitespace-normal">
                        {it.material_name}
                        {it.active_ingredient ? ` (${it.active_ingredient})` : ''}
                      </span>
                      <span className="font-mono font-black text-rose-800 shrink-0">
                        {it.quantity_applied} {formatFarmerUnitLabel(it.unit)}
                      </span>
                    </div>
                    {(it.material_lot_number || it.material_export_slip_code) && (
                      <div className="text-[10.5px] font-mono text-slate-600 flex flex-wrap gap-2">
                        {it.material_lot_number && <span>Lô: {it.material_lot_number}</span>}
                        {it.material_export_slip_code && <span>Phiếu XK: {it.material_export_slip_code}</span>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {payload.material_name && !payload.items?.length && (
            <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800 break-words whitespace-normal">{payload.material_name}</span>
              <span className="font-mono font-black text-emerald-800 shrink-0">
                {payload.quantity_applied ?? 0} {formatFarmerUnitLabel(payload.unit || 'kg')}
              </span>
            </div>
          )}

          {/* Tóm tắt thông tin riêng theo từng loại việc */}
          {(payload.fertigation_method ||
            payload.water_volume_liters ||
            payload.pest_target ||
            payload.application_equipment ||
            payload.biocontrol_agent_name) && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11.5px]">
              {payload.fertigation_method && (
                <div>
                  <span className="text-slate-500 font-semibold">Cách thực hiện: </span>
                  <strong className="text-slate-900">
                    {METHOD_LABEL[payload.fertigation_method] || payload.fertigation_method}
                  </strong>
                </div>
              )}
              {payload.water_volume_liters && (
                <div>
                  <span className="text-slate-500 font-semibold">Lượng nước: </span>
                  <strong className="text-slate-900 font-mono">{payload.water_volume_liters} Lít</strong>
                </div>
              )}
              {payload.pest_target && (
                <div className="break-words whitespace-normal">
                  <span className="text-slate-500 font-semibold">Đối tượng sâu/bệnh: </span>
                  <strong className="text-slate-900">
                    {payload.pest_target}
                    {payload.pest_density ? ` (${payload.pest_density})` : ''}
                  </strong>
                </div>
              )}
              {payload.application_equipment && (
                <div className="break-words whitespace-normal">
                  <span className="text-slate-500 font-semibold">Thiết bị phun: </span>
                  <strong className="text-slate-900">{payload.application_equipment}</strong>
                </div>
              )}
              {payload.biocontrol_agent_name && (
                <div className="break-words whitespace-normal">
                  <span className="text-slate-500 font-semibold">Thiên địch đã thả: </span>
                  <strong className="text-slate-900">
                    {payload.biocontrol_agent_name}
                    {payload.biocontrol_release_rate ? ` — ${payload.biocontrol_release_rate}` : ''}
                  </strong>
                </div>
              )}
            </div>
          )}

          {maxPhiDays > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-amber-950">
              <span className="font-bold inline-flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                Thời gian đợi mới được hái
              </span>
              <span className="font-mono font-black">
                {maxPhiDays} ngày (Hái từ: {formatVietnamDate(safeHarvestDate)})
              </span>
            </div>
          )}

          {compatResult && compatResult.overall_severity !== 'SAFE' && (
            <div
              className={`p-3 rounded-2xl border text-[11.5px] font-bold ${
                compatResult.overall_severity === 'CAUTION'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              Kiểm tra an toàn bình phun:{' '}
              {SEVERITY_LABEL[compatResult.overall_severity] || compatResult.overall_severity} (
              {compatResult.warnings.length} lưu ý)
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold text-slate-700">Vị trí ruộng</div>
                <div className="text-slate-500">
                  {payload.gps_latitude
                    ? distanceToEdge !== null && distanceToEdge !== undefined
                      ? `Cách mép ~${distanceToEdge}m`
                      : 'Đã ghi nhận'
                    : 'Chưa gắn vị trí'}
                </div>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold text-slate-700">Ảnh chụp tại ruộng</div>
                <div className="text-slate-500">{photoCount > 0 ? `${photoCount} ảnh (chạm để phóng to)` : 'Chưa có ảnh'}</div>
              </div>
            </div>
          </div>

          {photoList.length > 0 && (
            <div className="flex gap-2 overflow-x-auto py-1">
              {photoList.map((src, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  aria-label={`Phóng to ảnh xem trước ${idx + 1}`}
                  className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-300 hover:border-emerald-500 shrink-0 cursor-zoom-in"
                >
                  <img src={src} alt={`Ảnh hiện trường ${idx + 1}`} className="w-full h-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                    <ZoomIn className="w-2.5 h-2.5" />
                    <span>Xem</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {payload.description && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 break-words whitespace-normal">
              <span className="font-bold">Ghi chú: </span>
              {payload.description}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại sửa</span>
          </button>
          <button
            type="button"
            onClick={onConfirmSubmit}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{isSubmitting ? 'Đang gửi...' : 'Xác nhận Gửi Nhật Ký'}</span>
          </button>
        </div>
      </div>

      <FieldPhotoLightbox
        photos={photoList}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        title="Xem trước ảnh trước khi gửi"
      />
    </div>
  );
};
