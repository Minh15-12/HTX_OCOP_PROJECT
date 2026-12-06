import { describe, it, expect } from 'vitest';
import {
  calculatePolygonAreaM2,
  calculatePolygonCentroid,
  convertVn2000ToWgs84,
  exportFarmPlotsToGeoJson,
  VIETNAM_PROVINCE_MERIDIANS,
} from '@/features/agriculture/utils/geoUtils';

describe('geoUtils (VN-2000 -> WGS-84 & WebGIS)', () => {
  it('includes Lâm Đồng 107.75° meridian in Vietnam province list', () => {
    const lamDong = VIETNAM_PROVINCE_MERIDIANS.find((p) => p.name.includes('Lâm Đồng'));
    expect(lamDong).toBeDefined();
    expect(lamDong?.meridian).toBe(107.75);
  });

  it('converts VN-2000 Da Lat coordinates to accurate WGS-84 GPS bounds', () => {
    // Near Da Lat (~11.95N, 108.48E) -> X ~ 1322450, Y ~ 579450
    const [lat, lng] = convertVn2000ToWgs84(1322450, 579450, 107.75);
    expect(lat).toBeGreaterThan(11.9);
    expect(lat).toBeLessThan(12.05);
    expect(lng).toBeGreaterThan(108.4);
    expect(lng).toBeLessThan(108.6);
  });

  it('computes non-zero polygon area in m2 and centroid accurately', () => {
    const squareCoords: [number, number][] = [
      [11.95, 108.48],
      [11.951, 108.48],
      [11.951, 108.481],
      [11.95, 108.481],
    ];
    const area = calculatePolygonAreaM2(squareCoords);
    expect(area).toBeGreaterThan(10000);
    expect(area).toBeLessThan(15000);

    const [cLat, cLng] = calculatePolygonCentroid(squareCoords);
    expect(cLat).toBeCloseTo(11.9505, 4);
    expect(cLng).toBeCloseTo(108.4805, 4);
    expect(calculatePolygonAreaM2([[11.95, 108.48]])).toBe(0);
  });

  it('exports VN-2000 plot coordinates to closed GeoJSON Polygon FeatureCollection', () => {
    const geoJson = JSON.parse(
      exportFarmPlotsToGeoJson(
        [
          {
            id: 'plot-1',
            plot_code: 'THUA-01',
            area: 0.5,
            status: 'ACTIVE',
            vn2000_coordinates: [
              { x: 1322450, y: 579450 },
              { x: 1322550, y: 579450 },
              { x: 1322550, y: 579550 },
            ],
          },
        ],
        { unit_code: 'VT-HONBO-01' }
      )
    );

    expect(geoJson.type).toBe('FeatureCollection');
    expect(geoJson.features).toHaveLength(1);
    const ring = geoJson.features[0].geometry.coordinates[0];
    expect(ring).toHaveLength(4);
    expect(ring[0]).toEqual(ring[3]); // closed polygon ring
    expect(geoJson.features[0].properties.max_harvest_quota_kg).toBe(30000);
  });
});
