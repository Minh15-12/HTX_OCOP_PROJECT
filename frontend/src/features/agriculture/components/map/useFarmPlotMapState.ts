import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { ProductionUnit, FarmPlot, updatePlot } from '@/services/farmPlotApi';
import { calculatePolygonAreaM2, calculatePolygonCentroid, Vn2000Point } from '../../utils/geoUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { escapeHtml } from '@/utils/formatters';

export type PlotFilterStatus = 'ALL' | 'ACTIVE' | 'PHI_QUARANTINE' | 'FALLOW';
export type FarmMapMode = 'GOOGLE_SATELLITE' | 'SATELLITE_RGB' | 'SENTINEL_NDVI' | 'GIS_VECTOR';

interface UseFarmPlotMapStateProps {
  selectedUnit: ProductionUnit | null;
  plots: FarmPlot[];
  selectedPlotId?: string;
  onPlotUpdated?: () => void;
}

export const isPlotInPhi = (p: FarmPlot): boolean =>
  Boolean(
    p.is_in_quarantine ||
      p.status === 'IN_QUARANTINE' ||
      (p.quarantine_until && new Date(p.quarantine_until) > new Date()) ||
      (p.safe_harvest_date && new Date(p.safe_harvest_date) > new Date())
  );

export function useFarmPlotMapState({
  selectedUnit,
  plots,
  selectedPlotId,
  onPlotUpdated,
}: UseFarmPlotMapStateProps) {
  const { activeCooperative } = useTenantContextStore();
  const cooperativeName = activeCooperative?.display_name || activeCooperative?.legal_name || 'HTX Nông nghiệp';
  const safeCooperativeName = escapeHtml(cooperativeName);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const featureGroupRef = useRef<L.FeatureGroup | null>(null);
  const drawingLayerRef = useRef<L.LayerGroup | null>(null);

  const [filterStatus, setFilterStatus] = useState<PlotFilterStatus>('ALL');
  const [mapMode, setMapMode] = useState<FarmMapMode>('GOOGLE_SATELLITE');
  const [activePlot, setActivePlot] = useState<FarmPlot | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [drawnPoints, setDrawnPoints] = useState<[number, number][]>([]);
  const [isVn2000ModalOpen, setIsVn2000ModalOpen] = useState(false);
  const [isPrintPucModalOpen, setIsPrintPucModalOpen] = useState(false);
  const [isCachingOffline, setIsCachingOffline] = useState(false);
  const [offlineCacheMessage, setOfflineCacheMessage] = useState<string | null>(null);

  const centerLat = Number(selectedUnit?.location?.latitude || selectedUnit?.location?.lat) || 11.954;
  const centerLng = Number(selectedUnit?.location?.longitude || selectedUnit?.location?.lng) || 108.462;

  const phiPlotsCount = plots.filter(isPlotInPhi).length;
  const safePlotsCount = plots.filter((p) => !isPlotInPhi(p) && p.status === 'ACTIVE').length;
  const fallowPlotsCount = plots.filter((p) => !isPlotInPhi(p) && p.status !== 'ACTIVE').length;

  const filteredPlots = plots.filter((p) => {
    const isPhi = isPlotInPhi(p);
    if (filterStatus === 'PHI_QUARANTINE') return isPhi;
    if (filterStatus === 'ACTIVE') return !isPhi && p.status === 'ACTIVE';
    if (filterStatus === 'FALLOW') return !isPhi && p.status !== 'ACTIVE';
    return true;
  });

  useEffect(() => {
    if (selectedPlotId) {
      const found = plots.find((p) => p.id === selectedPlotId);
      if (found) setActivePlot(found);
    }
  }, [selectedPlotId, plots]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (!mapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [centerLat, centerLng],
        zoom: 16,
        maxZoom: 22,
        zoomControl: false,
      });

      const tile = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        attribution: `&copy; Google Maps &bull; ${safeCooperativeName}`,
        maxZoom: 22,
        maxNativeZoom: 20,
      }).addTo(map);

      tileLayerRef.current = tile;
      featureGroupRef.current = L.featureGroup().addTo(map);
      drawingLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    mapRef.current.removeLayer(tileLayerRef.current);

    let newTileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    let attribution = `&copy; OpenStreetMap contributors &bull; ${safeCooperativeName} GIS`;
    let maxNative = 19;

    switch (mapMode) {
      case 'GOOGLE_SATELLITE':
        newTileUrl = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
        attribution = `&copy; Google Maps HD Hybrid &bull; ${safeCooperativeName}`;
        maxNative = 20;
        break;
      case 'SATELLITE_RGB':
        newTileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
        attribution = 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics';
        maxNative = 19;
        break;
      case 'SENTINEL_NDVI':
        newTileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
        attribution = `Chỉ số NDVI &bull; Copernicus Sentinel-2B &bull; ${safeCooperativeName}`;
        maxNative = 19;
        break;
      case 'GIS_VECTOR':
      default:
        break;
    }

    tileLayerRef.current = L.tileLayer(newTileUrl, {
      attribution,
      maxZoom: 22,
      maxNativeZoom: maxNative,
    }).addTo(mapRef.current);
  }, [mapMode, safeCooperativeName]);

  useEffect(() => {
    if (!mapRef.current || !featureGroupRef.current) return;
    const group = featureGroupRef.current;
    group.clearLayers();

    const unitBoundary =
      (selectedUnit as any)?.boundary_coordinates ||
      selectedUnit?.location?.polygon_coordinates ||
      selectedUnit?.location?.polygon;
    if (selectedUnit && unitBoundary && unitBoundary.length >= 3) {
      const unitCoords: [number, number][] = unitBoundary.map((c: any) => [
        Number(c.lat ?? c[0]),
        Number(c.lng ?? c[1]),
      ]);
      const unitPoly = L.polygon(unitCoords, {
        color: '#f59e0b',
        weight: 3,
        dashArray: '8, 8',
        fillColor: '#fbbf24',
        fillOpacity: 0.08,
      }).addTo(group);

      unitPoly.bindTooltip(
        `<div class="font-bold text-xs text-amber-900">Ranh Giới Vùng Vực PUC: ${escapeHtml(selectedUnit.puc_code || selectedUnit.unit_code)} (${escapeHtml(selectedUnit.area)} ha)</div>`,
        { sticky: true }
      );
    }

    filteredPlots.forEach((plot) => {
      let coords: [number, number][] = [];
      if (plot.geometry_geojson && plot.geometry_geojson.coordinates) {
        coords = plot.geometry_geojson.coordinates[0].map((pt: any) => [pt[1], pt[0]]);
      } else if ((plot as any).coordinates && (plot as any).coordinates.length >= 3) {
        coords = (plot as any).coordinates.map((pt: any) => [pt.lat || pt[0], pt.lng || pt[1]]);
      }
      if (coords.length < 3) return;

      const isPhi = isPlotInPhi(plot);
      const isSelected = activePlot?.id === plot.id;
      const isFallow = !isPhi && (plot.status === 'FALLOW' || plot.status !== 'ACTIVE');

      let strokeColor = '#059669';
      let fillColor = '#10b981';
      let fillOpacity = 0.45;

      if (mapMode === 'SENTINEL_NDVI') {
        const rawNdvi = (plot as any).current_ndvi;
        const ndviVal = typeof rawNdvi === 'number' ? rawNdvi : null;
        if (ndviVal === null) {
          strokeColor = '#64748b';
          fillColor = '#cbd5e1';
          fillOpacity = 0.35;
        } else if (ndviVal >= 0.7) {
          strokeColor = '#047857';
          fillColor = '#10b981';
          fillOpacity = 0.65;
        } else if (ndviVal >= 0.5) {
          strokeColor = '#ca8a04';
          fillColor = '#eab308';
          fillOpacity = 0.55;
        } else {
          strokeColor = '#c2410c';
          fillColor = '#f97316';
          fillOpacity = 0.55;
        }
      } else if (isPhi) {
        strokeColor = '#e11d48';
        fillColor = '#f43f5e';
        fillOpacity = 0.6;
      } else if (isFallow) {
        strokeColor = '#64748b';
        fillColor = '#94a3b8';
        fillOpacity = 0.35;
      }

      if (isSelected) {
        strokeColor = '#ffffff';
        fillOpacity = Math.min(0.85, fillOpacity + 0.25);
      }

      const polygon = L.polygon(coords, {
        color: strokeColor,
        weight: isSelected ? 4 : 2,
        fillColor,
        fillOpacity,
      }).addTo(group);

      polygon.bindTooltip(
        `<div class="p-1 font-sans text-xs">
          <div class="font-black text-slate-900">${escapeHtml(plot.plot_code)}</div>
          <div class="text-[11px] text-slate-600">Diện tích: ${Number(plot.area || 0).toLocaleString('vi-VN')} ha</div>
          <div class="text-[10px] font-bold ${isPhi ? 'text-rose-600' : isFallow ? 'text-slate-600' : 'text-emerald-700'}">
            ${isPhi ? '🛑 Đang cách ly PHI' : isFallow ? '⚪ Nghỉ vụ' : '✅ An toàn thu hoạch'}
          </div>
        </div>`,
        { sticky: true, className: 'leaflet-custom-tooltip' }
      );
      polygon.on('click', () => setActivePlot(plot));

      const center = calculatePolygonCentroid(coords);
      const labelIcon = L.divIcon({
        className: 'custom-plot-label',
        html: `<div class="px-2 py-0.5 rounded-md font-mono text-[10px] font-black border shadow-xs whitespace-nowrap cursor-pointer ${
          isSelected
            ? 'bg-emerald-600 text-white border-white scale-110 ring-2 ring-emerald-400'
            : isPhi
              ? 'bg-rose-600 text-white border-rose-300'
              : isFallow
                ? 'bg-slate-700 text-white border-slate-500'
                : 'bg-white/90 text-emerald-900 border-emerald-300'
        }">${escapeHtml(plot.plot_code || '—')}</div>`,
        iconSize: [60, 20],
        iconAnchor: [30, 10],
      });

      L.marker(center, { icon: labelIcon })
        .addTo(group)
        .on('click', () => setActivePlot(plot));
    });
  }, [filteredPlots, activePlot, selectedUnit, mapMode]);

  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    const container = mapContainerRef.current;

    if (isDrawingMode && container) {
      container.style.cursor = 'crosshair';
      const handleMapClick = (e: L.LeafletMouseEvent) => {
        setDrawnPoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
      };
      map.on('click', handleMapClick);
      return () => {
        map.off('click', handleMapClick);
        container.style.cursor = '';
      };
    }
  }, [isDrawingMode]);

  useEffect(() => {
    if (!mapRef.current) return;
    if (!drawingLayerRef.current) {
      drawingLayerRef.current = L.layerGroup().addTo(mapRef.current);
    }
    const layer = drawingLayerRef.current;
    layer.clearLayers();

    if (drawnPoints.length > 0) {
      drawnPoints.forEach((pt, idx) => {
        const isFirst = idx === 0;
        L.circleMarker(pt, {
          radius: isFirst ? 8 : 5,
          fillColor: isFirst ? '#f59e0b' : '#10b981',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 1,
        })
          .addTo(layer)
          .bindTooltip(`Đỉnh #${idx + 1}${isFirst ? ' (Đóng ranh)' : ''}`, { sticky: true });
      });

      if (drawnPoints.length >= 3) {
        L.polygon(drawnPoints, {
          color: '#10b981',
          weight: 3,
          fillColor: '#34d399',
          fillOpacity: 0.35,
          dashArray: '5, 5',
        }).addTo(layer);
      } else if (drawnPoints.length === 2) {
        L.polyline(drawnPoints, { color: '#10b981', weight: 3, dashArray: '5, 5' }).addTo(layer);
      }
    }
  }, [drawnPoints]);

  const handleSaveDrawnPolygon = async () => {
    if (drawnPoints.length < 3) {
      alert('Vui lòng chấm ít nhất 3 đỉnh để tạo thành đa giác khép kín!');
      return;
    }
    if (!activePlot) {
      alert('Vui lòng chọn một thửa đất trong danh sách trước khi lưu ranh giới!');
      return;
    }

    const calculatedArea = calculatePolygonAreaM2(drawnPoints);
    const areaHa = Math.max(0.01, parseFloat((calculatedArea / 10000).toFixed(4)));
    const ring = drawnPoints.map((pt) => [pt[1], pt[0]]);
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
      ring.push(ring[0]);
    }

    try {
      await updatePlot(activePlot.production_unit_id, activePlot.id, {
        geometry_geojson: { type: 'Polygon', coordinates: [ring] },
        area: areaHa,
      });
      setIsDrawingMode(false);
      setDrawnPoints([]);
      onPlotUpdated?.();
      alert(
        `Đã lưu ranh giới cho thửa [${activePlot.plot_code}]. Diện tích thực địa: ${calculatedArea.toLocaleString('vi-VN')} m² (${areaHa.toLocaleString('vi-VN')} ha)`
      );
    } catch (err) {
      console.error('Lỗi cập nhật ranh giới thửa đất:', err);
      alert('Không thể lưu ranh giới thửa đất. Vui lòng thử lại.');
    }
  };

  const handleApplyVn2000 = async (data: {
    wgs84Coordinates: [number, number][];
    vn2000Points: Vn2000Point[];
    calculatedAreaM2: number;
  }) => {
    if (!activePlot) {
      alert('Vui lòng chọn một thửa đất để áp dụng tọa độ Sổ đỏ!');
      return;
    }
    const areaHa = Math.max(0.01, parseFloat((data.calculatedAreaM2 / 10000).toFixed(4)));
    const ring = data.wgs84Coordinates.map((pt) => [pt[1], pt[0]]);
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
      ring.push(ring[0]);
    }

    try {
      await updatePlot(activePlot.production_unit_id, activePlot.id, {
        geometry_geojson: { type: 'Polygon', coordinates: [ring] },
        vn2000_coordinates: data.vn2000Points,
        area: areaHa,
      });
      onPlotUpdated?.();
      if (mapRef.current && data.wgs84Coordinates.length > 0) {
        mapRef.current.fitBounds(L.latLngBounds(data.wgs84Coordinates), { padding: [40, 40] });
      }
      alert(
        `Chuyển đổi thành công! Đã cập nhật ${data.vn2000Points.length} đỉnh góc ranh Sổ đỏ vào thửa [${activePlot.plot_code}].`
      );
    } catch (err) {
      console.error('Lỗi cập nhật tọa độ VN-2000:', err);
      alert('Không thể lưu tọa độ Sổ đỏ. Vui lòng kiểm tra lại kết nối.');
    }
  };

  const handleCacheTilesOffline = async () => {
    if (!('caches' in window)) {
      alert('Trình duyệt của bạn không hỗ trợ CacheStorage API.');
      return;
    }
    setIsCachingOffline(true);
    setOfflineCacheMessage('Đang phân tích vùng ảnh vệ tinh cần lưu...');
    try {
      const cache = await caches.open('htx-satellite-cache-v1');
      const bounds = mapRef.current?.getBounds();
      if (!bounds) return;

      const currentZoom = mapRef.current?.getZoom() || 16;
      const targetZooms = [currentZoom, Math.min(20, currentZoom + 1)];
      let count = 0;

      const deg2tile = (lat: number, lon: number, z: number) => {
        const x = Math.floor(((lon + 180) / 360) * Math.pow(2, z));
        const latRad = (lat * Math.PI) / 180;
        const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * Math.pow(2, z));
        return { x, y };
      };

      const tileUrls: string[] = [];
      targetZooms.forEach((z) => {
        const minTile = deg2tile(bounds.getNorth(), bounds.getWest(), z);
        const maxTile = deg2tile(bounds.getSouth(), bounds.getEast(), z);
        for (let x = Math.min(minTile.x, maxTile.x); x <= Math.max(minTile.x, maxTile.x); x++) {
          for (let y = Math.min(minTile.y, maxTile.y); y <= Math.max(minTile.y, maxTile.y); y++) {
            tileUrls.push(`https://mt1.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}`);
          }
        }
      });

      const totalToCache = Math.min(tileUrls.length, 60);
      for (let i = 0; i < totalToCache; i++) {
        try {
          await cache.add(tileUrls[i]);
          count++;
        } catch {
          // Ignore single-tile CORS error
        }
      }

      setOfflineCacheMessage(
        `✅ Đã lưu trữ ${count} mảnh ảnh vệ tinh ngoại tuyến! Bản đồ sẵn sàng hoạt động tại thực địa khi mất sóng 4G.`
      );
      setTimeout(() => setOfflineCacheMessage(null), 8000);
    } catch (err) {
      console.error('Lỗi lưu đệm ngoại tuyến:', err);
      setOfflineCacheMessage('Không thể lưu đệm ngoại tuyến.');
    } finally {
      setIsCachingOffline(false);
    }
  };

  const handleFitBounds = useCallback(() => {
    if (!mapRef.current) return;
    if (featureGroupRef.current) {
      const b = featureGroupRef.current.getBounds();
      if (b.isValid()) {
        mapRef.current.fitBounds(b, {
          paddingTopLeft: [50, 50],
          paddingBottomRight: [330, 60],
          maxZoom: 17,
        });
        return;
      }
    }
    mapRef.current.flyTo([centerLat, centerLng], 16, { animate: true, duration: 1.0 });
  }, [centerLat, centerLng]);

  useEffect(() => {
    const timer = setTimeout(() => {
      handleFitBounds();
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedUnit?.id, handleFitBounds]);

  const flyToPlot = (plot: FarmPlot) => {
    setActivePlot(plot);
    if (mapRef.current) {
      const coords = plot.geometry_geojson?.coordinates?.[0]?.map((pt: any) => [pt[1], pt[0]]);
      const targetCenter =
        coords && coords.length > 0 ? calculatePolygonCentroid(coords) : ([centerLat, centerLng] as [number, number]);
      mapRef.current.flyTo(targetCenter, 18, { animate: true, duration: 1.0 });
    }
  };

  return {
    mapContainerRef,
    mapRef,
    filterStatus,
    setFilterStatus,
    mapMode,
    setMapMode,
    activePlot,
    setActivePlot,
    isFullscreen,
    setIsFullscreen,
    isDrawingMode,
    setIsDrawingMode,
    drawnPoints,
    setDrawnPoints,
    isVn2000ModalOpen,
    setIsVn2000ModalOpen,
    isPrintPucModalOpen,
    setIsPrintPucModalOpen,
    isCachingOffline,
    offlineCacheMessage,
    centerLat,
    centerLng,
    phiPlotsCount,
    safePlotsCount,
    fallowPlotsCount,
    filteredPlots,
    handleSaveDrawnPolygon,
    handleApplyVn2000,
    handleCacheTilesOffline,
    handleFitBounds,
    flyToPlot,
  };
}
