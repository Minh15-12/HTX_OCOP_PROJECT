import React, { useState, useCallback } from 'react';
import {
  History,
  ShieldCheck,
  GitBranch,
  FileText,
  Printer,
  FileSpreadsheet,
  RefreshCw,
  Loader2,
  Building2,
} from 'lucide-react';
import { AuditLogItem } from '@/services/auditApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { formatDateTime, getVietnamDateString } from '@/utils/formatters';
import { useToast } from '@/components/ui/ToastNotification';

import { useAuditLogsData } from '../hooks/useAuditLogsData';
import {
  getActionLabel,
  getEntityTypeLabel,
  getModuleMeta,
  SEVERITY_META,
} from '../utils/auditDictionaries';
import { AuditComplianceRibbon } from '../components/audit/AuditComplianceRibbon';
import { AuditFilterBar } from '../components/audit/AuditFilterBar';
import { AuditLogTable } from '../components/audit/AuditLogTable';
import {
  AuditEntityTracerTab,
  EntityTraceTarget,
} from '../components/audit/AuditEntityTracerTab';
import { AuditIntegrityAndExtractTab } from '../components/audit/AuditIntegrityAndExtractTab';
import { AuditExtractPrintModal } from '../components/audit/AuditExtractPrintModal';
import { AuditLogDrawer } from '../components/drawer/AuditLogDrawer';
import { VerifyChainModal } from '../components/VerifyChainModal';

type AuditWorkspaceTab = 'ledger' | 'tracer' | 'integrity';

export const AuditPage: React.FC = () => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();

  const {
    filters,
    hasActiveFilters,
    activePreset,
    logs,
    pagination,
    isLoadingLogs,
    isFetchingLogs,
    logsError,
    refetchLogs,
    summary,
    isLoadingSummary,
    refetchSummary,
    verifyResult,
    isVerifyingChain,
    verifyError,
    runHashChainVerification,
    updateFilter,
    resetFilters,
    applyQuickPreset,
    applyDateRangePreset,
    filterByRequestId,
    fetchAllFilteredForExtract,
  } = useAuditLogsData();

  const [activeTab, setActiveTab] = useState<AuditWorkspaceTab>('ledger');
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [traceTarget, setTraceTarget] = useState<EntityTraceTarget | null>(null);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [extractModalOpen, setExtractModalOpen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const coopName =
    activeCooperative?.legal_name || activeCooperative?.display_name || 'Phạm vi Hợp tác xã hiện tại';

  const handleRunVerify = useCallback(async () => {
    try {
      const result = await runHashChainVerification();
      if (result.is_valid) {
        showToast(
          `Chuỗi kiểm toán SHA-256 hợp lệ 100% (${result.total_blocks_checked} khối liên tục).`,
          'success'
        );
      } else {
        showToast(
          `Cảnh báo: Phát hiện ${result.anomaly_count} điểm bất thường trong chuỗi SHA-256!`,
          'error'
        );
      }
    } catch {
      showToast('Không thể thực hiện kiểm định chuỗi SHA-256.', 'error');
    }
  }, [runHashChainVerification, showToast]);

  const handleTraceFromLog = useCallback((log: AuditLogItem) => {
    if (!log.entityId) return;
    if (log.entityType === 'OcopApplication') {
      setTraceTarget({ mode: 'ocop', entityType: log.entityType, entityId: log.entityId });
    } else if (log.entityType === 'Member') {
      setTraceTarget({ mode: 'member', entityType: log.entityType, entityId: log.entityId });
    } else {
      setTraceTarget({ mode: 'entity', entityType: log.entityType, entityId: log.entityId });
    }
    setSelectedLog(null);
    setActiveTab('tracer');
  }, []);

  const handleQuickExportExcel = useCallback(async () => {
    try {
      setIsExportingExcel(true);
      const items = await fetchAllFilteredForExtract(500);
      if (items.length === 0) {
        showToast('Không có dữ liệu nhật ký kiểm toán phù hợp để xuất Excel.', 'info');
        return;
      }

      const rows: any[][] = [
        ['NHẬT KÝ KIỂM TOÁN HỆ THỐNG HTX-OCOP (SHA-256)'],
        ['Hợp tác xã', coopName],
        ['Tổng bản ghi xuất', items.length],
        [],
        [
          'STT',
          'Thời gian',
          'Mức độ',
          'Phân hệ',
          'Người thực hiện',
          'Tên đăng nhập',
          'Hành động',
          'Mã hành động',
          'Loại đối tượng',
          'Mã đối tượng',
          'IP nguồn',
          'Request ID',
          'Prev Hash',
          'Current Hash (SHA-256)',
        ],
        ...items.map((log, idx) => [
          idx + 1,
          formatDateTime(log.rawCreatedAt || log.createdAt),
          SEVERITY_META[log.severity]?.label || log.severity,
          getModuleMeta(log.module).label,
          log.userName,
          log.actorUsername || '',
          getActionLabel(log.action, log.entityType),
          log.action,
          getEntityTypeLabel(log.entityType),
          log.entityId || '',
          log.ipAddress || '',
          log.requestId || '',
          log.prevHash || '',
          log.hashSha256 || '',
        ]),
      ];

      await exportSheetsToExcel(
        [
          {
            name: 'NhatKyKiemToan',
            rows,
            colWidths: [6, 20, 18, 18, 22, 16, 28, 26, 22, 24, 15, 22, 36, 48],
          },
        ],
        `nhat_ky_kiem_toan_sha256_${getVietnamDateString()}.xlsx`
      );
      showToast(`Đã xuất ${items.length} bản ghi kiểm toán ra tệp Excel (.xlsx).`, 'success');
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || 'Không thể xuất tệp Excel nhật ký kiểm toán.',
        'error'
      );
    } finally {
      setIsExportingExcel(false);
    }
  }, [fetchAllFilteredForExtract, coopName, showToast]);

  const handleRefreshAll = () => {
    refetchLogs();
    refetchSummary();
  };

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 font-sans">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 lg:p-7 text-white shadow-lg border border-slate-700/60">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Chuỗi bất biến SHA-256 • FIPS 180-4
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-slate-200 border border-white/15 font-semibold">
                <Building2 className="w-3.5 h-3.5 text-sky-300" />
                {coopName}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-white/10 backdrop-blur-md rounded-2xl border border-white/10 shrink-0">
                <History className="w-7 h-7 text-emerald-400" />
              </div>
              <div>
                <h1 className="text-2xl lg:text-3xl font-black tracking-tight">
                  Trung tâm Kiểm toán & Giám sát Toàn vẹn Dữ liệu
                </h1>
                <p className="text-slate-300 text-xs lg:text-sm max-w-3xl mt-1 leading-relaxed">
                  Bảo chứng chống chối bỏ cho tài chính (TT 71/2024/TT-BTC), hồ sơ OCOP (QĐ 148 & 1489/QĐ-TTg), nhật ký canh tác VietGAP (TCVN 12850:2019) và kiểm soát cô lập đa HTX.
                </p>
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isFetchingLogs}
              aria-label="Làm mới dữ liệu kiểm toán"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isFetchingLogs ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => setVerifyModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Kiểm định SHA-256
            </button>
            <button
              type="button"
              onClick={() => setExtractModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4 text-emerald-700" />
              Trích lục A4 / PDF
            </button>
            <button
              type="button"
              onClick={handleQuickExportExcel}
              disabled={isExportingExcel}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              {isExportingExcel ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
              )}
              Xuất Excel
            </button>
          </div>
        </div>
      </div>

      {/* Compliance & Integrity Ribbon */}
      <AuditComplianceRibbon
        summary={summary}
        isLoading={isLoadingSummary}
        verifyResult={verifyResult}
        isVerifying={isVerifyingChain}
        onRunVerify={handleRunVerify}
        activeSeverity={filters.severity}
        onSelectSeverity={(sev) => {
          updateFilter('severity', sev);
          setActiveTab('ledger');
        }}
      />

      {/* Main 3-Tab Workspace Container */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Workspace Tabs Header */}
        <div className="px-4 pt-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'ledger'
                  ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-xl'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="w-4 h-4" />
              Sổ cái Sự kiện Kiểm toán
              <span className="px-1.5 py-0.25 rounded-full bg-slate-100 text-slate-700 font-mono text-[10.5px]">
                {pagination.total.toLocaleString('vi-VN')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tracer')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'tracer'
                  ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-xl'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <GitBranch className="w-4 h-4" />
              Truy vết Vòng đời Đối tượng
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('integrity')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'integrity'
                  ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-xl'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              Kiểm định SHA-256 & Trích lục
            </button>
          </div>
        </div>

        {/* Tab 1: Forensic Audit Ledger */}
        {activeTab === 'ledger' && (
          <>
            <AuditFilterBar
              filters={filters}
              activePreset={activePreset}
              hasActiveFilters={hasActiveFilters}
              summary={summary}
              onUpdateFilter={updateFilter}
              onApplyPreset={applyQuickPreset}
              onApplyDatePreset={applyDateRangePreset}
              onReset={resetFilters}
            />

            <AuditLogTable
              logs={logs}
              pagination={pagination}
              isLoading={isLoadingLogs}
              isFetching={isFetchingLogs}
              error={logsError}
              hasActiveFilters={hasActiveFilters}
              selectedLogId={selectedLog?.id}
              onSelectLog={setSelectedLog}
              onTraceEntity={handleTraceFromLog}
              onPageChange={(page) => updateFilter('page', page)}
              onPageSizeChange={(size) => updateFilter('pageSize', size)}
              onRetry={() => refetchLogs()}
              onResetFilters={resetFilters}
            />
          </>
        )}

        {/* Tab 2: Entity Lifecycle Tracer */}
        {activeTab === 'tracer' && (
          <AuditEntityTracerTab
            initialTarget={traceTarget}
            availableEntityTypes={summary?.facets?.entity_types ?? []}
            onSelectLog={setSelectedLog}
          />
        )}

        {/* Tab 3: Integrity & Audit Extract */}
        {activeTab === 'integrity' && (
          <AuditIntegrityAndExtractTab
            summary={summary}
            verifyResult={verifyResult}
            isVerifying={isVerifyingChain}
            verifyError={verifyError}
            onRunVerify={handleRunVerify}
            onOpenExtractModal={() => setExtractModalOpen(true)}
            onQuickExportExcel={handleQuickExportExcel}
            isExportingExcel={isExportingExcel}
            filteredTotal={pagination.total}
          />
        )}
      </div>

      {/* Forensic Detail Drawer */}
      <AuditLogDrawer
        log={selectedLog}
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        onSelectLog={setSelectedLog}
        onTraceEntity={handleTraceFromLog}
        onFilterByRequestId={(reqId) => {
          filterByRequestId(reqId);
          setActiveTab('ledger');
        }}
      />

      {/* Quick Verify Chain Modal */}
      <VerifyChainModal
        isOpen={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        logs={logs}
        totalBlocks={summary?.total_events ?? pagination.total}
        initialResult={verifyResult}
      />

      {/* A4 Audit Extract Print / PDF / Excel Modal */}
      <AuditExtractPrintModal
        isOpen={extractModalOpen}
        onClose={() => setExtractModalOpen(false)}
        filters={filters}
        verifyResult={verifyResult}
        fetchExtractLogs={fetchAllFilteredForExtract}
      />
    </div>
  );
};
