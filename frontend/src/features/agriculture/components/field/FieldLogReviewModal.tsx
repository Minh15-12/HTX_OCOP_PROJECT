import React from 'react';
import { CheckCircle2, MapPin, Camera, ShieldAlert, Calendar, ArrowLeft, Loader2 } from 'lucide-react';
import type { FarmingLogPayload, TankMixCheckResult } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';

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
  if (!isOpen || !payload) return null;

  const meta = ACTIVITY_TYPES_META[payload.activity_type] || { label: payload.activity_type };
  const photoCount = payload.attachment_reference?.length || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 bg-emerald-800 text-white">
          <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-300" />
            <span>Kiểm tra lại trước khi gửi sổ Nhật ký</span>
          </h3>
          <p className="text-[11px] text-emerald-100 mt-0.5">
            Xác nhận đúng số lượng, hoạt chất và ảnh hiện trường để tránh bị ICS trả về sửa lại.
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
                {payload.activity_date}
              </span>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Công việc</span>
              <span className="font-black text-emerald-900">{meta.label}</span>
            </div>
          </div>

          {payload.items && payload.items.length > 0 && (
            <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
              <div className="font-black text-rose-950 uppercase text-[11px]">
                Thành phần bình phun ({payload.items.length} loại)
              </div>
              <ul className="space-y-1.5">
                {payload.items.map((it, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-rose-100">
                    <span className="font-bold text-slate-900 break-words">
                      {it.material_name}
                      {it.active_ingredient ? ` (${it.active_ingredient})` : ''}
                    </span>
                    <span className="font-mono font-black text-rose-800 shrink-0">
                      {it.quantity_applied} {it.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {payload.material_name && !payload.items?.length && (
            <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800">{payload.material_name}</span>
              <span className="font-mono font-black text-emerald-800">
                {payload.quantity_applied ?? 0} {payload.unit || 'kg'}
              </span>
            </div>
          )}

          {maxPhiDays > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-amber-950">
              <span className="font-bold inline-flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                Cách ly PHI tối đa
              </span>
              <span className="font-mono font-black">
                {maxPhiDays} ngày (Đạt chuẩn: {safeHarvestDate})
              </span>
            </div>
          )}

          {compatResult && compatResult.overall_severity !== 'SAFE' && (
            <div
              className={`p-3 rounded-2xl border text-[11px] font-bold ${
                compatResult.overall_severity === 'CAUTION'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              Mức tương thích bình phun: {compatResult.overall_severity} ({compatResult.warnings.length} lưu ý)
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold text-slate-700">Định vị GPS</div>
                <div className="text-slate-500">
                  {payload.gps_latitude
                    ? distanceToEdge !== null && distanceToEdge !== undefined
                      ? `Cách mép ~${distanceToEdge}m`
                      : 'Đã ghi nhận'
                    : 'Chưa gắn GPS'}
                </div>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold text-slate-700">Ảnh hiện trường</div>
                <div className="text-slate-500">{photoCount > 0 ? `${photoCount} ảnh đã nén` : 'Không có ảnh'}</div>
              </div>
            </div>
          </div>

          {payload.description && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 break-words">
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
    </div>
  );
};
