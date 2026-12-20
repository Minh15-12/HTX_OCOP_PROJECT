import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Globe,
  FileLock,
  Link2,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Filter,
} from 'lucide-react';
import { AuditLogItem } from '@/services/auditApi';
import { DataFieldRow } from '@/components/common/DataFieldRow';

interface AuditLogTabSecurityProps {
  log: AuditLogItem;
  onNavigateEventId?: (eventId: string) => void;
  onFilterByRequestId?: (requestId: string) => void;
}

export const AuditLogTabSecurity: React.FC<AuditLogTabSecurityProps> = ({
  log,
  onNavigateEventId,
  onFilterByRequestId,
}) => {
  const neighbors = log.chainNeighbors;
  const prevHashMatches = neighbors?.prev_hash_matches;

  return (
    <div className="space-y-4">
      {/* Truthful Hash Chain Linkage Card */}
      <div className="rounded-2xl border border-slate-200 bg-slate-900 text-slate-100 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-white">
            <FileLock className="w-4 h-4 text-emerald-400" />
            Liên kết Chuỗi Mật mã SHA-256 (Tamper-Evident)
          </div>
          {prevHashMatches === true ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10.5px] font-bold">
              <CheckCircle2 className="w-3 h-3" /> Khớp khối liền trước
            </span>
          ) : prevHashMatches === false ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30 text-[10.5px] font-bold">
              <AlertTriangle className="w-3 h-3" /> Lệch con trỏ prev_hash
            </span>
          ) : null}
        </div>

        <div className="space-y-2 text-[11px] font-mono">
          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-0.5">
            <div className="text-[10px] text-slate-400 uppercase font-sans font-bold">
              prev_hash (Con trỏ khối liền trước)
            </div>
            <div className="text-slate-300 break-all select-all">
              {log.prevHash || 'Không có dữ liệu prev_hash'}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-emerald-900/60 space-y-0.5">
            <div className="text-[10px] text-emerald-400 uppercase font-sans font-bold">
              current_hash (SHA-256 của khối hiện tại)
            </div>
            <div className="text-emerald-300 break-all select-all font-semibold">
              {log.hashSha256 || 'Thiếu mã băm SHA-256'}
            </div>
          </div>
        </div>

        {/* Chain Block Navigation */}
        {neighbors && (neighbors.prev_event_id || neighbors.next_event_id) && onNavigateEventId && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
            <button
              type="button"
              disabled={!neighbors.prev_event_id}
              onClick={() => neighbors.prev_event_id && onNavigateEventId(neighbors.prev_event_id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Khối trước{neighbors.prev_event_action ? ` (${neighbors.prev_event_action.slice(0, 18)})` : ''}
            </button>
            <button
              type="button"
              disabled={!neighbors.next_event_id}
              onClick={() => neighbors.next_event_id && onNavigateEventId(neighbors.next_event_id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              Khối sau{neighbors.next_event_action ? ` (${neighbors.next_event_action.slice(0, 18)})` : ''}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Request Correlation & Network Context */}
      <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-emerald-600" />
          Ngữ cảnh Phiên & Truy vết Giao dịch
        </h4>
        <div className="divide-y divide-slate-200/60 text-xs">
          <DataFieldRow label="Mã bản ghi (Event UUID)" value={log.id} isMono />
          <DataFieldRow
            label="Correlation Request ID"
            value={
              log.requestId ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-800 break-all">
                    {log.requestId}
                  </span>
                  {onFilterByRequestId && (
                    <button
                      type="button"
                      onClick={() => onFilterByRequestId(log.requestId!)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10.5px] font-bold cursor-pointer"
                    >
                      <Filter className="w-3 h-3" />
                      Lọc các sự kiện cùng giao dịch
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-slate-400 italic">Không có X-Request-ID</span>
              )
            }
          />
          <DataFieldRow
            label="Địa chỉ IP nguồn"
            value={log.ipAddress || 'Không ghi nhận'}
            isMono
          />
          <DataFieldRow
            label="Người thực hiện"
            value={
              <span>
                <strong>{log.userName}</strong>
                {log.actorUsername ? ` (@${log.actorUsername})` : ''}
              </span>
            }
          />
          <DataFieldRow
            label="Mã tài khoản (Actor ID)"
            value={log.userId || 'Hệ thống tự động (NULL)'}
            isMono
          />
          <DataFieldRow
            label="Mã HTX (Tenant Scope)"
            value={log.cooperativeId || 'Phạm vi toàn hệ thống (__GLOBAL__)'}
            isMono
          />
        </div>
      </div>

      {/* Compliance & Tamper-Evident Notice */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950 flex items-start gap-3">
        <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800 shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-xs space-y-1.5">
          <h4 className="font-extrabold text-sm">
            Chuẩn mực Kiểm toán & Toàn vẹn Dữ liệu HTX-OCOP
          </h4>
          <p className="text-emerald-900 leading-relaxed">
            Bản ghi được tạo trong cùng Database Transaction với nghiệp vụ gốc, nối chuỗi SHA-256 (NIST FIPS 180-4) theo phân vùng HTX và bảo vệ chống sửa/xóa trực tiếp bằng trigger PostgreSQL <code className="font-mono text-[11px]">trg_audit_events_immutable</code>.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 border border-emerald-200 text-[10.5px] font-bold text-emerald-900">
              <Link2 className="w-3 h-3" /> Luật HTX 17/2023/QH15
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 border border-emerald-200 text-[10.5px] font-bold text-emerald-900">
              TT 71/2024/TT-BTC
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 border border-emerald-200 text-[10.5px] font-bold text-emerald-900">
              TCVN 12850:2019
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 border border-emerald-200 text-[10.5px] font-bold text-emerald-900">
              QĐ 148 & 1489/QĐ-TTg
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
