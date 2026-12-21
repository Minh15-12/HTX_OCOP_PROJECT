import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  financeApi,
  CashTransaction,
  CashTransactionsQuery,
  ReceivablePayable,
  ReceivablePayablesQuery,
  HarvestSettlementsQuery,
  JournalQueryParams,
  SettleSeasonPayload,
  BatchSettleSeasonPayload,
} from '@/services/financeApi';
import { getMembersFromApi } from '@/services/memberService';
import { fetchCropSeasons } from '@/services/cropSeasonApi';
import { useAuthStore } from '@/stores/authStore';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useToast } from '@/components/ui/ToastNotification';

export type FinanceTab = 'cashbook' | 'debts' | 'settlements' | 'journal' | 'books' | 'periods';

const VALID_TABS: FinanceTab[] = ['cashbook', 'debts', 'settlements', 'journal', 'books', 'periods'];

export const useFinanceData = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasRole, hasPermission } = useAuthStore();
  const { activeCooperative } = useTenantContextStore();
  const coopKey = activeCooperative?.id || 'default';

  const urlTab = searchParams.get('tab') as FinanceTab | null;
  const initialTab: FinanceTab = urlTab && VALID_TABS.includes(urlTab) ? urlTab : 'cashbook';
  const [activeTab, setActiveTabState] = useState<FinanceTab>(initialTab);

  useEffect(() => {
    const nextUrlTab = searchParams.get('tab') as FinanceTab | null;
    if (nextUrlTab && VALID_TABS.includes(nextUrlTab) && nextUrlTab !== activeTab) {
      setActiveTabState(nextUrlTab);
    }
  }, [searchParams, activeTab]);

  const setActiveTab = useCallback(
    (tab: FinanceTab) => {
      setActiveTabState(tab);
      const next = new URLSearchParams(searchParams);
      next.set('tab', tab);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // RBAC permissions aligned with backend Gate rules
  const permissions = user?.permissions || [];
  const canManageFinance =
    hasRole(['HTX_OWNER', 'HTX_DIRECTOR', 'ACCOUNTANT', 'SYSTEM_ADMIN']) ||
    permissions.includes('FINANCE.CREATE') ||
    permissions.includes('FINANCE.UPDATE');
  const canApproveFinance =
    (!hasRole(['SYSTEM_ADMIN']) && hasRole(['HTX_OWNER', 'HTX_DIRECTOR'])) ||
    permissions.includes('FINANCE.TRANSACTION.APPROVE');
  const canClosePeriod =
    hasRole(['HTX_OWNER', 'HTX_DIRECTOR', 'ACCOUNTANT', 'SYSTEM_ADMIN']) ||
    permissions.includes('FINANCE.UPDATE') ||
    permissions.includes('FINANCE.TRANSACTION.APPROVE');
  const canReopenPeriod = hasRole(['HTX_OWNER', 'SYSTEM_ADMIN']);

  // Filter states per tab
  const [cashFilters, setCashFilters] = useState<CashTransactionsQuery>({
    page: 1,
    per_page: 20,
    transaction_type: '',
    status: '',
    fund_channel: '',
    year: '',
    quarter: '',
    month: '',
    date_from: '',
    date_to: '',
    accounting_period_id: '',
    search: '',
  });

  const [debtFilters, setDebtFilters] = useState<ReceivablePayablesQuery>({
    crop_season_id: '',
    year: '',
    date_from: '',
    date_to: '',
    as_of_date: '',
  });

  const [settlementFilters, setSettlementFilters] = useState<HarvestSettlementsQuery>({
    crop_season_id: '',
    year: '',
    date_from: '',
    date_to: '',
    search: '',
  });

  const [journalFilters, setJournalFilters] = useState<JournalQueryParams>({
    page: 1,
    per_page: 20,
    year: '',
    date_from: '',
    date_to: '',
    source_type: '',
    account_code: '',
    search: '',
  });

  // Queries (truthful errors, no silent mock fallback)
  const cashbookQuery = useQuery({
    queryKey: ['cashTransactions', coopKey, cashFilters],
    queryFn: () => financeApi.getCashTransactionsWithMeta(cashFilters),
  });

  const debtsQuery = useQuery({
    queryKey: ['receivablePayables', coopKey, debtFilters],
    queryFn: () => financeApi.getReceivablePayables(debtFilters),
  });

  const agingSummaryQuery = useQuery({
    queryKey: ['debtAgingSummary', coopKey, debtFilters],
    queryFn: () => financeApi.getDebtAgingSummary(debtFilters),
  });

  const settlementsQuery = useQuery({
    queryKey: ['harvestSettlements', coopKey, settlementFilters],
    queryFn: () => financeApi.getHarvestSettlements(settlementFilters),
  });

  const periodsQuery = useQuery({
    queryKey: ['accountingPeriods', coopKey],
    queryFn: () => financeApi.getAccountingPeriods(),
  });

  const journalQuery = useQuery({
    queryKey: ['journalEntries', coopKey, journalFilters],
    queryFn: () => financeApi.getJournalEntries(journalFilters),
    enabled: activeTab === 'journal',
  });

  const membersQuery = useQuery({
    queryKey: ['members', coopKey],
    queryFn: () => getMembersFromApi(),
    enabled: hasPermission('MEMBER.READ'),
  });

  const seasonsQuery = useQuery({
    queryKey: ['cropSeasons', coopKey],
    queryFn: () => fetchCropSeasons(),
    enabled: hasPermission('AGRICULTURE.READ'),
  });

  const kpisQuery = useQuery({
    queryKey: ['financeKpis', coopKey],
    queryFn: () => financeApi.getFinanceKpis(),
  });

  const invalidateFinance = () => {
    queryClient.invalidateQueries({ queryKey: ['cashTransactions'] });
    queryClient.invalidateQueries({ queryKey: ['cashTransactionsDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['financeKpis'] });
    queryClient.invalidateQueries({ queryKey: ['receivablePayables'] });
    queryClient.invalidateQueries({ queryKey: ['receivablesDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['debtAgingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['harvestSettlements'] });
    queryClient.invalidateQueries({ queryKey: ['harvestsDashboard'] });
    queryClient.invalidateQueries({ queryKey: ['harvests'] });
    queryClient.invalidateQueries({ queryKey: ['members'] });
    queryClient.invalidateQueries({ queryKey: ['journalEntries'] });
    queryClient.invalidateQueries({ queryKey: ['accountingPeriods'] });
    queryClient.invalidateQueries({ queryKey: ['accountingBooks'] });
  };

  // Mutations
  const createCashMutation = useMutation({
    mutationFn: (payload: Parameters<typeof financeApi.createCashTransaction>[0]) =>
      financeApi.createCashTransaction(payload),
    onSuccess: (created: CashTransaction) => {
      invalidateFinance();
      showToast(`Đã lập phiếu ${created.voucherNumber} thành công!`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể lập phiếu thu/chi', 'error');
    },
  });

  const approveCashMutation = useMutation({
    mutationFn: (id: string) => financeApi.approveCashTransaction(id),
    onSuccess: (updated: CashTransaction) => {
      invalidateFinance();
      showToast(`Đã phê duyệt phiếu ${updated.voucherNumber}`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi phê duyệt phiếu', 'error');
    },
  });

  const postCashMutation = useMutation({
    mutationFn: (id: string) => financeApi.postCashTransaction(id),
    onSuccess: (updated: CashTransaction) => {
      invalidateFinance();
      showToast(`Đã ghi sổ quỹ & hạch toán kép phiếu ${updated.voucherNumber}`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi ghi sổ quỹ', 'error');
    },
  });

  const reverseCashMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financeApi.reverseCashTransaction(id, reason),
    onSuccess: (reversed: CashTransaction) => {
      invalidateFinance();
      showToast(`Đã lập bút toán đảo ${reversed.voucherNumber}`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi lập bút toán đảo', 'error');
    },
  });

  const createDebtMutation = useMutation({
    mutationFn: (payload: Parameters<typeof financeApi.createReceivablePayable>[0]) =>
      financeApi.createReceivablePayable(payload),
    onSuccess: () => {
      invalidateFinance();
      showToast('Đã ghi nhận khoản công nợ mới!', 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể tạo công nợ', 'error');
    },
  });

  const settleDebtMutation = useMutation({
    mutationFn: ({ debtId, payload }: { debtId: string; payload: any }) =>
      financeApi.createDebtSettlement(debtId, payload),
    onSuccess: () => {
      invalidateFinance();
      showToast('Đã ghi nhận thanh toán / cấn trừ công nợ & hạch toán sổ quỹ!', 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi thanh toán công nợ', 'error');
    },
  });

  const settleSeasonMutation = useMutation({
    mutationFn: (payload: SettleSeasonPayload) => financeApi.settleSeason(payload),
    onSuccess: (res) => {
      invalidateFinance();
      showToast(
        `Đã quyết toán ${res.harvest_count} đợt thu hoạch! Thực nhận: ${Number(res.net_payout || 0).toLocaleString('vi-VN')} đ`,
        'success'
      );
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi quyết toán mùa vụ', 'error');
    },
  });

  const settleSeasonBatchMutation = useMutation({
    mutationFn: (payload: BatchSettleSeasonPayload) => financeApi.settleSeasonBatch(payload),
    onSuccess: (res) => {
      invalidateFinance();
      const ok = res.totals.succeeded_count;
      const fail = res.totals.failed_count;
      showToast(
        fail > 0
          ? `Quyết toán hàng loạt: ${ok} thành công, ${fail} chưa thể chốt (Thực chi: ${Number(res.totals.net_payout || 0).toLocaleString('vi-VN')} ₫)`
          : `Quyết toán hàng loạt thành công ${ok} xã viên! Tổng thực chi: ${Number(res.totals.net_payout || 0).toLocaleString('vi-VN')} ₫`,
        fail > 0 ? 'info' : 'success'
      );
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi quyết toán hàng loạt mùa vụ', 'error');
    },
  });

  const openPeriodMutation = useMutation({
    mutationFn: (payload: { period_code: string; start_date: string; end_date: string }) =>
      financeApi.createAccountingPeriod(payload),
    onSuccess: (period) => {
      invalidateFinance();
      showToast(`Đã mở kỳ kế toán [${period.period_code}]`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể mở kỳ kế toán', 'error');
    },
  });

  const closePeriodMutation = useMutation({
    mutationFn: (id: string) => financeApi.closeAccountingPeriod(id),
    onSuccess: (period) => {
      invalidateFinance();
      queryClient.invalidateQueries({ queryKey: ['financialStatements'] });
      showToast(`Đã khóa sổ và niêm phong SHA-256 kỳ kế toán [${period.period_code}]`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể khóa kỳ kế toán', 'error');
    },
  });

  const reopenPeriodMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financeApi.reopenAccountingPeriod(id, reason),
    onSuccess: (period) => {
      invalidateFinance();
      queryClient.invalidateQueries({ queryKey: ['financialStatements'] });
      showToast(`Đã mở khóa khẩn cấp kỳ kế toán [${period.period_code}] và ghi Audit Log`, 'success');
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể mở khóa kỳ kế toán', 'error');
    },
  });

  const yearEndCloseMutation = useMutation({
    mutationFn: (year: number) => financeApi.executeYearEndClose(year),
    onSuccess: (res) => {
      invalidateFinance();
      queryClient.invalidateQueries({ queryKey: ['financialStatements'] });
      showToast(
        res.already_closed
          ? `Năm tài chính ${res.financial_year} đã có bút toán kết chuyển [${res.entry_number}]`
          : `Đã kết chuyển cuối năm ${res.financial_year} (${res.entry_number}) — Thặng dư: ${Number(res.net_surplus_transferred || 0).toLocaleString('vi-VN')} ₫`,
        'success'
      );
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể thực hiện kết chuyển cuối năm', 'error');
    },
  });

  const archivePeriodMutation = useMutation({
    mutationFn: (id: string) => financeApi.archiveAccountingPeriod(id),
    onSuccess: (res) => {
      invalidateFinance();
      showToast(
        `Đã đóng gói lưu trữ kỳ [${res.period_code}] lên kho ${res.archive_disk.toUpperCase()} (SHA-256: ${res.archive_hash.slice(0, 10)}...)`,
        'success'
      );
    },
    onError: (err: any) => {
      showToast(err?.response?.data?.message || err?.message || 'Không thể đóng gói lưu trữ sổ sách', 'error');
    },
  });

  const jumpToPeriodInCashbook = useCallback(
    (periodId: string) => {
      setCashFilters((prev) => ({
        ...prev,
        page: 1,
        accounting_period_id: periodId,
        year: '',
        quarter: '',
        month: '',
        date_from: '',
        date_to: '',
      }));
      setActiveTab('cashbook');
    },
    [setActiveTab]
  );

  return {
    activeTab,
    setActiveTab,
    canManageFinance,
    canApproveFinance,
    canClosePeriod,
    canReopenPeriod,
    cashFilters,
    setCashFilters,
    debtFilters,
    setDebtFilters,
    settlementFilters,
    setSettlementFilters,
    journalFilters,
    setJournalFilters,
    cashbookQuery,
    debtsQuery,
    agingSummaryQuery,
    settlementsQuery,
    periodsQuery,
    journalQuery,
    membersQuery,
    seasonsQuery,
    kpisQuery,
    createCashMutation,
    approveCashMutation,
    postCashMutation,
    reverseCashMutation,
    createDebtMutation,
    settleDebtMutation,
    settleSeasonMutation,
    settleSeasonBatchMutation,
    openPeriodMutation,
    closePeriodMutation,
    reopenPeriodMutation,
    yearEndCloseMutation,
    archivePeriodMutation,
    jumpToPeriodInCashbook,
    invalidateFinance,
  };
};
