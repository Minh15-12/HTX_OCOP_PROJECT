import React from 'react';
import 'leaflet/dist/leaflet.css';
import { ProductionUnit, FarmPlot } from '@/services/farmPlotApi';
import { Vn2000ConverterModal } from './Vn2000ConverterModal';
import { PrintPucMapModal } from './PrintPucMapModal';
import { FarmPlotToolbar } from './map/FarmPlotToolbar';
import { FarmPlotBanners } from './map/FarmPlotBanners';
import { FarmPlotActiveCard } from './map/FarmPlotActiveCard';
import { FarmPlotMiniGrid } from './map/FarmPlotMiniGrid';
import { FarmPlotMapOverlays } from './map/FarmPlotMapOverlays';
import { useFarmPlotMapState, isPlotInPhi } from './map/useFarmPlotMapState';

interface FarmPlotMapViewProps {
  units: ProductionUnit[];
  selectedUnit: ProductionUnit | null;
  plots: FarmPlot[];
  onSelectUnit: (unit: ProductionUnit | null) => void;
  onSelectPlot: (plot: FarmPlot) => void;
  selectedPlotId?: string;
  onPlotUpdated?: () => void;
}

export const FarmPlotMapView: React.FC<FarmPlotMapViewProps> = ({
  units,
  selectedUnit,
  plots,
  onSelectUnit,
  onSelectPlot,
  selectedPlotId,
  onPlotUpdated,
}) => {
  const vm = useFarmPlotMapState({ selectedUnit, plots, selectedPlotId, onPlotUpdated });

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs space-y-3 p-4 transition-all ${
        vm.isFullscreen ? 'fixed inset-0 z-50 rounded-none p-5 bg-slate-950 text-white' : ''
      }`}
    >
      <FarmPlotToolbar
        units={units}
        selectedUnit={selectedUnit}
        onSelectUnit={onSelectUnit}
        totalPlotsCount={plots.length}
        safePlotsCount={vm.safePlotsCount}
        phiPlotsCount={vm.phiPlotsCount}
        fallowPlotsCount={vm.fallowPlotsCount}
        filterStatus={vm.filterStatus}
        setFilterStatus={vm.setFilterStatus}
        mapMode={vm.mapMode}
        setMapMode={vm.setMapMode}
        isDrawingMode={vm.isDrawingMode}
        onToggleDrawingMode={() => {
          const nextState = !vm.isDrawingMode;
          vm.setIsDrawingMode(nextState);
          vm.setDrawnPoints([]);
          if (nextState) vm.setActivePlot(null);
        }}
        onOpenVn2000={() => vm.setIsVn2000ModalOpen(true)}
        onOpenPrintPuc={() => vm.setIsPrintPucModalOpen(true)}
        onCacheOffline={vm.handleCacheTilesOffline}
        isCachingOffline={vm.isCachingOffline}
        onFitBounds={vm.handleFitBounds}
        onZoomIn={() => vm.mapRef.current?.zoomIn()}
        onZoomOut={() => vm.mapRef.current?.zoomOut()}
        isFullscreen={vm.isFullscreen}
        onToggleFullscreen={() => vm.setIsFullscreen(!vm.isFullscreen)}
        centerLat={vm.centerLat}
        centerLng={vm.centerLng}
      />

      <FarmPlotBanners mapMode={vm.mapMode} />

      <div className="relative rounded-2xl overflow-hidden border border-slate-300 shadow-inner bg-slate-900">
        <div
          ref={vm.mapContainerRef}
          style={{ height: vm.isFullscreen ? 'calc(100vh - 170px)' : '540px', width: '100%' }}
          className="z-0"
        />

        <FarmPlotMapOverlays
          mapMode={vm.mapMode}
          isDrawingMode={vm.isDrawingMode}
          drawnPoints={vm.drawnPoints}
          offlineCacheMessage={vm.offlineCacheMessage}
          onFitBounds={vm.handleFitBounds}
          onSaveDrawnPolygon={vm.handleSaveDrawnPolygon}
          onUndoDrawnPoint={() => vm.setDrawnPoints((prev) => prev.slice(0, -1))}
          onCancelDrawing={() => {
            vm.setIsDrawingMode(false);
            vm.setDrawnPoints([]);
          }}
        />

        {vm.activePlot && (
          <FarmPlotActiveCard
            activePlot={vm.activePlot}
            onClose={() => vm.setActivePlot(null)}
            isPlotInPhi={isPlotInPhi}
            onRedraw={() => {
              vm.setIsDrawingMode(true);
              vm.setDrawnPoints([]);
            }}
            onOpenVn2000={() => vm.setIsVn2000ModalOpen(true)}
            onSelectPlot={onSelectPlot}
          />
        )}
      </div>

      <FarmPlotMiniGrid
        units={units}
        selectedUnit={selectedUnit}
        onSelectUnit={onSelectUnit}
        allPlots={plots}
        filteredPlots={vm.filteredPlots}
        activePlot={vm.activePlot}
        onSelectPlotCard={vm.flyToPlot}
        isPlotInPhi={isPlotInPhi}
      />

      <Vn2000ConverterModal
        isOpen={vm.isVn2000ModalOpen}
        onClose={() => vm.setIsVn2000ModalOpen(false)}
        plotCode={vm.activePlot?.plot_code}
        nominalArea={vm.activePlot?.area}
        onApplyCoordinates={vm.handleApplyVn2000}
      />

      <PrintPucMapModal
        isOpen={vm.isPrintPucModalOpen}
        onClose={() => vm.setIsPrintPucModalOpen(false)}
        productionUnit={selectedUnit}
        plots={plots}
      />
    </div>
  );
};
