import React, { useState, useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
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
  CheckCircle2,
  Navigation,
  Layers,
  Info,
  Search,
  Loader2,
  RotateCcw,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { calculatePolygonAreaM2, calculatePolygonCentroid } from '../utils/geoUtils';

// Danh sách các vùng nông nghiệp trọng điểm & vùng xa phổ biến (Giúp cán bộ/xã viên nhảy nhanh 1-click)
const AGRICULTURAL_PRESETS = [
  { name: 'Đà Lạt (Trung tâm)', lat: 11.9404, lng: 108.4583, desc: 'Vùng chuyên canh rau hoa công nghệ cao' },
  { name: 'Lạc Dương (Đạ Sar / Đạ Nhim)', lat: 12.0234, lng: 108.5123, desc: 'Cà phê Arabica / Cây ăn trái ôn đới vùng cao' },
  { name: 'Đơn Dương (Ka Đô / Tu Tra / D\'Ran)', lat: 11.8312, lng: 108.5678, desc: 'Vùng rau củ VietGAP / Nhà kính thâm canh' },
  { name: 'Đức Trọng (Liên Nghĩa / Phú Hội)', lat: 11.7245, lng: 108.3756, desc: 'Vùng lúa chất lượng cao & nấm dược liệu OCOP' },
  { name: 'Lâm Hà (Nam Ban / Mê Linh)', lat: 11.8542, lng: 108.2314, desc: 'Vùng chè OCOP & dâu tằm tơ / Mắc ca' },
  { name: 'Bảo Lộc / Di Linh', lat: 11.5432, lng: 107.8091, desc: 'Thủ phủ trà Ô Long & cà phê Robusta' },
  { name: 'Đắk Lắk (Buôn Ma Thuột / Krông Pắk)', lat: 12.6667, lng: 108.0383, desc: 'Vùng sầu riêng OCOP & cà phê Tây Nguyên' },
  { name: 'Gia Lai (Pleiku / Chư Sê)', lat: 13.9833, lng: 108.0000, desc: 'Vùng hồ tiêu & chuối xuất khẩu' },
];

// Hàm bóc tách tọa độ GPS tự động khi người dùng dán text
const parseCoordinates = (input: string): { lat: number; lng: number } | null => {
  if (!input) return null;
  const trimmed = input.trim().replace(/[;]/g, ',');
  const match = trimmed.match(/^([-+]?\d{1,3}(?:\.\d+)?)[,\s]+([-+]?\d{1,3}(?:\.\d+)?)$/);
  if (match) {
    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }
  return null;
};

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
  mode = 'both',
  unitName,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layersGroupRef = useRef<L.FeatureGroup | null>(null);

  const [mapLayer, setMapLayer] = useState<'GOOGLE_SATELLITE' | 'ESRI_SATELLITE' | 'OSM'>('GOOGLE_SATELLITE');
  const [activeTool, setActiveTool] = useState<'PIN' | 'POLYGON'>('POLYGON');
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const [centerPin, setCenterPin] = useState<{ lat: number; lng: number } | null>(
    initialCoordinates || null
  );
  const [polygonPoints, setPolygonPoints] = useState<[number, number][]>(
    initialPolygon.length >= 3 ? initialPolygon : []
  );
  const [isGettingGps, setIsGettingGps] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Tìm kiếm địa điểm & Tọa độ GPS cho vùng xa
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Array<{
    id: string;
    name: string;
    display_name: string;
    lat: number;
    lng: number;
    type?: string;
  }>>([]);
  const [showResultsDropdown, setShowResultsDropdown] = useState(false);
  const [showPresetsDropdown, setShowPresetsDropdown] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchNotification, setSearchNotification] = useState<string | null>(null);
  const [isGuideVisible, setIsGuideVisible] = useState(true);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  // Đóng dropdown khi click ra ngoài thanh tìm kiếm
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowResultsDropdown(false);
        setShowPresetsDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Mặc định trọng tâm tại Hòn Bồ / Phường 12, Đà Lạt nếu chưa có tọa độ
  const defaultCenterLat = initialCoordinates?.lat || (initialPolygon[0]?.[0]) || 11.9540;
  const defaultCenterLng = initialCoordinates?.lng || (initialPolygon[0]?.[1]) || 108.4620;

  // Đồng bộ lại dữ liệu khi modal được mở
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

  // Tính toán diện tích theo thời gian thực
  const liveAreaM2 = polygonPoints.length >= 3 ? calculatePolygonAreaM2(polygonPoints) : 0;
  const liveAreaHa = parseFloat((liveAreaM2 / 10000).toFixed(4));

  // 1. Khởi tạo Leaflet Map khi mở modal
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (!mapContainerRef.current || mapRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: [defaultCenterLat, defaultCenterLng],
        zoom: 17,
        minZoom: 5, // Cho phép zoom rộng ra toàn tỉnh / toàn quốc để tìm vùng xa
        maxZoom: 20,
        zoomControl: false,
        attributionControl: false,
      });

      mapRef.current = map;
      layersGroupRef.current = L.featureGroup().addTo(map);

      // Add zoom control góc trên bên phải
      L.control.zoom({ position: 'topright' }).addTo(map);

      // Thêm lớp Tile Layer đầu tiên
      const tileUrl = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
      tileLayerRef.current = L.tileLayer(tileUrl, {
        maxZoom: 20,
        maxNativeZoom: 20,
      }).addTo(map);

      // Fit bounds nếu đã có sẵn polygon hoặc parentPolygon
      if (initialPolygon.length >= 3) {
        map.fitBounds(L.latLngBounds(initialPolygon), { padding: [50, 50] });
      } else if (parentPolygon.length >= 3) {
        map.fitBounds(L.latLngBounds(parentPolygon), { padding: [50, 50] });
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

  // Cập nhật lại kích thước map khi thay đổi fullscreen
  useEffect(() => {
    if (mapRef.current) {
      setTimeout(() => {
        mapRef.current?.invalidateSize();
      }, 200);
    }
  }, [isFullscreen]);

  // 2. Chuyển đổi loại bản đồ vệ tinh / vector
  useEffect(() => {
    if (!mapRef.current) return;
    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current);
    }

    let url = '';
    let maxNativeZoom = 20;

    if (mapLayer === 'GOOGLE_SATELLITE') {
      url = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
      maxNativeZoom = 20;
    } else if (mapLayer === 'ESRI_SATELLITE') {
      url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      maxNativeZoom = 17;
    } else {
      url = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      maxNativeZoom = 19;
    }

    tileLayerRef.current = L.tileLayer(url, {
      maxZoom: 20,
      maxNativeZoom,
    }).addTo(mapRef.current);
    tileLayerRef.current.bringToBack();
  }, [mapLayer]);

  // 3. Xử lý click trên bản đồ theo công cụ được chọn (PIN hoặc POLYGON)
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
          // Tự động tính trọng tâm nếu chưa có centerPin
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

  // 4. Vẽ các lớp hình học (Parent Polygon, Active Polygon, Pin Marker) lên bản đồ
  useEffect(() => {
    if (!mapRef.current || !layersGroupRef.current) return;
    const group = layersGroupRef.current;
    group.clearLayers();

    // 4.1. Vẽ ranh giới Vùng trồng cha (nếu có)
    if (parentPolygon && parentPolygon.length >= 3) {
      const parentPoly = L.polygon(parentPolygon, {
        color: '#f59e0b',
        weight: 3,
        dashArray: '8, 6',
        fillColor: '#f59e0b',
        fillOpacity: 0.08,
      }).addTo(group);

      parentPoly.bindTooltip(
        `<div style="font-family:sans-serif;font-size:11px;font-weight:bold;color:#b45309;">
          📍 Khung ranh giới Vùng trồng: ${unitName || 'Vùng cha'}
        </div>`,
        { sticky: true }
      );
    }

    // 4.2. Vẽ Đa giác đang vẽ (Active Polygon)
    if (polygonPoints.length > 0) {
      // Vẽ từng đỉnh góc
      polygonPoints.forEach((pt, idx) => {
        const isFirst = idx === 0;
        const vertexIcon = L.divIcon({
          className: 'polygon-vertex-pin',
          html: `<div style="width:${isFirst ? 18 : 14}px;height:${isFirst ? 18 : 14}px;border-radius:50%;background:${isFirst ? '#f59e0b' : '#10b981'};border:2px solid #ffffff;box-shadow:0 0 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:9px;font-weight:bold;">${idx + 1}</div>`,
          iconSize: [isFirst ? 18 : 14, isFirst ? 18 : 14],
          iconAnchor: [isFirst ? 9 : 7, isFirst ? 9 : 7],
        });

        const marker = L.marker(pt, { icon: vertexIcon }).addTo(group);
        marker.bindTooltip(`Đỉnh #${idx + 1}${isFirst ? ' (Điểm mốc đầu)' : ''}`, { sticky: true });
      });

      // Vẽ đường đa giác
      if (polygonPoints.length >= 3) {
        const poly = L.polygon(polygonPoints, {
          color: '#10b981',
          weight: 3.5,
          fillColor: '#34d399',
          fillOpacity: 0.38,
        }).addTo(group);

        poly.bindTooltip(
          `<div style="font-family:sans-serif;font-size:12px;font-weight:bold;color:#047857;">
            📐 Diện tích đo đạc: ${liveAreaM2.toLocaleString('vi-VN')} m² (${liveAreaHa} ha)
          </div>`,
          { sticky: true }
        );
      } else if (polygonPoints.length === 2) {
        L.polyline(polygonPoints, {
          color: '#10b981',
          weight: 3,
          dashArray: '5, 5',
        }).addTo(group);
      }
    }

    // 4.3. Vẽ Ghim tọa độ tâm (Center Pin)
    if (centerPin) {
      const pinIcon = L.divIcon({
        className: 'center-pin-marker',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-100%);">
          <div style="background:#ef4444;color:#ffffff;padding:2px 8px;border-radius:12px;font-size:10.5px;font-weight:bold;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.3);border:1.5px solid #ffffff;display:flex;align-items:center;gap:3px;">
            <span>📍 Tọa độ tâm</span>
          </div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #ef4444;"></div>
        </div>`,
        iconSize: [80, 30],
        iconAnchor: [40, 30],
      });

      const pinMarker = L.marker([centerPin.lat, centerPin.lng], { icon: pinIcon }).addTo(group);
      pinMarker.bindTooltip(
        `<div style="font-family:sans-serif;font-size:11px;">
          <strong>Tọa độ tâm WGS-84:</strong><br/>
          Vĩ độ (Lat): ${centerPin.lat.toFixed(6)}°<br/>
          Kinh độ (Lng): ${centerPin.lng.toFixed(6)}°
        </div>`,
        { sticky: true }
      );
    }
  }, [polygonPoints, centerPin, parentPolygon, unitName, liveAreaM2, liveAreaHa]);

  // Lấy vị trí GPS hiện tại của thiết bị (HTML5 Geolocation)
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
        if (mapRef.current) {
          mapRef.current.flyTo([lat, lng], 18, { animate: true, duration: 1.2 });
        }
      },
      (err) => {
        setIsGettingGps(false);
        console.warn('Geolocation error:', err);
        alert('Không thể lấy tọa độ GPS từ thiết bị. Vui lòng cấp quyền truy cập vị trí trên trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Hoàn tác đỉnh cuối
  const handleUndoPoint = () => {
    setPolygonPoints((prev) => prev.slice(0, prev.length - 1));
  };

  // Xóa toàn bộ đa giác
  const handleClearPolygon = () => {
    if (confirm('Bạn có chắc muốn xóa toàn bộ các điểm ranh giới đã vẽ?')) {
      setPolygonPoints([]);
    }
  };

  // Điều hướng bản đồ bay tới tọa độ mục tiêu (flyTo)
  const goToLocation = (lat: number, lng: number, label: string, zoomLevel = 17) => {
    if (mapRef.current) {
      mapRef.current.flyTo([lat, lng], zoomLevel, { animate: true, duration: 1.4 });
      setSearchNotification(`Đã bay tới: ${label}`);
      setShowResultsDropdown(false);
      setShowPresetsDropdown(false);
      setTimeout(() => setSearchNotification(null), 4000);
    }
  };

  // Thực hiện tìm kiếm địa chỉ qua Nominatim hoặc bóc tách tọa độ GPS trực tiếp
  const handleExecuteSearch = async (queryText?: string) => {
    const query = (queryText !== undefined ? queryText : searchQuery).trim();
    if (!query) return;

    setShowPresetsDropdown(false);

    // 1. Kiểm tra nếu nhập trực tiếp tọa độ GPS (ví dụ: 11.954, 108.462)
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

    // 2. Gọi OpenStreetMap Nominatim Geocoding API
    setIsSearching(true);
    setSearchError(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        query
      )}&countrycodes=vn&limit=6&addressdetails=1`;
      const res = await fetch(url, {
        headers: {
          'Accept-Language': 'vi,en;q=0.9',
        },
      });
      if (!res.ok) throw new Error('Không thể kết nối đến máy chủ bản đồ');
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setSearchError(`Không tìm thấy địa điểm "${query}". Bạn có thể dán tọa độ GPS hoặc thử tên xã/huyện.`);
        setSearchResults([]);
        setShowResultsDropdown(true);
      } else {
        const results = data.map((item: any) => ({
          id: String(item.place_id || Math.random()),
          name: item.name || item.display_name.split(',')[0],
          display_name: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          type: item.type || item.class,
        }));
        setSearchResults(results);
        setShowResultsDropdown(true);
      }
    } catch (err: any) {
      console.error('Lỗi tìm kiếm WebGIS:', err);
      setSearchError('Lỗi kết nối khi tìm kiếm. Hãy thử dán tọa độ GPS trực tiếp.');
      setShowResultsDropdown(true);
    } finally {
      setIsSearching(false);
    }
  };

  // Đặt lại góc nhìn về tọa độ vùng trồng ban đầu
  const handleResetView = () => {
    if (mapRef.current) {
      mapRef.current.flyTo([defaultCenterLat, defaultCenterLng], 17, { animate: true, duration: 1.2 });
      setSearchNotification('Đã quay về vị trí ban đầu của vùng trồng');
      setTimeout(() => setSearchNotification(null), 3000);
    }
  };

  // Xác nhận áp dụng tọa độ & ranh giới vào biểu mẫu
  const handleConfirm = () => {
    // Nếu có đa giác >= 3 đỉnh nhưng chưa có tâm -> Tự tính tâm từ đa giác
    let finalPin = centerPin;
    if (!finalPin && polygonPoints.length >= 3) {
      const centroid = calculatePolygonCentroid(polygonPoints);
      finalPin = { lat: centroid[0], lng: centroid[1] };
    }

    if (mode === 'point' && !finalPin) {
      alert('Vui lòng chọn tọa độ tâm trên bản đồ!');
      return;
    }

    onConfirm({
      lat: finalPin?.lat,
      lng: finalPin?.lng,
      polygon: polygonPoints.length >= 3 ? polygonPoints : undefined,
      areaM2: liveAreaM2 > 0 ? liveAreaM2 : undefined,
      areaHa: liveAreaHa > 0 ? liveAreaHa : undefined,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-2 sm:p-4 backdrop-blur-xs animate-fade-in text-[13px]">
      <div
        className={`relative flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 ${
          isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-5xl h-[88vh]'
        }`}
      >
        {/* Header Toolbar */}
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
                {parentPolygon.length >= 3 ? (
                  <span>
                    Đang vẽ thửa đất con trong ranh giới: <strong className="text-amber-400">{unitName || 'Vùng cha'}</strong>
                  </span>
                ) : (
                  <span>Click trên bản đồ để chọn tọa độ tâm GPS hoặc chấm các đỉnh vẽ ranh giới đa giác.</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Lựa chọn lớp bản đồ */}
            <div className="flex items-center rounded-xl bg-slate-800 border border-slate-700 p-0.5">
              <button
                type="button"
                onClick={() => setMapLayer('GOOGLE_SATELLITE')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer ${
                  mapLayer === 'GOOGLE_SATELLITE'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Ảnh Vệ Tinh Google Siêu Nét (Zoom 20)"
              >
                <Globe className="w-3.5 h-3.5" /> Google HD
              </button>
              <button
                type="button"
                onClick={() => setMapLayer('ESRI_SATELLITE')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer ${
                  mapLayer === 'ESRI_SATELLITE'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Ảnh Vệ Tinh Esri World Imagery"
              >
                <Satellite className="w-3.5 h-3.5" /> Esri
              </button>
              <button
                type="button"
                onClick={() => setMapLayer('OSM')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition flex items-center gap-1 cursor-pointer ${
                  mapLayer === 'OSM'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Bản Đồ Địa Chính Đường Bộ OpenStreetMap"
              >
                <Layers className="w-3.5 h-3.5" /> Vector
              </button>
            </div>

            {/* Phóng to toàn màn hình */}
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition cursor-pointer"
              title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Phóng to toàn màn hình'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Nút đóng */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Tools Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-950/80 border-b border-slate-800 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-400">Công cụ:</span>

            {mode !== 'point' && (
              <button
                type="button"
                onClick={() => setActiveTool('POLYGON')}
                className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer ${
                  activeTool === 'POLYGON'
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-400/50'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>Vẽ Đa Giác Ranh Giới ({polygonPoints.length} đỉnh)</span>
              </button>
            )}

            {mode !== 'polygon' && (
              <button
                type="button"
                onClick={() => setActiveTool('PIN')}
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
              onClick={handleGetCurrentLocation}
              disabled={isGettingGps}
              className="px-3 py-1.5 rounded-xl font-bold bg-blue-600/30 text-blue-300 hover:bg-blue-600/50 border border-blue-500/40 transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              title="Lấy tọa độ GPS thiết bị thực tế của cán bộ đang đứng tại vườn"
            >
              <Navigation className="w-3.5 h-3.5 text-blue-400" />
              <span>{isGettingGps ? 'Đang định vị...' : 'Lấy GPS Thiết Bị'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {polygonPoints.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleUndoPoint}
                  className="px-2.5 py-1.5 rounded-xl font-bold bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700 transition flex items-center gap-1 cursor-pointer"
                  title="Hoàn tác điểm vừa chấm"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Hoàn tác đỉnh</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearPolygon}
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

        {/* Bản đồ Leaflet Container */}
        <div className="relative flex-1 w-full bg-slate-950 overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Thanh Tìm Kiếm Địa Điểm & Tọa Độ GPS (Hỗ trợ định vị vùng sâu, vùng xa) */}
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
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchError(null);
                  if (showPresetsDropdown) setShowPresetsDropdown(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleExecuteSearch();
                  }
                }}
                placeholder="Tìm thôn, xã, huyện hoặc dán tọa độ GPS (vd: 11.954, 108.462)..."
                className="flex-1 bg-transparent border-none text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-0 py-1.5"
              />

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setShowResultsDropdown(false);
                    setSearchError(null);
                  }}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition mr-1 cursor-pointer"
                  title="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Nút tìm kiếm */}
              <button
                type="button"
                onClick={() => handleExecuteSearch()}
                disabled={isSearching || !searchQuery.trim()}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs active:scale-98"
              >
                <span>Tìm</span>
              </button>

              <div className="w-[1px] h-5 bg-slate-700 mx-1.5" />

              {/* Nút Chọn vùng xa nông nghiệp */}
              <button
                type="button"
                onClick={() => {
                  setShowPresetsDropdown(!showPresetsDropdown);
                  setShowResultsDropdown(false);
                }}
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

              {/* Nút Đặt lại vị trí ban đầu */}
              <button
                type="button"
                onClick={handleResetView}
                className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title="Quay về tọa độ ban đầu của vùng trồng"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Gợi ý Tọa độ GPS khi phát hiện người dùng dán số */}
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
                  onClick={() => handleExecuteSearch()}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                >
                  Bay tới ngay &crarr;
                </button>
              </div>
            )}

            {/* Dropdown Kết quả Tìm kiếm */}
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
                        onClick={() => goToLocation(item.lat, item.lng, item.name, 17)}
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

            {/* Dropdown Vùng Nông nghiệp Lân cận (Agricultural Presets) */}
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
                      onClick={() => goToLocation(preset.lat, preset.lng, preset.name, 15)}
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

          {/* Toast thông báo bay tới địa điểm */}
          {searchNotification && (
            <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-[450] pointer-events-none animate-fade-in">
              <div className="px-4 py-2 rounded-xl bg-emerald-950/90 border border-emerald-500/70 text-emerald-200 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{searchNotification}</span>
              </div>
            </div>
          )}

          {/* Hộp hướng dẫn nhỏ góc trên bên trái */}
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
                    onClick={() => setIsGuideVisible(false)}
                    className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                    title="Thu gọn hướng dẫn"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {activeTool === 'POLYGON' ? (
                    <span>
                      Click chuột lên ảnh vệ tinh tại các góc bờ ruộng để tạo đỉnh ranh giới (từ <strong>3 đỉnh trở lên</strong>).
                    </span>
                  ) : (
                    <span>Click chuột vào vị trí bất kỳ trên bản đồ để cắm ghim tọa độ tâm trung tâm.</span>
                  )}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsGuideVisible(true)}
                className="p-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-xl text-slate-300 hover:text-white text-xs flex items-center gap-1.5 cursor-pointer"
                title="Hiện hướng dẫn"
              >
                <Info className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px] font-bold">Hướng dẫn</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer: Hiển thị số liệu đo đạc & Nút xác nhận */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 bg-slate-900 border-t border-slate-800 text-white shrink-0">
          <div className="flex items-center gap-3 flex-wrap text-xs">
            {/* Tọa độ tâm */}
            <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
              <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-slate-400">Tọa độ tâm:</span>
              {centerPin ? (
                <strong className="text-white font-mono">
                  {centerPin.lat.toFixed(6)}, {centerPin.lng.toFixed(6)}
                </strong>
              ) : (
                <span className="text-slate-400 italic">Chưa chọn</span>
              )}
            </div>

            {/* Số đỉnh ranh giới & Diện tích */}
            <div className="flex items-center gap-1.5 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700">
              <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-slate-400">Ranh giới:</span>
              {polygonPoints.length >= 3 ? (
                <span className="text-emerald-400 font-bold">
                  {polygonPoints.length} đỉnh &bull;{' '}
                  <strong className="text-white font-mono">
                    {liveAreaM2.toLocaleString('vi-VN')} m² ({liveAreaHa} ha)
                  </strong>
                </span>
              ) : (
                <span className="text-slate-400 italic">
                  {polygonPoints.length === 0 ? 'Chưa vẽ' : `Đang chấm ${polygonPoints.length} đỉnh (cần ≥ 3)`}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white shadow-lg transition flex items-center gap-1.5 cursor-pointer active:scale-98"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-200" />
              <span>Áp Dụng Vào Biểu Mẫu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
