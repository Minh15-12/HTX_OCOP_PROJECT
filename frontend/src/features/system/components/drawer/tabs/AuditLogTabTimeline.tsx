import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, GitBranch, Loader2, AlertTriangle } from 'lucide-react';
import { auditApi, AuditLogItem } from '@/services/auditApi';
import { formatDateTime } from '@/utils/formatters';
import { getActionLabel, getEntityTypeLabel, SEVERITY_META } from '../../../utils/auditDictionaries';

interface AuditLogTabTimelineProps {
  log: AuditLogItem;
  onSelectLog: (item: AuditLogItem) => void;
}

export const AuditLogTabTimeline: React.FC<AuditLogTabTimelineProps> = ({ log, onSelectLog }) => {
  const timelineQuery = useQuery({
    queryKey: ['auditDrawerEntityTimeline', log.entityType, log.entityId],
    queryFn: () => auditApi.traceEntity(log.entityType, log.entityId),
    enabled: Boolean(log.entityType && log.entityId),
  });

  if (!log.entityId) {
    return (
      <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
        Sự kiện này không gắn với một mã đối tượng cụ thể (entity_id rỗng).
      </div>
    );
  }

  if (timelineQuery.isLoading) {
    return (
      <div className="py-10 text-center text-xs text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600 mx-auto mb-2" />
        Đang tải lịch sử biến động của {getEntityTypeLabel(log.entityType)}...
      </div>
    );
  }

  if (timelineQuery.error) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        Không thể tải dòng thời gian cho đối tượng này.
      </div>
    );
  }

  const events = timelineQuery.data?.audit_timeline || [];

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="w-4 h-4 text-emerald-600 shrink-0" />
          <div className="min-w-0">
            <div className="font-bold text-slate-800 break-words">
              {getEntityTypeLabel(log.entityType)}
            </div>
            <div className="font-mono text-[10.5px] text-slate-500 break-all">{log.entityId}</div>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-mono text-[11px] font-bold text-slate-700 shrink-0">
          {events.length} sự kiện
        </span>
      </div>

      <div className="relative pl-5 space-y-2.5 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
        {events.map((item) => {
          const isCurrent = item.id === log.id;
          const sevMeta = SEVERITY_META[item.severity] || SEVERITY_META.INFO;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectLog(item)}
              className={`relative w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                isCurrent
                  ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/15'
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`absolute -left-[18px] top-4 w-3 h-3 rounded-full border-2 border-white ${sevMeta.dotClass}`}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 break-words">
                  {getActionLabel(item.action, item.entityType)}
                </span>
                {isCurrent && (
                  <span className="px-1.5 py-0.25 rounded bg-emerald-700 text-white text-[9.5px] font-bold shrink-0">
                    Đang xem
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="w-3 h-3" />
                  {formatDateTime(item.rawCreatedAt || item.createdAt)}
                </span>
                <span>•</span>
                <span className="font-semibold text-slate-700">{item.userName}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
