import React from 'react';
import { Plus, Search, Filter, X } from 'lucide-react';
import { FarmingLogsTable } from '../FarmingLogsTable';
import { IcsRiskLaneBar } from './IcsRiskLaneBar';
import { IcsRapidReviewSplitView } from './IcsRapidReviewSplitView';
import type { FarmingLog, FarmPlot, IcsRiskTier } from '@/types/agriculture';
import type { AnomalyFilter, IcsStatusFilter } from './useFarmingLogsPageData';

interface FarmingLogsAllLogsSectionProps {
  search: string;
  onSearchChange: (val: string) => void;
  selectedActivity: string;
  onActivityChange: (val: string) => void;
  icsStatusFilter: IcsStatusFilter;
  onIcsStatusChange: (val: IcsStatusFilter) => void;
  riskTierFilter: 'ALL' | IcsRiskTier;
  onRiskTierChange: (tier: 'ALL' | IcsRiskTier) => void;
  splitViewEnabled: boolean;
  onToggleSplitView: () => void;
  onOpenBatchVerify: () => void;
  anomalyFilter: AnomalyFilter;
  onAnomalyChange: (val: AnomalyFilter) => void;
  tablePlotFilter: string;
  onTablePlotChange: (val: string) => void;
  dateFrom: string;
  onDateFromChange: (val: string) => void;
  dateTo: string;
  onDateToChange: (val: string) => void;
  onClearFilters: () => void;
  plots: FarmPlot[];
  logsList: FarmingLog[];
  filteredAllLogs: FarmingLog[];
  paginatedLogs: FarmingLog[];
  icsSummary: {
    pendingCount: number;
    greenPending: number;
    yellowPending: number;
    redPending: number;
    backdatedCount: number;
    gpsUnverifiedCount: number;
    anomalyCount: number;
  };
  isLoading: boolean;
  isSeasonReadOnly: boolean;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  selectedLogForDetailModal: FarmingLog | null;
  onSelectLogForDetail: (log: FarmingLog | null) => void;
  onOpenNewLogModal: () => void;
  onOpenEditModal: (log: FarmingLog) => void;
  onOpenDeleteModal: (log: FarmingLog) => void;
  onSelectPhoto: (photo: string) => void;
  onVerifyLog: (log: FarmingLog, customNotes?: string) => Promise<void> | void;
  onOpenRejectModal: (log: FarmingLog) => void;
  onUnverifyLog: (log: FarmingLog) => void;
  onCorrectOrVoidLog: (log: FarmingLog) => void;
  onOpenAmendmentModal: (log: FarmingLog) => void;
  onRefresh: () => void;
}

export const FarmingLogsAllLogsSection: React.FC<FarmingLogsAllLogsSectionProps> = ({
  search,
  onSearchChange,
  selectedActivity,
  onActivityChange,
  icsStatusFilter,
  onIcsStatusChange,
  riskTierFilter,
  onRiskTierChange,
  splitViewEnabled,
  onToggleSplitView,
  onOpenBatchVerify,
  anomalyFilter,
  onAnomalyChange,
  tablePlotFilter,
  onTablePlotChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  onClearFilters,
  plots,
  logsList,
  filteredAllLogs,
  paginatedLogs,
  icsSummary,
  isLoading,
  isSeasonReadOnly,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  selectedLogForDetailModal,
  onSelectLogForDetail,
  onOpenNewLogModal,
  onOpenEditModal,
  onOpenDeleteModal,
  onSelectPhoto,
  onVerifyLog,
  onOpenRejectModal,
  onUnverifyLog,
  onCorrectOrVoidLog,
  onOpenAmendmentModal,
  onRefresh,
}) => {
  const hasActiveFilters =
    icsStatusFilter !== 'ALL' ||
    riskTierFilter !== 'ALL' ||
    anomalyFilter !== 'ALL' ||
    tablePlotFilter !== 'ALL' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    selectedActivity !== 'ALL' ||
    Boolean(search);

  return (
    <div className="space-y-4">
      <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo mã thửa, vật tư, hoạt động, số lô, người thực hiện..."
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                onPageChange(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500 shrink-0" />
              <select
                value={selectedActivity}
                onChange={(e) => {
                  onActivityChange(e.target.value);
                  onPageChange(1);
                }}
                className="min-h-[38px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">Tất cả hoạt động (9 loại)</option>
                <option value="LAND_PREPARATION">🚜 Làm đất &amp; Giá thể</option>
                <option value="PLANTING">🌱 Trồng cây / Xuống giống</option>
                <option value="IRRIGATION">💧 Tưới nước</option>
                <option value="FERTILIZATION">🌿 Bón phân</option>
                <option value="SPRAYING">🛡️ Phun thuốc sâu bệnh</option>
                <option value="IPM_SCOUTING">🔍 Thăm vườn &amp; Sâu bệnh</option>
                <option value="BIOCONTROL">🐞 Thả thiên địch</option>
                <option value="CARE">✂️ Chăm sóc &amp; Tỉa cành</option>
                <option value="HARVEST">🧺 Thu hoạch</option>
              </select>
            </div>

            {!isSeasonReadOnly && (
              <button
                onClick={onOpenNewLogModal}
                className="min-h-[38px] inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-emerald-700/20 transition hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ghi nhật ký mới</span>
              </button>
            )}
          </div>
        </div>

        {/* 3-Lane ICS Triage & Batch Verify Control Bar */}
        <IcsRiskLaneBar
          riskTierFilter={riskTierFilter}
          onSelectTier={(tier) => {
            onRiskTierChange(tier);
            onPageChange(1);
          }}
          counts={{
            allPending: icsSummary.pendingCount,
            greenPending: icsSummary.greenPending,
            yellowPending: icsSummary.yellowPending,
            redPending: icsSummary.redPending,
          }}
          splitViewEnabled={splitViewEnabled}
          onToggleSplitView={onToggleSplitView}
          onOpenBatchVerify={onOpenBatchVerify}
          isSeasonReadOnly={!!isSeasonReadOnly}
        />

        {/* Bộ lọc nâng cao: Trạng thái ICS, Cờ bất thường, Thửa đất, Khoảng ngày */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={icsStatusFilter}
            onChange={(e) => {
              onIcsStatusChange(e.target.value as IcsStatusFilter);
              onPageChange(1);
            }}
            aria-label="Lọc theo trạng thái ICS"
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">Trạng thái ICS: Tất cả</option>
            <option value="SUBMITTED">⏳ Chờ thẩm định ({icsSummary.pendingCount})</option>
            <option value="VERIFIED">✅ Đã thẩm định hợp chuẩn</option>
            <option value="REJECTED">❌ Đã từ chối / Giải trình</option>
            <option value="VOIDED">🚫 Đã hủy (VOIDED)</option>
          </select>

          <select
            value={anomalyFilter}
            onChange={(e) => {
              onAnomalyChange(e.target.value as AnomalyFilter);
              onPageChange(1);
            }}
            aria-label="Lọc theo cảnh báo bất thường"
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">Cảnh báo: Tất cả</option>
            <option value="ALL_FLAGS">⚠ Mọi bất thường ({icsSummary.anomalyCount})</option>
            <option value="BACKDATED">🕒 Ghi trễ &gt; 48h ({icsSummary.backdatedCount})</option>
            <option value="GPS_UNVERIFIED">📍 GPS lệch &gt; 50m ({icsSummary.gpsUnverifiedCount})</option>
          </select>

          <select
            value={tablePlotFilter}
            onChange={(e) => {
              onTablePlotChange(e.target.value);
              onPageChange(1);
            }}
            aria-label="Lọc theo thửa đất"
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 max-w-[200px]"
          >
            <option value="ALL">Thửa đất: Tất cả</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.plot_code} {p.unit_name ? `- ${p.unit_name}` : ''}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">Từ ngày:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                onDateFromChange(e.target.value);
                onPageChange(1);
              }}
              aria-label="Từ ngày"
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">Đến ngày:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                onDateToChange(e.target.value);
                onPageChange(1);
              }}
              aria-label="Đến ngày"
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Xóa lọc
            </button>
          )}

          <span className="ml-auto text-[11px] font-semibold text-slate-500">
            Đang hiển thị <strong>{filteredAllLogs.length}</strong> / {logsList.length} nhật ký
          </span>
        </div>
      </div>

      {splitViewEnabled ? (
        <IcsRapidReviewSplitView
          logs={filteredAllLogs}
          isSeasonReadOnly={!!isSeasonReadOnly}
          onVerifyLog={onVerifyLog}
          onSelectPhoto={onSelectPhoto}
          onRefresh={onRefresh}
        />
      ) : (
        <FarmingLogsTable
          logsList={filteredAllLogs}
          paginatedLogs={paginatedLogs}
          activeLog={selectedLogForDetailModal}
          isLoading={isLoading}
          isSeasonReadOnly={!!isSeasonReadOnly}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={(newSize) => {
            onPageSizeChange(newSize);
            onPageChange(1);
          }}
          onSelectLog={(id) => {
            const log = logsList.find((l) => l.id === id);
            if (log) onSelectLogForDetail(log);
          }}
          onOpenDetailModal={onSelectLogForDetail}
          onOpenEditModal={onOpenEditModal}
          onOpenDeleteModal={onOpenDeleteModal}
          onSelectPhoto={onSelectPhoto}
          onVerifyLog={onVerifyLog}
          onRejectLog={onOpenRejectModal}
          onUnverifyLog={onUnverifyLog}
          onCorrectOrVoidLog={onCorrectOrVoidLog}
          onOpenAmendmentModal={onOpenAmendmentModal}
        />
      )}
    </div>
  );
};
