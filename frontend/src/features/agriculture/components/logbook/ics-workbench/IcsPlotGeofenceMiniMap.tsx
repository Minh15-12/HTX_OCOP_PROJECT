import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin } from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';

interface IcsPlotGeofenceMiniMapProps {
  log: FarmingLog;
  toleranceMeters: number;
  isAlert: boolean;
}

function parsePolygonCoords(geofence: FarmingLog['plot_geofence']): [number, number][] {
  if (!geofence) return [];

  const rawBoundary = geofence.boundary_coordinates;
  if (Array.isArray(rawBoundary) && rawBoundary.length >= 3) {
    const pts: [number, number][] = [];
    for (const pt of rawBoundary) {
      if (Array.isArray(pt) && pt.length >= 2) {
        const lat = Number(pt[0]);
        const lng = Number(pt[1]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push([lat, lng]);
      } else if (pt && typeof pt === 'object') {
        const lat = Number((pt as any).lat ?? (pt as any).latitude);
        const lng = Number((pt as any).lng ?? (pt as any).longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push([lat, lng]);
      }
    }
    if (pts.length >= 3) return pts;
  }

  let geojson = geofence.geometry_geojson;
  if (typeof geojson === 'string') {
    try {
      geojson = JSON.parse(geojson);
    } catch {
      geojson = null;
    }
  }
  if (!geojson || typeof geojson !== 'object') return [];

  const geom = geojson.type === 'Feature' ? geojson.geometry : geojson;
  const ring =
    geom?.type === 'Polygon'
      ? geom.coordinates?.[0]
      : geom?.type === 'MultiPolygon'
      ? geom.coordinates?.[0]?.[0]
      : null;

  if (!Array.isArray(ring) || ring.length < 3) return [];

  const converted: [number, number][] = [];
  for (const pt of ring) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) converted.push([lat, lng]);
    }
  }
  return converted.length >= 3 ? converted : [];
}

export const IcsPlotGeofenceMiniMap: React.FC<IcsPlotGeofenceMiniMapProps> = ({
  log,
  toleranceMeters,
  isAlert,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const polygonPoints = useMemo(() => parsePolygonCoords(log.plot_geofence), [log.plot_geofence]);
  const hasFarmerGps =
    log.gps_latitude !== undefined &&
    log.gps_latitude !== null &&
    log.gps_longitude !== undefined &&
    log.gps_longitude !== null;

  const centerLat = log.plot_geofence?.center_lat ? Number(log.plot_geofence.center_lat) : null;
  const centerLng = log.plot_geofence?.center_lng ? Number(log.plot_geofence.center_lng) : null;

  const canRenderMap = hasFarmerGps || polygonPoints.length >= 3 || (centerLat !== null && centerLng !== null);

  useEffect(() => {
    if (!canRenderMap || !containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const fallbackCenter: [number, number] = hasFarmerGps
      ? [Number(log.gps_latitude), Number(log.gps_longitude)]
      : polygonPoints.length >= 3
      ? polygonPoints[0]
      : [centerLat || 11.94, centerLng || 108.45];

    const map = L.map(containerRef.current, {
      center: fallbackCenter,
      zoom: 17,
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      maxZoom: 21,
      maxNativeZoom: 20,
    }).addTo(map);

    const bounds = L.latLngBounds([]);

    if (polygonPoints.length >= 3) {
      const poly = L.polygon(polygonPoints, {
        color: '#10b981',
        weight: 2,
        fillColor: '#10b981',
        fillOpacity: 0.22,
      }).addTo(map);
      bounds.extend(poly.getBounds());
    } else if (centerLat !== null && centerLng !== null) {
      const circle = L.circle([centerLat, centerLng], {
        radius: toleranceMeters,
        color: '#10b981',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#10b981',
        fillOpacity: 0.14,
      }).addTo(map);
      bounds.extend(circle.getBounds());
    }

    if (hasFarmerGps) {
      const farmerLatLng: [number, number] = [Number(log.gps_latitude), Number(log.gps_longitude)];
      const dot = L.circleMarker(farmerLatLng, {
        radius: 7,
        color: '#ffffff',
        weight: 2.5,
        fillColor: isAlert ? '#e11d48' : '#10b981',
        fillOpacity: 1,
      }).addTo(map);
      dot.bindTooltip(
        isAlert
          ? `Vị trí đứng ghi nhật ký (cách ranh ${log.gps_distance_to_edge_meters ?? '?'}m)`
          : 'Vị trí đứng ghi nhật ký (hợp lệ)',
        { direction: 'top' }
      );
      bounds.extend(farmerLatLng);
    }

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [18, 18], maxZoom: 18 });
    }

    mapRef.current = map;

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [
    canRenderMap,
    hasFarmerGps,
    log.id,
    log.gps_latitude,
    log.gps_longitude,
    log.gps_distance_to_edge_meters,
    polygonPoints,
    centerLat,
    centerLng,
    toleranceMeters,
    isAlert,
  ]);

  if (!canRenderMap) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] text-slate-500 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>Chưa có dữ liệu tọa độ GPS hoặc đa giác thửa đất để vẽ bản đồ đối chiếu.</span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-900">
        <div ref={containerRef} className="w-full h-[132px] z-0" />
        <div className="absolute bottom-1.5 left-1.5 z-[400] flex items-center gap-1.5 bg-slate-950/75 text-white px-2 py-0.5 rounded-md text-[9.5px] font-bold backdrop-blur-xs">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Ranh thửa
          </span>
          {hasFarmerGps && (
            <span className="inline-flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full inline-block ${isAlert ? 'bg-rose-500' : 'bg-emerald-300'}`} />
              Vị trí máy
            </span>
          )}
        </div>
      </div>

      {hasFarmerGps && (
        <a
          href={`https://www.google.com/maps?q=${log.gps_latitude},${log.gps_longitude}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 hover:underline"
        >
          <ExternalLink className="w-3 h-3" />
          <span>
            Mở vệ tinh Google Maps ({Number(log.gps_latitude).toFixed(5)}, {Number(log.gps_longitude).toFixed(5)})
          </span>
        </a>
      )}
    </div>
  );
};
