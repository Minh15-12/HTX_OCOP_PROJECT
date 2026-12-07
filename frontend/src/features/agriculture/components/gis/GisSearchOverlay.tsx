import React from 'react';
import {
  X,
  MapPin,
  CheckCircle2,
  Info,
  Search,
  Loader2,
  RotateCcw,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { AGRICULTURAL_PRESETS, parseCoordinates } from '../../utils/gisPickerHelpers';
import type { GisSearchResultItem, GisToolType } from './useGisLocationPickerMap';

interface GisSearchOverlayProps {
  searchContainerRef: React.RefObject<HTMLDivElement>;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  isSearching: boolean;
  searchResults: GisSearchResultItem[];
  showResultsDropdown: boolean;
  onClearSearch: () => void;
  showPresetsDropdown: boolean;
  onTogglePresetsDropdown: () => void;
  searchError: string | null;
  searchNotification: string | null;
  isGuideVisible: boolean;
  onSetGuideVisible: (visible: boolean) => void;
  activeTool: GisToolType;
  onExecuteSearch: () => void;
  onResetView: () => void;
  onGoToLocation: (lat: number, lng: number, label: string, zoomLevel?: number) => void;
}

export const GisSearchOverlay: React.FC<GisSearchOverlayProps> = ({
  searchContainerRef,
  searchQuery,
  onChangeSearchQuery,
  isSearching,
  searchResults,
  showResultsDropdown,
  onClearSearch,
  showPresetsDropdown,
  onTogglePresetsDropdown,
  searchError,
  searchNotification,
  isGuideVisible,
  onSetGuideVisible,
  activeTool,
  onExecuteSearch,
  onResetView,
  onGoToLocation,
}) => {
  return (
    <>
      <div
        ref={searchContainerRef}
        className="absolute top-3 left-1/2 -translate-x-1/2 z-[420] w-[94%] max-w-lg pointer-events-auto"
      >
        <div className="relative flex items-center bg-slate-900/95 backdrop-blur-md border border-slate-700/90 rounded-2xl shadow-2xl p-1 text-white transition hover:border-slate-600 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/30">
          <div className="pl-3 pr-2 text-slate-400">
            {isSearching ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
            ) : (
              <Search className="w-4 h-4 text-emerald-400" />
            )}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onExecuteSearch();
              }
            }}
            placeholder="Tìm thôn, xã, huyện hoặc dán tọa độ GPS (vd: 11.954, 108.462)..."
            className="flex-1 bg-transparent border-none text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-0 py-1.5"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={onClearSearch}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition mr-1 cursor-pointer"
              title="Xóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onExecuteSearch}
            disabled={isSearching || !searchQuery.trim()}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs active:scale-98"
          >
            <span>Tìm</span>
          </button>

          <div className="w-[1px] h-5 bg-slate-700 mx-1.5" />

          <button
            type="button"
            onClick={onTogglePresetsDropdown}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
              showPresetsDropdown
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
            title="Phím tắt chuyển nhanh tới các huyện/vùng nông nghiệp"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Vùng xa</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onResetView}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Quay về tọa độ ban đầu của vùng trồng"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {parseCoordinates(searchQuery) && (
          <div className="mt-1.5 p-2 bg-emerald-950/90 backdrop-blur-md border border-emerald-500/60 rounded-xl shadow-xl flex items-center justify-between text-xs text-emerald-200 animate-fade-in">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Phát hiện tọa độ GPS: <strong className="text-white font-mono">{searchQuery}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onExecuteSearch}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] cursor-pointer"
            >
              Bay tới ngay &crarr;
            </button>
          </div>
        )}

        {showResultsDropdown && (
          <div className="mt-1.5 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto animate-fade-in">
            {searchError ? (
              <div className="p-3 text-xs text-rose-300 flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{searchError}</span>
              </div>
            ) : searchResults.length > 0 ? (
              <div className="py-1 divide-y divide-slate-800">
                <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-950/50">
                  Kết quả tìm kiếm ({searchResults.length})
                </div>
                {searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onGoToLocation(item.lat, item.lng, item.name, 17)}
                    className="w-full px-3 py-2 text-left hover:bg-slate-800/80 transition flex items-start gap-2.5 cursor-pointer text-xs group"
                  >
                    <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-white truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{item.display_name}</div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                      {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {showPresetsDropdown && (
          <div className="mt-1.5 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto animate-fade-in">
            <div className="px-3 py-2 text-[10px] font-bold text-amber-400 uppercase tracking-wider bg-slate-950/50 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Chuyển nhanh tới vùng trồng lân cận / vùng xa</span>
            </div>
            <div className="py-1 divide-y divide-slate-800">
              {AGRICULTURAL_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => onGoToLocation(preset.lat, preset.lng, preset.name, 15)}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800/80 transition flex items-center justify-between gap-2 cursor-pointer text-xs group"
                >
                  <div>
                    <div className="font-bold text-white group-hover:text-emerald-300 transition-colors">
                      {preset.name}
                    </div>
                    <div className="text-[11px] text-slate-400">{preset.desc}</div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400/80 shrink-0">
                    {preset.lat.toFixed(4)}, {preset.lng.toFixed(4)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {searchNotification && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-[450] pointer-events-none animate-fade-in">
          <div className="px-4 py-2 rounded-xl bg-emerald-950/90 border border-emerald-500/70 text-emerald-200 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{searchNotification}</span>
          </div>
        </div>
      )}

      <div className="absolute top-3 left-3 z-[400] max-w-xs">
        {isGuideVisible ? (
          <div className="p-2.5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-xl text-white text-[11px] space-y-1">
            <div className="flex items-center justify-between gap-1.5 font-bold text-emerald-400">
              <div className="flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                <span>Hướng dẫn vẽ:</span>
              </div>
              <button
                type="button"
                onClick={() => onSetGuideVisible(false)}
                className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                title="Thu gọn hướng dẫn"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <p className="text-slate-300 leading-relaxed">
              {activeTool === 'POLYGON' ? (
                <span>
                  Click chuột lên ảnh vệ tinh tại các góc bờ ruộng để tạo đỉnh ranh giới (từ{' '}
                  <strong>3 đỉnh trở lên</strong>).
                </span>
              ) : (
                <span>Click chuột vào vị trí bất kỳ trên bản đồ để cắm ghim tọa độ tâm trung tâm.</span>
              )}
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onSetGuideVisible(true)}
            className="p-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-xl text-slate-300 hover:text-white text-xs flex items-center gap-1.5 cursor-pointer"
            title="Hiện hướng dẫn"
          >
            <Info className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[11px] font-bold">Hướng dẫn</span>
          </button>
        )}
      </div>
    </>
  );
};
