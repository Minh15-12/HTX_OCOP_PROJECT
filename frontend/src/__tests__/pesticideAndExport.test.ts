import { describe, it, expect, vi, beforeEach } from 'vitest';

const capturedAoaSheets: any[][][] = [];
const capturedJsonRows: Record<string, any>[] = [];

vi.mock('xlsx', async () => {
  const actual = await vi.importActual<typeof import('xlsx')>('xlsx');
  return {
    ...actual,
    utils: {
      ...actual.utils,
      aoa_to_sheet: (rows: any[][]) => {
        capturedAoaSheets.push(rows);
        return actual.utils.aoa_to_sheet(rows);
      },
      json_to_sheet: (rows: Record<string, any>[]) => {
        capturedJsonRows.length = 0;
        capturedJsonRows.push(...rows);
        return actual.utils.json_to_sheet(rows);
      },
    },
    writeFile: vi.fn(),
  };
});

import {
  lookupPesticideIngredient,
  PESTICIDE_PHI_DICTIONARY,
  suggestPhiDays,
} from '@/features/agriculture/data/pesticidePhiDictionary';
import { exportCapitalToExcel } from '@/utils/excelExporter';
import { exportToExcel } from '@/utils/exportUtils';

describe('pesticide PHI dictionary & spreadsheet formula sanitization', () => {
  beforeEach(() => {
    capturedAoaSheets.length = 0;
    capturedJsonRows.length = 0;
  });

  it('resolves canonical pesticide active ingredients and aliases to exact PHI days', () => {
    expect(PESTICIDE_PHI_DICTIONARY.length).toBeGreaterThan(5);
    const aba = lookupPesticideIngredient('Abamectin 1.8 EC');
    expect(aba?.name).toBe('Abamectin');
    expect(aba?.phiDays).toBe(7);

    const suggestion = suggestPhiDays('Kho sam', 5);
    expect(suggestion.isSuggested).toBe(true);
    expect(suggestion.phiDays).toBe(3);

    const unknown = suggestPhiDays('Phan bon la huu co khong co trong tu dien', 14);
    expect(unknown.isSuggested).toBe(false);
    expect(unknown.phiDays).toBe(14);
  });

  it('sanitizes dangerous Excel formula injection cells while preserving negative numbers', () => {
    exportCapitalToExcel(
      [
        {
          id: 'm1',
          member_code: '=SUM(A1:A10)',
          full_name: '+CMD|calc',
          cccd: '@SUM(1,1)',
          phone: '-1+1',
          address: '-125000.50',
          member_type: 'CHINH_THUC',
          committed_capital: 10000000,
          paid_capital: 10000000,
          remaining_capital: 0,
          ownership_percentage: 10,
          capital_status: 'DU_VON',
          join_date: '2025-01-01',
        } as any,
      ],
      []
    );

    const memberRow = capturedAoaSheets[0][1];
    expect(memberRow[1]).toBe("'=SUM(A1:A10)");
    expect(memberRow[2]).toBe("'+CMD|calc");
    expect(memberRow[3]).toBe("'@SUM(1,1)");
    expect(memberRow[4]).toBe("'-1+1");
    expect(memberRow[5]).toBe('-125000.50');

    exportToExcel([{ note: '=HYPERLINK("http://evil")', amount: -500 }], 'test');
    expect(capturedJsonRows[0].note).toBe('\'=HYPERLINK("http://evil")');
    expect(capturedJsonRows[0].amount).toBe(-500);
  });
});
