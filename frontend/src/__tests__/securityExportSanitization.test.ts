import { describe, it, expect } from 'vitest';
import { sanitizeSpreadsheetCell } from '../utils/exportUtils';

describe('Level 1 Security — Spreadsheet Formula Injection Sanitization (OWASP ASVS V5.3)', () => {
  it('prefixes dangerous formula starters with a single quote', () => {
    const payloads = [
      '=1+1',
      "=CMD|' /C calc'!A0",
      '+2+3',
      '-2+3',
      '@SUM(A1:A10)',
      '  =HYPERLINK("http://evil.local")',
      '\t=1+1',
      '\r=1+1',
    ];

    for (const payload of payloads) {
      const sanitized = sanitizeSpreadsheetCell(payload);
      expect(typeof sanitized).toBe('string');
      expect((sanitized as string).startsWith("'")).toBe(true);
    }
  });

  it('preserves legitimate negative numbers and regular Vietnamese text', () => {
    expect(sanitizeSpreadsheetCell(-125000)).toBe(-125000);
    expect(sanitizeSpreadsheetCell('-125000')).toBe('-125000');
    expect(sanitizeSpreadsheetCell('-12.75')).toBe('-12.75');
    expect(sanitizeSpreadsheetCell('HTX Nông Nghiệp Tân Tiến')).toBe('HTX Nông Nghiệp Tân Tiến');
    expect(sanitizeSpreadsheetCell('LOT-TT-P001-20260925-01')).toBe('LOT-TT-P001-20260925-01');
    expect(sanitizeSpreadsheetCell(null)).toBeNull();
    expect(sanitizeSpreadsheetCell(undefined)).toBeUndefined();
  });
});
