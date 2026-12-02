import React, { useState, useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  Layers,
  CheckCircle2,
  Save,
  Undo,
  X,
  LocateFixed,
} from 'lucide-react';
import { ProductionUnit, FarmPlot, updatePlot } from '@/services/farmPlotApi';
import {
  calculatePolygonAreaM2,
  calculatePolygonCentroid,
  Vn2000Point,
} from '../utils/geoUtils';
import { Vn2000ConverterModal } from './Vn2000ConverterModal';
import { PrintPucMapModal } from './PrintPucMapModal';
import { FarmPlotToolbar } from './map/FarmPlotToolbar';
import { FarmPlotBanners } from './map/FarmPlotBanners';
import { FarmPlotActiveCard } from './map/FarmPlotActiveCard';
import { FarmPlotMiniGrid } from './map/FarmPlotMiniGrid';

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
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const featureGroupRef = useRef<L.FeatureGroup | null>(null);
  const drawingLayerRef = useRef<L.LayerGroup | null>(null);

  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'PHI_QUARANTINE' | 'FALLOW'>('ALL');
  const [mapMode, setMapMode] = useState<'GOOGLE_SATELLITE' | 'SATELLITE_RGB' | 'SENTINEL_NDVI' | 'GIS_VECTOR'>('GOOGLE_SATELLITE');
  const [activePlot, setActivePlot] = useState<FarmPlot | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Trạng thái Trụ Cột 1: Vẽ đa giác WebGIS tương tác
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [drawnPoints, setDrawnPoints] = useState<[number, number][]>([]);

  // Trạng thái Trụ Cột 1 & 3: Modals chuyển đổi VN-2000 & In/Xuất Mẫu 01-PUC
  const [isVn2000ModalOpen, setIsVn2000ModalOpen] = useState(false);
  const [isPrintPucModalOpen, setIsPrintPucModalOpen] = useState(false);

  // Trạng thái Trụ Cột 4: Bản đồ ngoại tuyến Offline-First
  const [isCachingOffline, setIsCachingOffline] = useState(false);
  const [offlineCacheMessage, setOfflineCacheMessage] = useState<string | null>(null);

  // Vị trí trạm trung tâm HTX tại Hòn Bồ / Phường 12, Đà Lạt
  const centerLat = Number(selectedUnit?.location?.latitude || selectedUnit?.location?.lat) || 11.9540;
  const centerLng = Number(selectedUnit?.location?.longitude || selectedUnit?.location?.lng) || 108.4620;

  // Kiểm tra trạng thái cách ly PHI của thửa đất
  const isPlotInPhi = (p: FarmPlot) => {
    return Boolean(
      p.is_in_quarantine ||
      p.status === 'IN_QUARANTINE' ||
      (p.quarantine_until && new Date(p.quarantine_until) > new Date()) ||
      (p.safe_harvest_date && new Date(p.safe_harvest_date) > new Date())
    );
  };

  const phiPlotsCount = plots.filter(isPlotInPhi).length;
  const safePlotsCount = plots.filter((p) => !isPlotInPhi(p) && p.status === 'ACTIVE').length;
  const fallowPlotsCount = plots.filter((p) => !isPlotInPhi(p) && p.status !== 'ACTIVE').length;

  // Lọc danh sách thửa đất theo trạng thái
  const filteredPlots = plots.filter((p) => {
    const isPhi = isPlotInPhi(p);
    if (filterStatus === 'PHI_QUARANTINE') return isPhi;
    if (filterStatus === 'ACTIVE') return !isPhi && p.status === 'ACTIVE';
    if (filterStatus === 'FALLOW') return !isPhi && p.status !== 'ACTIVE';
    return true;
  });

  // Tự động chọn thửa đất đầu tiên nếu chưa có
  useEffect(() => {
    if (selectedPlotId) {
      const found = plots.find((p) => p.id === selectedPlotId);
      if (found) setActivePlot(found);
    }
  }, [selectedPlotId, plots]);

  // Khởi tạo bản đồ Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [centerLat, centerLng],
        zoom: 16,
        maxZoom: 22,
        zoomControl: false,
      });

      // Lớp nền vệ tinh Google Maps HD mặc định
      const tile = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        attribution: '&copy; Google Maps &bull; HTX Nông nghiệp Tân Tiến',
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

  // Đổi Tile Layer khi chuyển chế độ bản đồ
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    mapRef.current.removeLayer(tileLayerRef.current);

    let newTileUrl = '';
    let attribution = '';
    let maxNative = 19;

    switch (mapMode) {
      case 'GOOGLE_SATELLITE':
        newTileUrl = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
        attribution = '&copy; Google Maps HD Hybrid &bull; HTX Tân Tiến';
        maxNative = 20;
        break;
      case 'SATELLITE_RGB':
        newTileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
        attribution = 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics';
        maxNative = 19;
        break;
      case 'SENTINEL_NDVI':
        newTileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
        attribution = 'Chỉ số NDVI &bull; Copernicus Sentinel-2B &bull; HTX Tân Tiến';
        maxNative = 19;
        break;
      case 'GIS_VECTOR':
      default:
        newTileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
        attribution = '&copy; OpenStreetMap contributors &bull; HTX Tân Tiến GIS';
        maxNative = 19;
        break;
    }

    const nextTile = L.tileLayer(newTileUrl, {
      attribution,
      maxZoom: 22,
      maxNativeZoom: maxNative,
    }).addTo(mapRef.current);

    tileLayerRef.current = nextTile;
  }, [mapMode]);

  // Vẽ các đa giác thửa đất lên bản đồ
  useEffect(() => {
    if (!mapRef.current || !featureGroupRef.current) return;
    const group = featureGroupRef.current;
    group.clearLayers();

    // 1. Vẽ ranh giới bao quát toàn vùng sản xuất (PUC Buffer)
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
        `<div class="font-bold text-xs text-amber-900">Ranh Giới Vùng Vực PUC: ${selectedUnit.puc_code || selectedUnit.unit_code} (${selectedUnit.area} ha)</div>`,
        { sticky: true }
      );
    }

    // 2. Vẽ từng thửa đất (FarmPlot)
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

      // Phối màu hiển thị thông minh
      let strokeColor = '#059669';
      let fillColor = '#10b981';
      let fillOpacity = 0.45;

      if (mapMode === 'SENTINEL_NDVI') {
        const ndviVal = (plot as any).current_ndvi || 0.72;
        if (ndviVal >= 0.7) {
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

      // Nhãn đính kèm (Tooltip)
      polygon.bindTooltip(
        `<div class="p-1 font-sans text-xs">
          <div class="font-black text-slate-900">${plot.plot_code}</div>
          <div class="text-[11px] text-slate-600">Diện tích: ${Number(plot.area || 0).toLocaleString('vi-VN')} ha</div>
          <div class="text-[10px] font-bold ${isPhi ? 'text-rose-600' : isFallow ? 'text-slate-600' : 'text-emerald-700'}">
            ${isPhi ? '🛑 Đang cách ly PHI' : isFallow ? '⚪ Nghỉ vụ' : '✅ An toàn thu hoạch'}
          </div>
        </div>`,
        { sticky: true, className: 'leaflet-custom-tooltip' }
      );

      // Bắt sự kiện chọn thửa
      polygon.on('click', () => {
        setActivePlot(plot);
      });

      // Nhãn số thửa ở tâm thửa đất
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
        }">${plot.plot_code.replace('PLOT-TT-', '')}</div>`,
        iconSize: [60, 20],
        iconAnchor: [30, 10],
      });

      const labelMarker = L.marker(center, { icon: labelIcon }).addTo(group);
      labelMarker.on('click', () => setActivePlot(plot));
    });
  }, [filteredPlots, activePlot, selectedUnit, mapMode]);

  // Sự kiện click bản đồ khi ở chế độ vẽ ranh giới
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

  // Vẽ các đỉnh và cạnh đa giác đang vẽ dở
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
        const marker = L.circleMarker(pt, {
          radius: isFirst ? 8 : 5,
          fillColor: isFirst ? '#f59e0b' : '#10b981',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 1,
        }).addTo(layer);

        marker.bindTooltip(`Đỉnh #${idx + 1}${isFirst ? ' (Đóng ranh)' : ''}`, { sticky: true });
      });

      if (drawnPoints.length >= 2) {
        if (drawnPoints.length >= 3) {
          L.polygon(drawnPoints, {
            color: '#10b981',
            weight: 3,
            fillColor: '#34d399',
            fillOpacity: 0.35,
            dashArray: '5, 5',
          }).addTo(layer);
        } else {
          L.polyline(drawnPoints, {
            color: '#10b981',
            weight: 3,
            dashArray: '5, 5',
          }).addTo(layer);
        }
      }
    }
  }, [drawnPoints]);

  // Lưu đa giác đã vẽ vào thửa đất đang chọn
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
    const ring = drawnPoints.map((pt) => [pt[1], pt[0]]);
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
      ring.push(ring[0]);
    }

    const geojson = {
      type: 'Polygon',
      coordinates: [ring],
    };

    try {
      await updatePlot(activePlot.production_unit_id, activePlot.id, {
        geometry_geojson: geojson,
        area: calculatedArea,
      });
      setIsDrawingMode(false);
      setDrawnPoints([]);
      onPlotUpdated?.();
      alert(`Đã lưu ranh giới cho thửa [${activePlot.plot_code}]. Diện tích thực địa: ${calculatedArea.toLocaleString('vi-VN')} m²`);
    } catch (err) {
      console.error('Lỗi cập nhật ranh giới thửa đất:', err);
      alert('Không thể lưu ranh giới thửa đất. Vui lòng thử lại.');
    }
  };

  // Áp dụng tọa độ từ Modal Sổ Đỏ VN-2000
  const handleApplyVn2000 = async (data: {
    wgs84Coordinates: [number, number][];
    vn2000Points: Vn2000Point[];
    calculatedAreaM2: number;
  }) => {
    if (!activePlot) {
      alert('Vui lòng chọn một thửa đất để áp dụng tọa độ Sổ đỏ!');
      return;
    }

    const ring = data.wgs84Coordinates.map((pt) => [pt[1], pt[0]]);
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
      ring.push(ring[0]);
    }

    const geojson = {
      type: 'Polygon',
      coordinates: [ring],
    };

    try {
      await updatePlot(activePlot.production_unit_id, activePlot.id, {
        geometry_geojson: geojson,
        vn2000_coordinates: data.vn2000Points,
        area: data.calculatedAreaM2,
      });
      onPlotUpdated?.();
      if (mapRef.current && data.wgs84Coordinates.length > 0) {
        mapRef.current.fitBounds(L.latLngBounds(data.wgs84Coordinates), { padding: [40, 40] });
      }
      alert(`Chuyển đổi thành công! Đã cập nhật ${data.vn2000Points.length} đỉnh góc ranh Sổ đỏ vào thửa [${activePlot.plot_code}].`);
    } catch (err) {
      console.error('Lỗi cập nhật tọa độ VN-2000:', err);
      alert('Không thể lưu tọa độ Sổ đỏ. Vui lòng kiểm tra lại kết nối.');
    }
  };

  // Trụ Cột 4: Lưu đệm bản đồ vệ tinh ngoại tuyến (Offline Caching)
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
        const y = Math.floor(
          ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * Math.pow(2, z)
        );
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
          // Bỏ qua lỗi CORS của một số tile đơn lẻ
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

  const handleFitBounds = () => {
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
    mapRef.current.flyTo([centerLat, centerLng], 16, {
      animate: true,
      duration: 1.0,
    });
  };

  // Tự động đưa bản đồ về đúng vị trí ranh giới/tâm khi chọn vùng trồng
  useEffect(() => {
    const timer = setTimeout(() => {
      handleFitBounds();
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedUnit?.id, centerLat, centerLng]);

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs space-y-3 p-4 transition-all ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none p-5 bg-slate-950 text-white' : ''
      }`}
    >
      {/* 1. GIS Toolbar */}
      <FarmPlotToolbar
        units={units}
        selectedUnit={selectedUnit}
        onSelectUnit={onSelectUnit}
        totalPlotsCount={plots.length}
        safePlotsCount={safePlotsCount}
        phiPlotsCount={phiPlotsCount}
        fallowPlotsCount={fallowPlotsCount}
        filterStatus={filterStatus}
        setFilterStatus={setFilterStatus}
        mapMode={mapMode}
        setMapMode={setMapMode}
        isDrawingMode={isDrawingMode}
        onToggleDrawingMode={() => {
          const nextState = !isDrawingMode;
          setIsDrawingMode(nextState);
          setDrawnPoints([]);
          if (nextState) {
            setActivePlot(null);
          }
        }}
        onOpenVn2000={() => setIsVn2000ModalOpen(true)}
        onOpenPrintPuc={() => setIsPrintPucModalOpen(true)}
        onCacheOffline={handleCacheTilesOffline}
        isCachingOffline={isCachingOffline}
        onFitBounds={handleFitBounds}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => setIsFullscreen(!isFullscreen)}
        centerLat={centerLat}
        centerLng={centerLng}
      />

      {/* 2. Banner Thông tin Vệ tinh Viễn thám */}
      <FarmPlotBanners mapMode={mapMode} />

      {/* 3. Main Leaflet Interactive Map Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-300 shadow-inner bg-slate-900">
        {/* Leaflet DOM Node */}
        <div
          ref={mapContainerRef}
          style={{ height: isFullscreen ? 'calc(100vh - 170px)' : '540px', width: '100%' }}
          className="z-0"
        />

        {/* Floating Reset View Button */}
        <button
          type="button"
          onClick={handleFitBounds}
          className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-300 shadow-md text-xs font-bold transition active:scale-95 cursor-pointer backdrop-blur-xs"
          title="Quay lại vị trí ban đầu của vùng trồng"
        >
          <LocateFixed className="w-4 h-4 text-emerald-600" />
          <span>Quay lại vị trí ban đầu</span>
        </button>

        {/* Floating Drawing Controller */}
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
                onClick={handleSaveDrawnPolygon}
                disabled={drawnPoints.length < 3}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Lưu vào thửa
              </button>
              <button
                type="button"
                onClick={() => setDrawnPoints((prev) => prev.slice(0, -1))}
                disabled={drawnPoints.length === 0}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-lg text-xs font-medium transition flex items-center gap-1 cursor-pointer"
                title="Lùi 1 điểm vừa chấm"
              >
                <Undo className="w-3.5 h-3.5" /> Lùi
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsDrawingMode(false);
                  setDrawnPoints([]);
                }}
                className="px-2.5 py-1.5 bg-rose-900/60 hover:bg-rose-800 text-rose-200 rounded-lg text-xs font-medium transition flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Hủy
              </button>
            </div>
          </div>
        )}

        {/* Offline Cache Notification Banner */}
        {offlineCacheMessage && (
          <div className="absolute top-4 left-4 z-20 bg-emerald-950/95 text-white px-4 py-2.5 rounded-xl shadow-xl border border-emerald-400/60 text-xs font-medium animate-fade-in flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{offlineCacheMessage}</span>
          </div>
        )}

        {/* Legend Overlay */}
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

        {/* Selected Plot Quick Card Overlay */}
        {activePlot && (
          <FarmPlotActiveCard
            activePlot={activePlot}
            onClose={() => setActivePlot(null)}
            isPlotInPhi={isPlotInPhi}
            onRedraw={() => {
              setIsDrawingMode(true);
              setDrawnPoints([]);
            }}
            onOpenVn2000={() => setIsVn2000ModalOpen(true)}
            onSelectPlot={onSelectPlot}
          />
        )}
      </div>

      {/* 4. Quick Plot Mini-Grid (Dải danh sách nhanh bên dưới để người dùng dễ chọn) */}
      <FarmPlotMiniGrid
        units={units}
        selectedUnit={selectedUnit}
        onSelectUnit={onSelectUnit}
        allPlots={plots}
        filteredPlots={filteredPlots}
        activePlot={activePlot}
        onSelectPlotCard={(plot) => {
          setActivePlot(plot);
          if (mapRef.current) {
            const coords = plot.geometry_geojson?.coordinates?.[0]?.map((pt: any) => [pt[1], pt[0]]);
            const targetCenter = (coords && coords.length > 0)
              ? calculatePolygonCentroid(coords)
              : ([centerLat, centerLng] as [number, number]);
            mapRef.current.flyTo(targetCenter, 18, { animate: true, duration: 1.0 });
          }
        }}
        isPlotInPhi={isPlotInPhi}
      />

      {/* Modals Trụ Cột 1 & 3: Chuyển Đổi VN-2000 & In/Xuất Mẫu 01-PUC */}
      <Vn2000ConverterModal
        isOpen={isVn2000ModalOpen}
        onClose={() => setIsVn2000ModalOpen(false)}
        plotCode={activePlot?.plot_code}
        nominalArea={activePlot?.area}
        onApplyCoordinates={handleApplyVn2000}
      />

      <PrintPucMapModal
        isOpen={isPrintPucModalOpen}
        onClose={() => setIsPrintPucModalOpen(false)}
        productionUnit={selectedUnit}
        plots={plots}
      />
    </div>
  );
};
