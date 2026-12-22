import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchSurplusPlansApi,
  fetchSurplusPlanByIdApi,
  createSurplusPlanApi,
  updateSurplusPlanApi,
  recalculateSurplusPlanApi,
  submitSurplusPlanApi,
  approveSurplusPlanApi,
  rejectSurplusPlanApi,
  cancelSurplusPlanApi,
  executeSurplusPlanApi,
  SurplusPlanPayload,
} from '@/services/memberService';
import { SurplusDistributionPlan, SurplusDistributionItem } from '@/types/memberTypes';
import { useAuthStore } from '@/stores/authStore';

export function useProfitPageData() {
  const queryClient = useQueryClient();
  const { user, hasRole } = useAuthStore();
  const permissions = user?.permissions || [];

  const canReadAllSurplus =
    hasRole(['ADMIN', 'SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'HTX_SUPERVISOR', 'ACCOUNTANT', 'AUDITOR']) ||
    permissions.includes('FINANCE.READ');

  const canManageSurplus =
    hasRole(['HTX_OWNER', 'HTX_DIRECTOR', 'ACCOUNTANT', 'SYSTEM_ADMIN']) ||
    permissions.includes('FINANCE.CREATE') ||
    permissions.includes('FINANCE.UPDATE');

  const canApproveSurplus =
    (!hasRole(['SYSTEM_ADMIN']) && hasRole(['HTX_OWNER', 'HTX_DIRECTOR'])) ||
    permissions.includes('FINANCE.TRANSACTION.APPROVE');

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [profitStatusFilter, setProfitStatusFilter] = useState<string>('ALL');
  const [selectedSurplusItem, setSelectedSurplusItem] = useState<SurplusDistributionItem | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'danger' } | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<any | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isSummaryPrintOpen, setIsSummaryPrintOpen] = useState(false);
  const [isExecuteModalOpen, setIsExecuteModalOpen] = useState(false);
  const [reasonModalMode, setReasonModalMode] = useState<'reject' | 'cancel' | null>(null);

  const triggerToast = (message: string, type: 'success' | 'danger' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: plansResponse, isLoading: isLoadingPlans } = useQuery({
    queryKey: ['surplusPlans'],
    queryFn: () => fetchSurplusPlansApi({ per_page: 50 }),
    enabled: canReadAllSurplus,
  });

  const apiPlans: any[] = Array.isArray(plansResponse)
    ? plansResponse
    : Array.isArray(plansResponse?.data)
    ? plansResponse.data
    : [];

  const activePlanId = selectedPlanId || (apiPlans.length > 0 ? apiPlans[0].id : '');

  const { data: activePlanDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['surplusPlanDetail', activePlanId],
    queryFn: () => fetchSurplusPlanByIdApi(activePlanId),
    enabled: canReadAllSurplus && !!activePlanId,
  });

  const invalidatePlanQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['surplusPlans'] });
    queryClient.invalidateQueries({ queryKey: ['surplusPlanDetail', activePlanId] });
    queryClient.invalidateQueries({ queryKey: ['surplusPreview'] });
  };

  const extractErr = (err: any, fallback: string) =>
    err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || fallback;

  const createPlanMutation = useMutation({
    mutationFn: (payload: SurplusPlanPayload) => createSurplusPlanApi(payload),
    onSuccess: (res) => {
      invalidatePlanQueries();
      triggerToast('Đã khởi tạo phương án phân phối thặng dư niên độ mới thành công!');
      setIsCreateModalOpen(false);
      setEditingPlan(null);
      const createdId = res?.data?.id || res?.id;
      if (createdId) setSelectedPlanId(createdId);
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Khởi tạo đợt phân chia thất bại'), 'danger'),
  });

  const updatePlanMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SurplusPlanPayload }) => updateSurplusPlanApi(id, payload),
    onSuccess: () => {
      invalidatePlanQueries();
      triggerToast('Đã cập nhật và tính lại bảng phân bổ thặng dư!');
      setIsCreateModalOpen(false);
      setEditingPlan(null);
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Cập nhật phương án thất bại'), 'danger'),
  });

  const recalculatePlanMutation = useMutation({
    mutationFn: recalculateSurplusPlanApi,
    onSuccess: () => {
      invalidatePlanQueries();
      triggerToast('Đã đồng bộ lại dữ liệu sổ sách và tính lại phân bổ xã viên!');
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Tính lại phương án thất bại'), 'danger'),
  });

  const submitPlanMutation = useMutation({
    mutationFn: submitSurplusPlanApi,
    onSuccess: () => {
      invalidatePlanQueries();
      triggerToast('Đã gửi trình duyệt phương án phân phối thặng dư!');
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Gửi duyệt phương án thất bại'), 'danger'),
  });

  const approvePlanMutation = useMutation({
    mutationFn: (id: string) => approveSurplusPlanApi(id),
    onSuccess: () => {
      invalidatePlanQueries();
      triggerToast('Giám đốc đã phê duyệt phương án phân phối thặng dư!');
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Phê duyệt phương án thất bại'), 'danger'),
  });

  const rejectPlanMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectSurplusPlanApi(id, reason),
    onSuccess: () => {
      invalidatePlanQueries();
      setReasonModalMode(null);
      triggerToast('Đã từ chối phương án và trả về cho Kế toán điều chỉnh.');
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Từ chối phương án thất bại'), 'danger'),
  });

  const cancelPlanMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => cancelSurplusPlanApi(id, reason),
    onSuccess: () => {
      invalidatePlanQueries();
      setReasonModalMode(null);
      triggerToast('Đã hủy phương án phân phối. Bạn có thể lập lại phương án mới cho niên độ này.');
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Hủy phương án thất bại'), 'danger'),
  });

  const executePlanMutation = useMutation({
    mutationFn: ({ id, options }: { id: string; options?: any }) => executeSurplusPlanApi(id, options),
    onSuccess: (res: any) => {
      invalidatePlanQueries();
      queryClient.invalidateQueries({ queryKey: ['cashTransactions'] });
      queryClient.invalidateQueries({ queryKey: ['cashBalance'] });
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['capital-summary'] });
      queryClient.invalidateQueries({ queryKey: ['receivablePayables'] });
      setIsExecuteModalOpen(false);
      triggerToast(res?.message || 'Đã thực thi phân phối thặng dư thành công! Hệ thống đã tự động ghi sổ kế toán.');
    },
    onError: (err: any) => triggerToast(extractErr(err, 'Thực thi phương án thất bại'), 'danger'),
  });

  const planData = activePlanDetail?.data || activePlanDetail || apiPlans[0] || null;

  const {
    surplusItems,
    activeSurplusPlan,
    totalSurplus,
    distributableSurplus,
    totalRetainedFunds,
    patronageAmount,
    capitalShareTotal,
    distributedProfitAmount,
    distributedProfitPct,
    pieData,
    barData,
    filteredSurplusItems,
  } = useMemo(() => {
    if (!planData) {
      return {
        surplusItems: [] as SurplusDistributionItem[],
        activeSurplusPlan: null as SurplusDistributionPlan | null,
        totalSurplus: 0,
        distributableSurplus: 0,
        totalRetainedFunds: 0,
        patronageAmount: 0,
        capitalShareTotal: 0,
        distributedProfitAmount: 0,
        distributedProfitPct: 0,
        pieData: [],
        barData: [],
        filteredSurplusItems: [] as SurplusDistributionItem[],
      };
    }

    const total = Number(planData.total_surplus || 0);
    const distributable = Number(planData.distributable_surplus || 0);
    const retained = Math.max(0, total - distributable);
    const svcWeight = Number(planData.service_usage_weight || 51);
    const capWeight = Number(planData.capital_weight || 49);
    const patronage = (distributable * svcWeight) / 100;
    const capTotal = (distributable * capWeight) / 100;
    const isExec = planData.status === 'EXECUTED' || planData.status === 'DISTRIBUTED';

    const rawAllocs: any[] = planData.allocations || [];
    const totalSnapCap = rawAllocs.reduce((sum, a) => sum + Number(a.capital_contribution_snapshot || 0), 0);

    const items: SurplusDistributionItem[] = rawAllocs.map((alloc: any) => {
      const mType = alloc.member?.member_type || 'OFFICIAL';
      const isAssoc = ['ASSOCIATED', 'ASSOCIATE', 'CAPITAL_ASSOCIATE', 'LIEN_KET', 'LIEN_KET_GOP_VON'].includes(mType);
      const info = alloc.member?.identity_information || {};

      return {
        id: alloc.id,
        plan_id: planData.id,
        member_id: alloc.member_id,
        member_code: alloc.member?.member_code || `TV${String(alloc.id).substring(0, 4)}`,
        member_name: alloc.member_name || info.full_name || 'Xã viên',
        member_type: isAssoc ? 'LIEN_KET' : 'CHINH_THUC',
        shares_held: Math.floor(Number(alloc.capital_contribution_snapshot || 0) / 100000),
        capital_contributed: Number(alloc.capital_contribution_snapshot || 0),
        share_percentage:
          totalSnapCap > 0 ? (Number(alloc.capital_contribution_snapshot || 0) / totalSnapCap) * 100 : 0,
        capital_share_amount: Number(alloc.capital_share_amount || 0),
        service_usage_snapshot: Number(alloc.service_usage_snapshot || 0),
        service_usage_produce_kg: Number(alloc.service_usage_produce_kg || 0),
        internal_service_usage_amount: Number(alloc.internal_service_usage_value ?? alloc.service_usage_snapshot ?? 0),
        service_share_amount: Number(alloc.service_share_amount || 0),
        total_allocated_amount: Number(alloc.total_allocated_amount || 0),
        total_payout_amount: Number(alloc.total_allocated_amount || 0),
        debt_deduction: Number(alloc.debt_deduction || 0),
        net_payout_amount:
          alloc.net_payout_amount !== null && alloc.net_payout_amount !== undefined
            ? Number(alloc.net_payout_amount)
            : Number(alloc.total_allocated_amount || 0),
        reinvest_as_capital: Boolean(alloc.reinvest_as_capital),
        payout_channel: alloc.payout_channel || undefined,
        payout_voucher_number: alloc.payout_voucher_number || undefined,
        reinvest_certificate_code: alloc.reinvest_certificate_code || undefined,
        bank_name: alloc.bank_name || info.bank_name || undefined,
        bank_account: alloc.bank_account || info.bank_account || info.bank_account_number || undefined,
        account_holder: alloc.account_holder || info.account_holder || info.full_name || undefined,
        payout_method: alloc.payout_channel === 'CASH_111' ? 'CASH' : 'BANK_TRANSFER',
        payout_status: isExec ? 'DA_NHAN' : 'CHUA_NHAN',
        payout_date: isExec ? (planData.executed_at || planData.updated_at)?.split('T')[0] : '',
        transaction_code:
          alloc.payout_voucher_number ||
          alloc.reinvest_certificate_code ||
          `LN-${planData.financial_year || 2026}-${String(alloc.id).substring(0, 4)}`,
      };
    });

    const planSummary: SurplusDistributionPlan = {
      id: planData.id,
      fiscal_year: planData.financial_year,
      plan_name: planData.plan_code || `Phương án phân phối thặng dư ${planData.financial_year}`,
      accounting_basis: planData.accounting_basis || 'CASH_FLOW',
      total_net_profit: total,
      internal_service_surplus: Number(planData.internal_service_surplus || distributable),
      external_service_surplus: Number(planData.external_service_surplus || 0),
      corporate_tax_amount: Number(planData.corporate_tax_amount || 0),
      unallocated_common_fund_rate: Number(planData.reserve_fund_rate ?? (total > 0 ? Math.round((retained / total) * 100) : 5)),
      unallocated_common_fund_amount: Number(planData.unallocated_common_fund_amount ?? retained),
      reserve_fund_rate: Number(planData.reserve_fund_rate ?? 5),
      reserve_fund_amount: Number(planData.unallocated_common_fund_amount ?? retained),
      development_fund_rate: Number(planData.development_fund_rate ?? 0),
      development_fund_amount: Number(planData.development_fund_amount ?? 0),
      patronage_rebate_rate: svcWeight,
      member_share_rate: Math.round((distributable / (total || 1)) * 100),
      member_share_amount: distributable,
      welfare_fund_rate: Number(planData.welfare_fund_rate ?? 0),
      welfare_fund_amount: Number(planData.welfare_fund_amount ?? 0),
      auto_deduct_overdue_debt: Boolean(planData.auto_deduct_overdue_debt),
      status: planData.status || 'DRAFT',
      planned_payout_date: (planData.executed_at || planData.updated_at)?.split('T')[0] || '',
      resolution_number: planData.resolution_number || '',
      resolution_date: planData.resolution_date || '',
      resolution_document_name: planData.resolution_document_name || '',
      has_resolution_document: Boolean(planData.has_resolution_document),
      executed_fund_channel: planData.executed_fund_channel || undefined,
      rejection_reason: planData.rejection_reason || undefined,
      cancellation_reason: planData.cancellation_reason || undefined,
      notes: `Phân phối thặng dư niên độ ${planData.financial_year} theo Luật HTX 2023`,
    };

    const distributedAmt = items
      .filter((i) => i.payout_status === 'DA_NHAN')
      .reduce((sum, i) => sum + Number(i.total_payout_amount || 0), 0);
    const distributedPct = distributable > 0 ? Math.round((distributedAmt / distributable) * 100) : 0;

    const officialTotal = items
      .filter((i) => i.member_type === 'CHINH_THUC')
      .reduce((s, i) => s + i.total_payout_amount, 0);
    const associatedTotal = items
      .filter((i) => i.member_type === 'LIEN_KET')
      .reduce((s, i) => s + i.total_payout_amount, 0);

    const filtered = items.filter((i) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q || i.member_name.toLowerCase().includes(q) || i.member_code.toLowerCase().includes(q);
      const matchStatus = profitStatusFilter === 'ALL' || i.payout_status === profitStatusFilter;
      return matchSearch && matchStatus;
    });

    return {
      surplusItems: items,
      activeSurplusPlan: planSummary,
      totalSurplus: total,
      distributableSurplus: distributable,
      totalRetainedFunds: retained,
      patronageAmount: patronage,
      capitalShareTotal: capTotal,
      distributedProfitAmount: distributedAmt,
      distributedProfitPct: distributedPct,
      pieData: [
        { name: 'Chia theo dịch vụ', value: patronage },
        { name: 'Chia theo vốn góp', value: capTotal },
        { name: 'Trích lập các Quỹ HTX', value: retained },
      ],
      barData: [
        { month: 'Thành viên chính thức', paid: isExec ? officialTotal : 0, unpaid: isExec ? 0 : officialTotal },
        { month: 'Thành viên liên kết', paid: isExec ? associatedTotal : 0, unpaid: isExec ? 0 : associatedTotal },
      ],
      filteredSurplusItems: filtered,
    };
  }, [planData, search, profitStatusFilter]);

  return {
    user,
    canReadAllSurplus,
    canManageSurplus,
    canApproveSurplus,
    apiPlans,
    isLoadingPlans,
    isLoadingDetail,
    activePlanId,
    selectedPlanId,
    setSelectedPlanId,
    planData,
    activeSurplusPlan,
    surplusItems,
    filteredSurplusItems,
    totalSurplus,
    distributableSurplus,
    totalRetainedFunds,
    patronageAmount,
    capitalShareTotal,
    distributedProfitAmount,
    distributedProfitPct,
    pieData,
    barData,
    search,
    setSearch,
    profitStatusFilter,
    setProfitStatusFilter,
    selectedSurplusItem,
    setSelectedSurplusItem,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    toast,
    triggerToast,
    isCreateModalOpen,
    setIsCreateModalOpen,
    editingPlan,
    setEditingPlan,
    isPrintModalOpen,
    setIsPrintModalOpen,
    isSummaryPrintOpen,
    setIsSummaryPrintOpen,
    isExecuteModalOpen,
    setIsExecuteModalOpen,
    reasonModalMode,
    setReasonModalMode,
    createPlanMutation,
    updatePlanMutation,
    recalculatePlanMutation,
    submitPlanMutation,
    approvePlanMutation,
    rejectPlanMutation,
    cancelPlanMutation,
    executePlanMutation,
  };
}
