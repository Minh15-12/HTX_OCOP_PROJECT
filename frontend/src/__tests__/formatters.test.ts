import { describe, it, expect } from 'vitest';
import {
  formatArea,
  formatCurrency,
  formatDate,
  formatNumber,
  getVietnamDateString,
  addDaysVietnamDateString,
  numberToVietnameseWords,
} from '@/utils/formatters';

describe('formatters utilities', () => {
  it('formats Vietnamese currency safely for null, zero, and large values', () => {
    expect(formatCurrency(null)).toBe('0 ₫');
    expect(formatCurrency(undefined)).toBe('0 ₫');
    expect(formatCurrency(0)).toContain('0');
    expect(formatCurrency(2500000000)).toContain('2.500.000.000');
  });

  it('formats dates, Vietnam YYYY-MM-DD at 06:23 AM GMT+7 without UTC day shift, and numbers', () => {
    expect(formatDate(null)).toBe('-');
    expect(formatDate('2025-07-06')).toBe('06/07/2025');
    // 2026-12-07T23:23:04Z is 06:23:04 AM on 2026-12-08 in Asia/Ho_Chi_Minh (GMT+7)
    const earlyMorningVn = new Date('2026-12-07T23:23:04Z');
    expect(getVietnamDateString(earlyMorningVn)).toBe('2026-12-08');
    expect(addDaysVietnamDateString(45, earlyMorningVn)).toBe('2027-01-22');
    expect(formatDate('2026-12-07T23:23:04Z')).toBe('08/12/2026');

    expect(formatNumber(null)).toBe('0');
    expect(formatNumber(12345.678, 2)).toBe('12.345,68');
    expect(formatArea(null)).toBe('0 ha');
    expect(formatArea(10.25)).toBe('10,25 ha');
  });

  it('converts numbers to accurate Vietnamese currency words', () => {
    expect(numberToVietnameseWords(0)).toBe('Không đồng');
    expect(numberToVietnameseWords(null)).toBe('Không đồng');
    expect(numberToVietnameseWords(15)).toBe('Mười lăm đồng');
    expect(numberToVietnameseWords(21)).toBe('Hai mươi mốt đồng');
    expect(numberToVietnameseWords(105)).toBe('Một trăm lẻ năm đồng');
    expect(numberToVietnameseWords(1000005)).toBe('Một triệu không trăm lẻ năm đồng');
    expect(numberToVietnameseWords(40000000)).toBe('Bốn mươi triệu đồng');
    expect(numberToVietnameseWords(2500000000)).toBe('Hai tỷ năm trăm triệu đồng');
    expect(numberToVietnameseWords(-1500000)).toBe('Âm một triệu năm trăm nghìn đồng');
  });
});
