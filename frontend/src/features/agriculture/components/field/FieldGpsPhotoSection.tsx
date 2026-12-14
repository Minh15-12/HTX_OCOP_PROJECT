import React from 'react';
import { Camera, MapPin, Mic, MicOff, Loader2 } from 'lucide-react';
import type { ActivityType } from '@/types/agriculture';
import {
  FIELD_ENTRY_ACTIVITY_MAP,
  FIELD_QUICK_NOTES_BY_ACTIVITY,
} from './fieldActivityConfig';

interface FieldGpsPhotoSectionProps {
  activityType: ActivityType;
  requiresGps: boolean;
  requiresPhoto: boolean;
  activityDate: string;
  onChangeActivityDate: (d: string) => void;
  description: string;
  onChangeDescription: (val: string) => void;
  isVoiceRecording: boolean;
  onToggleVoice: () => void;
  selectedPlotCode: string;
  plotGpsLat?: number;
  plotGpsLng?: number;
  gpsLatitude: number | null;
  gpsLongitude: number | null;
  gpsAccuracy: number | null;
  gpsLoading: boolean;
  gpsError: string | null;
  distanceToEdge: number | null;
  onGetGps: () => void;
  onUsePlotGps: () => void;
  photos: string[];
  onPhotoCapture: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemovePhoto: (idx: number) => void;
}

export const FieldGpsPhotoSection: React.FC<FieldGpsPhotoSectionProps> = ({
  activityType,
  requiresGps,
  requiresPhoto,
  activityDate,
  onChangeActivityDate,
  description,
  onChangeDescription,
  isVoiceRecording,
  onToggleVoice,
  selectedPlotCode,
  plotGpsLat,
  plotGpsLng,
  gpsLatitude,
  gpsLongitude,
  gpsAccuracy,
  gpsLoading,
  gpsError,
  distanceToEdge,
  onGetGps,
  onUsePlotGps,
  photos,
  onPhotoCapture,
  onRemovePhoto,
}) => {
  const quickNotes = FIELD_QUICK_NOTES_BY_ACTIVITY[activityType] || FIELD_QUICK_NOTES_BY_ACTIVITY.FERTILIZATION;
  const notePlaceholder =
    FIELD_ENTRY_ACTIVITY_MAP[activityType]?.notePlaceholder ||
    'Ví dụ: Tưới phân đợt 2, kiểm tra luống 1...';

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-1.5">
            Ngày làm việc ngoài ruộng <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            value={activityDate}
            onChange={(e) => onChangeActivityDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-black uppercase tracking-wider text-slate-600">
              Ghi chú thêm (hoặc đọc giọng nói)
            </label>
            <button
              type="button"
              onClick={onToggleVoice}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                isVoiceRecording
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'
              }`}
            >
              {isVoiceRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isVoiceRecording ? 'Đang nghe...' : 'Nói để ghi'}</span>
            </button>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => onChangeDescription(e.target.value)}
            placeholder={notePlaceholder}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Gợi ý câu ghi chú nhanh ĐỔI ĐỘNG theo công việc đang chọn */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-bold text-slate-500 block">Chạm chọn nhanh câu ghi chú:</span>
        <div className="flex flex-wrap gap-1.5">
          {quickNotes.map((n, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onChangeDescription(n)}
              className="text-[11.5px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-100 hover:text-emerald-900 text-slate-700 transition cursor-pointer text-left"
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {/* Bước 4: Vị trí ruộng & Ảnh chụp thực tế */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3.5">
        <div className="text-xs font-black uppercase tracking-wider text-slate-600">
          4. Vị trí ruộng &amp; Ảnh chụp tại vườn
        </div>

        {/* Vị trí GPS */}
        <div id="field-gps-section" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="text-xs font-bold text-slate-800">Vị trí tại ruộng (GPS)</span>
              {requiresGps ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                  Bắt buộc
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-600">
                  Khuyên dùng
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {plotGpsLat && plotGpsLng && (
                <button
                  type="button"
                  onClick={onUsePlotGps}
                  title="Lấy sẵn vị trí thửa đất từ bản đồ HTX (khi ghi sổ ở nhà hoặc máy không có GPS)"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
                >
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>Dùng GPS thửa {selectedPlotCode}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onGetGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50 active:scale-95"
              >
                {gpsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                <span>{gpsLatitude ? 'Lấy lại vị trí' : 'Lấy tọa độ tại ruộng'}</span>
              </button>
            </div>
          </div>

          {gpsLatitude && gpsLongitude ? (
            <div className="p-2.5 rounded-xl bg-emerald-100/60 border border-emerald-300 text-xs font-mono text-emerald-950 flex flex-wrap items-center justify-between gap-2">
              <span>
                Đã định vị: {gpsLatitude.toFixed(5)}, {gpsLongitude.toFixed(5)} (&plusmn;{gpsAccuracy}m)
              </span>
              {distanceToEdge !== null && (
                <span
                  className={`px-2 py-0.5 rounded-md font-sans font-bold text-[11px] ${
                    distanceToEdge <= 50 ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-900'
                  }`}
                >
                  {distanceToEdge <= 50
                    ? `✓ Đúng trong thửa (lệch ${distanceToEdge}m)`
                    : `⚠️ Cách mép thửa ${distanceToEdge}m`}
                </span>
              )}
            </div>
          ) : gpsError ? (
            <div className="text-xs text-rose-600 font-semibold">{gpsError}</div>
          ) : (
            <p className="text-[11px] text-slate-500">
              Bấm &quot;Lấy tọa độ tại ruộng&quot; (hoặc &quot;Dùng GPS thửa&quot;) để xác nhận đúng vị trí thửa đất.
            </p>
          )}
        </div>

        {/* Ảnh hiện trường */}
        <div id="field-photo-section" className="pt-3 border-t border-slate-200/80 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Camera className="w-4 h-4 text-slate-600 shrink-0" />
              <span className="text-xs font-bold text-slate-800">
                Ảnh chụp tại ruộng ({photos.length})
              </span>
              {requiresPhoto ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                  Bắt buộc (chụp nhãn thuốc / ruộng)
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-600">
                  Khuyên chụp
                </span>
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer shadow-2xs">
              <Camera className="w-3.5 h-3.5 text-emerald-700" />
              <span>Chụp ảnh tại ruộng</span>
              <input type="file" accept="image/*" capture="environment" onChange={onPhotoCapture} className="hidden" />
            </label>
          </div>

          {photos.length > 0 && (
            <div className="flex gap-2.5 overflow-x-auto py-1">
              {photos.map((p, idx) => (
                <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-300 shrink-0">
                  <img src={p} alt="Ảnh thực địa" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => onRemovePhoto(idx)}
                    aria-label={`Xóa ảnh ${idx + 1}`}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/75 text-white flex items-center justify-center text-[10px] cursor-pointer"
                  >
                    &times;
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
