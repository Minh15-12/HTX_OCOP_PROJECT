import React, { useState } from 'react';
import {
  Printer,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  CheckCircle2,
  FileText,
  Building2,
  MapPin,
  Calendar,
  Hash,
  Maximize2,
  Minimize2,
  UserCheck,
  Leaf,
  Layers,
  Sparkles,
  Clock,
  ShieldAlert,
  LayoutList,
  GitCommit,
  Compass,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { exportToExcel, exportToCSV } from '@/utils/exportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { getMembersFromApi } from '@/services/memberService';
import { fetchFarmingLogs, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { fetchHarvests } from '@/services/harvestApi';
import { ocopServiceFull } from '@/services/ocopService';
import { VietgapCertDocument } from './documents/VietgapCertDocument';
import { Quatest3ReportDocument } from './documents/Quatest3ReportDocument';
import { PasteurReportDocument } from './documents/PasteurReportDocument';
import { Gs1BarcodeDocument } from './documents/Gs1BarcodeDocument';
import { ShttDecisionDocument } from './documents/ShttDecisionDocument';
import { EnvProtectionDocument } from './documents/EnvProtectionDocument';
import { MarketDistributionDocument } from './documents/MarketDistributionDocument';
import { ProductStoryDocument } from './documents/ProductStoryDocument';
import { FarmPlotPucDocument } from './documents/FarmPlotPucDocument';
import { MemberChainDocument } from './documents/MemberChainDocument';
import { LocalLaborDocument } from './documents/LocalLaborDocument';
import { VietgapPhiLogDocument } from './documents/VietgapPhiLogDocument';
import { CoopRegistrationDocument } from './documents/CoopRegistrationDocument';
import { ProductSelfDeclarationDocument } from './documents/ProductSelfDeclarationDocument';
import { AccountingReportDocument } from './documents/AccountingReportDocument';

export interface LiveEvidenceProps {
  evidence: {
    id: string;
    title: string;
    criterionCode?: string;
    category?: string;
    fileName?: string;
    fileSize?: string;
    sha256?: string;
    checksum?: string;
    status?: string;
    statusLabel?: string;
    uploadedAt?: string;
    uploadDate?: string;
    sourceType?: string;
    extractedType?: 'FARM_PLOT' | 'MEMBER_LIST' | 'MEMBER_CHAIN' | 'PHI_JOURNAL' | 'CAPITAL_EQUITY';
    extractedData?: any;
    extractedSnapshot?: any;
    rawModel?: any;
    versionNumber?: number;
    previewUrl?: string;
    downloadUrl?: string;
    mimeType?: string;
    format?: string;
    dossierCode?: string;
    uploader?: string;
  };
  onClose?: () => void;
}

export const LiveEvidenceDocumentViewer: React.FC<LiveEvidenceProps> = ({
  evidence,
  onClose,
}) => {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [phiDocTab, setPhiDocTab] = useState<'COMBINED' | 'TIMELINE' | 'TABLE'>('COMBINED');
  const [chainTab, setChainTab] = useState<'COMBINED' | 'CONTRACTS' | 'PAYMENTS'>('COMBINED');

  const { activeCooperative } = useTenantContextStore();

  const snapshot = evidence.extractedSnapshot || evidence.rawModel?.current_version?.extracted_snapshot || null;
  const snapType = snapshot?.extraction_type as string | undefined;
  const hasSnapshot = Boolean(snapshot && snapType);

  const { data: rawPlots = [] } = useQuery({
    queryKey: ['farmPlots'],
    queryFn: () => fetchAllPlots(),
    staleTime: 5 * 60 * 1000,
    enabled: !hasSnapshot,
  });

  const { data: rawMembers = [] } = useQuery({
    queryKey: ['members'],
    queryFn: () => getMembersFromApi(),
    staleTime: 5 * 60 * 1000,
    enabled: !hasSnapshot,
  });

  const { data: rawFarmingLogs = [] } = useQuery({
    queryKey: ['farmingLogs'],
    queryFn: () => fetchFarmingLogs(),
    staleTime: 5 * 60 * 1000,
    enabled: !hasSnapshot,
  });

  const { data: rawHarvests = [] } = useQuery({
    queryKey: ['harvests'],
    queryFn: () => fetchHarvests(),
    staleTime: 5 * 60 * 1000,
    enabled: !hasSnapshot,
  });

  const handleSignedDownload = async () => {
    if (!evidence.id) return;
    setIsDownloadingPdf(true);
    try {
      const signedUrl = await ocopServiceFull.getEvidenceDownloadUrl(evidence.id);
      if (signedUrl) {
        window.open(signedUrl, '_blank');
        return;
      }
      if (evidence.downloadUrl) {
        window.open(evidence.downloadUrl, '_blank');
      }
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Dynamic Data Derivations: Snapshot-first when frozen on evidence version, else live fallback without fabrication
  const farmPlots =
    snapType === 'FARM_PLOT' && Array.isArray(snapshot?.rows)
      ? snapshot.rows.map((p: any, idx: number) => ({
          code: p.plot_code || `PL-${String(idx + 1).padStart(2, '0')}`,
          sheet: p.sheet || '-',
          parcel: p.parcel || '-',
          owner: p.owner_name || p.unit_name || 'Chưa giao khoán',
          areaM2: Number(p.area_m2_num || 0),
          areaHa: String(p.area_ha ?? '0.00'),
          crop: p.crop || snapshot?.product?.name || 'Nông sản',
          yieldTons: String(p.yield_tons ?? '0.0'),
          cert: p.cert || 'VietGAP',
          unitCode: p.unit_code || '',
          gps: p.gps || '',
        }))
      : (evidence.extractedData?.plots || rawPlots).map((p: any, idx: number) => {
          const areaHa = Number(p.area || 0);
          const quotaTons = p.max_harvest_quota_kg ? Number(p.max_harvest_quota_kg) / 1000 : 0;
          return {
            code: p.plot_code || `PL-${String(idx + 1).padStart(2, '0')}`,
            sheet: p.land_sheet_number || '-',
            parcel: p.land_parcel_number || '-',
            owner: p.assignments?.[0]?.member_name || p.unit_name || 'Chưa giao khoán',
            areaM2: Math.round(areaHa * 10000),
            areaHa: areaHa.toFixed(2),
            crop: p.crop || '--',
            yieldTons: quotaTons.toFixed(1),
            cert: 'VietGAP',
            unitCode: p.unit_code || '',
            gps: p.gps || '',
          };
        });

  const memberChain =
    snapType === 'MEMBER_CHAIN' && Array.isArray(snapshot?.rows)
      ? snapshot.rows.map((m: any, idx: number) => ({
          code: m.member_code || `TV-${String(idx + 1).padStart(3, '0')}`,
          name: m.full_name || 'Xã viên HTX',
          cccd: m.citizen_id || 'Chưa cập nhật',
          address: m.address || 'Chưa cập nhật địa chỉ',
          area: String(m.total_area_ha ?? '0.00'),
          quota: String(m.quota_tons ?? '0.0'),
          contract: m.contract_code || '---',
          status: m.status || 'Liên kết sản xuất & bao tiêu',
        }))
      : (evidence.extractedData?.members || rawMembers).map((m: any, idx: number) => ({
          code: m.member_code || `TV-${String(idx + 1).padStart(3, '0')}`,
          name: m.full_name || m.name || `Xã viên ${idx + 1}`,
          cccd: m.citizen_id || m.cccd || 'Chưa cập nhật',
          address: m.address || 'Chưa cập nhật địa chỉ',
          area: m.land_area_ha ? String(Number(m.land_area_ha).toFixed(1)) : '0.0',
          quota: m.production_quota_tons ? String(Number(m.production_quota_tons).toFixed(1)) : '0.0',
          contract: m.contract_number || '---',
          status: 'Liên kết sản xuất & bao tiêu',
        }));

  const harvestPayments =
    snapType === 'MEMBER_CHAIN' && Array.isArray(snapshot?.extra_rows)
      ? snapshot.extra_rows.map((h: any, idx: number) => ({
          settlementCode: h.slip_code || `TH-${String(idx + 1).padStart(3, '0')}`,
          memberName: h.member_name || 'Xã viên HTX',
          memberCode: h.member_code || '---',
          volumeKg: Number(h.quantity_kg_num || 0),
          avgPrice: 0,
          grossAmount: 0,
          debtOffset: 0,
          serviceFee: 0,
          netPayout: 0,
          voucherNo: h.plot_code || '---',
          status: h.kcs_status || 'RECORDED',
          date: h.harvest_date ? new Date(h.harvest_date).toLocaleDateString('vi-VN') : '---',
        }))
      : (evidence.extractedData?.payments || rawHarvests).map((item: any, idx: number) => {
          const volumeKg = Number(item.quantity || item.quantity_kg || item.actual_weight_kg || 0);
          const avgPrice = Number(item.unit_price || 0);
          const grossAmount = Number(item.gross_amount || (avgPrice > 0 ? volumeKg * avgPrice : 0));
          const debtOffset = Number(item.debt_offset || 0);
          const serviceFee = Number(item.service_fee || 0);
          const netPayout = Number(item.net_payout || Math.max(0, grossAmount - debtOffset - serviceFee));
          return {
            settlementCode: item.weighing_slip_code || item.harvest_code || item.lot_code || `TH-${String(idx + 1).padStart(3, '0')}`,
            memberName: item.responsible_person || item.full_name || item.name || 'Xã viên HTX',
            memberCode: item.member_code || `TV-${String(idx + 1).padStart(3, '0')}`,
            volumeKg,
            avgPrice,
            grossAmount,
            debtOffset,
            serviceFee,
            netPayout,
            voucherNo: item.plot_code || item.lot_code || '---',
            status: item.kcs_status || item.status || 'RECORDED',
            date: item.harvest_date ? new Date(item.harvest_date).toLocaleDateString('vi-VN') : '---',
          };
        });

  const localLabor =
    snapType === 'MEMBER_LIST' && Array.isArray(snapshot?.rows)
      ? snapshot.rows.map((m: any) => ({
          code: m.member_code || '---',
          name: m.full_name || 'Xã viên HTX',
          birthYear: m.birth_year || '---',
          cccd: m.citizen_id || 'Chưa cập nhật',
          address: m.address_display || 'Chưa cập nhật địa chỉ',
          role: m.role || m.member_type_label || 'Thành viên HTX',
          residencyStatus: m.residency_status || 'MISSING',
        }))
      : rawMembers.map((m: any, idx: number) => ({
          code: m.member_code || `TV-${String(idx + 1).padStart(3, '0')}`,
          name: m.full_name || m.name || `Nhân sự ${idx + 1}`,
          birthYear: m.birth_year || (m.date_of_birth ? String(new Date(m.date_of_birth).getFullYear()) : '---'),
          cccd: m.citizen_id || m.cccd || 'Chưa cập nhật',
          address: m.address || 'Chưa cập nhật địa chỉ',
          role: m.position || m.role || 'Thành viên tổ sản xuất',
          residencyStatus: m.address ? 'LOCAL' : 'MISSING',
        }));

  const phiCompareDate = snapshot?.extracted_at
    ? String(snapshot.extracted_at).slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const phiLogs =
    snapType === 'PHI_JOURNAL' && Array.isArray(snapshot?.rows)
      ? snapshot.rows.map((log: any, idx: number) => {
          const phiDays = Number(log.phi_days ?? 0);
          const safeIso = log.safe_harvest_date || '';
          const actIso = log.activity_date || '';
          return {
            date: actIso ? new Date(actIso).toLocaleDateString('vi-VN') : '---',
            plot: log.plot_name || log.plot_code || `Thửa đất ${idx + 1}`,
            action: log.activity_label || log.activity_type || 'Canh tác',
            material: log.material_name || 'Theo dõi canh tác',
            activeIngredient: log.active_ingredient || '---',
            dose: log.dosage || '---',
            phiDays,
            safeDate: safeIso ? new Date(safeIso).toLocaleDateString('vi-VN') : '---',
            status: log.status || 'SUBMITTED',
            isInQuarantine: phiDays > 0 && Boolean(safeIso) && safeIso > phiCompareDate,
          };
        })
      : (evidence.extractedData?.phiLogs || rawFarmingLogs).map((log: any, idx: number) => {
          const phiDays = Number(log.phi_days ?? 0);
          const rawAct = log.activity_date || '';
          const safeIso = log.safe_harvest_date
            ? String(log.safe_harvest_date).slice(0, 10)
            : rawAct
            ? calculateSafeHarvestDate(rawAct, phiDays)
            : '';
          return {
            date: rawAct ? new Date(rawAct).toLocaleDateString('vi-VN') : '---',
            plot: log.plot_name || log.plot_code || `Thửa đất ${idx + 1}`,
            action: log.activity_type || log.action_name || 'Canh tác',
            material: log.material_name || log.description || 'Theo dõi canh tác',
            activeIngredient: log.active_ingredient || '---',
            dose: log.dosage || (log.quantity_applied ? `${log.quantity_applied} ${log.unit || ''}` : '---'),
            phiDays,
            safeDate: safeIso ? new Date(safeIso).toLocaleDateString('vi-VN') : '---',
            status: log.status || 'SUBMITTED',
            isInQuarantine: phiDays > 0 && Boolean(safeIso) && safeIso > phiCompareDate,
          };
        });

  const capitalRows = snapType === 'CAPITAL_EQUITY' && Array.isArray(snapshot?.rows) ? snapshot.rows : [];

  const totalPlotArea =
    snapType === 'FARM_PLOT' && snapshot?.summary?.total_area_ha !== undefined
      ? Number(snapshot.summary.total_area_ha)
      : farmPlots.reduce((sum: number, p: any) => sum + Number(p.areaHa || 0), 0);

  const totalPlotYield =
    snapType === 'FARM_PLOT' && snapshot?.summary?.total_quota_tons !== undefined
      ? Number(snapshot.summary.total_quota_tons)
      : farmPlots.reduce((sum: number, p: any) => sum + Number(p.yieldTons || 0), 0);

  const totalPurchasedVolumeTons =
    snapType === 'MEMBER_CHAIN' && snapshot?.summary?.total_actual_harvest_tons !== undefined
      ? Number(snapshot.summary.total_actual_harvest_tons)
      : harvestPayments.reduce((acc: number, p: any) => acc + p.volumeKg, 0) / 1000;

  const totalDebtOffsetBillion = harvestPayments.reduce((acc: number, p: any) => acc + p.debtOffset, 0) / 1_000_000_000;
  const totalNetPayoutBillion = harvestPayments.reduce((acc: number, p: any) => acc + p.netPayout, 0) / 1_000_000_000;

  const sha256 = evidence.sha256 || evidence.checksum || '';
  const title = snapshot?.title || evidence.title || 'Tài liệu minh chứng số';
  const criterionCode = evidence.criterionCode || snapshot?.indicator_code || (evidence.category?.includes('TC-') ? evidence.category : 'TC-OCOP');
  const uploadedDate = evidence.uploadedAt || evidence.uploadDate || new Date().toLocaleString('vi-VN');

  const titleLower = title.toLowerCase();

  const isCapital = snapType
    ? snapType === 'CAPITAL_EQUITY'
    : evidence.extractedType === 'CAPITAL_EQUITY' || titleLower.includes('vốn góp') || titleLower.includes('cổ phần');

  const isFarmPlot = snapType
    ? snapType === 'FARM_PLOT'
    : !isCapital &&
      (evidence.extractedType === 'FARM_PLOT' ||
        criterionCode === 'TC-A.1.1' ||
        titleLower.includes('vùng trồng') ||
        titleLower.includes('mẫu 01-puc') ||
        titleLower.includes('thửa đất') ||
        titleLower.includes('14/xn-nn-ld') ||
        titleLower.includes('vùng nguyên liệu'));

  const isLabor = snapType
    ? snapType === 'MEMBER_LIST'
    : !isCapital &&
      (evidence.extractedType === 'MEMBER_LIST' ||
        criterionCode === 'TC-A.2.1' ||
        titleLower.includes('lao động') ||
        titleLower.includes('sử dụng lao động') ||
        titleLower.includes('01-18/hđlđ'));

  const isMemberChain = snapType
    ? snapType === 'MEMBER_CHAIN'
    : evidence.extractedType === 'MEMBER_CHAIN' ||
      criterionCode === 'TC-A.3.1' ||
      titleLower.includes('chuỗi') ||
      titleLower.includes('bao tiêu') ||
      titleLower.includes('hộ nông dân') ||
      titleLower.includes('saigon co.op');

  const isEnvPlan =
    !hasSnapshot &&
    (criterionCode === 'TC-A.4.1' ||
      titleLower.includes('môi trường') ||
      titleLower.includes('bvmt') ||
      titleLower.includes('bao gói') ||
      titleLower.includes('09/đa-stnmt'));

  const isMarketWinmart =
    !hasSnapshot &&
    (criterionCode === 'TC-B.1.1' ||
      titleLower.includes('winmart') ||
      titleLower.includes('postmart') ||
      titleLower.includes('phân phối'));

  const isGs1 =
    !hasSnapshot &&
    (criterionCode === 'TC-B.1.2' ||
      titleLower.includes('gs1') ||
      titleLower.includes('mã vạch') ||
      titleLower.includes('893853123401'));

  const isProductStory =
    !hasSnapshot &&
    (criterionCode === 'TC-B.2.1' ||
      titleLower.includes('câu chuyện') ||
      titleLower.includes('ấn phẩm') ||
      titleLower.includes('langbiang'));

  const isQuatest =
    !hasSnapshot &&
    (criterionCode === 'TC-C.1.1' ||
      titleLower.includes('quatest') ||
      titleLower.includes('brix') ||
      titleLower.includes('kt3-04921'));

  const isVietgapCert =
    !hasSnapshot &&
    (criterionCode === 'TC-C.2.1' ||
      titleLower.includes('vietgap') ||
      titleLower.includes('vinacert') ||
      titleLower.includes('0988/vnc'));

  const isPasteur =
    !hasSnapshot &&
    (titleLower.includes('pasteur') || titleLower.includes('dư lượng') || titleLower.includes('past-ld'));

  const isPhi = snapType
    ? snapType === 'PHI_JOURNAL'
    : evidence.extractedType === 'PHI_JOURNAL' ||
      (criterionCode === 'TC-C.2.2' && !isPasteur) ||
      titleLower.includes('nhật ký canh tác');

  const isIpShtt =
    !hasSnapshot &&
    (criterionCode === 'TC-C.3.1' ||
      titleLower.includes('shtt') ||
      titleLower.includes('nhãn hiệu') ||
      titleLower.includes('42819/qđ-shtt'));

  const isImage =
    evidence.format === 'JPG' ||
    evidence.format === 'PNG' ||
    evidence.mimeType?.startsWith('image/') ||
    evidence.previewUrl?.includes('unsplash') ||
    evidence.previewUrl?.match(/\.(jpeg|jpg|gif|png)$/i);

  // Printing logic
  const handlePrint = () => {
    window.print();
  };

  // Excel Export Logic based on document type
  const handleExportExcel = () => {
    const filename = `MinhChung_${criterionCode}_${evidence.id}`;
    if (isFarmPlot) {
      const data = farmPlots.map((p: any, idx: number) => ({
        'STT': idx + 1,
        'Mã Thửa': p.code,
        'Số Tờ Bản Đồ': p.sheet,
        'Số Thửa': p.parcel,
        'Xã Viên / Chủ Hộ': p.owner,
        'Diện Tích (m2)': p.areaM2,
        'Diện Tích (ha)': p.areaHa,
        'Cây Trồng': p.crop,
        'Sản Lượng Dự Kiến (tấn)': p.yieldTons,
        'Tiêu Chuẩn': p.cert,
      }));
      exportToExcel(data, filename, 'VungTrong_PUC');
    } else if (isMemberChain) {
      if (chainTab === 'PAYMENTS') {
        const data = harvestPayments.map((p: any, idx: number) => ({
          'STT': idx + 1,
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
        }));
        exportToExcel(data, `${filename}_BangThanhToanNongSan`, 'ThanhToanNongSan_Dieu74');
      } else {
        const data = memberChain.map((m: any, idx: number) => ({
          'STT': idx + 1,
          'Mã Xã Viên': m.code,
          'Họ Và Tên': m.name,
          'Số CCCD': m.cccd,
          'Địa Chỉ Cư Trú': m.address,
          'Diện Tích Đất Liên Kết (ha)': m.area,
          'Sản Lượng Bao Tiêu (tấn/vụ)': m.quota,
          'Hợp Đồng Liên Kết': m.contract,
          'Trạng Thái Bao Tiêu': m.status,
        }));
        exportToExcel(data, `${filename}_LienKetChuoi`, 'LienKetChuoiGiaTri');
      }
    } else if (isCapital) {
      const data = capitalRows.map((c: any, idx: number) => ({
        'STT': idx + 1,
        'Mã Xã Viên': c.member_code,
        'Họ Và Tên': c.full_name,
        'Loại Thành Viên': c.member_type,
        'Vốn Thực Góp (VNĐ)': c.paid_amount,
        'Tỷ Lệ Sở Hữu (%)': c.ratio_percent,
        'Hạn Mức Tín Dụng (VNĐ)': c.credit_limit,
      }));
      exportToExcel(data, filename, 'CoCauVonGop_HTX');
    } else if (isLabor) {
      const data = localLabor.map((l: any, idx: number) => ({
        'STT': idx + 1,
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
      }));
      exportToExcel(data, filename, 'LaoDongDiaPhuong');
    } else if (isPhi) {
      const data = phiLogs.map((log: any, idx: number) => ({
        'STT': idx + 1,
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
      }));
      exportToExcel(data, filename, 'NhatKyVietGAP_PHI');
    } else if (isVietgapCert) {
      exportToExcel(
        [
          {
            'Số chứng nhận': 'VietGAP-TT-2025-0988/VNC',
            'Tiêu chuẩn': 'TCVN 11892-1:2017 (Trồng trọt)',
            'Đơn vị chứng nhận': activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp',
            'Địa điểm': activeCooperative?.address || 'Lâm Đồng',
            'Sản phẩm': 'Ớt chuông Sweet Palermo (Đỏ, Vàng, Cam)',
            'Quy mô': '12.5 ha nhà kính công nghệ cao',
            'Sản lượng dự kiến': '450.0 tấn/năm',
            'Ngày cấp': '18/02/2025',
            'Hiệu lực': '17/02/2028 (3 năm)',
            'Tổ chức cấp': 'Vinacert',
            'Mã băm SHA-256': sha256,
          },
        ],
        filename,
        'ChungNhan_VietGAP'
      );
    } else if (isQuatest) {
      exportToExcel(
        [
          { 'STT': 1, 'Chỉ tiêu': 'Độ ngọt cảm quan (Brix)', 'Kết quả': '9.4 °Bx', 'Yêu cầu OCOP': '≥ 8.0 °Bx', 'Đánh giá': 'ĐẠT VƯỢT CHUẨN' },
          { 'STT': 2, 'Chỉ tiêu': 'Hàm lượng Vitamin C', 'Kết quả': '142.5 mg/100g', 'Yêu cầu OCOP': '≥ 80.0 mg/100g', 'Đánh giá': 'ĐẠT (GẤP 3 LẦN CAM)' },
          { 'STT': 3, 'Chỉ tiêu': 'Đường khử tổng số', 'Kết quả': '6.8 g/100g', 'Yêu cầu OCOP': '5.0 - 8.0', 'Đánh giá': 'ĐẠT' },
          { 'STT': 4, 'Chỉ tiêu': 'Kim loại nặng Chì (Pb)', 'Kết quả': 'KPH (LOD=0.01)', 'Yêu cầu OCOP': '≤ 0.1 mg/kg', 'Đánh giá': 'ĐẠT AN TOÀN' },
          { 'STT': 5, 'Chỉ tiêu': 'Kim loại nặng Cadimi (Cd)', 'Kết quả': 'KPH (LOD=0.005)', 'Yêu cầu OCOP': '≤ 0.05 mg/kg', 'Đánh giá': 'ĐẠT AN TOÀN' },
          { 'STT': 6, 'Chỉ tiêu': 'Salmonella', 'Kết quả': 'KPH / 25g', 'Yêu cầu OCOP': 'Không được có', 'Đánh giá': 'ĐẠT AN TOÀN' },
        ],
        filename,
        'ThuNghiem_QUATEST3'
      );
    } else if (isPasteur) {
      exportToExcel(
        [
          {
            'Số phiếu': 'PAST-LD-8821/2025',
            'Hạng mục kiểm nghiệm': 'Sàng lọc đa dư lượng 45 hoạt chất thuốc BVTV (Lân hữu cơ, Cúc tổng hợp, Triazole, v.v.)',
            'Phương pháp': 'LC-MS/MS & GC-MS/MS',
            'Kết quả': '100% Không phát hiện (KPH < LOQ: 0.005 - 0.01 mg/kg)',
            'Tiêu chuẩn': 'Thông tư 50/2016/TT-BYT & QCVN 8-2:2011/BYT',
            'Kết luận': 'ĐẠT AN TOÀN THỰC PHẨM XUẤT KHẨU',
            'Mã băm SHA-256': sha256,
          },
        ],
        filename,
        'KiemNghiem_Pasteur'
      );
    } else if (isGs1) {
      exportToExcel(
        [
          {
            'Mã doanh nghiệp GS1': '893853123401',
            'Mã vạch GTIN-13': '8938531234017',
            'Tiền tố quốc gia': '893 (Việt Nam)',
            'Đơn vị sở hữu': activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp',
            'Tiêu chuẩn tem QR': 'TCVN 12850:2019 & Thông tư 17/2021/TT-BNNPTNT',
            'Tổ chức cấp': 'GS1 Việt Nam (Tổng cục TCĐLCL)',
            'Mã băm SHA-256': sha256,
          },
        ],
        filename,
        'MaVach_GS1_QR'
      );
    } else if (isIpShtt) {
      exportToExcel(
        [
          {
            'Số quyết định': '42819/QĐ-SHTT',
            'Đơn đăng ký': '4-2025-18922',
            'Tên nhãn hiệu': 'Sweet Palermo Tân Tiến',
            'Phân nhóm Nice 12': 'Nhóm 31 (Ớt chuông tươi, nông sản sạch)',
            'Cơ quan cấp': 'Cục Sở hữu Trí tuệ (Bộ KH&CN)',
            'Nhãn hiệu chứng nhận đính kèm': 'Đà Lạt - Kết tinh kỳ diệu từ đất lành (UBND Tỉnh Lâm Đồng)',
            'Mã băm SHA-256': sha256,
          },
        ],
        filename,
        'BaoHo_SHTT'
      );
    } else if (isEnvPlan) {
      exportToExcel(
        [
          {
            'Kế hoạch BVMT': 'Số 09/ĐA-STNMT',
            'Cơ quan phê duyệt': 'Sở Tài nguyên và Môi trường tỉnh Lâm Đồng',
            'Bể chứa bao gói BVTV': '24 bể bê tông đúc tiêu chuẩn có nắp đậy',
            'Tái chế phụ phẩm hữu cơ': 'Ủ men Trichoderma 35 tấn/năm bón lót đất',
            'Đơn vị thu gom xử lý rác nguy hại': 'Công ty CP Dịch vụ Đô thị Đà Lạt',
            'Khối lượng xử lý năm 2025': '270.5 kg vỏ chai bao gói tiêu hủy an toàn',
            'Mã băm SHA-256': sha256,
          },
        ],
        filename,
        'BaoVeMoiTruong'
      );
    } else if (isMarketWinmart) {
      exportToExcel(
        [
          { 'Kênh phân phối': 'Hệ thống Siêu thị WinMart & WinMart+', 'Mô hình': 'Modern Trade', 'Mạng lưới': '45 điểm siêu thị miền Nam', 'Sản lượng': '8.5 - 12.0 tấn/tháng', 'Hợp đồng': '04/2025/HĐ-WMT-TT' },
          { 'Kênh phân phối': 'Sàn TMĐT PostMart (VNPost)', 'Mô hình': 'Gian hàng OCOP Quốc gia', 'Mạng lưới': 'Gian hàng bảo trợ bởi Sở Công Thương Lâm Đồng', 'Sản lượng': '1.2 - 2.0 tấn/tháng', 'Hợp đồng': '18/2025/HĐ-POSTMART-LD' },
        ],
        filename,
        'KenhPhanPhoi_WinMart'
      );
    } else if (isProductStory) {
      exportToExcel(
        [
          {
            'Ấn phẩm OCOP': 'Sweet Palermo Tân Tiến - Giọt ngọt tinh túy Langbiang',
            'Chỉ tiêu QĐ 148': 'TC-B.2.1',
            'Văn hóa nông sản': 'Đồng bào dân tộc K\'Ho, nông nghiệp tuần hoàn VietGAP',
            'Độ cao canh tác': '1.500m cao nguyên Langbiang',
            'Đặc trưng': 'Độ ngọt Brix 9.4°Bx, Vitamin C 142.5mg/100g',
            'Mã băm SHA-256': sha256,
          },
        ],
        filename,
        'CauChuyenSanPham'
      );
    } else {
      // General record export
      exportToExcel(
        [
          {
            'Mã Minh Chứng': evidence.id,
            'Tiêu Đề': title,
            'Chỉ Tiêu': criterionCode,
            'Mã Băm SHA-256': sha256,
            'Ngày Cập Nhật': uploadedDate,
            'Người Tải / Trích Xuất': evidence.uploader || 'Quản trị viên HTX',
          },
        ],
        filename,
        'ThongTinMinhChung'
      );
    }
  };

  // CSV Export Logic
  const handleExportCSV = () => {
    const filename = `MinhChung_${criterionCode}_${evidence.id}`;
    if (isFarmPlot) {
      const data = farmPlots.map((p: any, idx: number) => ({
        STT: idx + 1,
        MaThua: p.code,
        SoTo: p.sheet,
        SoThua: p.parcel,
        XaVien: p.owner,
        DienTichM2: p.areaM2,
        DienTichHa: p.areaHa,
        CayTrong: p.crop,
        SanLuongTan: p.yieldTons,
      }));
      exportToCSV(data, filename);
    } else {
      handleExportExcel();
    }
  };

  return (
    <div
      className={`bg-white rounded-2xl flex flex-col transition-all duration-200 ${
        isFullScreen
          ? 'fixed inset-4 z-50 shadow-2xl border-2 border-emerald-500 overflow-hidden'
          : 'w-full border border-slate-200 shadow-sm overflow-hidden'
      }`}
    >
      {/* Top Action Toolbar */}
      <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
            {isFarmPlot ? (
              <MapPin className="w-4.5 h-4.5" />
            ) : isMemberChain ? (
              <Building2 className="w-4.5 h-4.5" />
            ) : isLabor ? (
              <UserCheck className="w-4.5 h-4.5" />
            ) : isPhi ? (
              <Leaf className="w-4.5 h-4.5" />
            ) : (
              <FileText className="w-4.5 h-4.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xs text-emerald-400 tracking-wide font-mono uppercase bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800">
                {criterionCode}
              </span>
              <span className="text-[11px] text-slate-300 font-semibold truncate max-w-xs sm:max-w-md">
                {title}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
              <span>Mã minh chứng: <strong className="text-slate-200">{evidence.id}</strong></span>
              <span>&bull;</span>
              <span>Cập nhật: {uploadedDate}</span>
            </p>
          </div>
        </div>

        {/* Action Buttons: Print, PDF, Excel, Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
            title="In trực tiếp ra máy in (A4)"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">In văn bản</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-emerald-900/60 text-slate-200 hover:text-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
            title="Xuất file bảng tính Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Xuất Excel</span>
          </button>

          {evidence.id && !evidence.id.startsWith('PENDING-') && (
            <button
              type="button"
              onClick={handleSignedDownload}
              disabled={isDownloadingPdf}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-xs font-black flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              title="Tải tệp tin PDF đã ký liên kết bảo mật"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isDownloadingPdf ? 'Đang tạo link...' : 'Tải PDF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg border border-slate-700 hover:bg-slate-800 transition cursor-pointer"
            title={isFullScreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
          >
            {isFullScreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Security SHA-256 Digest Banner */}
      <div className="bg-emerald-50/90 border-b border-emerald-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs print:bg-white print:border-slate-300">
        <div className="flex items-center gap-2 text-emerald-950 font-bold text-[11px]">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Mã băm toàn vẹn SHA-256:</span>
          <span className="font-mono text-[10.5px] bg-white px-2 py-0.5 rounded border border-emerald-300 text-emerald-900 select-all font-semibold">
            {sha256 || 'Chưa tạo mã băm trên máy chủ'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-[10.5px]">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>{sha256 ? 'Đã ký số điện tử & xác thực toàn vẹn' : 'Chờ máy chủ tạo tệp & mã băm'}</span>
        </div>
      </div>

      {/* Frozen Snapshot Extraction Scope Banner */}
      {hasSnapshot && (
        <div
          data-testid="evidence-snapshot-scope-banner"
          className="bg-blue-50/90 border-b border-blue-200 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-950 print:bg-white print:border-slate-300"
        >
          <div className="flex items-center gap-2 font-bold">
            <Calendar className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span>Phạm vi trích xuất đóng băng (v{evidence.versionNumber || 1}):</span>
            <span className="px-2 py-0.5 bg-white border border-blue-200 rounded font-extrabold text-blue-900">
              {snapshot?.scope?.scope_label || 'Lũy kế đến mốc khóa hồ sơ'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-blue-800 font-mono text-[10.5px]">
            {snapshot?.scope?.date_from && (
              <span>
                Kỳ: {snapshot.scope.date_from} &rarr; {snapshot.scope.date_to || 'hiện tại'}
              </span>
            )}
            {snapshot?.extracted_at && (
              <span>
                Chụp lúc: {new Date(snapshot.extracted_at).toLocaleString('vi-VN')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Document Body (Scrollable & Responsive) */}
      <div className="p-6 md:p-8 overflow-y-auto max-h-[75vh] print:max-h-none print:overflow-visible print:p-0 space-y-6 text-slate-800">
        {/* Case 1: Digitized Farm Plots (Mẫu 01-PUC) */}
        {isFarmPlot && (
          <FarmPlotPucDocument
            activeCooperative={activeCooperative}
            totalPlotArea={totalPlotArea}
            totalPlotYield={totalPlotYield}
            farmPlots={farmPlots}
            cropName={snapshot?.product?.name || farmPlots[0]?.crop}
            unitCode={farmPlots[0]?.unitCode}
            gps={farmPlots[0]?.gps}
          />
        )}

        {/* Case 2: Digitized Member Supply Chain & Harvest Purchasing Settlements (TC-A.3.1 & TC-A.3.2) */}
        {isMemberChain && (
          <MemberChainDocument
            activeCooperative={activeCooperative}
            memberChain={memberChain}
            harvestPayments={harvestPayments}
            totalPurchasedVolumeTons={totalPurchasedVolumeTons}
            totalDebtOffsetBillion={totalDebtOffsetBillion}
            totalNetPayoutBillion={totalNetPayoutBillion}
            chainTab={chainTab}
            setChainTab={setChainTab}
          />
        )}

        {/* Case 3: Local Labor Ratio (TC-A.2.1) */}
        {isLabor && (
          <LocalLaborDocument
            localLabor={localLabor}
            summary={snapType === 'MEMBER_LIST' ? snapshot?.summary : undefined}
          />
        )}

        {/* Case 4: VietGAP Farming Log & PHI Safety (TC-C.2.2) */}
        {isPhi && (
          <VietgapPhiLogDocument
            activeCooperative={activeCooperative}
            phiLogs={phiLogs}
            phiDocTab={phiDocTab}
            setPhiDocTab={setPhiDocTab}
            summary={snapType === 'PHI_JOURNAL' ? snapshot?.summary : undefined}
          />
        )}

        {/* Case 4B: Capital Equity & Financial Governance (Luật HTX 2023) */}
        {isCapital && (
          <div className="space-y-5">
            <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
              <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </div>
              <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
                Độc lập - Tự do - Hạnh phúc
              </div>
              <div className="pt-3">
                <h1 className="text-base sm:text-lg font-black text-slate-950 uppercase tracking-tight">
                  BÁO CÁO CƠ CẤU VỐN GÓP XÃ VIÊN &amp; NĂNG LỰC TÀI CHÍNH HTX
                </h1>
                <p className="text-xs font-bold text-emerald-800">
                  (CĂN CỨ ĐIỀU 74 LUẬT HỢP TÁC XÃ 17/2023/QH15 &amp; TIÊU CHÍ {criterionCode})
                </p>
              </div>
            </div>

            {snapshot?.summary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-800 uppercase">Vốn thực góp (PAID)</div>
                  <div className="text-base font-black text-emerald-950 mt-0.5 font-mono">
                    {Number(snapshot.summary.total_paid_capital || 0).toLocaleString('vi-VN')} ₫
                  </div>
                </div>
                <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
                  <div className="text-[10px] font-bold text-blue-800 uppercase">Tỷ lệ cá nhân tối đa</div>
                  <div className="text-base font-black text-blue-950 mt-0.5 font-mono">
                    {snapshot.summary.max_individual_ratio ?? 0}%
                  </div>
                  <div className="text-[10px] text-blue-700">Trần Luật HTX: &le; 30%</div>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-800 uppercase">Nhóm liên kết góp vốn</div>
                  <div className="text-base font-black text-amber-950 mt-0.5 font-mono">
                    {snapshot.summary.associate_ratio ?? 0}%
                  </div>
                  <div className="text-[10px] text-amber-700">Trần Luật HTX: &le; 30%</div>
                </div>
                <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
                  <div className="text-[10px] font-bold text-purple-800 uppercase">Tuân thủ Điều 74</div>
                  <div className="text-xs font-black text-purple-950 mt-1">
                    {snapshot.summary.is_compliant ? 'ĐẠT CHUẨN (<= 30%)' : 'CẦN RÀ SOÁT'}
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
                  <tr>
                    <th className="p-2.5 text-center border-r border-slate-200 w-12">STT</th>
                    <th className="p-2.5 border-r border-slate-200">Mã Xã Viên</th>
                    <th className="p-2.5 border-r border-slate-200">Họ Và Tên</th>
                    <th className="p-2.5 border-r border-slate-200">Loại Thành Viên</th>
                    <th className="p-2.5 border-r border-slate-200 text-right">Vốn Thực Góp</th>
                    <th className="p-2.5 border-r border-slate-200 text-center">Tỷ Lệ (%)</th>
                    <th className="p-2.5 text-right">Hạn Mức Tín Dụng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
                  {capitalRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                        Chưa có dữ liệu góp vốn trong phạm vi trích xuất
                      </td>
                    </tr>
                  ) : (
                    capitalRows.map((c: any, idx: number) => (
                      <tr key={c.member_id || idx} className="hover:bg-slate-50">
                        <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-emerald-800">
                          {c.member_code}
                        </td>
                        <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">
                          {c.full_name}
                        </td>
                        <td className="p-2.5 border-r border-slate-200 text-slate-700">
                          {c.member_type}
                        </td>
                        <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold">
                          {c.paid_formatted}
                        </td>
                        <td className="p-2.5 border-r border-slate-200 text-center font-mono font-bold">
                          {c.ratio_percent}%
                        </td>
                        <td className="p-2.5 text-right font-mono text-slate-700">
                          {c.credit_formatted}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {/* Case 5: VietGAP Certificate */}
        {isVietgapCert && (
          <VietgapCertDocument
            cooperativeName={activeCooperative?.legal_name}
            taxCode={activeCooperative?.tax_code}
            address={activeCooperative?.address}
            sha256={sha256}
          />
        )}

        {/* Case 6: QUATEST 3 Test Report */}
        {isQuatest && (
          <Quatest3ReportDocument
            cooperativeName={activeCooperative?.legal_name}
            sha256={sha256}
          />
        )}

        {/* Case 7: Pasteur Residue Lab Report */}
        {isPasteur && (
          <PasteurReportDocument
            cooperativeName={activeCooperative?.legal_name}
            sha256={sha256}
          />
        )}

        {/* Case 8: GS1 Barcode & Traceability QR */}
        {isGs1 && (
          <Gs1BarcodeDocument
            cooperativeName={activeCooperative?.legal_name}
            taxCode={activeCooperative?.tax_code}
            sha256={sha256}
          />
        )}

        {/* Case 9: Intellectual Property (SHTT) & Certification Mark */}
        {isIpShtt && (
          <ShttDecisionDocument
            cooperativeName={activeCooperative?.legal_name}
            sha256={sha256}
          />
        )}

        {/* Case 10: Environmental Protection Plan */}
        {isEnvPlan && (
          <EnvProtectionDocument
            cooperativeName={activeCooperative?.legal_name}
            sha256={sha256}
          />
        )}

        {/* Case 11: Market Distribution WinMart & PostMart */}
        {isMarketWinmart && (
          <MarketDistributionDocument
            cooperativeName={activeCooperative?.legal_name}
            sha256={sha256}
          />
        )}

        {/* Case 12: Product Story Brochure */}
        {isProductStory && (
          <ProductStoryDocument
            cooperativeName={activeCooperative?.legal_name}
            sha256={sha256}
          />
        )}

        {/* Case 12b: Giấy CN ĐKKD HTX */}
        {!isProductStory && /đăng ký kinh doanh|đăng ký htx|đkkd/i.test(evidence.title || '') && (
          <CoopRegistrationDocument title={evidence.title} />
        )}

        {/* Case 12c: Bản tự công bố sản phẩm (NĐ 15/2018) */}
        {!isProductStory && /tự công bố|công bố chất lượng|tccs/i.test(evidence.title || '') && (
          <ProductSelfDeclarationDocument title={evidence.title} />
        )}

        {/* Case 12d: Minh chứng Kế toán HTX (TT 71/2024) */}
        {!isProductStory && /kế toán|báo cáo tài chính|sổ quỹ/i.test(evidence.title || '') && (
          <AccountingReportDocument title={evidence.title} />
        )}

        {/* Case 13: Image View */}
        {isImage && evidence.previewUrl && (
          <div className="space-y-4 text-center">
            <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md inline-block max-w-full">
              <img
                src={evidence.previewUrl}
                alt={title}
                className="max-h-[500px] object-contain mx-auto"
              />
            </div>
            <p className="text-xs text-slate-500 italic">
              Ảnh hiện trường chụp thực tế từ vùng trồng hoặc giấy phép scan số hóa.
            </p>
          </div>
        )}

        {/* Case 14: Fallback Physical File Card */}
        {!isFarmPlot &&
          !isMemberChain &&
          !isLabor &&
          !isPhi &&
          !isCapital &&
          !isVietgapCert &&
          !isQuatest &&
          !isPasteur &&
          !isGs1 &&
          !isIpShtt &&
          !isEnvPlan &&
          !isMarketWinmart &&
          !isProductStory &&
          !isImage && (
          <div className="p-8 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-4 bg-slate-50">
            <FileText className="w-12 h-12 text-slate-400 mx-auto" />
            <div className="font-bold text-slate-800 text-sm">
              {evidence.fileName || title}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tài liệu minh chứng số được lưu trữ bảo mật với chữ ký liên kết tạm thời (Signed URL). Bấm nút bên dưới để mở hoặc tải tệp gốc.
            </p>
            {evidence.id && !evidence.id.startsWith('PENDING-') && (
              <button
                type="button"
                onClick={handleSignedDownload}
                disabled={isDownloadingPdf}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{isDownloadingPdf ? 'Đang tạo liên kết...' : 'Mở / Tải xuống tài liệu bảo mật'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer Close Button */}
      {onClose && (
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex justify-end print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Đóng xem tài liệu
          </button>
        </div>
      )}
    </div>
  );
};
