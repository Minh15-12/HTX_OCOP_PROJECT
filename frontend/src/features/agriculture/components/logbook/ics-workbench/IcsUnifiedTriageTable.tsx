import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { Pagination } from '@/components/ui/Pagination';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import type { FarmingLog } from '@/types/agriculture';
import {
  formatFarmerUnitLabel,
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from '../../field/fieldActivityConfig';
import { IcsInlineInspectionPanel } from './IcsInlineInspectionPanel';

interface IcsUnifiedTriageTableProps {
  logsList: FarmingLog[];
  currentUserId?: string;
  canReview: boolean;
  isLoading: boolean;
  logsError?: unknown;
  onRetry?: () => void;
  isSeasonReadOnly: boolean;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onApproveOptimistic: (log: FarmingLog, notes?: string, dismissedChecks?: string[]) => Promise<void>;
  onRejectOptimistic: (log: FarmingLog, reason: string) => Promise<void>;
  onSelectPhoto: (url: string) => void;
  onOpenDetailModal: (log: FarmingLog) => void;
  onOpenEditModal: (log: FarmingLog) => void;
  onOpenDeleteModal: (log: FarmingLog) => void;
  onUnverifyLog: (log: FarmingLog) => void;
  onCorrectOrVoidLog: (log: FarmingLog) => void;
  onOpenAmendmentModal: (log: FarmingLog) => void;
  onRefresh: () => void;
  expandedLogId: string | null;
  onChangeExpandedLogId: (id: string | null) => void;
}

const STATUS_PRIORITY: Record<string, number> = {
  SUBMITTED: 0,
  REJECTED: 1,
  VERIFIED: 2,
  VOIDED: 3,
};

const TIER_PRIORITY: Record<string, number> = {
  RED: 0,
  YELLOW: 1,
  GREEN: 2,
};

export const IcsUnifiedTriageTable: React.FC<IcsUnifiedTriageTableProps> = ({
  logsList,
  currentUserId,
  canReview,
  isLoading,
  logsError,
  onRetry,
  isSeasonReadOnly,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onApproveOptimistic,
  onRejectOptimistic,
  onSelectPhoto,
  onOpenDetailModal,
  onOpenEditModal,
  onOpenDeleteModal,
  onUnverifyLog,
  onCorrectOrVoidLog,
  onOpenAmendmentModal,
  onRefresh,
  expandedLogId,
  onChangeExpandedLogId,
}) => {
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const [focusRejectSignal, setFocusRejectSignal] = useState(0);
  const [zoomTriggerSignal, setZoomTriggerSignal] = useState(0);
  const [approveTriggerSignal, setApproveTriggerSignal] = useState(0);

  // Sắp xếp ưu tiên: SUBMITTED (Đỏ -> Vàng -> Xanh) -> REJECTED -> VERIFIED -> VOIDED
  const sortedLogs = useMemo(() => {
    return [...logsList].sort((a, b) => {
      const sa = STATUS_PRIORITY[(a.status || 'SUBMITTED').toUpperCase()] ?? 9;
      const sb = STATUS_PRIORITY[(b.status || 'SUBMITTED').toUpperCase()] ?? 9;
      if (sa !== sb) return sa - sb;

      if (sa === 0) {
        const ta = TIER_PRIORITY[(a.ics_risk_tier || 'YELLOW').toUpperCase()] ?? 1;
        const tb = TIER_PRIORITY[(b.ics_risk_tier || 'YELLOW').toUpperCase()] ?? 1;
        if (ta !== tb) return ta - tb;
      }

      return String(b.activity_date || '').localeCompare(String(a.activity_date || ''));
    });
  }, [logsList]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedLogs.slice(start, start + pageSize);
  }, [sortedLogs, currentPage, pageSize]);

  // Tự mở phiếu SUBMITTED đầu tiên trong trang nếu chưa có dòng nào đang mở
  useEffect(() => {
    if (isLoading || paginatedLogs.length === 0) return;
    if (expandedLogId && paginatedLogs.some((l) => l.id === expandedLogId)) return;
    const firstPending = paginatedLogs.find((l) => (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED');
    if (firstPending) {
      onChangeExpandedLogId(firstPending.id);
    }
  }, [isLoading, paginatedLogs, expandedLogId, onChangeExpandedLogId]);

  const advanceToNextPending = (actedId: string) => {
    const idx = sortedLogs.findIndex((l) => l.id === actedId);
    const afterCandidates = sortedLogs.slice(idx + 1).filter(
      (l) => l.id !== actedId && (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED'
    );
    const beforeCandidates = sortedLogs.slice(0, Math.max(0, idx)).filter(
      (l) => l.id !== actedId && (l.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED'
    );
    const nextLog = afterCandidates[0] || beforeCandidates[0] || null;

    if (nextLog) {
      const nextGlobalIdx = sortedLogs.findIndex((l) => l.id === nextLog.id);
      const nextPage = Math.floor(nextGlobalIdx / pageSize) + 1;
      if (nextPage !== currentPage) {
        onPageChange(nextPage);
      }
      onChangeExpandedLogId(nextLog.id);
      requestAnimationFrame(() => {
        rowRefs.current[nextLog.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } else {
      onChangeExpandedLogId(null);
    }
  };

  // Keyboard shortcuts: Up/Down/Enter/A/R/Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (paginatedLogs.length === 0) return;

      const curIdx = expandedLogId ? paginatedLogs.findIndex((l) => l.id === expandedLogId) : -1;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = paginatedLogs[Math.min(paginatedLogs.length - 1, curIdx + 1)];
        if (next) {
          onChangeExpandedLogId(next.id);
          rowRefs.current[next.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = paginatedLogs[Math.max(0, curIdx <= 0 ? 0 : curIdx - 1)];
        if (prev) {
          onChangeExpandedLogId(prev.id);
          rowRefs.current[prev.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } else if (e.key === 'Enter' && curIdx >= 0) {
        onChangeExpandedLogId(null);
      } else if ((e.key === 'a' || e.key === 'A') && curIdx >= 0 && canReview && !isSeasonReadOnly) {
        const active = paginatedLogs[curIdx];
        if ((active.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED') {
          e.preventDefault();
          setApproveTriggerSignal((n) => n + 1);
        }
      } else if ((e.key === 'r' || e.key === 'R') && curIdx >= 0 && canReview && !isSeasonReadOnly) {
        const active = paginatedLogs[curIdx];
        if ((active.status || 'SUBMITTED').toUpperCase() === 'SUBMITTED') {
          e.preventDefault();
          setFocusRejectSignal((n) => n + 1);
        }
      } else if ((e.key === 'z' || e.key === 'Z') && curIdx >= 0) {
        e.preventDefault();
        setZoomTriggerSignal((n) => n + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paginatedLogs, expandedLogId, canReview, isSeasonReadOnly, onChangeExpandedLogId]);

  const handleApproveWrapper = async (log: FarmingLog, notes?: string, dismissedChecks?: string[]) => {
    advanceToNextPending(log.id);
    await onApproveOptimistic(log, notes, dismissedChecks);
  };

  const handleRejectWrapper = async (log: FarmingLog, reason: string) => {
    advanceToNextPending(log.id);
    await onRejectOptimistic(log, reason);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col">
      {/* State 1: Loading */}
      {isLoading ? (
        <div className="p-4 space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 py-3 border-b border-slate-100 animate-pulse">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-6 w-28 rounded-lg" />
              <Skeleton className="h-8 w-8 rounded-lg ml-auto" />
            </div>
          ))}
        </div>
      ) : logsError ? (
        /* State 3: Error */
        <div role="alert" className="p-10 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <div className="text-sm font-black text-slate-900">Không thể tải dữ liệu nhật ký canh tác</div>
          <p className="text-xs text-slate-500">
            {(logsError as any)?.message || 'Vui lòng kiểm tra kết nối máy chủ và thử lại.'}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          )}
        </div>
      ) : sortedLogs.length === 0 ? (
        /* State 2: Empty */
        <div className="p-12 text-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
          <div className="text-sm font-black text-slate-900">Không có nhật ký phù hợp bộ lọc</div>
          <p className="text-xs text-slate-500">
            Nếu đang lọc phiếu chờ duyệt, mọi nhật ký trong mùa vụ này đã được hậu kiểm hoàn tất.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile View (<768px) */}
          <div className="block md:hidden divide-y divide-slate-200">
            {paginatedLogs.map((log) => {
              const isExpanded = expandedLogId === log.id;
              const tier = log.ics_risk_tier || 'YELLOW';
              const actMeta = ACTIVITY_TYPES_META[log.activity_type];
              const friendlyAct = getActivityFriendlyLabel(log.activity_type, actMeta?.label || log.activity_type);
              const flagged = (log.precheck_results?.checks || []).filter(
                (c) => c.status === 'FAIL' || c.status === 'WARN'
              );

              return (
                <div key={log.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => onChangeExpandedLogId(isExpanded ? null : log.id)}
                    className={`w-full p-3.5 text-left space-y-1.5 cursor-pointer ${
                      isExpanded ? 'bg-emerald-50/70' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-black text-xs text-slate-900">
                        {log.plot_code} • {formatVietnamDate(log.activity_date)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                          tier === 'RED'
                            ? 'bg-rose-100 text-rose-900 border-rose-300'
                            : tier === 'GREEN'
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : 'bg-amber-100 text-amber-950 border-amber-300'
                        }`}
                      >
                        {tier}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-800">
                      {getActivityIcon(log.activity_type)} {friendlyAct} • {log.performer_name}
                    </div>
                    {flagged.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {flagged.map((c) => (
                          <span
                            key={c.code}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              c.status === 'FAIL' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {c.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                  {isExpanded && (
                    <IcsInlineInspectionPanel
                      log={log}
                      currentUserId={currentUserId}
                      isSeasonReadOnly={isSeasonReadOnly}
                      canReview={canReview}
                      onApprove={handleApproveWrapper}
                      onReject={handleRejectWrapper}
                      onSelectPhoto={onSelectPhoto}
                      onOpenDetailModal={onOpenDetailModal}
                      onOpenEditModal={onOpenEditModal}
                      onOpenDeleteModal={onOpenDeleteModal}
                      onUnverifyLog={onUnverifyLog}
                      onCorrectOrVoidLog={onCorrectOrVoidLog}
                      onOpenAmendmentModal={onOpenAmendmentModal}
                      onRefresh={onRefresh}
                      focusRejectSignal={focusRejectSignal}
                      zoomTriggerSignal={zoomTriggerSignal}
                      approveTriggerSignal={approveTriggerSignal}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Unified Diagnostic Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-black text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-3.5">Luồng gợi ý</th>
                  <th className="py-3 px-3.5">Ngày &amp; Thửa</th>
                  <th className="py-3 px-3.5">Công việc &amp; Vật tư</th>
                  <th className="py-3 px-3.5">Điểm chưa Pass (Chẩn đoán)</th>
                  <th className="py-3 px-3.5">Ảnh / GPS / PHI</th>
                  <th className="py-3 px-3.5">Xã viên &amp; Trạng thái</th>
                  <th className="py-3 px-3.5 text-right">Kiểm duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedLogs.map((log) => {
                  const isExpanded = expandedLogId === log.id;
                  const statusUpper = (log.status || 'SUBMITTED').toUpperCase();
                  const riskTier = (log.ics_risk_tier || 'YELLOW').toUpperCase();
                  const actMeta = ACTIVITY_TYPES_META[log.activity_type] || {
                    label: log.activity_type,
                    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  const friendlyAct = getActivityFriendlyLabel(log.activity_type, actMeta.label);
                  const checks = log.precheck_results?.checks || [];
                  const failedChecks = checks.filter((c) => c.status === 'FAIL' || c.status === 'WARN');
                  const unverifiableCount = log.precheck_results?.unverifiable_count ?? 0;
                  const photoUrl =
                    log.attachments?.find((a) => a.url)?.url ||
                    (Array.isArray(log.attachment_reference) ? log.attachment_reference.find(Boolean) : undefined);

                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        ref={(el) => {
                          rowRefs.current[log.id] = el;
                        }}
                        onClick={() => onChangeExpandedLogId(isExpanded ? null : log.id)}
                        className={`cursor-pointer transition-colors ${
                          isExpanded
                            ? 'bg-emerald-50/90 border-l-4 border-l-emerald-700'
                            : statusUpper === 'VERIFIED'
                            ? 'bg-white hover:bg-emerald-50/30'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        {/* 1. Luồng gợi ý */}
                        <td className="py-3 px-3.5 align-top whitespace-nowrap">
                          {statusUpper === 'VOIDED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700">
                              <Ban className="w-3 h-3" /> VOIDED
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                                  riskTier === 'RED'
                                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                                    : riskTier === 'GREEN'
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : 'bg-amber-100 text-amber-950 border-amber-300'
                                }`}
                              >
                                {riskTier === 'RED' ? '🔴 Đỏ' : riskTier === 'GREEN' ? '🟢 Xanh' : '🟡 Vàng'}
                              </span>
                              {unverifiableCount > 0 && (
                                <span className="block text-[9.5px] font-bold text-slate-500">
                                  {unverifiableCount} mục thiếu data
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* 2. Ngày & Thửa */}
                        <td className="py-3 px-3.5 align-top whitespace-nowrap">
                          <div className="font-mono font-black text-slate-900 inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>{formatVietnamDate(log.activity_date)}</span>
                          </div>
                          <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                            {log.plot_code || log.plot_name || 'Thửa đất'}
                          </div>
                        </td>

                        {/* 3. Công việc & Vật tư */}
                        <td className="py-3 px-3.5 align-top max-w-[240px]">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${actMeta.badgeClass}`}
                          >
                            <span>{getActivityIcon(log.activity_type)}</span>
                            <span>{friendlyAct}</span>
                          </span>
                          <div className="mt-1 text-[11px] text-slate-800 break-words whitespace-normal">
                            {log.items && log.items.length > 0 ? (
                              log.items.map((it, idx) => (
                                <div key={idx}>
                                  • <strong>{it.material_name}</strong> ({it.quantity_applied}{' '}
                                  {formatFarmerUnitLabel(it.unit)})
                                </div>
                              ))
                            ) : log.material_name ? (
                              <span>
                                <strong>{log.material_name}</strong> ({log.quantity_applied || ''}{' '}
                                {formatFarmerUnitLabel(log.unit)})
                              </span>
                            ) : (
                              <span className="text-slate-500 line-clamp-2">{log.description || '—'}</span>
                            )}
                          </div>
                        </td>

                        {/* 4. Điểm chưa Pass (Chẩn đoán trực tiếp) */}
                        <td className="py-3 px-3.5 align-top max-w-[260px]">
                          {failedChecks.length === 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                              Đạt tiêu chí máy kiểm
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {failedChecks.map((c) => (
                                <span
                                  key={c.code}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border whitespace-normal break-words ${
                                    c.status === 'FAIL'
                                      ? 'bg-rose-600 text-white border-rose-700'
                                      : 'bg-amber-100 text-amber-950 border-amber-300'
                                  }`}
                                  title={c.detail}
                                >
                                  {c.status === 'FAIL' ? '⛔' : '⚠'} {c.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* 5. Ảnh / GPS / PHI */}
                        <td className="py-3 px-3.5 align-top whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            {photoUrl ? (
                              <button
                                type="button"
                                onClick={() => onSelectPhoto(photoUrl)}
                                className="w-8 h-8 rounded-lg overflow-hidden border border-slate-300 hover:scale-110 transition cursor-zoom-in shrink-0"
                                title="Phóng to ảnh hiện trường"
                              >
                                <img src={photoUrl} alt="Ảnh" className="w-full h-full object-cover" />
                              </button>
                            ) : (
                              <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-300">
                                <Camera className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {log.gps_latitude && (
                              <span
                                className={`px-1.5 py-1 rounded-md text-[10px] font-mono font-bold border inline-flex items-center gap-0.5 ${
                                  log.is_gps_verified === false
                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                <MapPin className="w-3 h-3" />
                                {log.gps_distance_to_edge_meters ?? 0}m
                              </span>
                            )}
                            {log.phi_days && log.phi_days > 0 ? (
                              <span className="px-1.5 py-1 rounded-md text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200 inline-flex items-center gap-0.5">
                                <ShieldAlert className="w-3 h-3" /> {log.phi_days}n
                              </span>
                            ) : null}
                          </div>
                        </td>

                        {/* 6. Xã viên & Trạng thái */}
                        <td className="py-3 px-3.5 align-top">
                          <div className="font-bold text-slate-800">{log.performer_name || 'Xã viên'}</div>
                          <div className="mt-1">
                            {statusUpper === 'VERIFIED' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" /> Đã thẩm định
                              </span>
                            ) : statusUpper === 'REJECTED' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-700">
                                <AlertTriangle className="w-3 h-3" /> Đã từ chối
                              </span>
                            ) : statusUpper === 'VOIDED' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                                <Lock className="w-3 h-3" /> Đã hủy
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-700">
                                <Clock className="w-3 h-3" /> Chờ kiểm duyệt
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 7. Toggle mở dòng */}
                        <td className="py-3 px-3.5 align-top text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeExpandedLogId(isExpanded ? null : log.id);
                            }}
                            className={`px-3 py-1.5 rounded-xl font-black text-[11px] inline-flex items-center gap-1 transition cursor-pointer ${
                              isExpanded
                                ? 'bg-slate-900 text-white'
                                : statusUpper === 'SUBMITTED'
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-2xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            <span>{isExpanded ? 'Đang mở' : statusUpper === 'SUBMITTED' ? 'Soát phiếu' : 'Xem'}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>

                      {/* INLINE FULL-WIDTH 3-ZONE EXPANDED PANEL */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={7} className="p-0">
                            <IcsInlineInspectionPanel
                              log={log}
                              currentUserId={currentUserId}
                              isSeasonReadOnly={isSeasonReadOnly}
                              canReview={canReview}
                              onApprove={handleApproveWrapper}
                              onReject={handleRejectWrapper}
                              onSelectPhoto={onSelectPhoto}
                              onOpenDetailModal={onOpenDetailModal}
                              onOpenEditModal={onOpenEditModal}
                              onOpenDeleteModal={onOpenDeleteModal}
                              onUnverifyLog={onUnverifyLog}
                              onCorrectOrVoidLog={onCorrectOrVoidLog}
                              onOpenAmendmentModal={onOpenAmendmentModal}
                              onRefresh={onRefresh}
                              focusRejectSignal={focusRejectSignal}
                              zoomTriggerSignal={zoomTriggerSignal}
                              approveTriggerSignal={approveTriggerSignal}
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="border-t border-slate-100 p-3">
            <Pagination
              currentPage={currentPage}
              totalItems={sortedLogs.length}
              pageSize={pageSize}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
              pageSizeOptions={[10, 20, 50]}
            />
          </div>
        </>
      )}
    </section>
  );
};
