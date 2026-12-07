import React from 'react';
import { Layers, CheckCircle2, Save, Undo, X, LocateFixed } from 'lucide-react';
import { calculatePolygonAreaM2 } from '../../utils/geoUtils';
import type { FarmMapMode } from './useFarmPlotMapState';

interface FarmPlotMapOverlaysProps {
  mapMode: FarmMapMode;
  isDrawingMode: boolean;
  drawnPoints: [number, number][];
  offlineCacheMessage: string | null;
  onFitBounds: () => void;
  onSaveDrawnPolygon: () => void;
  onUndoDrawnPoint: () => void;
  onCancelDrawing: () => void;
}

export const FarmPlotMapOverlays: React.FC<FarmPlotMapOverlaysProps> = ({
  mapMode,
  isDrawingMode,
  drawnPoints,
  offlineCacheMessage,
  onFitBounds,
  onSaveDrawnPolygon,
  onUndoDrawnPoint,
  onCancelDrawing,
}) => {
  return (
    <>
      <button
        type="button"
        onClick={onFitBounds}
        className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-300 shadow-md text-xs font-bold transition active:scale-95 cursor-pointer backdrop-blur-xs"
        title="Quay lại vị trí ban đầu của vùng trồng"
      >
        <LocateFixed className="w-4 h-4 text-emerald-600" />
        <span>Quay lại vị trí ban đầu</span>
      </button>

      {isDrawingMode && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/95 text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-500/60 backdrop-blur-md flex items-center gap-4 animate-fade-in">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-bold text-xs text-emerald-300">Vẽ Ranh Giới Thửa Đất:</span>
          </div>
          <div className="text-xs font-mono text-slate-200">
            Đỉnh: <strong className="text-white">{drawnPoints.length}</strong> | Diện tích:{' '}
            <strong className="text-emerald-400">
              {calculatePolygonAreaM2(drawnPoints).toLocaleString('vi-VN')} m²
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveDrawnPolygon}
              disabled={drawnPoints.length < 3}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Lưu vào thửa
            </button>
            <button
              type="button"
              onClick={onUndoDrawnPoint}
              disabled={drawnPoints.length === 0}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-lg text-xs font-medium transition flex items-center gap-1 cursor-pointer"
              title="Lùi 1 điểm vừa chấm"
            >
              <Undo className="w-3.5 h-3.5" /> Lùi
            </button>
            <button
              type="button"
              onClick={onCancelDrawing}
              className="px-2.5 py-1.5 bg-rose-900/60 hover:bg-rose-800 text-rose-200 rounded-lg text-xs font-medium transition flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Hủy
            </button>
          </div>
        </div>
      )}

      {offlineCacheMessage && (
        <div className="absolute top-4 left-4 z-20 bg-emerald-950/95 text-white px-4 py-2.5 rounded-xl shadow-xl border border-emerald-400/60 text-xs font-medium animate-fade-in flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{offlineCacheMessage}</span>
        </div>
      )}

      <div className="absolute bottom-4 left-4 bg-slate-900/90 text-white border border-slate-700/80 p-3 rounded-2xl text-[11px] backdrop-blur-md z-10 shadow-xl space-y-1.5 max-w-[280px]">
        <div className="font-black text-slate-200 uppercase tracking-wider text-[10px] flex items-center justify-between border-b border-slate-700/60 pb-1">
          <span>{mapMode === 'SENTINEL_NDVI' ? 'Thang Đo NDVI Viễn Thám:' : 'Chú Giải Trạng Thái Thửa:'}</span>
          <Layers className="w-3.5 h-3.5 text-emerald-400" />
        </div>

        {mapMode === 'SENTINEL_NDVI' ? (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center gap-2 text-emerald-300 font-medium">
              <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-xs" />
              <span>NDVI &gt; 0.70: Tán lá rậm, sinh trưởng rất tốt</span>
            </div>
            <div className="flex items-center gap-2 text-yellow-300 font-medium">
              <span className="w-3 h-3 rounded-full bg-yellow-400 shadow-xs" />
              <span>0.45 - 0.70: Sinh trưởng đạt chuẩn</span>
            </div>
            <div className="flex items-center gap-2 text-orange-400 font-medium">
              <span className="w-3 h-3 rounded-full bg-orange-500 shadow-xs" />
              <span>&lt; 0.45: Cây non / Đất trống / Cần bổ sung đạm</span>
            </div>
          </div>
        ) : (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center gap-2 text-emerald-300 font-medium">
              <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-xs" />
              <span>Đang canh tác an toàn (VietGAP)</span>
            </div>
            <div className="flex items-center gap-2 text-rose-300 font-bold">
              <span className="w-3 h-3 rounded-full bg-rose-500 animate-pulse shadow-xs" />
              <span>Cách ly PHI (Cấm thu hoạch)</span>
            </div>
            <div className="flex items-center gap-2 text-slate-300 font-medium">
              <span className="w-3 h-3 rounded-full bg-slate-500" />
              <span>Nghỉ vụ / Cải tạo đất</span>
            </div>
            <div className="flex items-center gap-2 text-amber-300 text-[10.5px] border-t border-slate-700/60 pt-1 mt-1">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-400" />
              <span>Ranh giới quy hoạch vùng PUC</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
