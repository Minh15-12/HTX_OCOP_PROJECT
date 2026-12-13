import { describe, it, expect, vi, beforeEach } from 'vitest';
import ExcelJS from 'exceljs';
import {
  buildCsvContent,
  buildExcelBuffer,
  buildExcelWorkbook,
  exportSheetsToExcel,
  exportToExcel,
  sanitizeSheetName,
} from '@/utils/exportUtils';
import {
  buildCapitalExcelSheets,
  buildCropSeasonsExcelSheets,
  buildMembersExcelSheets,
  buildSeasonBomExcelSheets,
} from '@/utils/excelExporter';
import {
  exportEvidenceToCsv,
  exportEvidenceToExcel,
  type EvidenceExportParams,
} from '@/features/ocop/components/evidences/viewer/evidenceExcelExporter';

async function loadWorkbookFromBuffer(buffer: ArrayBuffer): Promise<ExcelJS.Workbook> {
  // Verify valid OpenXML ZIP magic bytes (PK\x03\x04)
  const header = new Uint8Array(buffer.slice(0, 4));
  expect(Array.from(header)).toEqual([0x50, 0x4b, 0x03, 0x04]);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}

describe('Level 3 (3A) — Comprehensive Excel & CSV Table Export Test Suite (exceljs)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitizes invalid, overlong, and duplicate Excel worksheet names safely', () => {
    const used = new Set<string>();
    const n1 = sanitizeSheetName('Báo cáo: Chi/Tiết?Năm*2026[HTX]Rất_Dài_Hơn_31_Ký_Tự', used);
    expect(n1.length).toBeLessThanOrEqual(31);
    expect(n1).not.toMatch(/[:\\/?*[\]]/);

    const n2 = sanitizeSheetName('Bao_Cao_Trung', used);
    const n3 = sanitizeSheetName('Bao_Cao_Trung', used);
    expect(n2).toBe('Bao_Cao_Trung');
    expect(n3).toBe('Bao_Cao_Trung_2');
  });

  it('exports Capital & Transactions table (3 sheets) into a valid readable .xlsx file', async () => {
    const sheets = buildCapitalExcelSheets(
      [
        {
          id: 'm1',
          member_code: 'XV-001',
          full_name: 'Nguyễn Văn An',
          cccd: '068090001234',
          phone: '0912345678',
          address: 'Phường 12, TP. Đà Lạt, Lâm Đồng',
          member_type: 'CHINH_THUC',
          committed_capital: 50000000,
          contributed_capital: 50000000,
          remaining_capital: 0,
          ownership_percentage: 12.5,
          capital_status: 'DU_VON',
          join_date: '2024-07-01',
        } as any,
        {
          id: 'm2',
          member_code: '=HYPERLINK("http://evil")',
          full_name: '+Trần Thị Bình',
          cccd: '068091009876',
          phone: '0987654321',
          address: 'Thôn Thái Phiên, Đà Lạt',
          member_type: 'LIEN_KET_GOP_VON',
          committed_capital: 30000000,
          contributed_capital: 15000000,
          remaining_capital: 15000000,
          ownership_percentage: 7.5,
          capital_status: 'CHUA_DU',
          join_date: '2025-01-15',
        } as any,
      ],
      [
        {
          id: 'tx1',
          transaction_code: 'GV-2026-001',
          member_code: 'XV-001',
          member_name: 'Nguyễn Văn An',
          payment_method: 'LAND',
          amount: 50000000,
          contribution_date: '2024-07-05',
          certificate_code: 'GCN-VG-001',
          land_details: {
            land_certificate_no: 'CS 123456',
            plot_number: '142',
            map_sheet_number: '18',
            land_area_sqm: 1500,
          },
          status: 'APPROVED',
          notes: '@SUM(A1:A5) góp vốn đất',
        } as any,
      ],
      {
        total_committed_capital: 80000000,
        total_paid_capital: 65000000,
        remaining_capital: 15000000,
        completion_rate: 81.25,
        total_members: 2,
        contributed_member_count: 2,
      }
    );

    const buffer = await buildExcelBuffer(sheets);
    const wb = await loadWorkbookFromBuffer(buffer);

    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'Tong_Hop_Von_Xa_Vien',
      'Lich_Su_Giao_Dich',
      'Tong_Quan_Von',
    ]);

    const sMembers = wb.getWorksheet('Tong_Hop_Von_Xa_Vien')!;
    expect(sMembers.rowCount).toBe(3); // 1 header + 2 rows
    expect(sMembers.getRow(1).getCell(2).value).toBe('Mã xã viên');
    expect(sMembers.getRow(2).getCell(8).value).toBe(50000000);
    expect(sMembers.getRow(3).getCell(2).value).toBe('\'=HYPERLINK("http://evil")');
    expect(sMembers.getRow(3).getCell(3).value).toBe("'+Trần Thị Bình");

    const sTx = wb.getWorksheet('Lich_Su_Giao_Dich')!;
    expect(sTx.getRow(2).getCell(5).value).toBe('Quyền sử dụng đất');
    expect(sTx.getRow(2).getCell(9).value).toBe('CS 123456');
    expect(sTx.getRow(2).getCell(14).value).toBe("'@SUM(A1:A5) góp vốn đất");

    const sSummary = wb.getWorksheet('Tong_Quan_Von')!;
    expect(sSummary.getRow(5).getCell(2).value).toBe(80000000);
  });

  it('exports Members list table (17 columns) with status labels and formula protection', async () => {
    const sheets = buildMembersExcelSheets([
      {
        id: 'm1',
        member_code: 'XV-010',
        full_name: 'Lê Hoàng Nam',
        gender: 'Nam',
        dob: '1988-05-20',
        cccd: '068088001122',
        cccd_issue_date: '2021-06-01',
        cccd_issue_place: 'Cục CS QLHC về TTXH',
        phone: '0909111222',
        email: 'nam@htxtantien.vn',
        address: '-1+2 đường Hùng Vương, Đà Lạt',
        member_type: 'CHINH_THUC',
        committed_capital: 20000000,
        contributed_capital: 20000000,
        ownership_percentage: 5,
        status: 'ACTIVE',
        join_date: '2024-08-01',
      } as any,
    ]);

    const wb = await loadWorkbookFromBuffer(await buildExcelBuffer(sheets));
    const ws = wb.getWorksheet('Danh_Sach_Xa_Vien')!;
    expect(ws.getRow(1).cellCount).toBe(17);
    expect(ws.getRow(2).getCell(3).value).toBe('Lê Hoàng Nam');
    expect(ws.getRow(2).getCell(11).value).toBe("'-1+2 đường Hùng Vương, Đà Lạt");
    expect(ws.getRow(2).getCell(16).value).toBe('Đang hoạt động');
  });

  it('exports Crop Seasons table (12 columns) with Merkle logbook status', async () => {
    const sheets = buildCropSeasonsExcelSheets([
      {
        name: 'Vụ Thu Đông 2026 - Ớt chuông Sweet Palermo',
        crop: 'Ớt chuông Sweet Palermo',
        unit_code: 'PUC-LD-01',
        unit_name: 'Vùng nhà màng Thái Phiên',
        puc_quota_kg: 120000,
        seed_supplier: 'Rijk Zwaan F1',
        start_date: '2026-07-01T00:00:00Z',
        expected_end_date: '2026-12-15T00:00:00Z',
        actual_end_date: null,
        status: 'HARVESTING',
        logbook_status: 'FROZEN_ARCHIVED',
      },
    ]);

    const wb = await loadWorkbookFromBuffer(await buildExcelBuffer(sheets));
    const ws = wb.getWorksheet('Ke_Hoach_Mua_Vu')!;
    expect(ws.getRow(1).cellCount).toBe(12);
    expect(ws.getRow(2).getCell(6).value).toBe(120000);
    expect(ws.getRow(2).getCell(8).value).toBe('2026-07-01');
    expect(ws.getRow(2).getCell(11).value).toBe('Đang thu hoạch');
    expect(ws.getRow(2).getCell(12).value).toBe('Đã khóa sổ (Merkle)');
  });

  it('exports Season BOM table with accurate budget summation row', async () => {
    const sheets = buildSeasonBomExcelSheets(
      { name: 'Vụ Đông Xuân 2026', crop: 'Ớt chuông', unit_name: 'Khu A' },
      [
        {
          material_name: 'Phân hữu cơ vi sinh Đầu Trâu',
          sku: 'VT-HC-01',
          unit: 'kg',
          stage_phase: 'VEGETATIVE',
          standard_rate_per_sqm: 0.5,
          planned_quantity: 500,
          issued_quantity: 350,
          estimated_unit_price: 12000,
          notes: 'Bón lót định kỳ',
        },
        {
          material_name: '=Abamectin 1.8EC',
          sku: 'BVTV-ABA-02',
          unit: 'chai',
          stage_phase: 'FRUITING',
          standard_rate_per_sqm: 0.01,
          planned_quantity: 20,
          issued_quantity: 10,
          estimated_unit_price: 95000,
          notes: 'PHI 7 ngày',
        },
      ]
    );

    const wb = await loadWorkbookFromBuffer(await buildExcelBuffer(sheets));
    const ws = wb.getWorksheet('Du_Toan_BOM')!;
    // Row 1-3 title/meta/blank, Row 4 headers, Row 5-6 items, Row 7 total
    expect(ws.getRow(4).getCell(2).value).toBe('Tên vật tư');
    expect(ws.getRow(5).getCell(10).value).toBe(6000000);
    expect(ws.getRow(6).getCell(2).value).toBe("'=Abamectin 1.8EC");
    expect(ws.getRow(6).getCell(10).value).toBe(1900000);
    expect(ws.getRow(7).getCell(2).value).toBe('TỔNG CỘNG NGÂN SÁCH DỰ TOÁN');
    expect(ws.getRow(7).getCell(10).value).toBe(7900000);
  });

  it('exports General Accounting Journal, Voucher 02-VT, and OCOP 4-sheet bundle via multi-sheet helper', async () => {
    const buffer = await buildExcelBuffer([
      {
        name: 'So_Nhat_Ky_Chung',
        rows: [
          ['Số bút toán', 'Ngày ghi sổ', 'Tài khoản', 'Nợ (VNĐ)', 'Có (VNĐ)', 'Diễn giải'],
          ['GL-2026-001', '2026-10-01', '1111', 25000000, 0, 'Thu tiền bán ớt chuông'],
          ['', '', '5111', 0, 25000000, '=SUM(D2:E2)'],
        ],
        colWidths: [18, 14, 14, 18, 18, 36],
      },
      {
        name: 'Mau_02_VT',
        rows: [
          ['STT', 'Tên vật tư', 'ĐVT', 'Số lượng', 'Thành tiền'],
          [1, 'NPK 20-20-15 + TE', 'kg', 100, 1850000],
        ],
        colWidths: [6, 30, 10, 12, 18],
      },
      {
        name: '01_DANG_KY',
        rows: [['Sản phẩm OCOP', 'Ớt chuông Sweet Palermo']],
      },
      {
        name: '04_MINH_CHUNG_SHA256',
        rows: [
          ['STT', 'Tên minh chứng', 'SHA-256'],
          [1, 'Chứng nhận VietGAP', 'a'.repeat(64)],
        ],
      },
    ]);

    const wb = await loadWorkbookFromBuffer(buffer);
    expect(wb.worksheets).toHaveLength(4);
    expect(wb.getWorksheet('So_Nhat_Ky_Chung')!.getRow(3).getCell(6).value).toBe("'=SUM(D2:E2)");
    expect(wb.getWorksheet('Mau_02_VT')!.getRow(2).getCell(5).value).toBe(1850000);
    expect(wb.getWorksheet('04_MINH_CHUNG_SHA256')!.getRow(2).getCell(3).value).toBe('a'.repeat(64));
  });

  it('builds UTF-8 BOM CSV with escaped quotes and neutralized formula prefixes', () => {
    const csv = buildCsvContent([
      { Ma: '=1+1', Ten: 'HTX "Tân Tiến", Đà Lạt', SoTien: -450000, GhiChu: '@CMD' },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"HTX ""Tân Tiến"", Đà Lạt"');
    expect(csv).toContain('"-450000"');
    expect(csv).toContain('"\'@CMD"');
  });

  it('executes exportToExcel, exportSheetsToExcel, and all OCOP Live Evidence table branches without errors', async () => {
    await expect(
      exportToExcel([{ 'Mã lô': 'LOT-TT-P01-20261001-01', 'Sản lượng': 1250 }], 'test_lots', 'LoHang')
    ).resolves.toBeUndefined();

    await expect(
      exportSheetsToExcel([{ name: 'Sheet1', rows: [['Col1'], ['Val1']] }], 'unit_test.xlsx')
    ).resolves.toBeUndefined();

    const baseFlags = {
      isFarmPlot: false,
      isMemberChain: false,
      isCapital: false,
      isLabor: false,
      isPhi: false,
      isVietgapCert: false,
      isQuatest: false,
      isPasteur: false,
      isGs1: false,
      isIpShtt: false,
      isEnvPlan: false,
      isMarketWinmart: false,
      isProductStory: false,
    };

    const baseParams: EvidenceExportParams = {
      evidenceId: 'ev-01',
      title: 'Minh chứng OCOP',
      criterionCode: 'TC-A.1.1',
      sha256: 'b'.repeat(64),
      uploadedDate: '2026-10-15',
      chainTab: 'COMBINED',
      flags: { ...baseFlags },
      data: {
        farmPlots: [{ code: 'NM-01', sheet: '12', parcel: '45', owner: 'Nguyễn Văn A', areaM2: 1000, areaHa: 0.1, crop: 'Ớt chuông', yieldTons: 5, cert: 'VietGAP' }],
        harvestPayments: [{ settlementCode: 'QT-01', memberCode: 'XV-01', memberName: 'Nguyễn Văn A', volumeKg: 500, avgPrice: 45000, grossAmount: 22500000, debtOffset: 5000000, serviceFee: 562500, netPayout: 16937500, voucherNo: 'PC-01', status: 'PAID', date: '2026-10-10' }],
        memberChain: [{ code: 'XV-01', name: 'Nguyễn Văn A', cccd: '068090001234', address: 'Đà Lạt', area: 0.5, quota: 25, contract: 'HD-01', status: 'ACTIVE' }],
        capitalRows: [{ member_code: 'XV-01', full_name: 'Nguyễn Văn A', member_type: 'Chính thức', paid_amount: 50000000, ratio_percent: 10, credit_limit: 15000000 }],
        localLabor: [{ name: 'Trần Văn B', birthYear: 1990, cccd: '068090005678', address: 'Phường 12, Đà Lạt', role: 'Kỹ thuật viên', residencyStatus: 'LOCAL' }],
        phiLogs: [{ date: '2026-10-01', plot: 'NM-01', action: 'Phun thuốc', material: 'Abamectin', activeIngredient: 'Abamectin', dose: '0.5L', phiDays: 7, safeDate: '2026-10-08', status: 'VERIFIED', isInQuarantine: false }],
      },
    };

    // Exercise every single branch in evidenceExcelExporter
    expect(() => exportEvidenceToExcel({ ...baseParams, flags: { ...baseFlags, isFarmPlot: true } })).not.toThrow();
    expect(() => exportEvidenceToExcel({ ...baseParams, flags: { ...baseFlags, isMemberChain: true }, chainTab: 'PAYMENTS' })).not.toThrow();
    expect(() => exportEvidenceToExcel({ ...baseParams, flags: { ...baseFlags, isMemberChain: true }, chainTab: 'COMBINED' })).not.toThrow();
    expect(() => exportEvidenceToExcel({ ...baseParams, flags: { ...baseFlags, isCapital: true } })).not.toThrow();
    expect(() => exportEvidenceToExcel({ ...baseParams, flags: { ...baseFlags, isLabor: true } })).not.toThrow();
    expect(() => exportEvidenceToExcel({ ...baseParams, flags: { ...baseFlags, isPhi: true } })).not.toThrow();
    expect(() => exportEvidenceToExcel(baseParams)).not.toThrow();
    expect(() => exportEvidenceToCsv({ ...baseParams, flags: { ...baseFlags, isFarmPlot: true } })).not.toThrow();

    // Ensure workbook creation with empty rows doesn't crash
    const emptyWb = await buildExcelWorkbook([{ name: 'Empty', rows: [] }]);
    expect(emptyWb.getWorksheet('Empty')?.rowCount).toBe(0);
  });
});
