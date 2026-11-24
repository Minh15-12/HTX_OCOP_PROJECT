import React from 'react';
import {
  MapPin,
  Clock,
  User,
  ExternalLink,
  Edit3,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import type { FarmPlot } from '@/services/farmPlotApi';

interface FarmPlotActiveCardProps {
  activePlot: FarmPlot;
  onClose: () => void;
  isPlotInPhi: (plot: FarmPlot) => boolean;
  onRedraw: () => void;
  onOpenVn2000: () => void;
  onSelectPlot: (plot: FarmPlot) => void;
}

export const FarmPlotActiveCard: React.FC<FarmPlotActiveCardProps> = ({
  activePlot,
  onClose,
  isPlotInPhi,
  onRedraw,
  onOpenVn2000,
  onSelectPlot,
}) => {
  const isPhi = isPlotInPhi(activePlot);
  const isFallow = !isPhi && (activePlot.status === 'FALLOW' || activePlot.status !== 'ACTIVE');

  return (
    <div className="absolute top-4 right-4 bg-slate-900/95 text-white border border-slate-700/80 p-4 rounded-2xl text-xs backdrop-blur-md z-10 shadow-2xl max-w-[320px] w-full animate-fade-in space-y-3">
      <div className="flex items-start justify-between gap-2 border-b border-slate-700/80 pb-2.5">
        <div>
          <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-wider">
            Thửa Đất Được Chọn
          </span>
          <h4 className="font-mono text-sm font-black text-white flex items-center gap-1.5 mt-0.5">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            {activePlot.plot_code}
          </h4>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
              isPhi
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                : isFallow
                ? 'bg-slate-500/20 text-slate-300 border-slate-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {isPhi
              ? '🛑 Cách ly PHI'
              : isFallow
              ? '⚪ Nghỉ vụ / Cải tạo'
              : '✅ An toàn'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Đóng thẻ chi tiết"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11.5px]">
        <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
          <span className="text-[10px] text-slate-400 block">Diện tích canh tác</span>
          <strong className="text-white text-xs font-mono">
            {Number(activePlot.area || 0).toLocaleString('vi-VN')} ha
            <span className="text-slate-400 font-normal text-[10px] ml-1 block">
              ({(Number(activePlot.area || 0) < 100 ? Number(activePlot.area || 0) * 10000 : Number(activePlot.area || 0)).toLocaleString('vi-VN')} m²)
            </span>
          </strong>
        </div>
        <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
          <span className="text-[10px] text-slate-400 block">Trần sản lượng vụ</span>
          <strong className="text-emerald-400 text-xs font-mono font-bold">
            {(
              activePlot.max_harvest_quota_kg ||
              Math.round(
                (Number(activePlot.area || 0) < 100
                  ? Number(activePlot.area || 0) * 10000
                  : Number(activePlot.area || 0)) * 5.0 * 1.2
              )
            ).toLocaleString('vi-VN')}{' '}
            kg
          </strong>
        </div>
      </div>

      <div className="space-y-1.5 text-[11px] text-slate-300 bg-slate-800/50 p-2.5 rounded-xl border border-slate-700/60">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1">
            <User className="w-3 h-3 text-slate-400" /> Xã viên phụ trách:
          </span>
          <span className="font-bold text-white">
            {activePlot.assignments && activePlot.assignments.length > 0
              ? activePlot.assignments[0].member_name
              : 'Nguyễn Văn Tiến (XV-001)'}
          </span>
        </div>

        {(activePlot.quarantine_until || activePlot.safe_harvest_date) && (
          <div className="flex items-center justify-between pt-1 border-t border-slate-700/60">
            <span className="text-slate-400 flex items-center gap-1">
              <Clock className="w-3 h-3 text-rose-400" /> Ngày an toàn thu hoạch:
            </span>
            <span className="font-mono font-bold text-amber-300">
              {activePlot.quarantine_until || activePlot.safe_harvest_date}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-slate-700/60">
          <span className="text-slate-400">Kiểu canh tác:</span>
          <span className="text-slate-200">
            {activePlot.greenhouse_type === 'HIGH_TECH_GREENHOUSE'
              ? 'Nhà màng Israel cao cấp'
              : 'Nhà màng công nghệ cao'}
          </span>
        </div>
      </div>

      {/* Quick GIS actions for selected plot */}
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <button
          type="button"
          onClick={onRedraw}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold border border-slate-700 transition cursor-pointer"
        >
          <Edit3 className="w-3 h-3 text-emerald-400" /> Vẽ lại ranh
        </button>
        <button
          type="button"
          onClick={onOpenVn2000}
          className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold border border-slate-700 transition cursor-pointer"
        >
          <FileSpreadsheet className="w-3 h-3 text-teal-400" /> Nhập Sổ đỏ
        </button>
      </div>

      <button
        type="button"
        onClick={() => onSelectPlot(activePlot)}
        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer shadow-md active:scale-98"
      >
        <ExternalLink className="w-3.5 h-3.5" /> Mở Chi Tiết &amp; Nhật Ký Thửa Đất
      </button>
    </div>
  );
};
