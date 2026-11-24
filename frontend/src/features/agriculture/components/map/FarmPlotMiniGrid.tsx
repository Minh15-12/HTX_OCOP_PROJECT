import React from 'react';
import { Layers } from 'lucide-react';
import type { FarmPlot, ProductionUnit } from '@/services/farmPlotApi';

interface FarmPlotMiniGridProps {
  units: ProductionUnit[];
  selectedUnit: ProductionUnit | null;
  onSelectUnit: (unit: ProductionUnit | null) => void;
  allPlots: FarmPlot[];
  filteredPlots: FarmPlot[];
  activePlot: FarmPlot | null;
  onSelectPlotCard: (plot: FarmPlot) => void;
  isPlotInPhi: (plot: FarmPlot) => boolean;
}

export const FarmPlotMiniGrid: React.FC<FarmPlotMiniGridProps> = ({
  units,
  selectedUnit,
  onSelectUnit,
  allPlots,
  filteredPlots,
  activePlot,
  onSelectPlotCard,
  isPlotInPhi,
}) => {
  return (
    <div className="pt-2">
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-2 gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Layers className="w-4 h-4 text-emerald-700" />
            <span>
              Thửa Đất {selectedUnit ? `Vùng [${selectedUnit.unit_code} - ${selectedUnit.name}]` : 'Toàn Bộ HTX'} ({filteredPlots.length})
            </span>
          </div>

          {/* Quick Unit Filter Pills */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => onSelectUnit(null)}
              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold transition cursor-pointer ${
                !selectedUnit
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Tất cả
            </button>
            {units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectUnit(u)}
                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold transition cursor-pointer font-mono ${
                  selectedUnit?.id === u.id
                    ? 'bg-emerald-700 text-white shadow-2xs ring-1 ring-emerald-500'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title={`${u.name} (${u.area} ha)`}
              >
                {u.unit_code}
              </button>
            ))}
          </div>
        </div>
        <span className="text-[11px] text-slate-500">Bấm vào thửa đất để định vị trực tiếp trên bản đồ vệ tinh</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2">
        {filteredPlots.map((plot) => {
          const isSelected = activePlot?.id === plot.id;
          const isPhi = isPlotInPhi(plot);
          const isFallow = !isPhi && (plot.status === 'FALLOW' || plot.status !== 'ACTIVE');
          const globalIdx = allPlots.findIndex((p) => p.id === plot.id);
          const plotIndex = globalIdx >= 0 ? globalIdx : 0;

          return (
            <button
              key={plot.id}
              type="button"
              onClick={() => onSelectPlotCard(plot)}
              className={`p-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/40 shadow-xs'
                  : isPhi
                  ? 'border-rose-300 bg-rose-50/50 hover:bg-rose-100/60'
                  : isFallow
                  ? 'border-slate-300 bg-slate-100/70 hover:bg-slate-200/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[11px] font-black text-slate-900 truncate">
                  #{plotIndex + 1} {plot.plot_code.replace('PLOT-TT-', '')}
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isPhi ? 'bg-rose-500 animate-pulse' : isFallow ? 'bg-slate-400' : 'bg-emerald-500'
                  }`}
                />
              </div>
              <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between font-mono">
                <span>
                  <strong className="text-slate-800 text-[11px]">
                    {Number(plot.area || 0).toLocaleString('vi-VN')} ha
                  </strong>
                  <span className="text-slate-400 text-[9px] block">
                    {(Number(plot.area || 0) < 100 ? Number(plot.area || 0) * 10000 : Number(plot.area || 0)).toLocaleString('vi-VN')} m²
                  </span>
                </span>
                <span className={isPhi ? 'text-rose-600 font-bold' : isFallow ? 'text-slate-600 font-semibold' : 'text-emerald-700 font-medium'}>
                  {isPhi ? 'PHI' : isFallow ? 'Nghỉ vụ' : 'VietGAP'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
