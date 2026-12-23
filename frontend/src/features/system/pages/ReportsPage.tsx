import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Users, Receipt, Sprout, Award, Package, AlertCircle, ShieldAlert } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { reportApi } from '@/services/reportApi';
import { getMembersFromApi } from '@/services/memberService';
import { financeApi } from '@/services/financeApi';
import { fetchCropSeasons } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { ocopServiceFull } from '@/services/ocopService';
import { useToast } from '@/components/ui/ToastNotification';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';

import { MembersEquityReportTab } from '../components/MembersEquityReportTab';
import { FinanceCashbookReportTab } from '../components/FinanceCashbookReportTab';
import { CropVietgapReportTab } from '../components/CropVietgapReportTab';
import { InventoryStockReportTab } from '../components/InventoryStockReportTab';
import { OcopReadinessReportTab } from '../components/OcopReadinessReportTab';
import { FinancialStatementsReportTab } from '../components/FinancialStatementsReportTab';

type ReportTab = 'members' | 'finance' | 'bctc' | 'agriculture' | 'inventory' | 'ocop';

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();
  const { hasPermission } = useAuthStore();

  const canReadReport = hasPermission('REPORT.READ');
  const canReadMembers = hasPermission('MEMBER.READ');
  const canReadFinance = hasPermission('FINANCE.READ');
  const canReadAgriculture = hasPermission('AGRICULTURE.READ');
  const canReadInventory = hasPermission(['INVENTORY.READ', 'MATERIAL.READ', 'REPORT.READ']);
  const canReadOcop = hasPermission(['OCOP_APPLICATION.READ', 'REPORT.READ']);

  const allowedTabs = useMemo<ReportTab[]>(() => {
    const tabs: ReportTab[] = [];
    if (canReadMembers) tabs.push('members');
    if (canReadFinance) tabs.push('finance');
    if (canReadFinance || canReadReport) tabs.push('bctc');
    if (canReadAgriculture) tabs.push('agriculture');
    if (canReadInventory) tabs.push('inventory');
    if (canReadOcop) tabs.push('ocop');
    return tabs;
  }, [canReadMembers, canReadFinance, canReadReport, canReadAgriculture, canReadInventory, canReadOcop]);

  const [activeTab, setActiveTab] = useState<ReportTab | null>(() => allowedTabs[0] ?? null);

  useEffect(() => {
    if (allowedTabs.length === 0) {
      if (activeTab !== null) setActiveTab(null);
      return;
    }
    if (!activeTab || !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);
  const [isExportingMembers, setIsExportingMembers] = useState(false);
  const [isExportingCashBook, setIsExportingCashBook] = useState(false);
  const [isExportingDebts, setIsExportingDebts] = useState(false);
  const [isExportingFarmingLogs, setIsExportingFarmingLogs] = useState(false);
  const [isExportingInventory, setIsExportingInventory] = useState(false);

  const [cashReportFilters, setCashReportFilters] = useState<{
    year?: number | '';
    quarter?: number | '';
    month?: number | '';
    date_from?: string;
    date_to?: string;
  }>({
    year: '',
    quarter: '',
    month: '',
    date_from: '',
    date_to: '',
  });

  // Queries (scoped strictly to permissions the user holds)
  const {
    data: metrics,
    isLoading: loadingMetrics,
    isError: errorMetrics,
    refetch: refetchMetrics,
  } = useQuery({
    queryKey: ['reportMetrics'],
    queryFn: () => reportApi.getDashboardMetrics(),
    enabled: canReadReport,
  });

  const {
    data: members = [],
    isLoading: loadingMembers,
    isError: errorMembers,
    refetch: refetchMembers,
  } = useQuery({
    queryKey: ['members'],
    queryFn: () => getMembersFromApi(),
    enabled: canReadMembers,
  });

  const {
    data: cashResult,
    isLoading: loadingCash,
    isError: errorCash,
    refetch: refetchCash,
  } = useQuery({
    queryKey: ['reportCashTransactions', cashReportFilters],
    queryFn: () => financeApi.getCashTransactionsWithMeta({ per_page: 200, ...cashReportFilters }),
    enabled: canReadFinance,
  });
  const cashList = cashResult?.items || [];
  const cashTotalCount = cashResult?.meta?.total ?? cashList.length;
  const cashPeriodSummary = cashResult?.periodSummary || null;

  const {
    data: seasons = [],
    isLoading: loadingSeasons,
    isError: errorSeasons,
    refetch: refetchSeasons,
  } = useQuery({
    queryKey: ['cropSeasons'],
    queryFn: () => fetchCropSeasons(),
    enabled: canReadAgriculture,
  });

  const {
    data: materials = [],
    isLoading: loadingMaterials,
    isError: errorMaterials,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['reportInventoryMaterials'],
    queryFn: () => inventoryApi.getMaterials(),
    enabled: canReadInventory,
  });

  const {
    data: dossiers = [],
    isLoading: loadingDossiers,
    isError: errorDossiers,
    refetch: refetchDossiers,
  } = useQuery({
    queryKey: ['reportOcopDossiers'],
    queryFn: () => ocopServiceFull.getDossiersList(),
    enabled: canReadOcop,
  });

  const activeTabHasError =
    (activeTab === 'members' && (errorMetrics || errorMembers)) ||
    (activeTab === 'finance' && (errorMetrics || errorCash)) ||
    (activeTab === 'agriculture' && (errorMetrics || errorSeasons)) ||
    (activeTab === 'inventory' && (errorMetrics || errorMaterials)) ||
    (activeTab === 'ocop' && (errorMetrics || errorDossiers));

  const handleRefreshAll = () => {
    if (canReadReport) refetchMetrics();
    if (canReadMembers) refetchMembers();
    if (canReadFinance) refetchCash();
    if (canReadAgriculture) refetchSeasons();
    if (canReadInventory) refetchMaterials();
    if (canReadOcop) refetchDossiers();
    showToast('Đã làm mới dữ liệu báo cáo thống kê', 'success');
  };

  const handleExportMembers = async () => {
    try {
      setIsExportingMembers(true);
      await reportApi.exportMembersExcel();
      showToast('Xuất danh bạ xã viên Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể xuất danh bạ xã viên. Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingMembers(false);
    }
  };

  const handleExportCashBook = async () => {
    try {
      setIsExportingCashBook(true);
      await reportApi.exportCashBookExcel(cashReportFilters);
      showToast('Xuất sổ quỹ tiền mặt Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể xuất sổ quỹ tiền mặt. Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingCashBook(false);
    }
  };

  const handleExportDebts = async () => {
    try {
      setIsExportingDebts(true);
      await reportApi.exportReceivablesPayablesExcel();
      showToast('Xuất sổ theo dõi công nợ Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể xuất sổ theo dõi công nợ. Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingDebts(false);
    }
  };

  const handleExportFarmingLogs = async () => {
    try {
      setIsExportingFarmingLogs(true);
      await reportApi.exportFarmingLogsExcel();
      showToast('Xuất nhật ký canh tác VietGAP Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể xuất nhật ký canh tác VietGAP. Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingFarmingLogs(false);
    }
  };

  const handleExportInventoryStock = async () => {
    try {
      setIsExportingInventory(true);
      await reportApi.exportInventoryStockExcel();
      showToast('Xuất báo cáo tồn kho vật tư (FEFO) Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể xuất báo cáo tồn kho vật tư. Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingInventory(false);
    }
  };

  return (
    <div className="space-y-5 pb-16 animate-fade-in font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-mono font-bold text-slate-400">
              {activeCooperative?.legal_name || 'Hợp tác xã'} / Báo cáo Quản trị
            </span>
            <span className="pill-badge pill-blue">Luật HTX 2023 &amp; OCOP QĐ 148/1489</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Trung tâm Báo cáo - Thống kê Hoạt động HTX & OCOP
          </h1>
          <p className="text-[12.8px] text-slate-500 mt-0.5">
            Hệ thống trích xuất báo cáo quản trị, đối soát sổ sách và hỗ trợ in/tải PDF chuyên biệt cho máy tính xách tay.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            onClick={handleRefreshAll}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-emerald-600" />
            <span>Cập nhật số liệu</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs Bar (filtered by role permissions) */}
      {allowedTabs.length > 0 && (
        <div className="flex flex-wrap gap-x-1 gap-y-1 border-b border-slate-200 bg-white rounded-t-2xl px-3 pt-2">
        {canReadMembers && (
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'members'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-4 h-4 text-emerald-600" />
            <span>Báo Cáo Xã Viên & Vốn Góp</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {members.length}
            </span>
          </button>
        )}

        {canReadFinance && (
          <button
            type="button"
            onClick={() => setActiveTab('finance')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'finance'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4 text-blue-600" />
            <span>Sổ Quỹ Tiền Mặt & Dòng Tiền</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {cashTotalCount}
            </span>
          </button>
        )}

        {(canReadFinance || canReadReport) && (
          <button
            type="button"
            onClick={() => setActiveTab('bctc')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'bctc'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4 text-emerald-600" />
            <span>BCTC (TT 71/2024)</span>
          </button>
        )}

        {canReadAgriculture && (
          <button
            type="button"
            onClick={() => setActiveTab('agriculture')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'agriculture'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sprout className="w-4 h-4 text-emerald-600" />
            <span>Mùa Vụ & An Toàn Canh Tác</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {seasons.length}
            </span>
          </button>
        )}

        {canReadInventory && (
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'inventory'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-4 h-4 text-teal-600" />
            <span>Tồn Kho Vật Tư (FEFO)</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {metrics?.inventory?.total_materials ?? materials.length}
            </span>
          </button>
        )}

        {canReadOcop && (
          <button
            type="button"
            onClick={() => setActiveTab('ocop')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'ocop'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Award className="w-4 h-4 text-amber-500" />
            <span>Tiến Độ Đánh Giá & Xếp Hạng OCOP</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {metrics?.ocopApplications?.total_applications ?? dossiers.length}
            </span>
          </button>
        )}
        </div>
      )}

      {/* Forbidden state when user holds no report tab permissions */}
      {allowedTabs.length === 0 && (
        <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-2 shadow-2xs">
          <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
          <h2 className="text-sm font-black text-slate-900">Không có quyền truy cập báo cáo</h2>
          <p className="text-xs text-slate-500">
            Tài khoản hiện tại chưa được cấp quyền xem bất kỳ nhóm báo cáo thống kê nào. Vui lòng liên hệ Quản trị viên HTX.
          </p>
        </div>
      )}

      {/* Truthful API Error Banner */}
      {activeTabHasError && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải đầy đủ dữ liệu cho tab báo cáo này. Vui lòng kiểm tra kết nối và thử lại.</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="px-3 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Tab Contents */}
      {activeTab === 'members' && (
        <MembersEquityReportTab
          metrics={metrics}
          members={members}
          isLoading={loadingMetrics || loadingMembers}
          onExportExcel={handleExportMembers}
          isExportingExcel={isExportingMembers}
        />
      )}

      {activeTab === 'finance' && (
        <FinanceCashbookReportTab
          metrics={metrics}
          cashTransactions={cashList}
          periodSummary={cashPeriodSummary}
          filters={cashReportFilters}
          onFiltersChange={setCashReportFilters}
          isLoading={loadingMetrics || loadingCash}
          onExportExcel={handleExportCashBook}
          isExportingExcel={isExportingCashBook}
          onExportDebts={handleExportDebts}
          isExportingDebts={isExportingDebts}
        />
      )}

      {activeTab === 'agriculture' && (
        <CropVietgapReportTab
          metrics={metrics}
          seasons={seasons}
          isLoading={loadingMetrics || loadingSeasons}
          onExportExcel={handleExportFarmingLogs}
          isExportingExcel={isExportingFarmingLogs}
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryStockReportTab
          metrics={metrics}
          materials={materials}
          isLoading={loadingMetrics || loadingMaterials}
          onExportExcel={handleExportInventoryStock}
          isExportingExcel={isExportingInventory}
        />
      )}

      {activeTab === 'ocop' && (
        <OcopReadinessReportTab
          metrics={metrics}
          dossiers={dossiers}
          isLoading={loadingMetrics || loadingDossiers}
        />
      )}

      {activeTab === 'bctc' && <FinancialStatementsReportTab />}
    </div>
  );
};

export default ReportsPage;
