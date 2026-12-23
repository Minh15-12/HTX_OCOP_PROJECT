import { describe, expect, it } from 'vitest';
import {
  findSubProductSet,
  inferProductGroupCodeFromText,
  normalizeProductGroupCode,
  toSubSetId,
} from '@/features/ocop/utils/productGroupCode';
import {
  findMatchingVersionForGroup,
  pickDefaultVersionId,
} from '@/features/ocop/utils/criteriaVersionSelection';

describe('productGroupCode & criteria framework version matching', () => {
  it('normalizes mixed product group formats into canonical SPxx without hardcoding 26-set limit', () => {
    expect(normalizeProductGroupCode('sp-01')).toBe('SP01');
    expect(normalizeProductGroupCode('SP1')).toBe('SP01');
    expect(normalizeProductGroupCode('11')).toBe('SP11');
    expect(normalizeProductGroupCode('SP26')).toBe('SP26');
    expect(normalizeProductGroupCode('27')).toBe('SP27');
    expect(normalizeProductGroupCode('sp-105')).toBe('SP105');
    expect(normalizeProductGroupCode('du-lich-so')).toBe('DU-LICH-SO');
    expect(normalizeProductGroupCode('  ')).toBeNull();
  });

  it('maps SPxx back to OCOP 26 sub-product set IDs', () => {
    expect(toSubSetId('SP01')).toBe('sp-01');
    expect(toSubSetId('sp-11')).toBe('sp-11');
    expect(toSubSetId('SP99')).toBeNull();
    expect(findSubProductSet('SP01')?.name).toContain('Rau, củ, quả');
  });

  it('infers product group code from sub-category name', () => {
    expect(inferProductGroupCodeFromText('Rau, củ, quả, hạt tươi')).toBe('SP01');
    expect(inferProductGroupCodeFromText('Chè tươi, chè chế biến')).toBe('SP11');
    expect(inferProductGroupCodeFromText('Dịch vụ du lịch cộng đồng')).toBe('SP26');
  });

  it('prefers matching product group when picking default published version', () => {
    const issuable = [
      { id: 'v-sp01', version_code: 'QD1489-SP01', product_group_code: 'SP01', status: 'PUBLISHED' },
      { id: 'v-sp11', version_code: 'QD1489-SP11', product_group_code: 'SP11', status: 'PUBLISHED' },
    ];
    expect(pickDefaultVersionId(issuable, '', 'SP11')).toBe('v-sp11');
    expect(pickDefaultVersionId(issuable, 'v-sp01', 'SP11')).toBe('v-sp01');
    expect(pickDefaultVersionId(issuable, '', 'SP20')).toBe('v-sp01');
  });

  it('finds matching published version for mismatch warning when switching product group', () => {
    const issuable = [
      { id: 'v-sp01', version_code: 'QD1489-SP01', product_group_code: 'SP01', status: 'PUBLISHED' },
      { id: 'v-sp07', version_code: 'QD148-SP07', product_group_code: 'SP07', status: 'PUBLISHED' },
    ];
    expect(findMatchingVersionForGroup(issuable, 'sp-07')?.id).toBe('v-sp07');
    expect(findMatchingVersionForGroup(issuable, 'SP25')).toBeUndefined();
    expect(findMatchingVersionForGroup(issuable, null)).toBeUndefined();
  });
});
