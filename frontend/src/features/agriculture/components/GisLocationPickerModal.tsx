import React from 'react';
import 'leaflet/dist/leaflet.css';
import { calculatePolygonCentroid } from '../utils/geoUtils';
import { GisPickerFooter } from './gis/GisPickerFooter';
import { GisPickerHeaderToolbar } from './gis/GisPickerHeaderToolbar';
import { GisSearchOverlay } from './gis/GisSearchOverlay';
import { useGisLocationPickerMap } from './gis/useGisLocationPickerMap';

export interface GisPickerResult {
  lat?: number;
  lng?: number;
  polygon?: [number, number][]; // [lat, lng][]
  areaM2?: number;
  areaHa?: number;
}

interface GisLocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (result: GisPickerResult) => void;
  title?: string;
  initialCoordinates?: { lat: number; lng: number } | null;
  initialPolygon?: [number, number][];
  parentPolygon?: [number, number][];
  siblingPolygons?: Array<{ label: string; polygon: [number, number][] }>;
  parentCenter?: { lat: number; lng: number } | null;
  parentAddress?: string;
  mode?: 'point' | 'polygon' | 'both';
  unitName?: string;
}

export const GisLocationPickerModal: React.FC<GisLocationPickerModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Bản Đồ WebGIS: Định Vị & Vẽ Ranh Giới',
  initialCoordinates,
  initialPolygon = [],
  parentPolygon = [],
  siblingPolygons = [],
  parentCenter = null,
  parentAddress = '',
  mode = 'both',
  unitName,
}) => {
  const gis = useGisLocationPickerMap({
    isOpen,
    initialCoordinates,
    initialPolygon,
    parentPolygon,
    siblingPolygons,
    parentCenter,
    parentAddress,
    unitName,
  });

  const handleConfirm = () => {
    let finalPin = gis.centerPin;
    if (!finalPin && gis.polygonPoints.length >= 3) {
      const centroid = calculatePolygonCentroid(gis.polygonPoints);
      finalPin = { lat: centroid[0], lng: centroid[1] };
    }

    if (mode === 'point' && !finalPin) {
      alert('Vui lòng chọn tọa độ tâm trên bản đồ!');
      return;
    }

    onConfirm({
      lat: finalPin?.lat,
      lng: finalPin?.lng,
      polygon: gis.polygonPoints.length >= 3 ? gis.polygonPoints : undefined,
      areaM2: gis.liveAreaM2 > 0 ? gis.liveAreaM2 : undefined,
      areaHa: gis.liveAreaHa > 0 ? gis.liveAreaHa : undefined,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-2 sm:p-4 backdrop-blur-xs animate-fade-in text-[13px]">
      <div
        className={`relative flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 ${
          gis.isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-5xl h-[88vh]'
        }`}
      >
        <GisPickerHeaderToolbar
          title={title}
          hasParentPolygon={parentPolygon.length >= 3}
          unitName={unitName}
          mode={mode}
          mapLayer={gis.mapLayer}
          onSelectLayer={gis.setMapLayer}
          activeTool={gis.activeTool}
          onSelectTool={gis.setActiveTool}
          polygonCount={gis.polygonPoints.length}
          isFullscreen={gis.isFullscreen}
          onToggleFullscreen={() => gis.setIsFullscreen(!gis.isFullscreen)}
          onClose={onClose}
          isGettingGps={gis.isGettingGps}
          onGetCurrentLocation={gis.handleGetCurrentLocation}
          onUndoPoint={gis.handleUndoPoint}
          onClearPolygon={gis.handleClearPolygon}
        />

        <div className="relative flex-1 w-full bg-slate-950 overflow-hidden">
          <div ref={gis.mapContainerRef} className="w-full h-full" />

          <GisSearchOverlay
            searchContainerRef={gis.searchContainerRef}
            searchQuery={gis.searchQuery}
            onChangeSearchQuery={(q) => {
              gis.setSearchQuery(q);
              gis.setSearchError(null);
              if (gis.showPresetsDropdown) gis.setShowPresetsDropdown(false);
            }}
            isSearching={gis.isSearching}
            searchResults={gis.searchResults}
            showResultsDropdown={gis.showResultsDropdown}
            onClearSearch={() => {
              gis.setSearchQuery('');
              gis.setSearchResults([]);
              gis.setShowResultsDropdown(false);
              gis.setSearchError(null);
            }}
            showPresetsDropdown={gis.showPresetsDropdown}
            onTogglePresetsDropdown={() => {
              gis.setShowPresetsDropdown(!gis.showPresetsDropdown);
              gis.setShowResultsDropdown(false);
            }}
            searchError={gis.searchError}
            searchNotification={gis.searchNotification}
            isGuideVisible={gis.isGuideVisible}
            onSetGuideVisible={gis.setIsGuideVisible}
            activeTool={gis.activeTool}
            onExecuteSearch={() => gis.handleExecuteSearch()}
            onResetView={gis.handleResetView}
            onGoToLocation={gis.goToLocation}
          />
        </div>

        <GisPickerFooter
          centerPin={gis.centerPin}
          polygonCount={gis.polygonPoints.length}
          liveAreaM2={gis.liveAreaM2}
          liveAreaHa={gis.liveAreaHa}
          onClose={onClose}
          onConfirm={handleConfirm}
        />
      </div>
    </div>
  );
};
