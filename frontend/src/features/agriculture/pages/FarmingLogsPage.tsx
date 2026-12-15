import React from 'react';
import { useNavigate } from 'react-router-dom';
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
import { IcsBatchVerifyModal } from '../components/logbook/IcsBatchVerifyModal';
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
          data.setSplitViewEnabled(false);
          data.setCurrentPage(1);
        }}
        onQuickFilterAnomalies={() => {
          data.setActiveTab('all_logs');
          data.setRiskTierFilter('ALL');
          data.setIcsStatusFilter('ALL');
          data.setAnomalyFilter('ALL_FLAGS');
          data.setSplitViewEnabled(false);
          data.setCurrentPage(1);
        }}
        onQuickFilterTier={data.handleQuickFilterTier}
        onQuickFilterRejected={data.handleQuickFilterRejected}
        onOpenSplitView={data.handleOpenIcsSplitView}
        onOpenGreenBatch={data.handleOpenGreenBatchFromHeader}
      />

      <FarmingLogsKpiStats stats={data.stats} />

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
          search={data.search}
          onSearchChange={data.setSearch}
          selectedActivity={data.selectedActivity}
          onActivityChange={data.setSelectedActivity}
          icsStatusFilter={data.icsStatusFilter}
          onIcsStatusChange={data.setIcsStatusFilter}
          riskTierFilter={data.riskTierFilter}
          onRiskTierChange={data.handleSelectRiskTier}
          splitViewEnabled={data.splitViewEnabled}
          onToggleSplitView={() => data.setSplitViewEnabled((prev) => !prev)}
          onOpenBatchVerify={() => data.setBatchVerifyOpen(true)}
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
          paginatedLogs={data.paginatedLogs}
          icsSummary={data.icsSummary}
          isLoading={data.isLoading}
          isSeasonReadOnly={!!data.isSeasonReadOnly}
          currentPage={data.currentPage}
          pageSize={data.pageSize}
          onPageChange={data.setCurrentPage}
          onPageSizeChange={data.setPageSize}
          selectedLogForDetailModal={data.selectedLogForDetailModal}
          onSelectLogForDetail={data.setSelectedLogForDetailModal}
          onOpenNewLogModal={() => data.setIsLogModalOpen(true)}
          onOpenEditModal={data.setSelectedLogForEdit}
          onOpenDeleteModal={data.setLogToDelete}
          onSelectPhoto={data.setSelectedPhoto}
          onVerifyLog={data.handleVerifyLog}
          onOpenRejectModal={data.handleOpenRejectModal}
          onUnverifyLog={data.handleUnverifyLog}
          onCorrectOrVoidLog={data.setCorrectModalLog}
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
        onOpenCorrectFromDetail={(log) => data.setCorrectModalLog(log)}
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

      <IcsBatchVerifyModal
        isOpen={data.batchVerifyOpen}
        onClose={() => data.setBatchVerifyOpen(false)}
        greenPendingLogs={data.greenPendingLogs}
        currentUserId={data.currentUserId}
        onSuccess={data.invalidateLogQueries}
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
        onSuccess={data.invalidateLogQueries}
      />
    </div>
  );
};

export default FarmingLogsPage;
