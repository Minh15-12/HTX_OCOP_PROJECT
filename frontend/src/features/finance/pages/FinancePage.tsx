import React, { useState } from 'react';
import {
  ChevronRight,
  Wallet,
  Receipt,
  Plus,
  Sprout,
  BookOpen,
  BookMarked,
  CalendarCheck,
  AlertCircle,
} from 'lucide-react';
import {
  CashTransaction,
  ReceivablePayable,
  HarvestSettlementRecord,
} from '@/services/financeApi';
import { CashbookTab } from '../components/CashbookTab';
import { DebtsTab } from '../components/DebtsTab';
import { HarvestSettlementsTab } from '../components/HarvestSettlementsTab';
import { GeneralJournalTab } from '../components/GeneralJournalTab';
import { AccountingBooksTab } from '../components/AccountingBooksTab';
import { AccountingPeriodsTab } from '../components/AccountingPeriodsTab';
import { FinanceKpiCards } from '../components/FinanceKpiCards';
import { FinanceModals } from '../components/FinanceModals';
import { useFinanceData } from '../hooks/useFinanceData';

export const FinancePage: React.FC = () => {
  const {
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
  } = useFinanceData();

  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [isSeasonSettlementModalOpen, setIsSeasonSettlementModalOpen] = useState(false);
  const [settleDebtTarget, setSettleDebtTarget] = useState<ReceivablePayable | null>(null);
  const [selectedSettlementVoucher, setSelectedSettlementVoucher] =
    useState<HarvestSettlementRecord | null>(null);
  const [printVoucherTarget, setPrintVoucherTarget] = useState<CashTransaction | null>(null);
  const [selectedCashItem, setSelectedCashItem] = useState<CashTransaction | null>(null);
  const [processingCashId, setProcessingCashId] = useState<string | null>(null);

  const cashList = cashbookQuery.data?.items || [];
  const cashMeta = cashbookQuery.data?.meta || { page: 1, per_page: 20, total: 0, last_page: 1 };
  const cashBreakdown = cashbookQuery.data?.cashBreakdown || null;
  const periodSummary = cashbookQuery.data?.periodSummary || null;
  const debts = debtsQuery.data || [];
  const agingSummary = agingSummaryQuery.data;
  const settlements = settlementsQuery.data || [];
  const periods = periodsQuery.data || [];
  const journalEntries = journalQuery.data?.items || [];
  const journalMeta = journalQuery.data?.meta || { page: 1, per_page: 20, total: 0, last_page: 1 };
  const members = membersQuery.data || [];
  const seasons = seasonsQuery.data || [];
  const apiKpis = kpisQuery.data || null;

  const cashBalance = cashBreakdown
    ? cashBreakdown.total
    : periodSummary
    ? periodSummary.closing_balance
    : Number(apiKpis?.net_balance ?? 0);

  const pendingReceivables =
    agingSummary?.total_receivable ??
    debts
      .filter((d) => d.debtType === 'RECEIVABLE' && d.status !== 'SETTLED')
      .reduce((s, d) => s + (d.remainingAmount || 0), 0);

  const pendingPayables =
    agingSummary?.total_payable ??
    debts
      .filter((d) => d.debtType === 'PAYABLE' && d.status !== 'SETTLED')
      .reduce((s, d) => s + (d.remainingAmount || 0), 0);

  return (
    <div className="space-y-5 pb-12 animate-fade-in font-sans text-[13px] text-slate-700">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <span>Tài chính &amp; Kế toán</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-800">Sổ quỹ, Công nợ, Quyết toán &amp; Kế toán kép TT 71/2024</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Quản lý Tài chính, Quỹ &amp; Sổ cái Kế toán HTX
          </h1>
          <p className="text-xs text-slate-500">
            Theo dõi dòng tiền lịch sử theo kỳ, công nợ đối tác, quyết toán mùa vụ, sổ nhật ký chung và khóa sổ kỳ kế toán.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageFinance && (
            <>
              <button
                type="button"
                onClick={() => setIsDebtModalOpen(true)}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-xs rounded-xl shadow-2xs inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5 text-amber-600" /> Ghi nhận công nợ
              </button>
              <button
                type="button"
                onClick={() => setIsCashModalOpen(true)}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Lập phiếu Thu / Chi
              </button>
            </>
          )}
        </div>
      </div>

      {Boolean(kpisQuery.error) && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải số liệu tổng hợp KPI tài chính từ máy chủ.</span>
          </div>
          <button
            type="button"
            onClick={() => kpisQuery.refetch()}
            className="px-3 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-700 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      <FinanceKpiCards
        cashBalance={cashBalance}
        cashBreakdown={cashBreakdown}
        periodSummary={periodSummary}
        apiKpis={apiKpis}
        pendingReceivables={pendingReceivables}
        pendingPayables={pendingPayables}
        overdueReceivable={agingSummary?.overdue_receivable ?? 0}
        openPeriodsCount={periods.filter((p) => p.status === 'OPEN').length}
        isLoadingCash={cashbookQuery.isLoading}
      />

      {/* 5-Tab Bar */}
      <div>
        <div className="flex border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-2 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('cashbook')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'cashbook'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>Sổ Quỹ Thu - Chi</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {cashMeta.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('debts')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'debts'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Theo dõi Công nợ</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {debts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settlements')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'settlements'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sprout className="w-4 h-4" />
            <span>Quyết toán Mùa vụ</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {settlements.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'journal'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Sổ Nhật Ký Chung (TT 71/2024)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('books')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'books'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookMarked className="w-4 h-4" />
            <span>Sổ Kế Toán (S05/S07) &amp; BC Mùa Vụ</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('periods')}
            className={`py-2.5 px-4 text-xs font-bold border-b-2 transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'periods'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Kỳ Kế Toán &amp; Khóa Sổ</span>
            <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono">
              {periods.length}
            </span>
          </button>
        </div>

        {activeTab === 'cashbook' && (
          <CashbookTab
            cashList={cashList}
            meta={cashMeta}
            periodSummary={periodSummary}
            periods={periods}
            filters={cashFilters}
            onFiltersChange={setCashFilters}
            isLoading={cashbookQuery.isLoading}
            error={cashbookQuery.error}
            onRetry={() => cashbookQuery.refetch()}
            onOpenModal={() => setIsCashModalOpen(true)}
            onPrintVoucher={(item) => setPrintVoucherTarget(item)}
            selectedId={selectedCashItem?.id}
            onSelectRow={(item) => setSelectedCashItem(item)}
            canManageFinance={canManageFinance}
            canApproveFinance={canApproveFinance}
            isProcessingId={processingCashId}
            onApprove={async (id) => {
              setProcessingCashId(id);
              try {
                await approveCashMutation.mutateAsync(id);
              } finally {
                setProcessingCashId(null);
              }
            }}
            onPost={async (id) => {
              setProcessingCashId(id);
              try {
                await postCashMutation.mutateAsync(id);
              } finally {
                setProcessingCashId(null);
              }
            }}
            onReverse={async (id, reason) => {
              setProcessingCashId(id);
              try {
                await reverseCashMutation.mutateAsync({ id, reason });
              } finally {
                setProcessingCashId(null);
              }
            }}
          />
        )}

        {activeTab === 'debts' && (
          <DebtsTab
            debts={debts}
            seasons={seasons}
            agingSummary={agingSummary}
            loadingAging={agingSummaryQuery.isLoading}
            isLoading={debtsQuery.isLoading}
            error={debtsQuery.error}
            onRetry={() => debtsQuery.refetch()}
            debtFilters={debtFilters}
            onDebtFiltersChange={setDebtFilters}
            canManageFinance={canManageFinance}
            onSettleDebt={(debt) => setSettleDebtTarget(debt)}
          />
        )}

        {activeTab === 'settlements' && (
          <HarvestSettlementsTab
            settlements={settlements}
            seasons={seasons}
            filters={settlementFilters}
            onFiltersChange={setSettlementFilters}
            isLoading={settlementsQuery.isLoading}
            error={settlementsQuery.error}
            onRetry={() => settlementsQuery.refetch()}
            canManageFinance={canManageFinance}
            onViewVoucher={(s) => setSelectedSettlementVoucher(s)}
            onOpenNewSettlement={() => setIsSeasonSettlementModalOpen(true)}
          />
        )}

        {activeTab === 'journal' && (
          <GeneralJournalTab
            entries={journalEntries}
            meta={journalMeta}
            filters={journalFilters}
            onFiltersChange={setJournalFilters}
            isLoading={journalQuery.isLoading}
            error={journalQuery.error}
            onRetry={() => journalQuery.refetch()}
          />
        )}

        {activeTab === 'books' && (
          <AccountingBooksTab periods={periods} seasons={seasons} members={members} />
        )}

        {activeTab === 'periods' && (
          <AccountingPeriodsTab
            periods={periods}
            isLoading={periodsQuery.isLoading}
            error={periodsQuery.error}
            canClosePeriod={canClosePeriod}
            canReopenPeriod={canReopenPeriod}
            isSubmitting={
              openPeriodMutation.isPending ||
              closePeriodMutation.isPending ||
              reopenPeriodMutation.isPending ||
              yearEndCloseMutation.isPending
            }
            onRetry={() => periodsQuery.refetch()}
            onOpenPeriod={(payload) => openPeriodMutation.mutate(payload)}
            onClosePeriod={(id) => closePeriodMutation.mutateAsync(id)}
            onReopenPeriod={(id, reason) => reopenPeriodMutation.mutateAsync({ id, reason })}
            onYearEndClose={(year) => yearEndCloseMutation.mutateAsync(year)}
            onArchivePeriod={(id) => archivePeriodMutation.mutateAsync(id)}
            onViewCashbookPeriod={jumpToPeriodInCashbook}
          />
        )}
      </div>

      <FinanceModals
        members={members}
        seasons={seasons}
        debts={debts}
        cashBreakdown={cashBreakdown}
        isCashModalOpen={isCashModalOpen}
        onCloseCashModal={() => setIsCashModalOpen(false)}
        onCreateCash={(formData) => createCashMutation.mutateAsync(formData)}
        isCreatingCash={createCashMutation.isPending}
        isDebtModalOpen={isDebtModalOpen}
        onCloseDebtModal={() => setIsDebtModalOpen(false)}
        onCreateDebt={(formData) => createDebtMutation.mutateAsync(formData)}
        isCreatingDebt={createDebtMutation.isPending}
        settleDebtTarget={settleDebtTarget}
        onCloseSettleDebt={() => setSettleDebtTarget(null)}
        onSettleDebt={(payload) => settleDebtMutation.mutateAsync({ debtId: payload.debtId, payload })}
        isSettlingDebt={settleDebtMutation.isPending}
        isSeasonSettlementModalOpen={isSeasonSettlementModalOpen}
        onCloseSeasonSettlement={() => setIsSeasonSettlementModalOpen(false)}
        onSettleSeason={(payload) => settleSeasonMutation.mutateAsync(payload)}
        isSettlingSeason={settleSeasonMutation.isPending}
        onSettleSeasonBatch={(payload) => settleSeasonBatchMutation.mutateAsync(payload)}
        isSettlingSeasonBatch={settleSeasonBatchMutation.isPending}
        selectedSettlementVoucher={selectedSettlementVoucher}
        onCloseSettlementVoucher={() => setSelectedSettlementVoucher(null)}
        onSelectSettlementVoucher={(s) => setSelectedSettlementVoucher(s)}
        printVoucherTarget={printVoucherTarget}
        onClosePrintVoucher={() => setPrintVoucherTarget(null)}
        onOpenPrintVoucher={(tx) => setPrintVoucherTarget(tx)}
        selectedCashItem={selectedCashItem}
        onCloseCashDrawer={() => setSelectedCashItem(null)}
      />
    </div>
  );
};
