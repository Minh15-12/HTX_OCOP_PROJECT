import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { fetchFarmingLogsPendingSummary } from '@/services/farmingLogApi';
import { LogbookCoverTab } from '../components/logbook/LogbookCoverTab';
import { FertigationLogTab } from '../components/logbook/FertigationLogTab';
import { IpmPestControlTab } from '../components/logbook/IpmPestControlTab';
import { HarvestStagesTab } from '../components/logbook/HarvestStagesTab';
import { SeasonReconciliationTab } from '../components/logbook/SeasonReconciliationTab';
import { FertigationEntryModal } from '../components/logbook/FertigationEntryModal';
import { IpmPestEntryModal } from '../components/logbook/IpmPestEntryModal';
import { VietgapLogbookDossierModal } from '../components/logbook/VietgapLogbookDossierModal';
import { FarmingLogsKpiStats } from '../components/FarmingLogsKpiStats';
import { PhiSafetyMonitorTab } from '../components/PhiSafetyMonitorTab';
import { FarmingLogModals } from '../components/FarmingLogModals';
import { FarmingLogsHeaderBar } from '../components/logbook/FarmingLogsHeaderBar';
import { FarmingLogsAllLogsSection } from '../components/logbook/FarmingLogsAllLogsSection';
import { LogbookDecisionModals } from '../components/logbook/LogbookDecisionModals';
import { LogAmendmentModal } from '../components/logbook/LogAmendmentModal';
import { CorrectRejectedLogModal } from '../components/field/CorrectRejectedLogModal';
import { useFarmingLogsPageData } from '../components/logbook/useFarmingLogsPageData';

export type LogbookTabKey =
  | 'cover'
  | 'fertigation'
  | 'ipm'
  | 'harvests'
  | 'reconciliation'
  | 'phi'
  | 'all_logs';

export const FarmingLogsPage: React.FC = () => {
  const navigate = useNavigate();
  const data = useFarmingLogsPageData();
  const { data: pendingSummary } = useQuery({
    queryKey: ['farmingLogsPendingSummary'],
    queryFn: fetchFarmingLogsPendingSummary,
    staleTime: 30_000,
  });

  const otherPendingSeasons =
    data.icsSummary.pendingCount === 0 && pendingSummary?.pending_by_season
      ? pendingSummary.pending_by_season.filter(
          (s) => s.pending_count > 0 && s.crop_season_id !== data.selectedSeasonId
        )
      : [];
  const totalOtherPending = otherPendingSeasons.reduce((sum, s) => sum + s.pending_count, 0);

  return (
    <div className="space-y-6 pb-20 animate-fade-in text-slate-800">
      <FarmingLogsHeaderBar
        seasons={data.seasons}
        selectedSeasonId={data.selectedSeasonId}
        onSelectSeasonId={data.setSelectedSeasonId}
        onNavigateFieldEntry={() => navigate('/agriculture/field-entry')}
        onOpenDossierModal={() => data.setIsDossierModalOpen(true)}
        onExportExcel={data.handleExportExcel}
        isExporting={data.isExporting}
        isSeasonReadOnly={!!data.isSeasonReadOnly}
        icsSummary={data.icsSummary}
        activeTab={data.activeTab}
        onSelectTab={data.setActiveTab}
        totalLogsCount={data.logsList.length}
        onQuickFilterPending={() => {
          data.setActiveTab('all_logs');
          data.setRiskTierFilter('ALL');
          data.setIcsStatusFilter('SUBMITTED');
          data.setAnomalyFilter('ALL');
          data.setCurrentPage(1);
        }}
        onQuickFilterAnomalies={() => {
          data.setActiveTab('all_logs');
          data.setRiskTierFilter('ALL');
          data.setIcsStatusFilter('ALL');
          data.setAnomalyFilter('ALL_FLAGS');
          data.setCurrentPage(1);
        }}
        onQuickFilterTier={data.handleQuickFilterTier}
        onQuickFilterRejected={data.handleQuickFilterRejected}
      />

      <FarmingLogsKpiStats stats={data.stats} />

      {totalOtherPending > 0 && otherPendingSeasons.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950 shadow-2xs">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="break-words whitespace-normal">
              <strong>Mùa vụ đang chọn không có phiếu chờ hậu kiểm</strong>, nhưng hệ thống đang có{' '}
              <strong>{totalOtherPending} phiếu</strong> chờ duyệt ở mùa vụ khác:{' '}
              {otherPendingSeasons.map((s) => `${s.crop_season_name} (${s.pending_count})`).join(', ')}.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              data.setSelectedSeasonId(otherPendingSeasons[0].crop_season_id);
              data.setActiveTab('all_logs');
              data.setIcsStatusFilter('SUBMITTED');
              data.setCurrentPage(1);
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold transition cursor-pointer"
          >
            <span>Chuyển tới ({otherPendingSeasons[0].pending_count} phiếu chờ)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {data.activeTab === 'cover' && (
        <LogbookCoverTab
          season={data.currentSeason}
          plots={data.plots}
          selectedPlotId={data.selectedPlotId}
          onSelectPlot={data.setSelectedPlotId}
          onPrintCover={data.handlePrintCover}
          onDownloadCoverPdf={data.handleDownloadCoverPdf}
          onExportCoverExcel={data.handleExportCoverExcel}
          isExportingCoverPdf={data.isExportingCoverPdf}
        />
      )}

      {data.activeTab === 'fertigation' && (
        <FertigationLogTab
          logs={data.logsList}
          onAddLog={() => data.setIsFertModalOpen(true)}
          onViewDetail={(log) => data.setSelectedLogForDetailModal(log)}
          isReadOnly={data.isSeasonReadOnly}
        />
      )}

      {data.activeTab === 'ipm' && (
        <IpmPestControlTab
          logs={data.logsList}
          onAddLog={() => data.setIsIpmModalOpen(true)}
          onViewDetail={(log) => data.setSelectedLogForDetailModal(log)}
          isReadOnly={data.isSeasonReadOnly}
        />
      )}

      {data.activeTab === 'harvests' && (
        <HarvestStagesTab
          harvests={data.seasonHarvests}
          season={data.currentSeason}
          onAddHarvest={() => navigate('/agriculture/harvests')}
          onViewDetail={(h) => navigate(h.lot_code ? `/trace/${encodeURIComponent(h.lot_code)}` : `/trace/${h.id}`)}
          onPrintSlip={() => data.setIsDossierModalOpen(true)}
          isReadOnly={data.isSeasonReadOnly}
        />
      )}

      {data.activeTab === 'reconciliation' && (
        <SeasonReconciliationTab
          season={data.currentSeason}
          reconciliations={data.reconciliations}
          onSaveReconciliation={data.handleSaveReconciliation}
          onRefreshReconciliation={data.handleRefreshReconciliation}
          onFreezeLogbook={data.handleFreezeLogbook}
          isSaving={data.isSavingReconciliation}
          isRefreshing={data.isRefreshingReconciliation}
          isFreezing={data.isFreezingLogbook}
        />
      )}

      {data.activeTab === 'phi' && (
        <PhiSafetyMonitorTab
          logs={data.logsList}
          onSelectLog={(l) => data.setSelectedLogForDetailModal(l)}
          onOpenQuickLog={() => data.setIsLogModalOpen(true)}
        />
      )}

      {data.activeTab === 'all_logs' && (
        <FarmingLogsAllLogsSection
          currentUserId={data.currentUserId}
          canReviewIcs={data.canReviewIcs}
          canEditIcsPolicy={data.canEditIcsPolicy}
          search={data.search}
          onSearchChange={data.setSearch}
          selectedActivity={data.selectedActivity}
          onActivityChange={data.setSelectedActivity}
          icsStatusFilter={data.icsStatusFilter}
          onIcsStatusChange={data.setIcsStatusFilter}
          riskTierFilter={data.riskTierFilter}
          onRiskTierChange={data.handleSelectRiskTier}
          anomalyFilter={data.anomalyFilter}
          onAnomalyChange={data.setAnomalyFilter}
          tablePlotFilter={data.tablePlotFilter}
          onTablePlotChange={data.setTablePlotFilter}
          dateFrom={data.dateFrom}
          onDateFromChange={data.setDateFrom}
          dateTo={data.dateTo}
          onDateToChange={data.setDateTo}
          onClearFilters={data.clearAllFilters}
          plots={data.plots}
          logsList={data.logsList}
          filteredAllLogs={data.filteredAllLogs}
          icsSummary={data.icsSummary}
          isLoading={data.isLoading}
          logsError={data.logsError}
          onRetryLogs={data.refetchLogs}
          isSeasonReadOnly={!!data.isSeasonReadOnly}
          currentPage={data.currentPage}
          pageSize={data.pageSize}
          onPageChange={data.setCurrentPage}
          onPageSizeChange={data.setPageSize}
          onSelectLogForDetail={data.setSelectedLogForDetailModal}
          onOpenNewLogModal={() => data.setIsLogModalOpen(true)}
          onOpenEditModal={data.setSelectedLogForEdit}
          onOpenDeleteModal={data.setLogToDelete}
          onSelectPhoto={data.setSelectedPhoto}
          onUnverifyLog={data.handleUnverifyLog}
          onCorrectOrVoidLog={data.openCorrectOrVoidModal}
          onOpenAmendmentModal={data.setAmendmentModalLog}
          onRefresh={data.invalidateLogQueries}
        />
      )}

      <FertigationEntryModal
        isOpen={data.isFertModalOpen}
        onClose={() => data.setIsFertModalOpen(false)}
        onSubmit={data.handleCreateFastLog}
        season={data.currentSeason}
        plots={data.plots}
        selectedPlotId={data.selectedPlotId}
      />

      <IpmPestEntryModal
        isOpen={data.isIpmModalOpen}
        onClose={() => data.setIsIpmModalOpen(false)}
        onSubmit={data.handleCreateFastLog}
        season={data.currentSeason}
        plots={data.plots}
        selectedPlotId={data.selectedPlotId}
      />

      <FarmingLogModals
        isLogModalOpen={data.isLogModalOpen}
        onCloseLogModal={() => data.setIsLogModalOpen(false)}
        onLogCreated={() => {
          data.invalidateLogQueries();
          data.showToast('Đã lưu nhật ký canh tác thành công!', 'success');
        }}
        selectedSeasonId={data.selectedSeasonId !== 'ALL' ? data.selectedSeasonId : undefined}
        selectedLogForDetailModal={data.selectedLogForDetailModal}
        onCloseDetailModal={() => data.setSelectedLogForDetailModal(null)}
        onOpenEditFromDetail={(log) => {
          data.setSelectedLogForDetailModal(null);
          data.setSelectedLogForEdit(log);
        }}
        onOpenDeleteFromDetail={(log) => {
          data.setSelectedLogForDetailModal(null);
          data.setLogToDelete(log);
        }}
        onVerifyLog={data.handleVerifyLog}
        onRejectLog={data.handleOpenRejectModal}
        onOpenCorrectFromDetail={(log) => data.openCorrectOrVoidModal(log, 'CORRECT')}
        onOpenAmendFromDetail={(log) => data.setAmendmentModalLog(log)}
        selectedLogForEdit={data.selectedLogForEdit}
        onCloseEditModal={() => data.setSelectedLogForEdit(null)}
        onLogUpdated={() => {
          data.invalidateLogQueries();
          data.showToast('Đã cập nhật nhật ký canh tác thành công!', 'success');
        }}
        logToDelete={data.logToDelete}
        onCloseDeleteModal={() => data.setLogToDelete(null)}
        onConfirmDelete={data.handleDeleteConfirm}
        isDeleting={data.isDeleting}
        selectedPhoto={data.selectedPhoto}
        onClosePhoto={() => data.setSelectedPhoto(null)}
      />

      <VietgapLogbookDossierModal
        isOpen={data.isDossierModalOpen}
        onClose={() => data.setIsDossierModalOpen(false)}
        season={data.currentSeason}
        plots={data.plots}
        logs={data.logsList}
        harvests={data.seasonHarvests}
        reconciliations={data.reconciliations}
      />

      <LogbookDecisionModals
        rejectionModalLog={data.rejectionModalLog}
        rejectionReason={data.rejectionReason}
        isRejecting={data.isRejecting}
        onChangeRejectionReason={data.setRejectionReason}
        onCloseRejectionModal={() => data.setRejectionModalLog(null)}
        onConfirmReject={data.handleConfirmReject}
        unverifyModalLog={data.unverifyModalLog}
        unverifyReason={data.unverifyReason}
        isUnverifying={data.isUnverifying}
        onChangeUnverifyReason={data.setUnverifyReason}
        onCloseUnverifyModal={() => data.setUnverifyModalLog(null)}
        onConfirmUnverify={data.handleConfirmUnverify}
        redVerifyModalLog={data.redVerifyModalLog}
        redVerifyReason={data.redVerifyReason}
        isRedVerifying={data.isRedVerifying}
        onChangeRedVerifyReason={data.setRedVerifyReason}
        onCloseRedVerifyModal={() => data.setRedVerifyModalLog(null)}
        onConfirmRedVerify={data.handleConfirmRedVerify}
      />

      <LogAmendmentModal
        isOpen={!!data.amendmentModalLog}
        onClose={() => data.setAmendmentModalLog(null)}
        log={data.amendmentModalLog}
        onSuccess={data.invalidateLogQueries}
      />

      <CorrectRejectedLogModal
        isOpen={!!data.correctModalLog}
        onClose={() => data.setCorrectModalLog(null)}
        log={data.correctModalLog}
        initialTab={data.correctModalTab}
        onSuccess={data.invalidateLogQueries}
      />
    </div>
  );
};

export default FarmingLogsPage;
