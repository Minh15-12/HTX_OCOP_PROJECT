import { exportToExcel, exportToCSV } from '@/utils/exportUtils';

export interface EvidenceExportParams {
  evidenceId: string;
  title: string;
  criterionCode: string;
  sha256: string;
  uploadedDate: string;
  uploader?: string;
  cooperativeLegalName?: string;
  cooperativeAddress?: string;
  chainTab: 'COMBINED' | 'CONTRACTS' | 'PAYMENTS';
  flags: {
    isFarmPlot: boolean;
    isMemberChain: boolean;
    isCapital: boolean;
    isLabor: boolean;
    isPhi: boolean;
    isVietgapCert: boolean;
    isQuatest: boolean;
    isPasteur: boolean;
    isGs1: boolean;
    isIpShtt: boolean;
    isEnvPlan: boolean;
    isMarketWinmart: boolean;
    isProductStory: boolean;
    isAccountingSnapshot?: boolean;
    isBarcodeQrSnapshot?: boolean;
  };
  data: {
    farmPlots: any[];
    harvestPayments: any[];
    memberChain: any[];
    capitalRows: any[];
    localLabor: any[];
    phiLogs: any[];
    snapshot?: any;
  };
}

export function exportEvidenceToExcel(params: EvidenceExportParams): void {
  const {
    evidenceId,
    title,
    criterionCode,
    sha256,
    uploadedDate,
    uploader,
    cooperativeLegalName,
    cooperativeAddress,
    chainTab,
    flags,
    data,
  } = params;

  const filename = `MinhChung_${criterionCode}_${evidenceId}`;

  if (flags.isFarmPlot) {
    exportToExcel(
      data.farmPlots.map((p: any, idx: number) => ({
        STT: idx + 1,
        'Mã Thửa': p.code,
        'Số Tờ Bản Đồ': p.sheet,
        'Số Thửa': p.parcel,
        'Xã Viên / Chủ Hộ': p.owner,
        'Diện Tích (m2)': p.areaM2,
        'Diện Tích (ha)': p.areaHa,
        'Cây Trồng': p.crop,
        'Sản Lượng Dự Kiến (tấn)': p.yieldTons,
        'Tiêu Chuẩn': p.cert,
      })),
      filename,
      'VungTrong_PUC'
    );
    return;
  }

  if (flags.isMemberChain) {
    if (chainTab === 'PAYMENTS') {
      exportToExcel(
        data.harvestPayments.map((p: any, idx: number) => ({
          STT: idx + 1,
          'Mã Quyết Toán': p.settlementCode,
          'Mã Xã Viên': p.memberCode,
          'Họ Và Tên': p.memberName,
          'Sản Lượng (kg)': p.volumeKg,
          'Đơn Giá Bao Tiêu (đ/kg)': p.avgPrice,
          'Tổng Tiền Hàng (VNĐ)': p.grossAmount,
          'Cấn Trừ Nợ Đầu Vụ (VNĐ)': p.debtOffset,
          'Phí Dịch Vụ HTX 2.5% (VNĐ)': p.serviceFee,
          'Thực Nhận (VNĐ)': p.netPayout,
          'Mã Phiếu Chi': p.voucherNo,
          'Trạng Thái': p.status,
          'Ngày Quyết Toán': p.date,
        })),
        `${filename}_BangThanhToanNongSan`,
        'ThanhToanNongSan_Dieu74'
      );
    } else {
      exportToExcel(
        data.memberChain.map((m: any, idx: number) => ({
          STT: idx + 1,
          'Mã Xã Viên': m.code,
          'Họ Và Tên': m.name,
          'Số CCCD': m.cccd,
          'Địa Chỉ Cư Trú': m.address,
          'Diện Tích Đất Liên Kết (ha)': m.area,
          'Sản Lượng Bao Tiêu (tấn/vụ)': m.quota,
          'Hợp Đồng Liên Kết': m.contract,
          'Trạng Thái Bao Tiêu': m.status,
        })),
        `${filename}_LienKetChuoi`,
        'LienKetChuoiGiaTri'
      );
    }
    return;
  }

  if (flags.isCapital) {
    exportToExcel(
      data.capitalRows.map((c: any, idx: number) => ({
        STT: idx + 1,
        'Mã Xã Viên': c.member_code,
        'Họ Và Tên': c.full_name,
        'Loại Thành Viên': c.member_type,
        'Vốn Thực Góp (VNĐ)': c.paid_amount,
        'Tỷ Lệ Sở Hữu (%)': c.ratio_percent,
        'Hạn Mức Tín Dụng (VNĐ)': c.credit_limit,
      })),
      filename,
      'CoCauVonGop_HTX'
    );
    return;
  }

  if (flags.isLabor) {
    exportToExcel(
      data.localLabor.map((l: any, idx: number) => ({
        STT: idx + 1,
        'Họ Và Tên': l.name,
        'Năm Sinh': l.birthYear,
        'Số CCCD': l.cccd,
        'Hộ Khẩu Thường Trú': l.address,
        'Vị Trí Công Tác': l.role,
        'Xác Nhận Địa Phương':
          l.residencyStatus === 'LOCAL'
            ? 'Cư trú tại địa phương'
            : l.residencyStatus === 'NON_LOCAL'
            ? 'Ngoài địa phương'
            : 'Chưa đủ thông tin địa chỉ',
      })),
      filename,
      'LaoDongDiaPhuong'
    );
    return;
  }

  if (flags.isPhi) {
    exportToExcel(
      data.phiLogs.map((log: any, idx: number) => ({
        STT: idx + 1,
        'Ngày Canh Tác': log.date,
        'Lô / Thửa Đất': log.plot,
        'Hoạt Động': log.action,
        'Tên Thuốc / Phân Bón': log.material,
        'Hoạt Chất': log.activeIngredient,
        'Liều Lượng': log.dose,
        'Thời Gian Cách Ly PHI (Ngày)': log.phiDays,
        'Ngày Được Thu Hoạch': log.safeDate,
        'Trạng Thái ICS': log.status === 'VERIFIED' ? 'Đã duyệt ICS' : 'Chờ duyệt ICS',
        'Đánh Giá Cách Ly': log.isInQuarantine ? 'Đang trong thời gian cách ly PHI' : 'Đủ ngày PHI',
      })),
      filename,
      'NhatKyVietGAP_PHI'
    );
    return;
  }

  if (flags.isAccountingSnapshot && Array.isArray(data.snapshot?.rows)) {
    exportToExcel(
      data.snapshot.rows.map((r: any, idx: number) => ({
        STT: idx + 1,
        'Số Chứng Từ': r.entry_number || '-',
        'Ngày Ghi Sổ': r.entry_date || '-',
        'Diễn Giải (TT 71/2024)': r.description || '-',
        'Phát Sinh Nợ (VNĐ)': r.total_debit ?? 0,
        'Phát Sinh Có (VNĐ)': r.total_credit ?? 0,
      })),
      filename,
      'SoKeToan_TT71'
    );
    return;
  }

  if (flags.isBarcodeQrSnapshot && Array.isArray(data.snapshot?.rows)) {
    exportToExcel(
      data.snapshot.rows.map((r: any, idx: number) => ({
        STT: idx + 1,
        'Mã Lô GS1': r.lot_code || '-',
        'Ngày Thu Hoạch': r.harvest_date || '-',
        'Sản Lượng (kg)': r.quantity_kg || '0',
        'Mã GTIN GS1': r.gtin || '-',
        'Đường Dẫn Truy Xuất QR': r.trace_url || '-',
      })),
      filename,
      'MaVach_QR_LoHang'
    );
    return;
  }

  exportToExcel(
    [
      {
        'Mã Minh Chứng': evidenceId,
        'Tiêu Đề': title,
        'Chỉ Tiêu': criterionCode,
        'Đơn Vị': cooperativeLegalName || 'Hợp tác xã Nông nghiệp',
        'Địa Chỉ': cooperativeAddress || '-',
        'Mã Băm SHA-256': sha256,
        'Ngày Cập Nhật': uploadedDate,
        'Người Tải / Trích Xuất': uploader || 'Quản trị viên HTX',
      },
    ],
    filename,
    'ThongTinMinhChung'
  );
}

export function exportEvidenceToCsv(params: EvidenceExportParams): void {
  const filename = `MinhChung_${params.criterionCode}_${params.evidenceId}`;
  if (params.flags.isFarmPlot) {
    exportToCSV(
      params.data.farmPlots.map((p: any, idx: number) => ({
        STT: idx + 1,
        MaThua: p.code,
        SoTo: p.sheet,
        SoThua: p.parcel,
        XaVien: p.owner,
        DienTichM2: p.areaM2,
        DienTichHa: p.areaHa,
        CayTrong: p.crop,
        SanLuongTan: p.yieldTons,
      })),
      filename
    );
    return;
  }
  exportEvidenceToExcel(params);
}
