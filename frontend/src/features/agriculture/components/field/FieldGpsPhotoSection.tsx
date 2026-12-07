import React from 'react';
import { Camera, MapPin, Mic, MicOff, Loader2 } from 'lucide-react';

const QUICK_NOTES = [
  'Thời tiết khô ráo, nắng ấm, độ ẩm nhà kính 70%',
  'Đã kiểm tra đầu béc nhỏ giọt, dòng chảy thông suốt',
  'Cây đang trong giai đoạn đậu quả rộ',
  'Phát hiện bọ trĩ mật độ thấp (< 3 con/ngọn)',
  'Tưới đệm nước sạch sau khi châm phân 1 giờ',
];

interface FieldGpsPhotoSectionProps {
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
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">
            Ngày tác nghiệp tại ruộng <span className="text-rose-500">*</span>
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
            <label className="text-xs font-black uppercase tracking-wider text-slate-500">
              Ghi chú công việc &bull; Giọng nói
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
              <span>{isVoiceRecording ? 'Đang ghi âm...' : 'Đọc giọng nói'}</span>
            </button>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => onChangeDescription(e.target.value)}
            placeholder="Ví dụ: Tưới phân đợt 2, điều chỉnh van nhỏ giọt luống 1..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_NOTES.map((n, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChangeDescription(n)}
            className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-100 hover:text-emerald-800 text-slate-600 transition cursor-pointer"
          >
            {n}
          </button>
        ))}
      </div>

      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-700" />
            <span className="text-xs font-bold text-slate-800">
              Xác thực Tọa độ GPS &amp; Ranh giới Thửa đất
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {plotGpsLat && plotGpsLng && (
              <button
                type="button"
                onClick={onUsePlotGps}
                title="Sử dụng tọa độ GIS của thửa đất từ CSDL (Dành cho kiểm thử trên Laptop hoặc ghi sổ tại văn phòng)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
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
              <span>{gpsLatitude ? 'Lấy lại GPS thiết bị' : 'Lấy tọa độ tại ruộng'}</span>
            </button>
          </div>
        </div>

        {gpsLatitude && gpsLongitude ? (
          <div className="p-2.5 rounded-xl bg-emerald-100/60 border border-emerald-300 text-xs font-mono text-emerald-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              Tọa độ: {gpsLatitude.toFixed(6)}, {gpsLongitude.toFixed(6)} (&plusmn;{gpsAccuracy}m)
            </span>
            {distanceToEdge !== null && (
              <span
                className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                  distanceToEdge <= 50 ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-900'
                }`}
              >
                {distanceToEdge <= 50 ? `✓ Trong ranh giới (Lệch ${distanceToEdge}m)` : `⚠️ Lệch mép ${distanceToEdge}m (>50m)`}
              </span>
            )}
          </div>
        ) : gpsError ? (
          <div className="text-xs text-rose-600 font-semibold">{gpsError}</div>
        ) : (
          <p className="text-[11px] text-slate-500">
            Bấm &quot;Lấy tọa độ tại ruộng&quot; để hệ thống tự động kiểm tra ranh giới thửa đất (dung sai 50m).
          </p>
        )}

        <div className="pt-2 border-t border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700">Ảnh minh chứng hiện trường ({photos.length})</span>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer shadow-2xs">
              <Camera className="w-3.5 h-3.5 text-slate-600" />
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
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/70 text-white flex items-center justify-center text-[10px]"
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
