import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchFarmingLogs,
  deleteFarmingLog,
  createFarmingLog,
  verifyFarmingLog,
  rejectFarmingLog,
  unverifyFarmingLog,
} from '@/services/farmingLogApi';
import {
  fetchCropSeasons,
  CropSeason,
  fetchSeasonMaterialReconciliations,
  saveSeasonMaterialReconciliations,
  freezeSeasonLogbook,
} from '@/services/cropSeasonApi';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { fetchHarvests } from '@/services/harvestApi';
import { reportApi } from '@/services/reportApi';
import type {
  FarmingLog,
  FarmPlot,
  HarvestItem,
  SeasonMaterialReconciliation,
  FarmingLogPayload,
  IcsRiskTier,
} from '@/types/agriculture';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useCropSeasonContextStore } from '@/stores/cropSeasonContextStore';
import { useToast } from '@/components/ui/ToastNotification';
import { useAuthStore } from '@/stores/authStore';
import type { LogbookTabKey } from '../../pages/FarmingLogsPage';

export type IcsStatusFilter = 'ALL' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'VOIDED';
export type AnomalyFilter = 'ALL' | 'ALL_FLAGS' | 'BACKDATED' | 'GPS_UNVERIFIED';

export function useFarmingLogsPageData() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { user, hasRole } = useAuthStore();
  const canReviewIcs = hasRole([
    'SYSTEM_ADMIN',
    'ADMIN',
    'CRITERIA_ADMIN',
    'HTX_OWNER',
    'HTX_DIRECTOR',
    'AGRICULTURE_OFFICER',
    'HTX_STAFF',
  ]);
  const canEditIcsPolicy = hasRole([
    'SYSTEM_ADMIN',
    'ADMIN',
    'CRITERIA_ADMIN',
    'HTX_OWNER',
    'HTX_DIRECTOR',
    'AGRICULTURE_OFFICER',
  ]);
  const { activeCooperative } = useTenantContextStore();
  const { selectedSeasonId: globalSeasonId, setSelectedSeasonId: setGlobalSeasonId } = useCropSeasonContextStore();
  const [isExportingCoverPdf, setIsExportingCoverPdf] = useState<boolean>(false);
  const [searchParams] = useSearchParams();
  const paramSeasonId = searchParams.get('season_id') || searchParams.get('seasonId');
  const paramTab = searchParams.get('tab') as LogbookTabKey | null;
  const paramIcs = searchParams.get('ics') as IcsStatusFilter | null;
  const paramAnomaly = searchParams.get('anomaly') as AnomalyFilter | null;
  const paramTier = searchParams.get('tier') as IcsRiskTier | null;

  const validTabs: LogbookTabKey[] = ['cover', 'fertigation', 'ipm', 'harvests', 'reconciliation', 'phi', 'all_logs'];

  // Tab State & Advanced Filters
  const [activeTab, setActiveTab] = useState<LogbookTabKey>(
    paramTab && validTabs.includes(paramTab) ? paramTab : 'cover'
  );
  const coopKey = activeCooperative?.id || 'default';
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [selectedActivity, setSelectedActivity] = useState<string>('ALL');
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(
    paramSeasonId || (globalSeasonId && globalSeasonId !== 'all' ? globalSeasonId : 'ALL')
  );
  const [hasUserPickedSeason, setHasUserPickedSeason] = useState<boolean>(false);
  const handleUserSelectSeasonId = (id: string) => {
    setHasUserPickedSeason(true);
    setSelectedSeasonId(id);
    setGlobalSeasonId(id === 'ALL' ? 'all' : id);
  };
  const [selectedPlotId, setSelectedPlotId] = useState<string>('');
  const [icsStatusFilter, setIcsStatusFilter] = useState<IcsStatusFilter>(
    paramIcs && ['ALL', 'SUBMITTED', 'VERIFIED', 'REJECTED', 'VOIDED'].includes(paramIcs) ? paramIcs : 'ALL'
  );
  const [riskTierFilter, setRiskTierFilter] = useState<'ALL' | IcsRiskTier>(
    paramTier && ['GREEN', 'YELLOW', 'RED'].includes(paramTier) ? paramTier : 'ALL'
  );
  const [anomalyFilter, setAnomalyFilter] = useState<AnomalyFilter>(
    paramAnomaly && ['ALL', 'ALL_FLAGS', 'BACKDATED', 'GPS_UNVERIFIED'].includes(paramAnomaly) ? paramAnomaly : 'ALL'
  );
  const [tablePlotFilter, setTablePlotFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  useEffect(() => {
    if (paramTab && validTabs.includes(paramTab)) {
      setActiveTab(paramTab);
    }
    if (paramIcs && ['ALL', 'SUBMITTED', 'VERIFIED', 'REJECTED', 'VOIDED'].includes(paramIcs)) {
      setIcsStatusFilter(paramIcs);
    }
    if (paramAnomaly && ['ALL', 'ALL_FLAGS', 'BACKDATED', 'GPS_UNVERIFIED'].includes(paramAnomaly)) {
      setAnomalyFilter(paramAnomaly);
    }
    if (paramTier && ['GREEN', 'YELLOW', 'RED'].includes(paramTier)) {
      setRiskTierFilter(paramTier);
    }
  }, [paramTab, paramIcs, paramAnomaly, paramTier]);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSavingReconciliation, setIsSavingReconciliation] = useState<boolean>(false);
  const [isFreezingLogbook, setIsFreezingLogbook] = useState<boolean>(false);

  // Modals & Dossier
  const [amendmentModalLog, setAmendmentModalLog] = useState<FarmingLog | null>(null);
  const [correctModalLog, setCorrectModalLog] = useState<FarmingLog | null>(null);
  const [correctModalTab, setCorrectModalTab] = useState<'CORRECT' | 'VOID'>('CORRECT');
  const openCorrectOrVoidModal = (log: FarmingLog, initialTab: 'CORRECT' | 'VOID' = 'CORRECT') => {
    setCorrectModalTab(initialTab);
    setCorrectModalLog(log);
  };
  const [isDossierModalOpen, setIsDossierModalOpen] = useState<boolean>(false);
  const [rejectionModalLog, setRejectionModalLog] = useState<FarmingLog | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState<boolean>(false);
  const [redVerifyModalLog, setRedVerifyModalLog] = useState<FarmingLog | null>(null);
  const [redVerifyReason, setRedVerifyReason] = useState<string>('');
  const [isRedVerifying, setIsRedVerifying] = useState<boolean>(false);
  const [unverifyModalLog, setUnverifyModalLog] = useState<FarmingLog | null>(null);
  const [unverifyReason, setUnverifyReason] = useState<string>('');
  const [isUnverifying, setIsUnverifying] = useState<boolean>(false);

  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isFertModalOpen, setIsFertModalOpen] = useState(false);
  const [isIpmModalOpen, setIsIpmModalOpen] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [selectedLogForDetailModal, setSelectedLogForDetailModal] = useState<FarmingLog | null>(null);
  const [selectedLogForEdit, setSelectedLogForEdit] = useState<FarmingLog | null>(null);
  const [logToDelete, setLogToDelete] = useState<FarmingLog | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Query Mùa Vụ
  const { data: seasonsData } = useQuery({ queryKey: ['cropSeasons'], queryFn: () => fetchCropSeasons() });
  const seasons: CropSeason[] = Array.isArray(seasonsData) ? seasonsData : (seasonsData as any)?.data || [];

  // Query Thửa Đất
  const { data: rawPlots = [] } = useQuery<FarmPlot[]>({
    queryKey: ['farmPlots'],
    queryFn: () => fetchAllPlots(),
  });

  const plots: FarmPlot[] = useMemo(() => (Array.isArray(rawPlots) ? rawPlots : []), [rawPlots]);

  useEffect(() => {
    if (plots.length > 0 && !selectedPlotId) {
      setSelectedPlotId(plots[0].id);
    }
  }, [plots, selectedPlotId]);

  // Đồng bộ lựa chọn mùa vụ với URL hoặc thanh Header toàn cục (mặc định giữ "Tất cả mùa vụ" để khớp badge hậu kiểm ICS)
  useEffect(() => {
    if (paramSeasonId) {
      setSelectedSeasonId(paramSeasonId);
      return;
    }
    if (hasUserPickedSeason) return;

    const synced = !globalSeasonId || globalSeasonId === 'all' ? 'ALL' : globalSeasonId;
    if (synced !== selectedSeasonId) {
      setSelectedSeasonId(synced);
    }
  }, [paramSeasonId, globalSeasonId, hasUserPickedSeason, selectedSeasonId]);

  // Query Nhật Ký Canh Tác (lọc đúng theo mùa vụ đang chọn + giữ dữ liệu mượt không nháy trắng)
  const {
    data: rawLogsList = [],
    isLoading,
    error: logsError,
    refetch: refetchLogs,
  } = useQuery<FarmingLog[]>({
    queryKey: ['farming-logs', coopKey, selectedSeasonId, debouncedSearch, selectedActivity],
    queryFn: async () =>
      fetchFarmingLogs({
        crop_season_id: selectedSeasonId !== 'ALL' ? selectedSeasonId : undefined,
        search: debouncedSearch.trim() || undefined,
        activity_type: selectedActivity !== 'ALL' ? selectedActivity : undefined,
      }),
    enabled: seasons.length > 0 || selectedSeasonId !== 'ALL',
    placeholderData: keepPreviousData,
  });

  const currentSeason = useMemo(() => {
    if (selectedSeasonId !== 'ALL') {
      const exact = seasons.find((s) => s.id === selectedSeasonId);
      if (exact) return exact;
    }
    if (rawLogsList.length > 0) {
      const counts = new Map<string, number>();
      for (const l of rawLogsList) {
        if (l.crop_season_id) counts.set(l.crop_season_id, (counts.get(l.crop_season_id) || 0) + 1);
      }
      const bestActive = seasons
        .filter((s) => s.status === 'ACTIVE')
        .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0))[0];
      if (bestActive && (counts.get(bestActive.id) || 0) > 0) return bestActive;
    }
    return seasons.find((s) => s.status === 'ACTIVE') || seasons[0];
  }, [seasons, selectedSeasonId, rawLogsList]);
  const isSeasonReadOnly = currentSeason?.status === 'COMPLETED' || currentSeason?.logbook_status === 'FROZEN_ARCHIVED';

  const logsList = useMemo(() => {
    if (selectedSeasonId === 'ALL') return rawLogsList;
    return rawLogsList.filter((l) => l.crop_season_id === selectedSeasonId);
  }, [rawLogsList, selectedSeasonId]);

  // Tổng hợp cảnh báo hậu kiểm ICS & Phân luồng rủi ro
  const icsSummary = useMemo(() => {
    const activeLogs = logsList.filter((l) => (l.status || 'SUBMITTED').toUpperCase() !== 'VOIDED');
    const pendingLogs = activeLogs.filter((l) => (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED');
    const verifiedCount = activeLogs.filter((l) => (l.status || '').toUpperCase() === 'VERIFIED').length;
    const pendingCount = pendingLogs.length;
    const greenPending = pendingLogs.filter((l) => (l.ics_risk_tier || 'GREEN') === 'GREEN').length;
    const yellowPending = pendingLogs.filter((l) => l.ics_risk_tier === 'YELLOW').length;
    const redPending = pendingLogs.filter((l) => l.ics_risk_tier === 'RED').length;
    const rejectedCount = activeLogs.filter((l) => (l.status || '').toUpperCase() === 'REJECTED').length;
    const backdatedCount = activeLogs.filter((l) => l.is_backdated).length;
    const gpsUnverifiedCount = activeLogs.filter((l) => l.is_gps_verified === false).length;
    const duplicatePhotoCount = activeLogs.filter(
      (l) => Array.isArray(l.attachments) && l.attachments.some((a) => a.is_duplicate_hash)
    ).length;
    const conflictCount = activeLogs.filter(
      (l) => l.compatibility_status === 'CRITICAL_CONFLICT' || l.compatibility_status === 'PROHIBITED'
    ).length;
    const anomalyCount = activeLogs.filter(
      (l) =>
        l.is_backdated ||
        l.is_gps_verified === false ||
        (Array.isArray(l.attachments) && l.attachments.some((a) => a.is_duplicate_hash)) ||
        l.compatibility_status === 'CRITICAL_CONFLICT' ||
        l.compatibility_status === 'PROHIBITED' ||
        l.ics_risk_tier === 'RED'
    ).length;
    return {
      totalActiveCount: activeLogs.length,
      verifiedCount,
      pendingCount,
      greenPending,
      yellowPending,
      redPending,
      rejectedCount,
      backdatedCount,
      gpsUnverifiedCount,
      duplicatePhotoCount,
      conflictCount,
      anomalyCount,
    };
  }, [logsList]);

  const greenPendingLogs = useMemo(
    () =>
      logsList.filter(
        (l) =>
          (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED' &&
          (l.ics_risk_tier || 'GREEN') === 'GREEN'
      ),
    [logsList]
  );

  // Danh sách sau khi áp dụng bộ lọc nâng cao
  const filteredAllLogs = useMemo(() => {
    return logsList.filter((l) => {
      const logStatus = (l.status || 'SUBMITTED').toUpperCase();
      if (icsStatusFilter !== 'ALL' && logStatus !== icsStatusFilter) return false;
      if (riskTierFilter !== 'ALL') {
        const tier = l.ics_risk_tier || 'GREEN';
        if (tier !== riskTierFilter) return false;
      }
      if (tablePlotFilter !== 'ALL' && l.plot_id !== tablePlotFilter) return false;

      if (anomalyFilter === 'BACKDATED' && !l.is_backdated) return false;
      if (anomalyFilter === 'GPS_UNVERIFIED' && l.is_gps_verified !== false) return false;
      if (
        anomalyFilter === 'ALL_FLAGS' &&
        !l.is_backdated &&
        l.is_gps_verified !== false &&
        !(Array.isArray(l.attachments) && l.attachments.some((a) => a.is_duplicate_hash)) &&
        l.compatibility_status !== 'CRITICAL_CONFLICT' &&
        l.compatibility_status !== 'PROHIBITED' &&
        l.ics_risk_tier !== 'RED'
      ) {
        return false;
      }

      const actDate = (l.activity_date || '').slice(0, 10);
      if (dateFrom && actDate && actDate < dateFrom) return false;
      if (dateTo && actDate && actDate > dateTo) return false;

      return true;
    });
  }, [logsList, icsStatusFilter, riskTierFilter, tablePlotFilter, anomalyFilter, dateFrom, dateTo]);

  // Query Thu Hoạch
  const { data: rawHarvests = [] } = useQuery<HarvestItem[]>({
    queryKey: ['harvests', selectedSeasonId],
    queryFn: () =>
      fetchHarvests({
        crop_season_id: selectedSeasonId !== 'ALL' ? selectedSeasonId : undefined,
        per_page: 200,
      }),
  });

  const seasonHarvests = useMemo(() => (Array.isArray(rawHarvests) ? rawHarvests : []), [rawHarvests]);

  // Query Đối Soát Cân Bằng Vật Tư Cuối Vụ
  const { data: rawReconciliations = [] } = useQuery<SeasonMaterialReconciliation[]>({
    queryKey: ['season-reconciliations', currentSeason?.id],
    queryFn: () => (currentSeason?.id ? fetchSeasonMaterialReconciliations(currentSeason.id) : Promise.resolve([])),
    enabled: !!currentSeason?.id,
  });

  const reconciliations = useMemo(
    () => (Array.isArray(rawReconciliations) ? rawReconciliations : []),
    [rawReconciliations]
  );

  // Pagination cho Bảng Flat Logs
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    selectedActivity,
    selectedSeasonId,
    icsStatusFilter,
    riskTierFilter,
    anomalyFilter,
    tablePlotFilter,
    dateFrom,
    dateTo,
  ]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAllLogs.slice(start, start + pageSize);
  }, [filteredAllLogs, currentPage, pageSize]);

  // Statistics
  const stats = useMemo(() => {
    const total = logsList.length;
    const sprayCount = logsList.filter(
      (l) => l.activity_type === 'SPRAYING' || l.activity_type === 'FERTILIZATION'
    ).length;
    const quarantineCount = logsList.filter((l) => l.phi_days && l.phi_days > 0).length;
    const gpsAndPhotoCount = logsList.filter(
      (l) => l.gps_latitude && l.attachment_reference && l.attachment_reference.length > 0
    ).length;
    const complianceRate = total > 0 ? Math.round((gpsAndPhotoCount / total) * 100) : 100;
    return { total, sprayCount, quarantineCount, complianceRate };
  }, [logsList]);

  const invalidateLogQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['farming-logs'] });
    queryClient.invalidateQueries({ queryKey: ['season-reconciliations'] });
    queryClient.invalidateQueries({ queryKey: ['farmingLogsPendingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['pendingFarmingLogsDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  // Handlers
  const handleCreateFastLog = async (payload: FarmingLogPayload) => {
    try {
      await createFarmingLog(payload);
      invalidateLogQueries();
      showToast('Đã lưu bản ghi nhật ký VietGAP thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể lưu nhật ký. Vui lòng kiểm tra lại!', 'error');
      throw err;
    }
  };

  const [isRefreshingReconciliation, setIsRefreshingReconciliation] = useState<boolean>(false);

  const handleRefreshReconciliation = async () => {
    if (!currentSeason?.id) return;
    try {
      setIsRefreshingReconciliation(true);
      const fresh = await fetchSeasonMaterialReconciliations(currentSeason.id, true);
      queryClient.setQueryData(['season-reconciliations', currentSeason.id], fresh);
      showToast('Đã đồng bộ lại số liệu 3 chiều từ Kho & Nhật ký!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể đồng bộ số liệu đối soát.', 'error');
    } finally {
      setIsRefreshingReconciliation(false);
    }
  };

  const handleSaveReconciliation = async (items: any[]) => {
    if (!currentSeason?.id) return;
    try {
      setIsSavingReconciliation(true);
      await saveSeasonMaterialReconciliations(currentSeason.id, items);
      queryClient.invalidateQueries({ queryKey: ['season-reconciliations', currentSeason.id] });
      showToast('Đã lưu biên bản đối soát cân bằng kho thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể lưu biên bản đối soát. Vui lòng thử lại!', 'error');
    } finally {
      setIsSavingReconciliation(false);
    }
  };

  const handleFreezeLogbook = async () => {
    if (!currentSeason?.id) return;
    if (
      icsSummary.pendingCount > 0 &&
      !confirm(
        `Cảnh báo ICS: Mùa vụ này vẫn còn ${icsSummary.pendingCount} nhật ký đang chờ thẩm định (SUBMITTED). Bạn có chắc chắn muốn đóng băng và khóa sổ ngay không?`
      )
    ) {
      return;
    }
    try {
      setIsFreezingLogbook(true);
      await freezeSeasonLogbook(currentSeason.id);
      queryClient.invalidateQueries({ queryKey: ['cropSeasons'] });
      queryClient.invalidateQueries({ queryKey: ['season-reconciliations'] });
      showToast('Đã khóa sổ mùa vụ và thiết lập chữ ký chuỗi băm SHA-256 bất biến!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể khóa sổ mùa vụ. Vui lòng thử lại!', 'error');
    } finally {
      setIsFreezingLogbook(false);
    }
  };

  const handlePrintCover = () => {
    window.print();
  };

  const handleDownloadCoverPdf = async () => {
    try {
      setIsExportingCoverPdf(true);
      const seasonSlug =
        (currentSeason as any)?.season_code || currentSeason?.unit_code || 'HTX';
      await exportPdfFromElement(
        'printable-logbook-cover',
        `Bia_So_Nhat_Ky_VietGAP_${seasonSlug}.pdf`,
        { orientation: 'portrait' }
      );
      showToast('Đã tải file PDF Bìa sổ nhật ký VietGAP!', 'success');
    } catch {
      showToast('Không thể xuất file PDF, vui lòng thử In trực tiếp!', 'error');
    } finally {
      setIsExportingCoverPdf(false);
    }
  };

  const handleExportCoverExcel = () => {
    const plot = plots.find((p) => p.id === selectedPlotId) || plots[0];
    const coopName =
      activeCooperative?.legal_name || activeCooperative?.display_name || 'Hợp tác xã';
    const seasonCode =
      (currentSeason as any)?.season_code || currentSeason?.unit_code || '—';
    exportToExcel(
      [
        {
          'Đơn vị HTX': coopName,
          'Mùa vụ': currentSeason?.name || '—',
          'Mã mùa vụ': seasonCode,
          'Ngày bắt đầu': currentSeason?.start_date || '—',
          'Ngày dự kiến kết thúc': currentSeason?.expected_end_date || '—',
          'Giống cây trồng': currentSeason?.crop || '—',
          'Nhà cung cấp giống': currentSeason?.seed_supplier || '—',
          'Mã vùng trồng PUC': (currentSeason as any)?.unit_code || plot?.unit_code || '—',
          'Trần sản lượng PUC (kg)': currentSeason?.puc_quota_kg || 0,
          'Đơn vị bao tiêu':
            currentSeason?.buyer_contract_info?.buyer_name ||
            currentSeason?.buyer_contract_info?.partner_name ||
            '—',
          'Thửa đất đang xem': plot?.plot_code || '—',
          'Tên thửa đất / Vùng trồng': (plot as any)?.name || plot?.unit_name || plot?.plot_code || '—',
          'Diện tích thửa': plot?.area ?? '—',
        },
      ],
      `Bia_So_Nhat_Ky_VietGAP_${(currentSeason as any)?.season_code || currentSeason?.unit_code || 'HTX'}`,
      'BiaSoVietGAP'
    );
    showToast('Xuất Excel thông tin Bìa sổ VietGAP thành công!', 'success');
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      showToast('Đang kết xuất sổ Nhật ký canh tác điện tử VietGAP...', 'info');
      await reportApi.exportFarmingLogsExcel();
      showToast('Xuất sổ Nhật ký canh tác VietGAP Excel thành công!', 'success');
    } catch {
      if (!logsList || logsList.length === 0) {
        showToast('Không có dữ liệu nhật ký canh tác để xuất!', 'warning');
        return;
      }
      const exportRows = logsList.map((log, index) => ({
        STT: index + 1,
        'Mã nhật ký': log.log_code || `LOG-${log.id}`,
        'Ngày thực hiện': log.activity_date,
        'Thửa đất': log.plot_name || log.plot_code,
        'Hoạt động': log.activity_type,
        'Vật tư sử dụng': log.material_name || 'Không có',
        'Hoạt chất BVTV': log.active_ingredient || 'N/A',
        'Nhóm IRAC/FRAC': log.resistance_group || 'N/A',
        'Số Lô (Lot/LSX)': log.material_lot_number || 'N/A',
        'EC Dung dịch': log.ec_solution || 'N/A',
        'pH Dung dịch': log.ph_solution || 'N/A',
        'Thời gian cách ly PHI': log.phi_days || 0,
        'Ngày an toàn thu hoạch': log.safe_harvest_date || 'N/A',
        'Người thực hiện': log.performer_name || 'Xã viên',
      }));
      exportToExcel(exportRows, 'Nhat_Ky_Canh_Tac_VietGAP_TCVN12850', 'NhatKyCanhTac');
      showToast('Xuất dữ liệu nhật ký canh tác sang file Excel thành công!', 'success');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!logToDelete) return;
    try {
      setIsDeleting(true);
      await deleteFarmingLog(logToDelete.id);
      showToast('Đã xóa nhật ký canh tác thành công!', 'success');
      setLogToDelete(null);
      invalidateLogQueries();
    } catch (err: any) {
      showToast(err?.message || 'Không thể xóa nhật ký canh tác. Vui lòng thử lại!', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleVerifyLog = async (log: FarmingLog, customNotes?: string) => {
    // Chặn duyệt mù 1 bấm đối với phiếu Luồng Đỏ từ mọi cửa vào (Bảng / Detail / Split-View)
    if (log.ics_risk_tier === 'RED' && !customNotes?.trim()) {
      setRedVerifyModalLog(log);
      setRedVerifyReason('');
      return;
    }
    try {
      await verifyFarmingLog(log.id, {
        is_compliant: true,
        notes: customNotes?.trim() || 'Thẩm định hợp chuẩn VietGAP TCVN 11892-1:2017',
      });
      showToast(`Đã thẩm định hợp chuẩn nhật ký ${log.log_code || log.plot_code || log.id} thành công!`, 'success');
      invalidateLogQueries();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi thẩm định nhật ký!', 'error');
    }
  };

  const handleConfirmRedVerify = async () => {
    if (!redVerifyModalLog) return;
    if (redVerifyReason.trim().length < 8) {
      showToast('Vui lòng nhập lý do xác nhận duyệt ngoại lệ Luồng Đỏ (tối thiểu 8 ký tự).', 'warning');
      return;
    }
    setIsRedVerifying(true);
    try {
      await verifyFarmingLog(redVerifyModalLog.id, {
        is_compliant: true,
        notes: `[Duyệt ngoại lệ Luồng Đỏ] ${redVerifyReason.trim()}`,
      });
      showToast(
        `Đã phê chuẩn ngoại lệ phiếu Luồng Đỏ ${redVerifyModalLog.plot_code || redVerifyModalLog.id} thành công!`,
        'success'
      );
      setRedVerifyModalLog(null);
      setRedVerifyReason('');
      invalidateLogQueries();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi duyệt ngoại lệ phiếu Luồng Đỏ!', 'error');
    } finally {
      setIsRedVerifying(false);
    }
  };

  const handleUnverifyLog = (log: FarmingLog) => {
    setUnverifyModalLog(log);
    setUnverifyReason('');
  };

  const handleConfirmUnverify = async () => {
    if (!unverifyModalLog) return;
    if (!unverifyReason.trim()) {
      showToast('Vui lòng nhập lý do thu hồi thẩm định!', 'warning');
      return;
    }
    setIsUnverifying(true);
    try {
      await unverifyFarmingLog(unverifyModalLog.id, unverifyReason.trim());
      showToast(
        `Đã thu hồi thẩm định nhật ký ${unverifyModalLog.log_code || unverifyModalLog.id}. Bạn có thể chỉnh sửa lại.`,
        'info'
      );
      setUnverifyModalLog(null);
      setUnverifyReason('');
      invalidateLogQueries();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi thu hồi thẩm định!', 'error');
    } finally {
      setIsUnverifying(false);
    }
  };

  const handleOpenRejectModal = (log: FarmingLog) => {
    setRejectionModalLog(log);
    setRejectionReason('');
  };

  const handleConfirmReject = async () => {
    if (!rejectionModalLog) return;
    if (!rejectionReason.trim()) {
      showToast('Vui lòng nhập lý do từ chối giải trình!', 'warning');
      return;
    }
    setIsRejecting(true);
    try {
      await rejectFarmingLog(rejectionModalLog.id, { rejection_reason: rejectionReason.trim() });
      showToast(
        `Đã từ chối nhật ký ${rejectionModalLog.log_code || rejectionModalLog.id} và gửi yêu cầu giải trình!`,
        'success'
      );
      setRejectionModalLog(null);
      setRejectionReason('');
      invalidateLogQueries();
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi từ chối nhật ký!', 'error');
    } finally {
      setIsRejecting(false);
    }
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedActivity('ALL');
    setIcsStatusFilter('ALL');
    setRiskTierFilter('ALL');
    setAnomalyFilter('ALL');
    setTablePlotFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
  };

  const handleSelectRiskTier = (tier: 'ALL' | IcsRiskTier) => {
    setRiskTierFilter(tier);
    if (tier !== 'ALL') {
      setIcsStatusFilter('SUBMITTED');
    }
    setCurrentPage(1);
  };

  const handleQuickFilterTier = (tier: 'RED' | 'YELLOW' | 'GREEN') => {
    setActiveTab('all_logs');
    setRiskTierFilter(tier);
    setIcsStatusFilter('SUBMITTED');
    setAnomalyFilter('ALL');
    setCurrentPage(1);
  };

  const handleQuickFilterRejected = () => {
    setActiveTab('all_logs');
    setRiskTierFilter('ALL');
    setIcsStatusFilter('REJECTED');
    setAnomalyFilter('ALL');
    setCurrentPage(1);
  };

  const resolvedDetailLog = useMemo(() => {
    if (!selectedLogForDetailModal) return null;
    return rawLogsList.find((l) => l.id === selectedLogForDetailModal.id) ?? selectedLogForDetailModal;
  }, [selectedLogForDetailModal, rawLogsList]);

  return {
    currentUserId: user?.id,
    canReviewIcs,
    canEditIcsPolicy,
    queryClient,
    showToast,
    activeTab,
    setActiveTab,
    search,
    setSearch,
    selectedActivity,
    setSelectedActivity,
    selectedSeasonId,
    setSelectedSeasonId: handleUserSelectSeasonId,
    selectedPlotId,
    setSelectedPlotId,
    icsStatusFilter,
    setIcsStatusFilter,
    riskTierFilter,
    setRiskTierFilter,
    anomalyFilter,
    setAnomalyFilter,
    tablePlotFilter,
    setTablePlotFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    amendmentModalLog,
    setAmendmentModalLog,
    correctModalLog,
    setCorrectModalLog,
    correctModalTab,
    openCorrectOrVoidModal,
    invalidateLogQueries,
    isExporting,
    isSavingReconciliation,
    isFreezingLogbook,
    isDossierModalOpen,
    setIsDossierModalOpen,
    rejectionModalLog,
    setRejectionModalLog,
    rejectionReason,
    setRejectionReason,
    isRejecting,
    redVerifyModalLog,
    setRedVerifyModalLog,
    redVerifyReason,
    setRedVerifyReason,
    isRedVerifying,
    handleConfirmRedVerify,
    unverifyModalLog,
    setUnverifyModalLog,
    unverifyReason,
    setUnverifyReason,
    isUnverifying,
    isLogModalOpen,
    setIsLogModalOpen,
    isFertModalOpen,
    setIsFertModalOpen,
    isIpmModalOpen,
    setIsIpmModalOpen,
    selectedPhoto,
    setSelectedPhoto,
    selectedLogForDetailModal: resolvedDetailLog,
    setSelectedLogForDetailModal,
    selectedLogForEdit,
    setSelectedLogForEdit,
    logToDelete,
    setLogToDelete,
    isDeleting,
    seasons,
    currentSeason,
    isSeasonReadOnly,
    plots,
    logsList,
    isLoading,
    logsError,
    refetchLogs,
    icsSummary,
    filteredAllLogs,
    seasonHarvests,
    reconciliations,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedLogs,
    stats,
    handleCreateFastLog,
    handleRefreshReconciliation,
    isRefreshingReconciliation,
    handleSaveReconciliation,
    handleFreezeLogbook,
    handlePrintCover,
    handleDownloadCoverPdf,
    handleExportCoverExcel,
    isExportingCoverPdf,
    handleExportExcel,
    handleDeleteConfirm,
    handleVerifyLog,
    handleUnverifyLog,
    handleConfirmUnverify,
    handleOpenRejectModal,
    handleConfirmReject,
    clearAllFilters,
    handleSelectRiskTier,
    handleQuickFilterTier,
    handleQuickFilterRejected,
  };
}
