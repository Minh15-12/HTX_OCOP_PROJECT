import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Filter, X } from 'lucide-react';
import { fetchIcsPolicy } from '@/services/agrochemicalApi';
import type { FarmingLog, FarmPlot, IcsPolicyConfig, IcsRiskTier } from '@/types/agriculture';
import type { AnomalyFilter, IcsStatusFilter } from './useFarmingLogsPageData';
import { IcsUnifiedCommandStrip } from './ics-workbench/IcsUnifiedCommandStrip';
import { IcsUnifiedTriageTable } from './ics-workbench/IcsUnifiedTriageTable';
import { IcsPolicySettingsDrawer } from './ics-workbench/IcsPolicySettingsDrawer';
import { useIcsTriageMutations } from './ics-workbench/useIcsTriageMutations';

interface FarmingLogsAllLogsSectionProps {
  currentUserId?: string;
  canReviewIcs: boolean;
  canEditIcsPolicy: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  selectedActivity: string;
  onActivityChange: (val: string) => void;
  icsStatusFilter: IcsStatusFilter;
  onIcsStatusChange: (val: IcsStatusFilter) => void;
  riskTierFilter: 'ALL' | IcsRiskTier;
  onRiskTierChange: (tier: 'ALL' | IcsRiskTier) => void;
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
  icsSummary: {
    totalActiveCount: number;
    verifiedCount: number;
    pendingCount: number;
    greenPending: number;
    yellowPending: number;
    redPending: number;
    rejectedCount?: number;
    backdatedCount: number;
    gpsUnverifiedCount: number;
    anomalyCount: number;
  };
  isLoading: boolean;
  logsError?: unknown;
  onRetryLogs?: () => void;
  isSeasonReadOnly: boolean;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onSelectLogForDetail: (log: FarmingLog | null) => void;
  onOpenNewLogModal: () => void;
  onOpenEditModal: (log: FarmingLog) => void;
  onOpenDeleteModal: (log: FarmingLog) => void;
  onSelectPhoto: (photo: string) => void;
  onUnverifyLog: (log: FarmingLog) => void;
  onCorrectOrVoidLog: (log: FarmingLog, initialTab?: 'CORRECT' | 'VOID') => void;
  onOpenAmendmentModal: (log: FarmingLog) => void;
  onRefresh: () => void;
}

export const FarmingLogsAllLogsSection: React.FC<FarmingLogsAllLogsSectionProps> = ({
  currentUserId,
  canReviewIcs,
  canEditIcsPolicy,
  search,
  onSearchChange,
  selectedActivity,
  onActivityChange,
  icsStatusFilter,
  onIcsStatusChange,
  riskTierFilter,
  onRiskTierChange,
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
  icsSummary,
  isLoading,
  logsError,
  onRetryLogs,
  isSeasonReadOnly,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onSelectLogForDetail,
  onOpenNewLogModal,
  onOpenEditModal,
  onOpenDeleteModal,
  onSelectPhoto,
  onUnverifyLog,
  onCorrectOrVoidLog,
  onOpenAmendmentModal,
  onRefresh,
}) => {
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [isPolicyDrawerOpen, setIsPolicyDrawerOpen] = useState(false);

  const { data: policy } = useQuery<IcsPolicyConfig>({
    queryKey: ['ics-policy'],
    queryFn: fetchIcsPolicy,
  });

  const { verifyLogOptimistic, rejectLogOptimistic } = useIcsTriageMutations();

  const hasActiveFilters =
    icsStatusFilter !== 'ALL' ||
    riskTierFilter !== 'ALL' ||
    anomalyFilter !== 'ALL' ||
    tablePlotFilter !== 'ALL' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    selectedActivity !== 'ALL' ||
    Boolean(search);

  const handleSelectQuickPill = (status: IcsStatusFilter, tier: 'ALL' | IcsRiskTier) => {
    onIcsStatusChange(status);
    onRiskTierChange(tier);
    onPageChange(1);
    setExpandedLogId(null);
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Thanh Điều Phối Bàn Hậu Kiểm Duy Nhất (Sticky Command Strip + Ngưỡng ICS) */}
      <IcsUnifiedCommandStrip
        totalActiveCount={icsSummary.totalActiveCount}
        verifiedCount={icsSummary.verifiedCount}
        pendingCount={icsSummary.pendingCount}
        redPending={icsSummary.redPending}
        yellowPending={icsSummary.yellowPending}
        greenPending={icsSummary.greenPending}
        rejectedCount={icsSummary.rejectedCount ?? 0}
        icsStatusFilter={icsStatusFilter}
        riskTierFilter={riskTierFilter}
        onSelectQuickPill={handleSelectQuickPill}
        policy={policy}
        onOpenPolicyDrawer={() => setIsPolicyDrawerOpen(true)}
        canEditPolicy={canEditIcsPolicy}
      />

      {/* 2. Bộ Lọc Tìm Kiếm & Khoảng Ngày Gọn */}
      <div className="p-3.5 bg-white border border-slate-200 rounded-2xl shadow-subtle space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo mã thửa, vật tư, hoạt động, số lô, người thực hiện..."
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                onPageChange(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={selectedActivity}
                onChange={(e) => {
                  onActivityChange(e.target.value);
                  onPageChange(1);
                }}
                className="min-h-[36px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">Tất cả hoạt động</option>
                <option value="LAND_PREPARATION">🚜 Làm đất &amp; Giá thể</option>
                <option value="PLANTING">🌱 Trồng cây</option>
                <option value="IRRIGATION">💧 Tưới nước</option>
                <option value="FERTILIZATION">🌿 Bón phân</option>
                <option value="SPRAYING">🛡️ Phun thuốc BVTV</option>
                <option value="IPM_SCOUTING">🔍 Thăm vườn IPM</option>
                <option value="BIOCONTROL">🐞 Thả thiên địch</option>
                <option value="CARE">✂️ Chăm sóc</option>
                <option value="HARVEST">🧺 Thu hoạch</option>
              </select>
            </div>

            <select
              value={anomalyFilter}
              onChange={(e) => {
                onAnomalyChange(e.target.value as AnomalyFilter);
                onPageChange(1);
              }}
              aria-label="Lọc theo cảnh báo bất thường"
              className="min-h-[36px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Cảnh báo: Tất cả</option>
              <option value="ALL_FLAGS">⚠ Mọi bất thường ({icsSummary.anomalyCount})</option>
              <option value="BACKDATED">🕒 Ghi trễ ({icsSummary.backdatedCount})</option>
              <option value="GPS_UNVERIFIED">📍 Lệch GPS ({icsSummary.gpsUnverifiedCount})</option>
            </select>

            <select
              value={tablePlotFilter}
              onChange={(e) => {
                onTablePlotChange(e.target.value);
                onPageChange(1);
              }}
              aria-label="Lọc theo thửa đất"
              className="min-h-[36px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 max-w-[180px]"
            >
              <option value="ALL">Thửa đất: Tất cả</option>
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.plot_code} {p.unit_name ? `- ${p.unit_name}` : ''}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] font-bold text-slate-500">Từ:</span>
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

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] font-bold text-slate-500">Đến:</span>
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

            {!isSeasonReadOnly && (
              <button
                type="button"
                onClick={onOpenNewLogModal}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ghi nhật ký mới</span>
              </button>
            )}
          </div>
        </div>

        <div className="text-[11px] font-semibold text-slate-500 flex items-center justify-between">
          <span>
            Đang hiển thị <strong>{filteredAllLogs.length}</strong> / {logsList.length} nhật ký (tự ưu tiên phiếu chờ Đỏ &rarr; Vàng &rarr; Xanh)
          </span>
          <span>Bấm vào bất kỳ dòng nào để mở ngang 3 vùng kiểm duyệt</span>
        </div>
      </div>

      {/* 3. Bảng Hậu Kiểm Hợp Nhất 1 Màn Hình (Mở Ngang 3 Vùng + Tự Trượt Tiếp) */}
      <IcsUnifiedTriageTable
        logsList={filteredAllLogs}
        currentUserId={currentUserId}
        canReview={canReviewIcs}
        isLoading={isLoading}
        logsError={logsError}
        onRetry={onRetryLogs}
        isSeasonReadOnly={isSeasonReadOnly}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={(newSize) => {
          onPageSizeChange(newSize);
          onPageChange(1);
        }}
        onApproveOptimistic={async (log, notes, dismissedChecks) => {
          await verifyLogOptimistic({ log, notes, dismissedChecks });
        }}
        onRejectOptimistic={async (log, rejectionReason) => {
          await rejectLogOptimistic({ log, rejectionReason });
        }}
        onSelectPhoto={onSelectPhoto}
        onOpenDetailModal={onSelectLogForDetail}
        onOpenEditModal={onOpenEditModal}
        onOpenDeleteModal={onOpenDeleteModal}
        onUnverifyLog={onUnverifyLog}
        onCorrectOrVoidLog={onCorrectOrVoidLog}
        onOpenAmendmentModal={onOpenAmendmentModal}
        onRefresh={onRefresh}
        expandedLogId={expandedLogId}
        onChangeExpandedLogId={setExpandedLogId}
      />

      {/* 4. Drawer Cấu Hình Ngưỡng Phân Luồng ICS Động */}
      <IcsPolicySettingsDrawer
        isOpen={isPolicyDrawerOpen}
        onClose={() => setIsPolicyDrawerOpen(false)}
        canEdit={canEditIcsPolicy}
        onPolicyApplied={onRefresh}
      />
    </div>
  );
};
