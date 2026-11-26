import React from 'react';
import { MapPin, Compass, CheckCircle2 } from 'lucide-react';

interface GisPickerFooterProps {
  centerPin: { lat: number; lng: number } | null;
  polygonCount: number;
  liveAreaM2: number;
  liveAreaHa: string | number;
  onClose: () => void;
  onConfirm: () => void;
}

export const GisPickerFooter: React.FC<GisPickerFooterProps> = ({
  centerPin,
  polygonCount,
  liveAreaM2,
  liveAreaHa,
  onClose,
  onConfirm,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 bg-slate-900 border-t border-slate-800 text-white shrink-0">
      <div className="flex items-center gap-3 flex-wrap text-xs">
        <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
          <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="text-slate-400">Tọa độ tâm:</span>
          {centerPin ? (
            <strong className="text-white font-mono">
              {centerPin.lat.toFixed(6)}, {centerPin.lng.toFixed(6)}
            </strong>
          ) : (
            <span className="text-slate-400 italic">Chưa chọn</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
          <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="text-slate-400">Ranh giới:</span>
          {polygonCount >= 3 ? (
            <span className="text-emerald-400 font-bold">
              {polygonCount} đỉnh &bull;{' '}
              <strong className="text-white font-mono">
                {liveAreaM2.toLocaleString('vi-VN')} m² ({liveAreaHa} ha)
              </strong>
            </span>
          ) : (
            <span className="text-slate-400 italic">
              {polygonCount === 0 ? 'Chưa vẽ' : `Đang chấm ${polygonCount} đỉnh (cần ≥ 3)`}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
        >
          Hủy bỏ
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white shadow-lg transition flex items-center gap-1.5 cursor-pointer active:scale-98"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-200" />
          <span>Áp Dụng Vào Biểu Mẫu</span>
        </button>
      </div>
    </div>
  );
};
