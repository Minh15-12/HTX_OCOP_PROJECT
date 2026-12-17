import { describe, it, expect, beforeEach, vi } from 'vitest';
import { escapeHtml } from '@/utils/formatters';
import {
  sanitizeSpreadsheetCell,
  sanitizeAoaRows,
  buildExcelBuffer,
  parseOpenXmlXlsxBuffer,
} from '@/utils/exportUtils';
import { evaluateTankMixOffline } from '@/features/agriculture/utils/offlineCompatibilityChecker';
import type { AgrochemicalIngredient, FarmingLogItem, TankMixRule } from '@/types/agriculture';

function createLocalStorageStub() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}

describe('escapeHtml', () => {
  it('escapes HTML metacharacters to prevent XSS in print windows', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
    expect(escapeHtml(`"a" & 'b'`)).not.toMatch(/["'&](?!(amp|quot|#39|#x27|lt|gt);)/);
  });

  it('returns empty string for null/undefined', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });
});

describe('Excel formula injection guard', () => {
  it('prefixes dangerous leading characters', () => {
    expect(sanitizeSpreadsheetCell('=HYPERLINK("http://evil")')).toBe(`'=HYPERLINK("http://evil")`);
    expect(sanitizeSpreadsheetCell('+1+1')).toBe(`'+1+1`);
    expect(sanitizeSpreadsheetCell('@SUM(A1)')).toBe(`'@SUM(A1)`);
  });

  it('keeps normal text and numbers (including negative numeric strings) untouched', () => {
    expect(sanitizeSpreadsheetCell('Nguyễn Văn A')).toBe('Nguyễn Văn A');
    expect(sanitizeSpreadsheetCell(-5)).toBe(-5);
    expect(sanitizeSpreadsheetCell('-12.5')).toBe('-12.5');
  });

  it('sanitizeAoaRows and buildExcelBuffer sanitize every cell', async () => {
    const cleanRows = sanitizeAoaRows([['=1+1', 'ok']]);
    expect(cleanRows[0][0]).toBe("'=1+1");
    expect(cleanRows[0][1]).toBe('ok');

    const buf = await buildExcelBuffer([{ name: 'Test', rows: [['=1+1', 'ok']] }]);
    const parsed = parseOpenXmlXlsxBuffer(buf);
    expect(parsed.sheets[0].rows[0][0]).toBe("'=1+1");
    expect(parsed.sheets[0].rows[0][1]).toBe('ok');
  });
});

describe('tokenStorage tenant scoping', () => {
  beforeEach(() => {
    const ls = createLocalStorageStub();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('window', { localStorage: ls });
  });

  it('scopes keys per cooperative and clears them on clearAll', async () => {
    const { tokenStorage } = await import('@/services/tokenStorage');
    const coopA = { id: 'coop-a' } as never;
    tokenStorage.setCooperative(coopA);
    const keyA = tokenStorage.getTenantScopedKey('htx_members');
    expect(keyA).toBe('htx_members:coop-a');
    expect(tokenStorage.getTenantScopedKey('htx_members', 'coop-b')).toBe('htx_members:coop-b');

    tokenStorage.clearAll();
    expect(tokenStorage.getCooperative()).toBeNull();
  });
});

describe('offline tank-mix INGREDIENT_PAIR', () => {
  const mk = (id: string, name: string): AgrochemicalIngredient =>
    ({
      id,
      canonical_name: name,
      regulatory_status: 'ALLOWED',
      compatibility_tags: [],
      aliases: [],
    }) as unknown as AgrochemicalIngredient;

  it('flags a rule that matches two active ingredients', () => {
    const rules = [
      {
        id: 'r1',
        rule_code: 'IP-1',
        match_type: 'INGREDIENT_PAIR',
        left_key: 'ABAMECTIN',
        right_key: 'COPPER',
        severity: 'CRITICAL_CONFLICT',
        reason: 'test',
        is_active: true,
        is_system_locked: false,
      },
    ] as TankMixRule[];
    const items = [
      { material_name: 'A', active_ingredient: 'Abamectin' },
      { material_name: 'B', active_ingredient: 'Copper' },
    ] as FarmingLogItem[];

    const res = evaluateTankMixOffline(items, [mk('1', 'Abamectin'), mk('2', 'Copper')], rules);
    expect(res.warnings.some((w) => w.rule_code === 'IP-1')).toBe(true);
    expect(res.overall_severity).toBe('CRITICAL_CONFLICT');
  });
});
