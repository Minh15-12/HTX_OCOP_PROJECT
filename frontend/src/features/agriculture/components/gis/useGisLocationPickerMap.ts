import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { calculatePolygonAreaM2, calculatePolygonCentroid } from '../../utils/geoUtils';
import { parseCoordinates } from '../../utils/gisPickerHelpers';
import { escapeHtml } from '@/utils/formatters';

export type MapLayerType = 'GOOGLE_SATELLITE' | 'ESRI_SATELLITE' | 'OSM';
export type GisToolType = 'PIN' | 'POLYGON';

export interface GisSearchResultItem {
  id: string;
  name: string;
  display_name: string;
  lat: number;
  lng: number;
  type?: string;
}

interface UseGisLocationPickerMapProps {
  isOpen: boolean;
  initialCoordinates?: { lat: number; lng: number } | null;
  initialPolygon?: [number, number][];
  parentPolygon?: [number, number][];
  siblingPolygons?: Array<{ label: string; polygon: [number, number][] }>;
  parentCenter?: { lat: number; lng: number } | null;
  parentAddress?: string;
  unitName?: string;
}

export function useGisLocationPickerMap({
  isOpen,
  initialCoordinates,
  initialPolygon = [],
  parentPolygon = [],
  siblingPolygons = [],
  parentCenter = null,
  parentAddress = '',
  unitName,
}: UseGisLocationPickerMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layersGroupRef = useRef<L.FeatureGroup | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const [mapLayer, setMapLayer] = useState<MapLayerType>('GOOGLE_SATELLITE');
  const [activeTool, setActiveTool] = useState<GisToolType>('POLYGON');
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const [centerPin, setCenterPin] = useState<{ lat: number; lng: number } | null>(initialCoordinates || null);
  const [polygonPoints, setPolygonPoints] = useState<[number, number][]>(
    initialPolygon.length >= 3 ? initialPolygon : []
  );
  const [isGettingGps, setIsGettingGps] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GisSearchResultItem[]>([]);
  const [showResultsDropdown, setShowResultsDropdown] = useState(false);
  const [showPresetsDropdown, setShowPresetsDropdown] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchNotification, setSearchNotification] = useState<string | null>(null);
  const [isGuideVisible, setIsGuideVisible] = useState(true);

  const defaultCenterLat = initialCoordinates?.lat || initialPolygon[0]?.[0] || parentCenter?.lat || 11.954;
  const defaultCenterLng = initialCoordinates?.lng || initialPolygon[0]?.[1] || parentCenter?.lng || 108.462;

  const liveAreaM2 = polygonPoints.length >= 3 ? calculatePolygonAreaM2(polygonPoints) : 0;
  const liveAreaHa = parseFloat((liveAreaM2 / 10000).toFixed(4));

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowResultsDropdown(false);
        setShowPresetsDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setPolygonPoints(initialPolygon && initialPolygon.length >= 3 ? initialPolygon : []);
      setCenterPin(initialCoordinates || null);
      setActiveTool('POLYGON');
      setSearchQuery('');
      setSearchResults([]);
      setShowResultsDropdown(false);
      setShowPresetsDropdown(false);
      setSearchError(null);
      setSearchNotification(null);
    }
  }, [isOpen, initialPolygon, initialCoordinates]);

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (!mapContainerRef.current || mapRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: [defaultCenterLat, defaultCenterLng],
        zoom: 17,
        minZoom: 5,
        maxZoom: 20,
        zoomControl: false,
        attributionControl: false,
      });

      mapRef.current = map;
      layersGroupRef.current = L.featureGroup().addTo(map);
      L.control.zoom({ position: 'topright' }).addTo(map);

      tileLayerRef.current = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        maxNativeZoom: 20,
      }).addTo(map);

      if (initialPolygon.length >= 3) {
        map.fitBounds(L.latLngBounds(initialPolygon), { padding: [50, 50] });
      } else if (parentPolygon.length >= 3) {
        map.fitBounds(L.latLngBounds(parentPolygon), { padding: [50, 50] });
      } else if (!initialCoordinates && !parentCenter && parentAddress && parentAddress.trim().length > 3) {
        fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(parentAddress)}&countrycodes=vn&limit=1`
        )
          .then((r) => r.json())
          .then((data) => {
            if (Array.isArray(data) && data.length > 0 && mapRef.current) {
              mapRef.current.flyTo([parseFloat(data[0].lat), parseFloat(data[0].lon)], 15, {
                animate: true,
                duration: 1.0,
              });
            }
          })
          .catch(() => {});
      }

      map.invalidateSize();
      setMapInstance(map);
    }, 150);

    return () => {
      clearTimeout(timer);
      setMapInstance(null);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layersGroupRef.current = null;
        tileLayerRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (mapRef.current) {
      setTimeout(() => {
        mapRef.current?.invalidateSize();
      }, 200);
    }
  }, [isFullscreen]);

  // 2. Tile layer switch
  useEffect(() => {
    if (!mapRef.current) return;
    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current);
    }

    let url = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
    let maxNativeZoom = 20;

    if (mapLayer === 'ESRI_SATELLITE') {
      url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      maxNativeZoom = 17;
    } else if (mapLayer === 'OSM') {
      url = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      maxNativeZoom = 19;
    }

    tileLayerRef.current = L.tileLayer(url, { maxZoom: 20, maxNativeZoom }).addTo(mapRef.current);
    tileLayerRef.current.bringToBack();
  }, [mapLayer]);

  // 3. Map click handler
  useEffect(() => {
    if (!mapInstance) return;
    const map = mapInstance;
    const container = map.getContainer();
    container.style.cursor = 'crosshair';

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      const lat = parseFloat(e.latlng.lat.toFixed(7));
      const lng = parseFloat(e.latlng.lng.toFixed(7));

      if (activeTool === 'PIN') {
        setCenterPin({ lat, lng });
      } else if (activeTool === 'POLYGON') {
        setPolygonPoints((prev) => {
          const next = [...prev, [lat, lng] as [number, number]];
          if (!centerPin && next.length >= 3) {
            const centroid = calculatePolygonCentroid(next);
            setCenterPin({ lat: centroid[0], lng: centroid[1] });
          }
          return next;
        });
      }
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
      container.style.cursor = '';
    };
  }, [mapInstance, activeTool, centerPin]);

  // 4. Render polygons & markers
  useEffect(() => {
    if (!mapRef.current || !layersGroupRef.current) return;
    const group = layersGroupRef.current;
    group.clearLayers();

    if (parentPolygon && parentPolygon.length >= 3) {
      const parentPoly = L.polygon(parentPolygon, {
        color: '#f59e0b',
        weight: 3,
        dashArray: '8, 6',
        fillColor: '#f59e0b',
        fillOpacity: 0.08,
      }).addTo(group);
      parentPoly.bindTooltip(
        `<div style="font-family:sans-serif;font-size:11px;font-weight:bold;color:#b45309;">📍 Khung ranh giới Vùng trồng: ${escapeHtml(unitName || 'Vùng cha')}</div>`,
        { sticky: true }
      );
    }

    if (siblingPolygons && siblingPolygons.length > 0) {
      siblingPolygons.forEach((sib) => {
        if (sib.polygon && sib.polygon.length >= 3) {
          const sibPoly = L.polygon(sib.polygon, {
            color: '#3b82f6',
            weight: 2,
            fillColor: '#60a5fa',
            fillOpacity: 0.18,
          }).addTo(group);
          sibPoly.bindTooltip(
            `<div style="font-family:sans-serif;font-size:11px;font-weight:bold;color:#1d4ed8;">🗺️ Thửa đã vẽ: ${escapeHtml(sib.label)}</div>`,
            { sticky: true }
          );
        }
      });
    }

    if (polygonPoints.length > 0) {
      polygonPoints.forEach((pt, idx) => {
        const isFirst = idx === 0;
        const vertexIcon = L.divIcon({
          className: 'polygon-vertex-pin',
          html: `<div style="width:${isFirst ? 18 : 14}px;height:${isFirst ? 18 : 14}px;border-radius:50%;background:${isFirst ? '#f59e0b' : '#10b981'};border:2px solid #ffffff;box-shadow:0 0 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:9px;font-weight:bold;">${idx + 1}</div>`,
          iconSize: [isFirst ? 18 : 14, isFirst ? 18 : 14],
          iconAnchor: [isFirst ? 9 : 7, isFirst ? 9 : 7],
        });

        const marker = L.marker(pt, { icon: vertexIcon, draggable: true }).addTo(group);
        marker.bindTooltip(
          `Đỉnh #${idx + 1}${isFirst ? ' (Điểm mốc đầu)' : ''} • Kéo để chỉnh • Chuột phải để xóa`,
          { sticky: true }
        );
        marker.on('dragend', (ev: L.LeafletEvent) => {
          const latLng = (ev.target as L.Marker).getLatLng();
          setPolygonPoints((prev) =>
            prev.map((p, i) =>
              i === idx ? [parseFloat(latLng.lat.toFixed(7)), parseFloat(latLng.lng.toFixed(7))] : p
            )
          );
        });
        marker.on('contextmenu', (ev: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(ev);
          setPolygonPoints((prev) => prev.filter((_, i) => i !== idx));
        });
      });

      if (polygonPoints.length >= 3) {
        const poly = L.polygon(polygonPoints, {
          color: '#10b981',
          weight: 3.5,
          fillColor: '#34d399',
          fillOpacity: 0.38,
        }).addTo(group);
        poly.bindTooltip(
          `<div style="font-family:sans-serif;font-size:12px;font-weight:bold;color:#047857;">📐 Diện tích đo đạc: ${liveAreaM2.toLocaleString('vi-VN')} m² (${liveAreaHa} ha)</div>`,
          { sticky: true }
        );
      } else if (polygonPoints.length === 2) {
        L.polyline(polygonPoints, { color: '#10b981', weight: 3, dashArray: '5, 5' }).addTo(group);
      }
    }

    if (centerPin) {
      const pinIcon = L.divIcon({
        className: 'center-pin-marker',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-100%);"><div style="background:#ef4444;color:#ffffff;padding:2px 8px;border-radius:12px;font-size:10.5px;font-weight:bold;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.3);border:1.5px solid #ffffff;display:flex;align-items:center;gap:3px;"><span>📍 Tọa độ tâm</span></div><div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #ef4444;"></div></div>`,
        iconSize: [80, 30],
        iconAnchor: [40, 30],
      });

      const pinMarker = L.marker([centerPin.lat, centerPin.lng], { icon: pinIcon }).addTo(group);
      pinMarker.bindTooltip(
        `<div style="font-family:sans-serif;font-size:11px;"><strong>Tọa độ tâm WGS-84:</strong><br/>Vĩ độ (Lat): ${centerPin.lat.toFixed(6)}°<br/>Kinh độ (Lng): ${centerPin.lng.toFixed(6)}°</div>`,
        { sticky: true }
      );
    }
  }, [mapInstance, polygonPoints, centerPin, parentPolygon, siblingPolygons, unitName, liveAreaM2, liveAreaHa]);

  // Ctrl+Z shortcut
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && activeTool === 'POLYGON') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        setPolygonPoints((prev) => prev.slice(0, prev.length - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTool]);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Trình duyệt không hỗ trợ Geolocation.');
      return;
    }
    setIsGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsGettingGps(false);
        const lat = parseFloat(pos.coords.latitude.toFixed(7));
        const lng = parseFloat(pos.coords.longitude.toFixed(7));
        setCenterPin({ lat, lng });
        mapRef.current?.flyTo([lat, lng], 18, { animate: true, duration: 1.2 });
      },
      (err) => {
        setIsGettingGps(false);
        console.warn('Geolocation error:', err);
        alert('Không thể lấy tọa độ GPS từ thiết bị. Vui lòng cấp quyền truy cập vị trí trên trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const goToLocation = useCallback((lat: number, lng: number, label: string, zoomLevel = 17) => {
    if (mapRef.current) {
      mapRef.current.flyTo([lat, lng], zoomLevel, { animate: true, duration: 1.4 });
      setSearchNotification(`Đã bay tới: ${label}`);
      setShowResultsDropdown(false);
      setShowPresetsDropdown(false);
      setTimeout(() => setSearchNotification(null), 4000);
    }
  }, []);

  const handleExecuteSearch = async (queryText?: string) => {
    const query = (queryText !== undefined ? queryText : searchQuery).trim();
    if (!query) return;

    setShowPresetsDropdown(false);

    const coords = parseCoordinates(query);
    if (coords) {
      goToLocation(
        coords.lat,
        coords.lng,
        `Tọa độ GPS [${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}]`,
        18
      );
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=vn&limit=6&addressdetails=1`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'vi,en;q=0.9' } });
      if (!res.ok) throw new Error('Không thể kết nối đến máy chủ bản đồ');
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setSearchError(`Không tìm thấy địa điểm "${query}". Bạn có thể dán tọa độ GPS hoặc thử tên xã/huyện.`);
        setSearchResults([]);
        setShowResultsDropdown(true);
      } else {
        setSearchResults(
          data.map((item: any) => ({
            id: String(item.place_id || Math.random()),
            name: item.name || item.display_name.split(',')[0],
            display_name: item.display_name,
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon),
            type: item.type || item.class,
          }))
        );
        setShowResultsDropdown(true);
      }
    } catch (err) {
      console.error('Lỗi tìm kiếm WebGIS:', err);
      setSearchError('Lỗi kết nối khi tìm kiếm. Hãy thử dán tọa độ GPS trực tiếp.');
      setShowResultsDropdown(true);
    } finally {
      setIsSearching(false);
    }
  };

  const handleResetView = () => {
    if (mapRef.current) {
      mapRef.current.flyTo([defaultCenterLat, defaultCenterLng], 17, { animate: true, duration: 1.2 });
      setSearchNotification('Đã quay về vị trí ban đầu của vùng trồng');
      setTimeout(() => setSearchNotification(null), 3000);
    }
  };

  const handleUndoPoint = () => setPolygonPoints((prev) => prev.slice(0, prev.length - 1));
  const handleClearPolygon = () => {
    if (confirm('Bạn có chắc muốn xóa toàn bộ các điểm ranh giới đã vẽ?')) {
      setPolygonPoints([]);
    }
  };

  return {
    mapContainerRef,
    searchContainerRef,
    mapLayer,
    setMapLayer,
    activeTool,
    setActiveTool,
    centerPin,
    polygonPoints,
    isGettingGps,
    isFullscreen,
    setIsFullscreen,
    liveAreaM2,
    liveAreaHa,
    searchQuery,
    setSearchQuery,
    isSearching,
    searchResults,
    setSearchResults,
    showResultsDropdown,
    setShowResultsDropdown,
    showPresetsDropdown,
    setShowPresetsDropdown,
    searchError,
    setSearchError,
    searchNotification,
    isGuideVisible,
    setIsGuideVisible,
    handleGetCurrentLocation,
    handleUndoPoint,
    handleClearPolygon,
    goToLocation,
    handleExecuteSearch,
    handleResetView,
  };
}
