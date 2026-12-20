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
  const isPartialScope = !(canReadMembers && canReadAgriculture && canReadInventory && canReadFinance && canReadOcop);

  // Navigation Tab State
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ACTION_HUB'>('OVERVIEW');

  // 1. Members Query
  const {
    data: members = EMPTY_MEMBERS,
    isError: membersError,
  } = useQuery<Member[]>({
    queryKey: ['members', coopKey],
    queryFn: () => fetchDashboardCollection(() => getMembersFromApi()),
    enabled: canReadMembers,
    staleTime: 60000,
    retry: 1,
  });

  const activeMembersCount = members.filter((m) => m.status === 'ACTIVE').length;
  const pendingMembersCount = members.filter(
    (m) => m.status === 'DRAFT' || m.status === 'PROSPECTIVE'
  ).length;
  const totalMembersCount = members.length;

  // 2. Farm Plots Query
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

  const totalPlotArea = plots.reduce((sum, p) => sum + (Number(p.area) || 0), 0);

  // 3. Materials Query
  const {
    data: materials = EMPTY_LIST,
    isError: materialsError,
  } = useQuery({
    queryKey: ['materials', coopKey],
    queryFn: () => fetchDashboardCollection(() => inventoryApi.getMaterials()),
    enabled: canReadInventory,
    staleTime: 60000,
    retry: 1,
  });

  const lowStockCount = materials.filter((m) => m.stockQty < m.minSafetyStock).length;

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
    enabled: canReadInventory,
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
    enabled: canReadInventory,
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
    enabled: canReadAgriculture,
    staleTime: 30000,
    retry: 1,
  });

  // 4. OCOP Applications Query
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
    enabled: canReadOcop,
    staleTime: 60000,
    retry: 1,
  });

  const ocopDraftCount = ocopApplications.filter((a: any) =>
    ['DRAFT', 'READY_FOR_SUBMISSION'].includes(a.status)
  ).length;
  const ocopEvaluatingCount = ocopApplications.filter((a: any) =>
    ['SUBMITTED', 'IN_REVIEW', 'EVALUATED'].includes(a.status)
  ).length;
  const ocopCertifiedCount = ocopApplications.filter((a: any) =>
    ['APPROVED', 'CERTIFIED'].includes(a.status)
  ).length;
  const ocopTotal = ocopApplications.length;

  // 5. Harvests Query (Harvest & KCS)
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

  // 6. Finance Cash Transactions & Receivables
  const {
    data: cashTransactions = EMPTY_LIST,
    isLoading: transactionsLoading,
    isError: cashError,
  } = useQuery({
    queryKey: ['cashTransactionsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => financeApi.getCashTransactions()),
    enabled: canReadFinance,
    staleTime: 60000,
    retry: 1,
  });

  const {
    data: receivables = EMPTY_LIST,
    isError: receivablesError,
  } = useQuery({
    queryKey: ['receivablesDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => financeApi.getReceivablePayables()),
    enabled: canReadFinance,
    staleTime: 60000,
    retry: 1,
  });

  // 7. Dynamic Active Season
  const {
    data: cropSeasons = EMPTY_LIST,
    isError: seasonsError,
  } = useQuery({
    queryKey: ['cropSeasonsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => fetchCropSeasons()),
    enabled: canReadAgriculture,
    staleTime: 60000,
    retry: 1,
  });

  const activeSeason = (cropSeasons as any[]).find((s) => s.status === 'ACTIVE') || (cropSeasons as any[])[0] || null;

  const totalReceivablesAmount = receivables
    .filter((r) => r.debtType === 'RECEIVABLE' && r.status !== 'SETTLED')
    .reduce((sum, r) => sum + (Number(r.remainingAmount) || 0), 0);

  const pendingReceivablesCount = receivables.filter(
    (r) => r.debtType === 'RECEIVABLE' && r.status !== 'SETTLED'
  ).length;

  // 8. OCOP Products Query (Theo dõi chu kỳ 36 tháng QĐ 148 & 1489)
  const {
    data: products = EMPTY_LIST,
    isError: productsError,
  } = useQuery({
    queryKey: ['productsDashboard', coopKey],
    queryFn: () => fetchDashboardCollection(() => productApi.getProducts()),
    enabled: canReadProducts,
    staleTime: 60000,
    retry: 1,
  });

  // 9. Cooperative Meetings Query (Theo dõi lịch họp ĐHĐCĐ & HĐQT khi phân hệ được bật)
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
    enabled: meetingsEnabled && canReadMembers,
    staleTime: 60000,
    retry: 1,
  });

  const hasDashboardError =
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

  // Dynamically derive actionable tasks from real data across core modules
  useEffect(() => {
    const pendingMembers = members.filter(
      (m) => m.status === 'DRAFT' || m.status === 'PROSPECTIVE' || m.status === 'PENDING'
    );
    const lowStockItems = materials.filter((m) => m.stockQty < m.minSafetyStock);
    const draftOcopApps = ocopApplications.filter((a: any) =>
      ['DRAFT', 'READY_FOR_SUBMISSION'].includes(a.status)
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
  }, [members, materials, ocopApplications, pendingStockIssues, pendingStockReceipts, pendingFarmingLogs, plots, products, receivables, harvests, meetings, syncLiveTasks]);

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
              {activeSeason?.name || activeSeason?.season_name || 'Chưa mở mùa vụ mới'}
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
            {pendingCount > 0 ? (
              <span
                className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-full ${
                  activeTab === 'ACTION_HUB'
                    ? 'bg-rose-500 text-white'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                🔴 {pendingCount} việc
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
            criticalCount={criticalTasks.length}
            pendingCount={pendingCount}
            criticalTasks={criticalTasks}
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
            plotsCount={plots.length}
            lowStockCount={lowStockCount}
            totalReceivablesAmount={totalReceivablesAmount}
            pendingReceivablesCount={pendingReceivablesCount}
            canReadMembers={canReadMembers}
            canReadAgriculture={canReadAgriculture}
            canReadInventory={canReadInventory}
            canReadFinance={canReadFinance}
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
                  activeSeasonName={activeSeason?.name || activeSeason?.season_name}
                />
              )}

              {canReadFinance && (
                <DashboardFinancialHealth
                  transactions={cashTransactions}
                  receivables={receivables}
                  isLoading={transactionsLoading}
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
