import React from 'react';
import {
  X,
  MapPin,
  Maximize2,
  Minimize2,
  Globe,
  Satellite,
  Compass,
  Undo2,
  Trash2,
  Navigation,
  Layers,
} from 'lucide-react';
import type { GisToolType, MapLayerType } from './useGisLocationPickerMap';

interface GisPickerHeaderToolbarProps {
  title: string;
  hasParentPolygon: boolean;
  unitName?: string;
  mode: 'point' | 'polygon' | 'both';
  mapLayer: MapLayerType;
  onSelectLayer: (layer: MapLayerType) => void;
  activeTool: GisToolType;
  onSelectTool: (tool: GisToolType) => void;
  polygonCount: number;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
  isGettingGps: boolean;
  onGetCurrentLocation: () => void;
  onUndoPoint: () => void;
  onClearPolygon: () => void;
}

export const GisPickerHeaderToolbar: React.FC<GisPickerHeaderToolbarProps> = ({
  title,
  hasParentPolygon,
  unitName,
  mode,
  mapLayer,
  onSelectLayer,
  activeTool,
  onSelectTool,
  polygonCount,
  isFullscreen,
  onToggleFullscreen,
  onClose,
  isGettingGps,
  onGetCurrentLocation,
  onUndoPoint,
  onClearPolygon,
}) => {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-5 py-3.5 bg-slate-900 border-b border-slate-800 text-white shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shadow-xs">
            <Compass className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              {title}
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                WGS-84 WebGIS
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {hasParentPolygon ? (
                <span>
                  Đang vẽ thửa đất con trong ranh giới:{' '}
                  <strong className="text-amber-400">{unitName || 'Vùng cha'}</strong>
                </span>
              ) : (
                <span>Click trên bản đồ để chọn tọa độ tâm GPS hoặc chấm các đỉnh vẽ ranh giới đa giác.</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center rounded-xl bg-slate-800 border border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => onSelectLayer('GOOGLE_SATELLITE')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer ${
                mapLayer === 'GOOGLE_SATELLITE' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-300 hover:text-white'
              }`}
              title="Ảnh Vệ Tinh Google Siêu Nét (Zoom 20)"
            >
              <Globe className="w-3.5 h-3.5" /> Google HD
            </button>
            <button
              type="button"
              onClick={() => onSelectLayer('ESRI_SATELLITE')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer ${
                mapLayer === 'ESRI_SATELLITE' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-300 hover:text-white'
              }`}
              title="Ảnh Vệ Tinh Esri World Imagery"
            >
              <Satellite className="w-3.5 h-3.5" /> Esri
            </button>
            <button
              type="button"
              onClick={() => onSelectLayer('OSM')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer ${
                mapLayer === 'OSM' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-300 hover:text-white'
              }`}
              title="Bản Đồ Địa Chính Đường Bộ OpenStreetMap"
            >
              <Layers className="w-3.5 h-3.5" /> Vector
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition cursor-pointer"
            title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Phóng to toàn màn hình'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-950/80 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-slate-400">Công cụ:</span>

          {mode !== 'point' && (
            <button
              type="button"
              onClick={() => onSelectTool('POLYGON')}
              className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer ${
                activeTool === 'POLYGON'
                  ? 'bg-emerald-600 text-white ring-2 ring-emerald-400/50'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Vẽ Đa Giác Ranh Giới ({polygonCount} đỉnh)</span>
            </button>
          )}

          {mode !== 'polygon' && (
            <button
              type="button"
              onClick={() => onSelectTool('PIN')}
              className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer ${
                activeTool === 'PIN'
                  ? 'bg-rose-600 text-white ring-2 ring-rose-400/50'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-rose-300" />
              <span>Chọn Ghim Tọa Độ Tâm</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGetCurrentLocation}
            disabled={isGettingGps}
            className="px-3 py-1.5 rounded-xl font-bold bg-blue-600/30 text-blue-300 hover:bg-blue-600/50 border border-blue-500/40 transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            title="Lấy tọa độ GPS thiết bị thực tế của cán bộ đang đứng tại vườn"
          >
            <Navigation className="w-3.5 h-3.5 text-blue-400" />
            <span>{isGettingGps ? 'Đang định vị...' : 'Lấy GPS Thiết Bị'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {polygonCount > 0 && (
            <>
              <button
                type="button"
                onClick={onUndoPoint}
                className="px-2.5 py-1.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition flex items-center gap-1 cursor-pointer"
                title="Hoàn tác điểm vừa chấm"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Hoàn tác đỉnh</span>
              </button>
              <button
                type="button"
                onClick={onClearPolygon}
                className="px-2.5 py-1.5 rounded-xl font-bold bg-slate-800 text-rose-400 hover:bg-rose-950/50 border border-rose-900/50 transition flex items-center gap-1 cursor-pointer"
                title="Xóa toàn bộ đỉnh đã vẽ"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa vẽ lại</span>
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
};
