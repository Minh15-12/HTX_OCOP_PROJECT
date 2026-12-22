import { describe, expect, it } from 'vitest';
import {
  FIELD_ENTRY_ACTIVITIES,
  FIELD_QUICK_NOTES_BY_ACTIVITY,
  formatFarmerUnitLabel,
  formatVietnamDate,
  getActivityIcon,
} from '@/features/agriculture/components/field/fieldActivityConfig';

const BACKEND_ALLOWED_ACTIVITY_TYPES = new Set([
  'SPRAYING',
  'FERTILIZING',
  'FERTILIZATION',
  'PLOWING',
  'LAND_PREPARATION',
  'WEEDING',
  'HARVESTING',
  'HARVEST',
  'IRRIGATION',
  'PRUNING',
  'CARE',
  'MONITORING',
  'PLANTING',
  'PEST_CONTROL',
  'SOWING',
  'BIOCONTROL',
  'IPM_SCOUTING',
  'OTHER',
]);

describe('fieldActivityConfig — Farmer-friendly Field Entry configuration', () => {
  it('exposes exactly 9 unique canonical field activities, all accepted by backend', () => {
    expect(FIELD_ENTRY_ACTIVITIES).toHaveLength(9);

    const keys = FIELD_ENTRY_ACTIVITIES.map((a) => a.key);
    expect(new Set(keys).size).toBe(9);

    for (const act of FIELD_ENTRY_ACTIVITIES) {
      expect(BACKEND_ALLOWED_ACTIVITY_TYPES.has(act.key)).toBe(true);
      expect(act.label.length).toBeGreaterThan(2);
      expect(act.shortHint.length).toBeGreaterThan(4);
      expect(FIELD_QUICK_NOTES_BY_ACTIVITY[act.key]?.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('formats database unit codes into plain Vietnamese labels', () => {
    expect(formatFarmerUnitLabel('bao_10kg')).toBe('Bao (10 kg)');
    expect(formatFarmerUnitLabel('chai_500ml')).toBe('Chai (500 ml)');
    expect(formatFarmerUnitLabel('goi_100g')).toBe('Gói (100 g)');
    expect(formatFarmerUnitLabel('can_5l')).toBe('Can (5 lít)');
    expect(formatFarmerUnitLabel('hop_500con')).toBe('Hộp (500 con)');
    expect(formatFarmerUnitLabel('kg')).toBe('Kg');
    expect(formatFarmerUnitLabel('lit')).toBe('Lít');
    expect(formatFarmerUnitLabel('')).toBe('Đơn vị');
  });

  it('formats ISO dates as DD/MM/YYYY and resolves icons for both canonical and legacy types', () => {
    expect(formatVietnamDate('2026-12-14')).toBe('14/12/2026');
    expect(formatVietnamDate('2026-07-06T10:30:00Z')).toBe('06/07/2026');
    expect(formatVietnamDate(null)).toBe('—');

    expect(getActivityIcon('SPRAYING')).toBe('🛡️');
    expect(getActivityIcon('BIOCONTROL')).toBe('🐞');
    expect(getActivityIcon('IPM_SCOUTING')).toBe('🔍');
    expect(getActivityIcon('IRRIGATION')).toBe('💧');
    expect(getActivityIcon('FERTILIZING')).toBe('🌿');
  });
});
