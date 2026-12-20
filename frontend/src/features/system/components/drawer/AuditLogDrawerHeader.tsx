import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  X,
  History,
  Globe,
  User,
  GitBranch,
  ExternalLink,
} from 'lucide-react';
import { AuditLogItem } from '@/services/auditApi';
import { formatDateTime } from '@/utils/formatters';
import {
  getActionLabel,
  getEntityDeepLink,
  getEntityTypeLabel,
  getModuleMeta,
  SEVERITY_META,
} from '../../utils/auditDictionaries';

interface AuditLogDrawerHeaderProps {
  log: AuditLogItem;
  onClose: () => void;
  onTraceEntity?: (log: AuditLogItem) => void;
  onNavigateDeepLink?: (path: string) => void;
}

export const AuditLogDrawerHeader: React.FC<AuditLogDrawerHeaderProps> = ({
  log,
  onClose,
  onTraceEntity,
  onNavigateDeepLink,
}) => {
  const [copied, setCopied] = useState(false);
  const sevMeta = SEVERITY_META[log.severity] || SEVERITY_META.INFO;
  const modMeta = getModuleMeta(log.module);
  const deepLink = getEntityDeepLink(log.entityType, log.entityId);

  const handleCopyHash = () => {
    if (!log.hashSha256) return;
    navigator.clipboard.writeText(log.hashSha256);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 border-b border-slate-700/60">
      {/* Top action row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-inner ${
              log.severity === 'SECURITY'
                ? 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                : 'bg-white/10 text-emerald-400 border-white/15'
            }`}
          >
            {log.severity === 'SECURITY' ? (
              <ShieldAlert className="h-6 w-6" strokeWidth={2.2} />
            ) : (
              <ShieldCheck className="h-6 w-6" strokeWidth={2.2} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${sevMeta.badgeClass}`}
              >
                {sevMeta.shortLabel}
              </span>
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/15">
                {modMeta.label}
              </span>
              <span className="font-mono text-[10.5px] text-slate-400">
                #{log.id.slice(0, 8)}
              </span>
            </div>
            <h2 className="text-base font-black tracking-tight text-white mt-1.5 break-words">
              {getActionLabel(log.action, log.entityType)}
            </h2>
            <p className="text-[11px] font-mono text-slate-300 mt-0.5 break-all">
              {log.action} • {getEntityTypeLabel(log.entityType)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng ngăn chi tiết nhật ký audit"
          className="p-1.5 rounded-xl hover:bg-white/15 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Action Shortcuts */}
      {(log.entityId || deepLink) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {log.entityId && onTraceEntity && (
            <button
              type="button"
              onClick={() => onTraceEntity(log)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-400" />
              Truy vết vòng đời đối tượng
            </button>
          )}
          {deepLink && onNavigateDeepLink && (
            <button
              type="button"
              onClick={() => onNavigateDeepLink(deepLink)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              Mở màn hình nghiệp vụ
            </button>
          )}
        </div>
      )}

      {/* SHA-256 Hash Badge Row */}
      <div className="mt-3 bg-black/30 rounded-xl p-2.5 border border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-hidden text-xs min-w-0">
          <span className="text-[10px] font-mono font-bold uppercase text-emerald-400 bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-800 shrink-0">
            SHA-256
          </span>
          {log.hashSha256 ? (
            <span
              className="font-mono text-[11px] text-slate-200 break-all"
              title={log.hashSha256}
            >
              {log.hashSha256}
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-rose-300">
              Bản ghi chưa có mã băm SHA-256
            </span>
          )}
        </div>

        {log.hashSha256 && (
          <button
            type="button"
            onClick={handleCopyHash}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] transition shrink-0 cursor-pointer"
            title="Sao chép mã băm SHA-256"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Chép</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* 3 Truthful Context Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3 pt-3 border-t border-white/10">
        <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
            <User className="w-3.5 h-3.5 text-sky-400" />
            Người thao tác
          </div>
          <div className="text-xs font-extrabold text-white mt-0.5 break-words">
            {log.userName}
          </div>
          {log.actorRoles?.[0] && (
            <div className="text-[10.5px] text-slate-300 mt-0.5">{log.actorRoles[0].name}</div>
          )}
        </div>

        <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
            <Globe className="w-3.5 h-3.5 text-teal-400" />
            Địa chỉ IP nguồn
          </div>
          <div className="text-xs font-extrabold text-white mt-0.5 font-mono break-all">
            {log.ipAddress || 'Không ghi nhận'}
          </div>
        </div>

        <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
            <History className="w-3.5 h-3.5 text-amber-400" />
            Thời điểm (GMT+7)
          </div>
          <div className="text-xs font-extrabold text-white mt-0.5 font-mono">
            {formatDateTime(log.rawCreatedAt || log.createdAt)}
          </div>
        </div>
      </div>
    </div>
  );
};
