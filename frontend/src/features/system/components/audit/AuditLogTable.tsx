import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Eye,
  GitBranch,
  History,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
} from 'lucide-react';
import { AuditLogItem, AuditPaginationMeta } from '@/services/auditApi';
import { Pagination } from '@/components/ui/Pagination';
import { formatDateTime } from '@/utils/formatters';
import {
  extractStateTransitionSummary,
  formatShortHash,
  getActionLabel,
  getEntityTypeLabel,
  getModuleMeta,
  SEVERITY_META,
} from '../../utils/auditDictionaries';

interface AuditLogTableProps {
  logs: AuditLogItem[];
  pagination: AuditPaginationMeta;
  isLoading: boolean;
  isFetching: boolean;
  error: any;
  hasActiveFilters: boolean;
  selectedLogId?: string | null;
  onSelectLog: (log: AuditLogItem) => void;
  onTraceEntity: (log: AuditLogItem) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onRetry: () => void;
  onResetFilters: () => void;
}

export const AuditLogTable: React.FC<AuditLogTableProps> = ({
  logs,
  pagination,
  isLoading,
  isFetching,
  error,
  hasActiveFilters,
  selectedLogId,
  onSelectLog,
  onTraceEntity,
  onPageChange,
  onPageSizeChange,
  onRetry,
  onResetFilters,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyHash = (e: React.MouseEvent, log: AuditLogItem) => {
    e.stopPropagation();
    if (!log.hashSha256) return;
    navigator.clipboard.writeText(log.hashSha256);
    setCopiedId(log.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // State 4: Forbidden (403)
  if (error?.response?.status === 403) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldOff className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-bold text-slate-900">Không có quyền truy cập Nhật ký Kiểm toán (403)</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          {error?.response?.data?.message ||
            'Tài khoản của bạn chưa được cấp quyền AUDIT.READ hoặc đang truy cập ngoài phạm vi Hợp tác xã.'}
        </p>
      </div>
    );
  }

  // State 3: Error
  if (error) {
    const errCode = error?.response?.data?.error?.code || error?.response?.status || 'NETWORK_ERROR';
    return (
      <div className="p-10 text-center space-y-3 bg-rose-50/40">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-rose-900">
            Không thể tải dữ liệu Nhật ký Kiểm toán ({errCode})
          </h3>
          <p className="text-xs text-rose-700 max-w-md mx-auto">
            {error?.response?.data?.message ||
              error?.message ||
              'Kết nối máy chủ bị gián đoạn. Vui lòng thử lại.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Thử tải lại
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      {isFetching && !isLoading && (
        <div className="absolute top-0 inset-x-0 h-0.5 bg-emerald-100 overflow-hidden z-10">
          <div className="h-full w-1/3 bg-emerald-600 animate-pulse" />
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-bold bg-slate-100/80">
              <th className="py-3 px-4 w-36">Thời gian</th>
              <th className="py-3 px-4 w-40">Mức độ & Phân hệ</th>
              <th className="py-3 px-4 w-48">Người thực hiện</th>
              <th className="py-3 px-4">Hành động & Biến động</th>
              <th className="py-3 px-4 w-48">Đối tượng tác động</th>
              <th className="py-3 px-4 w-44">Dấu vết SHA-256</th>
              <th className="py-3 px-4 w-28 text-right">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {/* State 1: Loading Skeleton */}
            {isLoading ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 w-28 bg-slate-200 rounded" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-5 w-24 bg-slate-200 rounded-full" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 w-32 bg-slate-200 rounded mb-1" />
                    <div className="h-3 w-20 bg-slate-100 rounded" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 w-48 bg-slate-200 rounded mb-1" />
                    <div className="h-3 w-32 bg-slate-100 rounded" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 w-32 bg-slate-200 rounded" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-3.5 w-28 bg-slate-200 rounded" />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="h-7 w-16 bg-slate-100 rounded ml-auto" />
                  </td>
                </tr>
              ))
            ) : logs.length === 0 ? (
              /* State 2: Empty */
              <tr>
                <td colSpan={7} className="py-14 px-6 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <History className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">
                    {hasActiveFilters
                      ? 'Không có sự kiện kiểm toán nào khớp với bộ lọc hiện tại'
                      : 'Chưa ghi nhận sự kiện kiểm toán nào cho Hợp tác xã này'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {hasActiveFilters
                      ? 'Hãy thử mở rộng khoảng thời gian hoặc đặt lại các tiêu chí lọc.'
                      : 'Mọi thao tác nghiệp vụ, phê duyệt và biến động dữ liệu sẽ tự động lưu vết tại đây.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="mt-3 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              /* State 5: Normal Rows */
              logs.map((log) => {
                const isSelected = selectedLogId === log.id;
                const sevMeta = SEVERITY_META[log.severity] || SEVERITY_META.INFO;
                const modMeta = getModuleMeta(log.module);
                const transition = extractStateTransitionSummary(log.beforePayload, log.afterPayload);
                const primaryRole = log.actorRoles?.[0];

                return (
                  <tr
                    key={log.id}
                    onClick={() => onSelectLog(log)}
                    className={`transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/75'
                        : log.severity === 'SECURITY'
                          ? 'bg-rose-50/25 hover:bg-rose-50/50'
                          : 'hover:bg-slate-50/90'
                    }`}
                  >
                    {/* Timestamp */}
                    <td className="py-3.5 px-4 align-top font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">
                        {formatDateTime(log.rawCreatedAt || log.createdAt)}
                      </div>
                      {log.ipAddress && (
                        <div className="text-[10px] text-slate-400 mt-0.5">IP: {log.ipAddress}</div>
                      )}
                    </td>

                    {/* Severity & Module */}
                    <td className="py-3.5 px-4 align-top space-y-1.5">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${sevMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${sevMeta.dotClass}`} />
                          {sevMeta.shortLabel}
                        </span>
                      </div>
                      <div>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${modMeta.badgeClass}`}
                        >
                          {modMeta.label}
                        </span>
                      </div>
                    </td>

                    {/* Actor */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-bold text-slate-900 break-words">{log.userName}</div>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5">
                        {log.actorUsername && (
                          <span className="font-mono text-[10.5px] text-slate-500">
                            @{log.actorUsername}
                          </span>
                        )}
                        {primaryRole && (
                          <span className="px-1.5 py-0.25 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
                            {primaryRole.name}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Action & State Delta */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-bold text-slate-800 break-words">
                        {getActionLabel(log.action, log.entityType)}
                      </div>
                      <div className="font-mono text-[10.5px] text-slate-500 mt-0.5 break-all">
                        {log.action}
                      </div>
                      {transition && (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10.5px] font-mono text-slate-700">
                          {transition.from && (
                            <>
                              <span className="text-rose-700 line-through">{transition.from}</span>
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                            </>
                          )}
                          {transition.to && (
                            <span className="text-emerald-700 font-bold">{transition.to}</span>
                          )}
                          {transition.detail && (
                            <span className="text-slate-700 font-semibold">{transition.detail}</span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Entity */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-semibold text-slate-800 break-words">
                        {getEntityTypeLabel(log.entityType)}
                      </div>
                      {log.entityId ? (
                        <div className="font-mono text-[10.5px] text-slate-500 mt-0.5" title={log.entityId}>
                          #{log.entityId.slice(0, 12)}
                          {log.entityId.length > 12 ? '…' : ''}
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-slate-400 italic mt-0.5">Toàn hệ thống</div>
                      )}
                    </td>

                    {/* SHA-256 Hash */}
                    <td className="py-3.5 px-4 align-top">
                      {log.hashSha256 ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className="font-mono text-[10.5px] text-slate-600 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200"
                            title={log.hashSha256}
                          >
                            {formatShortHash(log.hashSha256)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyHash(e, log)}
                            aria-label="Sao chép mã băm SHA-256"
                            title="Sao chép mã băm SHA-256 đầy đủ"
                            className="p-1 rounded-md hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {copiedId === log.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold">
                          <ShieldAlert className="w-3 h-3" />
                          Thiếu mã băm
                        </span>
                      )}
                    </td>

                    {/* Row Actions */}
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectLog(log);
                          }}
                          aria-label="Xem chi tiết bản ghi kiểm toán"
                          title="Xem đối chiếu Before/After & SHA-256"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {log.entityId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onTraceEntity(log);
                            }}
                            aria-label="Truy vết vòng đời đối tượng"
                            title="Truy vết toàn bộ lịch sử đối tượng này"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-300 text-slate-600 hover:text-indigo-700 transition cursor-pointer"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Server-side Pagination */}
      {pagination.total > 0 && (
        <div className="p-4 border-t border-slate-200 bg-white">
          <Pagination
            currentPage={pagination.current_page}
            totalItems={pagination.total}
            pageSize={pagination.per_page}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            pageSizeOptions={[10, 20, 50, 100]}
          />
        </div>
      )}
    </div>
  );
};
