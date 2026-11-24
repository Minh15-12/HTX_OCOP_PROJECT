import React from 'react';
import { Globe, Satellite } from 'lucide-react';

interface FarmPlotBannersProps {
  mapMode: 'GOOGLE_SATELLITE' | 'SATELLITE_RGB' | 'SENTINEL_NDVI' | 'GIS_VECTOR';
}

export const FarmPlotBanners: React.FC<FarmPlotBannersProps> = ({ mapMode }) => {
  if (mapMode === 'GOOGLE_SATELLITE') {
    return (
      <div className="bg-emerald-950 border border-emerald-600/50 rounded-xl p-3 text-white flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-xs animate-fade-in">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-600/30 text-emerald-300 rounded-lg border border-emerald-500/40">
            <Globe className="w-4 h-4 text-emerald-300" />
          </div>
          <div>
            <div className="font-black text-emerald-100 flex items-center gap-2">
              Ảnh Vệ Tinh Google Maps Hybrid HD (Phóng to cận cảnh)
              <span className="px-2 py-0.2 bg-emerald-500 text-slate-950 text-[10px] font-black rounded-full">
                Zoom Level 20+ Nét Căng
              </span>
            </div>
            <p className="text-[11px] text-emerald-200 mt-0.5">
              Độ phân giải siêu cao: Cho phép phóng to cực đại thấy rõ từng mái nhà kính, đường nội đồng và bờ ruộng mà không bị mờ hay giới hạn dữ liệu.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-emerald-300 font-mono">
          <span>Tọa độ WGS84: EPSG:4326</span>
        </div>
      </div>
    );
  }

  if (mapMode === 'SATELLITE_RGB') {
    return (
      <div className="bg-sky-950 border border-sky-600/50 rounded-xl p-3 text-white flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-xs animate-fade-in">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-600/30 text-sky-300 rounded-lg border border-sky-500/40">
            <Globe className="w-4 h-4 text-sky-300" />
          </div>
          <div>
            <div className="font-black text-sky-100 flex items-center gap-2">
              Ảnh Vệ Tinh Quang Học Thực Địa True-Color (Esri World Imagery)
              <span className="px-2 py-0.2 bg-sky-500 text-slate-950 text-[10px] font-black rounded-full">
                Độ phân giải 0.5m - 10m
              </span>
            </div>
            <p className="text-[11px] text-sky-200 mt-0.5">
              Chụp thực tế từ vũ trụ: Nhìn rõ các cụm nhà màng nông nghiệp công nghệ cao, hồ thủy lợi và đường giao thông nội đồng.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-sky-300 font-mono">
          <span>Tọa độ WGS84: EPSG:4326</span>
        </div>
      </div>
    );
  }

  if (mapMode === 'SENTINEL_NDVI') {
    return (
      <div className="bg-emerald-950 border border-emerald-600/50 rounded-xl p-3 text-white flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-xs animate-fade-in">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-600/30 text-emerald-300 rounded-lg border border-emerald-500/40">
            <Satellite className="w-4 h-4 text-emerald-300 animate-pulse" />
          </div>
          <div>
            <div className="font-black text-emerald-100 flex items-center gap-2">
              Chỉ Số Sức Khỏe Sinh Khối Cây Trồng (Copernicus Sentinel-2B NDVI)
              <span className="px-2 py-0.2 bg-emerald-500 text-slate-950 text-[10px] font-black rounded-full">
                Viễn thám 5 ngày/lần
              </span>
            </div>
            <p className="text-[11px] text-emerald-200 mt-0.5">
              Đo phản xạ diệp lục quang hợp: Màu xanh lục ngọc = Tán lá phát triển cực tốt &bull; Màu vàng/đất = Cây còi cọc hoặc đất trống.
            </p>
          </div>
        </div>

        {/* NDVI Spectrum Bar */}
        <div className="flex items-center gap-2 bg-slate-900/80 px-3 py-1.5 rounded-xl border border-emerald-500/30 text-[10.5px]">
          <span className="text-amber-400 font-mono font-bold">0.0 (Đất)</span>
          <div className="w-28 h-2.5 rounded-full bg-gradient-to-r from-orange-600 via-yellow-400 to-emerald-400 border border-white/20"></div>
          <span className="text-emerald-400 font-black font-mono">1.0 (Tán lá đậm)</span>
        </div>
      </div>
    );
  }

  return null;
};
