import React from 'react';
import {
  Compass,
  Layers,
  Edit3,
  FileSpreadsheet,
  Printer,
  Database,
  Globe,
  Satellite,
  Target,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { ProductionUnit } from '@/services/farmPlotApi';

interface FarmPlotToolbarProps {
  units: ProductionUnit[];
  selectedUnit: ProductionUnit | null;
  onSelectUnit: (unit: ProductionUnit | null) => void;
  totalPlotsCount: number;
  safePlotsCount: number;
  phiPlotsCount: number;
  fallowPlotsCount: number;
  filterStatus: 'ALL' | 'ACTIVE' | 'PHI_QUARANTINE' | 'FALLOW';
  setFilterStatus: (status: 'ALL' | 'ACTIVE' | 'PHI_QUARANTINE' | 'FALLOW') => void;
  mapMode: 'GOOGLE_SATELLITE' | 'SATELLITE_RGB' | 'SENTINEL_NDVI' | 'GIS_VECTOR';
  setMapMode: (mode: 'GOOGLE_SATELLITE' | 'SATELLITE_RGB' | 'SENTINEL_NDVI' | 'GIS_VECTOR') => void;
  isDrawingMode: boolean;
  onToggleDrawingMode: () => void;
  onOpenVn2000: () => void;
  onOpenPrintPuc: () => void;
  onCacheOffline: () => void;
  isCachingOffline: boolean;
  onFitBounds: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  centerLat: number;
  centerLng: number;
}

export const FarmPlotToolbar: React.FC<FarmPlotToolbarProps> = ({
  units,
  selectedUnit,
  onSelectUnit,
  totalPlotsCount,
  safePlotsCount,
  phiPlotsCount,
  fallowPlotsCount,
  filterStatus,
  setFilterStatus,
  mapMode,
  setMapMode,
  isDrawingMode,
  onToggleDrawingMode,
  onOpenVn2000,
  onOpenPrintPuc,
  onCacheOffline,
  isCachingOffline,
  onFitBounds,
  onZoomIn,
  onZoomOut,
  isFullscreen,
  onToggleFullscreen,
  centerLat,
  centerLng,
}) => {
  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-200">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200 shrink-0">
          <Compass className="w-5 h-5 text-emerald-700" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              Bản Đồ Số GIS Phân Lô Canh Tác &amp; Ranh Giới Vùng Trồng (PUC)
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              Live WebGIS
            </span>
          </div>

          {/* Smart Unit Selector Dropdown */}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Layers className="w-3.5 h-3.5 text-emerald-600" />
              <span>Vùng sản xuất:</span>
            </div>
            <div className="relative min-w-[260px] max-w-sm">
              <select
                value={selectedUnit ? selectedUnit.id : 'ALL'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'ALL') {
                    onSelectUnit(null);
                  } else {
                    const found = units.find((u) => u.id === val);
                    if (found) onSelectUnit(found);
                  }
                }}
                className="w-full appearance-none rounded-xl border border-emerald-300 bg-emerald-50/70 px-3 py-1.5 pr-8 text-xs font-bold text-slate-900 outline-none hover:border-emerald-500 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 cursor-pointer shadow-2xs transition"
              >
                <option value="ALL" className="font-bold text-slate-900 bg-white">
                  🌟 Xem tất cả vùng trồng (Toàn HTX: {units.length} vùng • {totalPlotsCount} thửa)
                </option>
                <optgroup label="Danh sách 6 vùng sản xuất chuyên canh" className="text-slate-500 font-semibold bg-white">
                  {units.map((u) => (
                    <option key={u.id} value={u.id} className="text-slate-800 font-semibold bg-white">
                      {u.unit_code} — {u.name} ({u.area} ha)
                    </option>
                  ))}
                </optgroup>
              </select>
              <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-700 text-xs font-bold">
                ▼
              </div>
            </div>

            {selectedUnit ? (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-emerald-800 font-bold border border-slate-200">
                  Mã PUC: {selectedUnit.puc_code || selectedUnit.unit_code}
                </span>
                <span>• {centerLat.toFixed(4)}°N, {centerLng.toFixed(4)}°E</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                  {selectedUnit.area} ha
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-slate-500 italic">
                Đang hiển thị bao quát toàn bộ 6 vùng trồng HTX
              </span>
            )}
          </div>
        </div>
      </div>

      {/* View Layer Mode Controls & WebGIS Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {/* WebGIS Tools: Draw, VN-2000, Print PUC, Offline */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onToggleDrawingMode}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer ${
              isDrawingMode
                ? 'bg-emerald-600 text-white ring-2 ring-emerald-400 animate-pulse'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
            title="Vẽ ranh giới đa giác thửa đất trực tiếp trên ảnh vệ tinh"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {isDrawingMode ? 'Đang Chấm Đỉnh...' : 'Vẽ Ranh Giới'}
          </button>

          <button
            type="button"
            onClick={onOpenVn2000}
            className="px-3 py-1.5 text-xs font-bold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Nhập bảng tọa độ góc ranh X, Y từ Sổ đỏ sang GPS WGS-84"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
            Sổ Đỏ VN-2000
          </button>

          <button
            type="button"
            onClick={onOpenPrintPuc}
            className="px-3 py-1.5 text-xs font-bold bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="In / Tải PDF / Tải Excel Hồ sơ Mã số vùng trồng Mẫu 01-PUC (R-SYS-011 & R-SYS-012)"
          >
            <Printer className="w-3.5 h-3.5 text-blue-700" />
            Xuất Mẫu 01-PUC
          </button>

          <button
            type="button"
            onClick={onCacheOffline}
            disabled={isCachingOffline}
            className="px-3 py-1.5 text-xs font-bold bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            title="Lưu đệm ảnh vệ tinh vào bộ nhớ Cache máy tính/điện thoại để ra đồng mất mạng 4G vẫn xem được"
          >
            <Database className="w-3.5 h-3.5 text-amber-700" />
            {isCachingOffline ? 'Đang tải đệm...' : 'Lưu Đệm Ngoại Tuyến'}
          </button>
        </div>

        {/* Layer Selector */}
        <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setMapMode('GOOGLE_SATELLITE')}
            className={`px-3 py-1.5 text-xs font-black rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
              mapMode === 'GOOGLE_SATELLITE'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Vệ tinh Google HD (Zoom siêu nét)
          </button>
          <button
            type="button"
            onClick={() => setMapMode('SATELLITE_RGB')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
              mapMode === 'SATELLITE_RGB'
                ? 'bg-sky-700 text-white shadow-xs font-black'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Esri True-Color
          </button>
          <button
            type="button"
            onClick={() => setMapMode('SENTINEL_NDVI')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
              mapMode === 'SENTINEL_NDVI'
                ? 'bg-emerald-700 text-white shadow-xs font-black'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Satellite className="w-3.5 h-3.5" /> Sentinel-2 NDVI
          </button>
          <button
            type="button"
            onClick={() => setMapMode('GIS_VECTOR')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
              mapMode === 'GIS_VECTOR'
                ? 'bg-white text-emerald-800 shadow-2xs font-black'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Vector Địa chính
          </button>
        </div>

        {/* Filter Status */}
        <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterStatus('ALL')}
            className={`px-2.5 py-1 font-bold rounded-lg transition cursor-pointer ${
              filterStatus === 'ALL' ? 'bg-white text-slate-900 shadow-2xs font-black' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả ({totalPlotsCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('ACTIVE')}
            className={`px-2.5 py-1 font-bold rounded-lg transition cursor-pointer ${
              filterStatus === 'ACTIVE' ? 'bg-white text-emerald-800 shadow-2xs font-black' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            An toàn ({safePlotsCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('PHI_QUARANTINE')}
            className={`px-2.5 py-1 font-bold rounded-lg transition cursor-pointer flex items-center gap-1 ${
              filterStatus === 'PHI_QUARANTINE' ? 'bg-white text-rose-700 shadow-2xs font-black' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
            <span>Cách ly PHI ({phiPlotsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('FALLOW')}
            className={`px-2.5 py-1 font-bold rounded-lg transition cursor-pointer flex items-center gap-1 ${
              filterStatus === 'FALLOW' ? 'bg-white text-slate-800 shadow-2xs font-black' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-slate-400"></span>
            <span>Nghỉ vụ ({fallowPlotsCount})</span>
          </button>
        </div>

        {/* Map Controls */}
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={onFitBounds}
            className="px-2.5 py-1 hover:bg-white rounded-lg text-emerald-800 font-bold text-xs transition cursor-pointer flex items-center gap-1"
            title="Định vị vừa vặn toàn bộ vùng trồng và các thửa đất"
          >
            <Target className="w-3.5 h-3.5 text-emerald-600" />
            <span>Khung Vùng Trồng</span>
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            className="p-1.5 hover:bg-white rounded-lg text-slate-700 transition cursor-pointer"
            title="Phóng to bản đồ"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            className="p-1.5 hover:bg-white rounded-lg text-slate-700 transition cursor-pointer"
            title="Thu nhỏ bản đồ"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-1.5 hover:bg-white rounded-lg text-slate-700 transition cursor-pointer"
            title={isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
