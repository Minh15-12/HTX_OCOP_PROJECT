import React, { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutDashboard, CheckSquare, AlertTriangle, RefreshCw } from 'lucide-react';
import { useTaskNotificationStore, TaskItem, deriveActionableTasks } from '@/stores/taskNotificationStore';
import { QuickActionTaskModal } from '@/features/dashboard/components/QuickActionTaskModal';
import { getMembersFromApi } from '@/services/memberService';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { inventoryApi } from '@/services/inventoryApi';
import { harvestApi } from '@/services/harvestApi';
import { financeApi } from '@/services/financeApi';
import { apiClient } from '@/services/apiClient';
import { fetchCropSeasons } from '@/services/cropSeasonApi';
import { productApi } from '@/services/productApi';
import { meetingApi } from '@/services/meetingApi';
import { reportApi, DashboardMetrics } from '@/services/reportApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import { isOutOfScopeModulesEnabled } from '@/router/navigation';
import { Member } from '@/types/memberTypes';
import { DashboardStatCards } from '../components/DashboardStatCards';
import { DashboardOcopBreakdown } from '../components/DashboardOcopBreakdown';
import { DashboardTaskHub } from '../components/DashboardTaskHub';
import { DashboardAlertStrip } from '../components/DashboardAlertStrip';
import { DashboardFarmPlotsStatus } from '../components/DashboardFarmPlotsStatus';
import { DashboardSeasonHarvestProgress } from '../components/DashboardSeasonHarvestProgress';
import { DashboardFinancialHealth } from '../components/DashboardFinancialHealth';

const EMPTY_LIST: any[] = [];
const EMPTY_MEMBERS: Member[] = [];

async function fetchDashboardCollection<T>(loader: () => Promise<T[]>): Promise<T[]> {
  try {
    const res = await loader();
    return Array.isArray(res) ? res : [];
  } catch (err: any) {
    const status = err?.response?.status ?? err?.status;
    if (status === 403 || status === 404) {
      return [];
    }
    throw err;
  }
}

export const DashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { activeCooperative } = useTenantContextStore();
  const { hasPermission } = useAuthStore();
  const coopKey = activeCooperative?.id || 'default';
  const meetingsEnabled = isOutOfScopeModulesEnabled();

  // Truthful RBAC scope flags: only query & render domains this role is authorized to view
  const canReadMembers = hasPermission('MEMBER.READ');
  const canReadAgriculture = hasPermission('AGRICULTURE.READ');
  const canReadInventory = hasPermission('INVENTORY.READ');
  const canReadFinance = hasPermission('FINANCE.READ');
  const canReadOcop = hasPermission(['OCOP_APPLICATION.READ', 'OCOP.APPLICATION.VIEW', 'OCOP.READ']);
  const canReadProducts = hasPermission('PRODUCT.READ');
  const canReadReport = hasPermission('REPORT.READ');
  const isPartialScope = !(canReadMembers && canReadAgriculture && canReadInventory && canReadFinance && canReadOcop);

  // Navigation Tab State
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ACTION_HUB'>('OVERVIEW');

  // Consolidated Dashboard Summary Query (replaces ~10 individual list requests on Tab 1 Overview)
  const {
    data: dashboardSummary = null,
    isLoading: summaryLoading,
    isError: summaryError,
  } = useQuery<DashboardMetrics | null>({
    queryKey: ['dashboardSummary', coopKey],
    queryFn: async () => {
      try {
        return await reportApi.getDashboardMetrics();
      } catch (err: any) {
        const status = err?.response?.status ?? err?.status;
        if (status === 403 || status === 404) {
          return null;
        }
        throw err;
      }
    },
    enabled: canReadReport,
    staleTime: 60000,
    retry: 1,
  });

  // Load heavy list queries on-demand for Action Hub, or as fallback when /reports/dashboard is unavailable
  const loadDetailedLists = activeTab === 'ACTION_HUB' || !canReadReport || (!summaryLoading && !dashboardSummary);

  // 1. Members Query (deferred to Action Hub when /reports/dashboard is available)
  const {
    data: members = EMPTY_MEMBERS,
    isLoading: membersLoading,
    isError: membersError,
  } = useQuery<Member[]>({
    queryKey: ['members', coopKey],
    queryFn: () => fetchDashboardCollection(() => getMembersFromApi()),
    enabled: canReadMembers && loadDetailedLists,
    staleTime: 60000,
    retry: 1,
  });

  const activeMembersCount = dashboardSummary?.members?.active_members !== undefined
    ? dashboardSummary.members.active_members
    : members.filter((m) => m.status === 'ACTIVE').length;
  const pendingMembersCount = dashboardSummary?.members?.pending_members !== undefined
    ? dashboardSummary.members.pending_members
    : members.filter((m) => m.status === 'DRAFT' || m.status === 'PROSPECTIVE' || m.status === 'PENDING').length;
  const totalMembersCount = dashboardSummary?.members?.total_members !== undefined
    ? dashboardSummary.members.total_members
    : members.length;

  // 2. Farm Plots Query (needed on Overview for per-plot PHI cards)
  const {
    data: plots = EMPTY_LIST,
    isLoading: plotsLoading,
    isError: plotsError,
  } = useQuery({
    queryKey: ['farmPlots', coopKey],
    queryFn: () => fetchDashboardCollection(() => fetchAllPlots()),
    enabled: canReadAgriculture,
    staleTime: 60000,
    retry: 1,
  });

  const totalPlotArea = plots.length > 0
    ? plots.reduce((sum, p) => sum + (Number(p.area) || 0), 0)
    : Number(dashboardSummary?.agriculture?.total_area_ha ?? 0);
  const totalPlotsCount = plots.length > 0
    ? plots.length
    : Number(dashboardSummary?.agriculture?.total_plots ?? 0);

  // 3. Materials Query (deferred to Action Hub when /reports/dashboard is available)
  const {
    data: materials = EMPTY_LIST,
    isLoading: materialsLoading,
    isError: materialsError,
  } = useQuery({
    queryKey: ['materials', coopKey],
    queryFn: () => fetchDashboardCollection(() => inventoryApi.getMaterials()),
    enabled: canReadInventory && loadDetailedLists,
    staleTime: 60000,
    retry: 1,
  });

  const lowStockCount = dashboardSummary?.inventory?.low_stock_count !== undefined
    ? dashboardSummary.inventory.low_stock_count
    : materials.filter((m) => m.stockQty < m.minSafetyStock).length;

  const {
    data: pendingStockIssues = EMPTY_LIST,
    isError: stockIssuesError,
  } = useQuery({
    queryKey: ['pendingStockIssuesDashboard', coopKey],
    queryFn: () =>
      fetchDashboardCollection(async () => {
        const res: any = await apiClient.get('/stock-issues', { params: { status: 'SUBMITTED', per_page: 25 } });
        return Array.isArray(res?.data?.data) ? res.data.data : res?.data || [];
      }),
    enabled: canReadInventory && activeTab === 'ACTION_HUB',
    staleTime: 30000,
    retry: 1,
  });

  const {
    data: pendingStockReceipts = EMPTY_LIST,
    isError: stockReceiptsError,
  } = useQuery({
    queryKey: ['pendingStockReceiptsDashboard', coopKey],
    queryFn: () =>
      fetchDashboardCollection(async () => {
        const res: any = await apiClient.get('/stock-receipts', { params: { status: 'SUBMITTED', per_page: 25 } });
        return Array.isArray(res?.data?.data) ? res.data.data : res?.data || [];
      }),
    enabled: canReadInventory && activeTab === 'ACTION_HUB',
    staleTime: 30000,
    retry: 1,
  });

  const {
    data: pendingFarmingLogs = EMPTY_LIST,
    isError: farmingLogsError,
  } = useQuery({
    queryKey: ['pendingFarmingLogsDashboard', coopKey],
    queryFn: () =>
      fetchDashboardCollection(async () => {
        const res: any = await apiClient.get('/farming-logs', { params: { status: 'SUBMITTED', per_page: 25 } });
        return Array.isArray(res?.data?.data) ? res.data.data : res?.data || [];
      }),
    enabled: canReadAgriculture && activeTab === 'ACTION_HUB',
    staleTime: 30000,
    retry: 1,
  });

  // 4. OCOP Applications Query (deferred to Action Hub when /reports/dashboard is available)
  const {
    data: ocopApplications = EMPTY_LIST,
    isError: ocopError,
  } = useQuery({
    queryKey: ['ocopApplicationsDashboard', coopKey],
    queryFn: () =>
      fetchDashboardCollection(async () => {
        const res: any = await apiClient.get('/ocop/applications');
        return Array.isArray(res?.data) ? res.data : res?.data?.data || [];
      }),
    enabled: canReadOcop && loadDetailedLists,
    staleTime: 60000,
    retry: 1,
  });

  const ocopStatusMap = dashboardSummary?.ocopApplications?.status_breakdown;
  const sumStatuses = (statuses: string[]) =>
    statuses.reduce((acc, s) => acc + Number(ocopStatusMap?.[s] ?? 0), 0);

  const ocopDraftCount = ocopStatusMap
    ? sumStatuses(['DRAFT', 'SELF_EVALUATING', 'SELF_ASSESSING', 'READY_FOR_SUBMISSION', 'NEED_REVISION'])
    : ocopApplications.filter((a: any) =>
        ['DRAFT', 'SELF_EVALUATING', 'SELF_ASSESSING', 'READY_FOR_SUBMISSION', 'NEED_REVISION'].includes(a.status)
      ).length;
  const ocopEvaluatingCount = ocopStatusMap
    ? sumStatuses(['SUBMITTED', 'IN_REVIEW', 'IN_EVALUATION', 'EVALUATED'])
    : ocopApplications.filter((a: any) =>
        ['SUBMITTED', 'IN_REVIEW', 'IN_EVALUATION', 'EVALUATED'].includes(a.status)
      ).length;
  const ocopCertifiedCount = ocopStatusMap
    ? sumStatuses(['APPROVED', 'CERTIFIED'])
    : ocopApplications.filter((a: any) => ['APPROVED', 'CERTIFIED'].includes(a.status)).length;
  const ocopTotal = dashboardSummary?.ocopApplications?.total_applications !== undefined
    ? dashboardSummary.ocopApplications.total_applications
    : ocopApplications.length;

  // 5. Harvests Query (needed on Overview for KCS Grade A/B/Brix breakdown)
  const {
    data: harvests = EMPTY_LIST,
    isLoading: harvestsLoading,
    isError: harvestsError,
  } = useQuery({
    queryKey: ['harvestsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => harvestApi.getHarvests()),
    enabled: canReadAgriculture,
    staleTime: 60000,
    retry: 1,
  });

  // 6. Finance Cash Transactions & Receivables (deferred to Action Hub when /reports/dashboard is available)
  const {
    data: cashTransactions = EMPTY_LIST,
    isLoading: transactionsLoading,
    isError: cashError,
  } = useQuery({
    queryKey: ['cashTransactionsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => financeApi.getCashTransactions()),
    enabled: canReadFinance && loadDetailedLists,
    staleTime: 60000,
    retry: 1,
  });

  const {
    data: receivables = EMPTY_LIST,
    isLoading: receivablesLoading,
    isError: receivablesError,
  } = useQuery({
    queryKey: ['receivablesDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => financeApi.getReceivablePayables()),
    enabled: canReadFinance && loadDetailedLists,
    staleTime: 60000,
    retry: 1,
  });

  // 7. Dynamic Active Season (deferred when /reports/dashboard provides active_season_name)
  const {
    data: cropSeasons = EMPTY_LIST,
    isError: seasonsError,
  } = useQuery({
    queryKey: ['cropSeasonsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => fetchCropSeasons()),
    enabled: canReadAgriculture && !dashboardSummary?.agriculture?.active_season_name && loadDetailedLists,
    staleTime: 60000,
    retry: 1,
  });

  const activeSeason = (cropSeasons as any[]).find((s) => s.status === 'ACTIVE') || (cropSeasons as any[])[0] || null;
  const activeSeasonName =
    dashboardSummary?.agriculture?.active_season_name ||
    activeSeason?.name ||
    activeSeason?.season_name ||
    undefined;

  const totalReceivablesAmount = dashboardSummary?.finance?.total_receivables !== undefined
    ? dashboardSummary.finance.total_receivables
    : receivables
        .filter((r) => r.debtType === 'RECEIVABLE' && r.status !== 'SETTLED')
        .reduce((sum, r) => sum + (Number(r.remainingAmount) || 0), 0);

  const pendingReceivablesCount = dashboardSummary?.finance?.pending_receivables_count !== undefined
    ? dashboardSummary.finance.pending_receivables_count
    : receivables.filter((r) => r.debtType === 'RECEIVABLE' && r.status !== 'SETTLED').length;

  // 8. OCOP Products Query (deferred to Action Hub)
  const {
    data: products = EMPTY_LIST,
    isError: productsError,
  } = useQuery({
    queryKey: ['productsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => productApi.getProducts()),
    enabled: canReadProducts && activeTab === 'ACTION_HUB',
    staleTime: 60000,
    retry: 1,
  });

  // 9. Cooperative Meetings Query (deferred to Action Hub when enabled)
  const {
    data: meetings = EMPTY_LIST,
    isError: meetingsError,
  } = useQuery({
    queryKey: ['meetingsDashboard', coopKey],
    queryFn: () =>
      fetchDashboardCollection(async () => {
        const res = await meetingApi.getMeetings();
        return Array.isArray(res) ? res : (res as any)?.data || [];
      }),
    enabled: meetingsEnabled && canReadMembers && activeTab === 'ACTION_HUB',
    staleTime: 60000,
    retry: 1,
  });

  const hasDashboardError =
    summaryError ||
    membersError ||
    plotsError ||
    materialsError ||
    stockIssuesError ||
    stockReceiptsError ||
    farmingLogsError ||
    ocopError ||
    harvestsError ||
    cashError ||
    receivablesError ||
    seasonsError ||
    productsError ||
    (meetingsEnabled && meetingsError);

  // Actionable Task Store
  const {
    tasks,
    pendingTasks,
    completedTasks,
    criticalTasks,
    pendingCount,
    totalCount,
    completedPercent,
    completeTask,
    snoozeTask,
    syncLiveTasks,
  } = useTaskNotificationStore();

  const handleRescanTasks = useCallback(() => {
    const keys = [
      'dashboardSummary',
      'members',
      'farmPlots',
      'materials',
      'pendingStockIssuesDashboard',
      'pendingStockReceiptsDashboard',
      'pendingFarmingLogsDashboard',
      'ocopApplicationsDashboard',
      'harvestsDashboard',
      'cashTransactionsDashboard',
      'receivablesDashboard',
      'cropSeasonsDashboard',
      'productsDashboard',
      'meetingsDashboard',
    ];
    keys.forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
  }, [queryClient]);

  // Dynamically derive actionable tasks from real data when Action Hub / detailed lists are loaded
  useEffect(() => {
    if (activeTab !== 'ACTION_HUB' && canReadReport) {
      return;
    }
    const pendingMembers = members.filter(
      (m) => m.status === 'DRAFT' || m.status === 'PROSPECTIVE' || m.status === 'PENDING'
    );
    const lowStockItems = materials.filter((m) => m.stockQty < m.minSafetyStock);
    const draftOcopApps = ocopApplications.filter((a: any) =>
      ['DRAFT', 'SELF_EVALUATING', 'SELF_ASSESSING', 'READY_FOR_SUBMISSION', 'NEED_REVISION'].includes(a.status)
    );

    const liveTasks = deriveActionableTasks({
      pendingMembers,
      lowStockMaterials: lowStockItems,
      pendingOcopApplications: draftOcopApps,
      pendingStockIssues,
      pendingStockReceipts,
      pendingFarmingLogs,
      plots,
      products,
      receivables,
      harvests,
      meetings,
    });
    syncLiveTasks(liveTasks);
  }, [activeTab, canReadReport, members, materials, ocopApplications, pendingStockIssues, pendingStockReceipts, pendingFarmingLogs, plots, products, receivables, harvests, meetings, syncLiveTasks]);

  const summaryPendingCount = dashboardSummary
    ? (canReadMembers ? Number(dashboardSummary.members?.pending_members ?? 0) : 0) +
      (canReadInventory
        ? Number(dashboardSummary.inventory?.low_stock_count ?? 0) +
          Number(dashboardSummary.inventory?.pending_issues_count ?? 0) +
          Number(dashboardSummary.inventory?.pending_receipts_count ?? 0)
        : 0) +
      (canReadAgriculture ? Number(dashboardSummary.agriculture?.pending_farming_logs_count ?? 0) : 0) +
      (canReadOcop ? ocopDraftCount : 0)
    : 0;
  const effectivePendingCount = activeTab === 'ACTION_HUB' || !canReadReport ? pendingCount : summaryPendingCount;

  const [taskFilter, setTaskFilter] = useState<'PENDING' | 'CRITICAL' | 'COMPLETED' | 'ALL'>('PENDING');
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const handleQuickAction = (task: TaskItem) => {
    setActiveTask(task);
    setModalOpen(true);
  };

  const displayTasks =
    taskFilter === 'PENDING'
      ? pendingTasks
      : taskFilter === 'CRITICAL'
      ? criticalTasks
      : taskFilter === 'COMPLETED'
      ? completedTasks
      : tasks;

  return (
    <div className="space-y-4 animate-fade-in pb-10">
      {hasDashboardError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-[12.5px] font-semibold"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Một số dữ liệu tổng hợp trên Bàn làm việc chưa thể tải đầy đủ từ máy chủ. Số liệu hiển thị có thể chưa cập nhật.</span>
          </div>
          <button
            type="button"
            onClick={handleRescanTasks}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-bold shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </div>
      )}

      {/* Top Header & Tab Switcher Bar */}
      <div className="bg-white border border-[#e7e9ec] rounded-xl p-4 shadow-subtle space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span>Bàn làm việc Điều hành & Tác nghiệp {activeCooperative?.legal_name || 'Hợp tác xã'}</span>
            </h1>
            <p className="text-[12.8px] text-slate-500 mt-0.5 max-w-2xl">
              Giám sát chuỗi giá trị nông nghiệp công nghệ cao, kiểm soát an toàn VietGAP PHI, tài chính và OCOP.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-[12px] font-semibold text-slate-500">Mùa vụ hiện tại:</span>
            <span className="pill-badge pill-green text-[12px] px-3 py-1 font-bold">
              {activeSeasonName || 'Chưa mở mùa vụ mới'}
            </span>
          </div>
        </div>

        {/* Tab Switcher Controls */}
        <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
              activeTab === 'OVERVIEW'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Tab 1: Tổng quan Điều hành</span>
          </button>

          <button
            onClick={() => setActiveTab('ACTION_HUB')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
              activeTab === 'ACTION_HUB'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>Tab 2: Trung tâm Tác nghiệp & Nhắc việc</span>
            {effectivePendingCount > 0 ? (
              <span
                className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-full ${
                  activeTab === 'ACTION_HUB'
                    ? 'bg-rose-500 text-white'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                🔴 {effectivePendingCount} việc
              </span>
            ) : (
              <span
                className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                  activeTab === 'ACTION_HUB'
                    ? 'bg-emerald-800 text-white'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                ✓ Đã xong
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tab 1: Executive Command Center */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-4 animate-fade-in">
          {/* Mini Urgent Alert Strip (Only visible if pending tasks or critical tasks exist) */}
          <DashboardAlertStrip
            criticalCount={!canReadReport ? criticalTasks.length : 0}
            pendingCount={effectivePendingCount}
            criticalTasks={!canReadReport ? criticalTasks : EMPTY_LIST}
            onNavigateToActionHub={() => setActiveTab('ACTION_HUB')}
          />

          {isPartialScope && (
            <div className="bg-sky-50 border border-sky-200 text-sky-900 px-4 py-2.5 rounded-xl text-[12px] font-medium">
              Bàn làm việc đang hiển thị các phân hệ thuộc phạm vi phân quyền của vai trò bạn đang đăng nhập (các phân hệ ngoài phạm vi được ẩn thay vì hiển thị số liệu trống).
            </div>
          )}

          {/* Primary Stat Cards Grid (Role-scoped) */}
          <DashboardStatCards
            activeMembersCount={activeMembersCount}
            totalMembersCount={totalMembersCount}
            pendingMembersCount={pendingMembersCount}
            totalPlotArea={totalPlotArea}
            plotsCount={totalPlotsCount}
            lowStockCount={lowStockCount}
            totalReceivablesAmount={totalReceivablesAmount}
            pendingReceivablesCount={pendingReceivablesCount}
            canReadMembers={canReadMembers}
            canReadAgriculture={canReadAgriculture}
            canReadInventory={canReadInventory}
            canReadFinance={canReadFinance}
            isLoading={
              canReadReport
                ? summaryLoading && !dashboardSummary
                : membersLoading || plotsLoading || materialsLoading || receivablesLoading
            }
          />

          {/* Row 1: Farm Plots VietGAP PHI Status & OCOP Certification Breakdown */}
          {(canReadAgriculture || canReadOcop) && (
            <div className={`grid grid-cols-1 ${canReadAgriculture && canReadOcop ? 'lg:grid-cols-2' : ''} gap-4`}>
              {canReadAgriculture && (
                <DashboardFarmPlotsStatus
                  plots={plots}
                  isLoading={plotsLoading}
                />
              )}

              {canReadOcop && (
                <DashboardOcopBreakdown
                  ocopApplications={ocopApplications}
                  ocopDraftCount={ocopDraftCount}
                  ocopEvaluatingCount={ocopEvaluatingCount}
                  ocopCertifiedCount={ocopCertifiedCount}
                  ocopTotal={ocopTotal}
                />
              )}
            </div>
          )}

          {/* Row 2: Season Harvest & Quality KCS & Financial Health Flow */}
          {(canReadAgriculture || canReadFinance) && (
            <div className={`grid grid-cols-1 ${canReadAgriculture && canReadFinance ? 'lg:grid-cols-2' : ''} gap-4`}>
              {canReadAgriculture && (
                <DashboardSeasonHarvestProgress
                  harvests={harvests}
                  isLoading={harvestsLoading}
                  activeSeasonName={activeSeasonName}
                />
              )}

              {canReadFinance && (
                <DashboardFinancialHealth
                  transactions={cashTransactions}
                  receivables={receivables}
                  summary={
                    dashboardSummary?.finance
                      ? {
                          totalIncome: Number(dashboardSummary.finance.total_income ?? 0),
                          totalExpense: Number(dashboardSummary.finance.total_expense ?? 0),
                          netBalance: Number(dashboardSummary.finance.net_balance ?? 0),
                          totalReceivable: Number(dashboardSummary.finance.total_receivables ?? 0),
                          totalPayable: Number(dashboardSummary.finance.total_payables ?? 0),
                        }
                      : undefined
                  }
                  isLoading={canReadReport ? summaryLoading && !dashboardSummary : transactionsLoading}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Full-Width Action & Approval Hub */}
      {activeTab === 'ACTION_HUB' && (
        <div className="animate-fade-in">
          <DashboardTaskHub
            taskFilter={taskFilter}
            setTaskFilter={setTaskFilter}
            displayTasks={displayTasks}
            pendingCount={pendingCount}
            criticalCount={criticalTasks.length}
            completedCount={completedTasks.length}
            totalCount={totalCount}
            completedPercent={completedPercent}
            onQuickAction={handleQuickAction}
            onCompleteTask={completeTask}
            onSnoozeTask={snoozeTask}
            onResetTasks={handleRescanTasks}
            isFullWidth={true}
          />
        </div>
      )}

      {/* Quick Action Modal for Tasks (Accessible from both tabs) */}
      <QuickActionTaskModal
        task={activeTask}
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setActiveTask(null);
        }}
        onComplete={(taskId, note) => {
          completeTask(taskId, note);
        }}
      />
    </div>
  );
};

export default DashboardPage;
