import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  History,
  ShieldCheck,
  User,
} from 'lucide-react';
import { fetchIcsPolicyHistory, type IcsPolicyHistoryItem } from '@/services/agrochemicalApi';

interface IcsPolicyAuditHistoryPanelProps {
  defaultExpanded?: boolean;
}

function formatAuditValue(val: any, unit: string): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'Bật' : 'Tắt';
  return unit ? `${val} ${unit}` : String(val);
}

function formatAuditTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const IcsPolicyAuditHistoryPanel: React.FC<IcsPolicyAuditHistoryPanelProps> = ({
  defaultExpanded = true,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const {
    data: history = [],
    isLoading,
    error,
  } = useQuery<IcsPolicyHistoryItem[]>({
    queryKey: ['ics-policy-history'],
    queryFn: () => fetchIcsPolicyHistory(20),
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden text-xs print:break-inside-avoid">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 font-black text-slate-900">
          <History className="w-4 h-4 text-indigo-700" />
          <span>Lịch Sử Điều Chỉnh Quy Chế Ngưỡng ICS (Audit Trail SHA-256)</span>
          <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10.5px] font-bold text-slate-600">
            {history.length} lần
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-500 print:hidden" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500 print:hidden" />
        )}
      </button>

      {expanded && (
        <div className="p-4 border-t border-slate-200 space-y-2.5">
          {isLoading ? (
            <div className="space-y-2">
              <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            </div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Không thể tải lịch sử điều chỉnh Quy chế ICS.</span>
            </div>
          ) : history.length === 0 ? (
            <div className="p-4 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Chưa có lịch sử điều chỉnh ngưỡng ICS nào (HTX đang sử dụng cấu hình mặc định).
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50/70 border border-slate-200 space-y-2 print:break-inside-avoid"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                        <User className="w-3.5 h-3.5 text-emerald-700" />
                        {item.actor_name}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {formatAuditTime(item.created_at)}
                      </span>
                    </div>
                    {item.current_hash && (
                      <span
                        title={`Audit SHA-256: ${item.current_hash}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        SHA-256: {item.current_hash.slice(0, 12)}…
                      </span>
                    )}
                  </div>

                  {item.changes.length === 0 ? (
                    <p className="text-[11px] text-slate-500 italic">
                      Lưu xác nhận lại cấu hình ngưỡng (không có tham số thay đổi giá trị).
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {item.changes.map((ch) => (
                        <div
                          key={ch.field}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-1.5 text-[11px]"
                        >
                          <span className="font-semibold text-slate-700 break-words whitespace-normal">
                            {ch.label}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono font-bold shrink-0">
                            <span className="text-slate-500 line-through">
                              {formatAuditValue(ch.before, ch.unit)}
                            </span>
                            <ArrowRight className="w-3 h-3 text-emerald-700" />
                            <span className="text-emerald-800">
                              {formatAuditValue(ch.after, ch.unit)}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
