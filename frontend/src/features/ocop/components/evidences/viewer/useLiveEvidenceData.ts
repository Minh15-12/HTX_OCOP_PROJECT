import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { getMembersFromApi } from '@/services/memberService';
import { fetchFarmingLogs, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { fetchHarvests } from '@/services/harvestApi';
import { ocopServiceFull } from '@/services/ocopService';

export interface LiveEvidenceInput {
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
}

export function useLiveEvidenceData(evidence: LiveEvidenceInput) {
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const { activeCooperative } = useTenantContextStore();

  const snapshot =
    evidence.extractedSnapshot || evidence.rawModel?.current_version?.extracted_snapshot || null;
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

  const farmPlots = useMemo(
    () =>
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
          }),
    [snapType, snapshot, evidence.extractedData, rawPlots]
  );

  const memberChain = useMemo(
    () =>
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
          })),
    [snapType, snapshot, evidence.extractedData, rawMembers]
  );

  const harvestPayments = useMemo(
    () =>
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
              settlementCode:
                item.weighing_slip_code ||
                item.harvest_code ||
                item.lot_code ||
                `TH-${String(idx + 1).padStart(3, '0')}`,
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
          }),
    [snapType, snapshot, evidence.extractedData, rawHarvests]
  );

  const localLabor = useMemo(
    () =>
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
          })),
    [snapType, snapshot, rawMembers]
  );

  const phiCompareDate = snapshot?.extracted_at
    ? String(snapshot.extracted_at).slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const phiLogs = useMemo(
    () =>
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
          }),
    [snapType, snapshot, phiCompareDate, evidence.extractedData, rawFarmingLogs]
  );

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
  const criterionCode =
    evidence.criterionCode || snapshot?.indicator_code || (evidence.category?.includes('TC-') ? evidence.category : 'TC-OCOP');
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

  const isCoopReg = !isProductStory && /đăng ký kinh doanh|đăng ký htx|đkkd/i.test(evidence.title || '');
  const isSelfDecl = !isProductStory && /tự công bố|công bố chất lượng|tccs/i.test(evidence.title || '');
  const isAccounting = !isProductStory && /kế toán|báo cáo tài chính|sổ quỹ/i.test(evidence.title || '');

  const isImage = Boolean(
    evidence.format === 'JPG' ||
      evidence.format === 'PNG' ||
      evidence.mimeType?.startsWith('image/') ||
      evidence.previewUrl?.includes('unsplash') ||
      evidence.previewUrl?.match(/\.(jpeg|jpg|gif|png)$/i)
  );

  return {
    activeCooperative,
    snapshot,
    snapType,
    hasSnapshot,
    isDownloadingPdf,
    handleSignedDownload,
    farmPlots,
    memberChain,
    harvestPayments,
    localLabor,
    phiLogs,
    capitalRows,
    totalPlotArea,
    totalPlotYield,
    totalPurchasedVolumeTons,
    totalDebtOffsetBillion,
    totalNetPayoutBillion,
    sha256,
    title,
    criterionCode,
    uploadedDate,
    flags: {
      isCapital,
      isFarmPlot,
      isLabor,
      isMemberChain,
      isEnvPlan,
      isMarketWinmart,
      isGs1,
      isProductStory,
      isQuatest,
      isVietgapCert,
      isPasteur,
      isPhi,
      isIpShtt,
      isCoopReg,
      isSelfDecl,
      isAccounting,
      isImage,
    },
  };
}
