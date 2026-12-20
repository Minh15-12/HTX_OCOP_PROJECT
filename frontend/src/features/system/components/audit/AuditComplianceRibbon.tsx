import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Activity,
  Lock,
  RefreshCw,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { AuditSummaryData, HashChainVerificationResult } from '@/services/auditApi';
import { formatShortHash } from '../../utils/auditDictionaries';

interface AuditComplianceRibbonProps {
  summary: AuditSummaryData | null;
  isLoading: boolean;
  verifyResult: HashChainVerificationResult | null;
  isVerifying: boolean;
  onRunVerify: () => void;
  onSelectSeverity: (severity: 'ALL' | 'SECURITY' | 'CRITICAL' | 'WARNING') => void;
  activeSeverity: string;
}

export const AuditComplianceRibbon: React.FC<AuditComplianceRibbonProps> = ({
  summary,
  isLoading,
  verifyResult,
  isVerifying,
  onRunVerify,
  onSelectSeverity,
  activeSeverity,
}) => {
  if (isLoading && !summary) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-32 rounded-2xl border border-slate-200 bg-white p-5 animate-pulse space-y-3"
          >
            <div className="h-3.5 w-28 bg-slate-200 rounded" />
            <div className="h-7 w-20 bg-slate-200 rounded" />
            <div className="h-3 w-40 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  const securityCount = summary?.security_events ?? 0;
  const warningCount = summary?.warning_events ?? 0;
  const criticalCount = summary?.critical_events ?? 0;
  const totalEvents = summary?.total_events ?? 0;
  const uniqueActors = summary?.unique_actors ?? 0;
  const missingHashes = summary?.missing_hash_count ?? 0;

  const isChainVerifiedValid = verifyResult ? verifyResult.is_valid : null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* 1. Cryptographic Integrity Status */}
      <div
        className={`rounded-2xl border p-4.5 flex flex-col justify-between transition-all ${
          isChainVerifiedValid === false || missingHashes > 0
            ? 'bg-rose-50/70 border-rose-200'
            : isChainVerifiedValid === true
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Toàn vẹn chuỗi SHA-256
            </div>
            <div className="text-lg font-extrabold text-slate-900 flex items-center gap-1.5">
              {isChainVerifiedValid === true ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span className="text-emerald-800">Hợp lệ {verifyResult?.integrity_score}%</span>
                </>
              ) : isChainVerifiedValid === false ? (
                <>
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                  <span className="text-rose-800">{verifyResult?.anomaly_count} điểm bất thường</span>
                </>
              ) : missingHashes > 0 ? (
                <span className="text-amber-800">{missingHashes} khối thiếu mã băm</span>
              ) : (
                <span className="text-slate-800">Sẵn sàng đối soát</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onRunVerify}
            disabled={isVerifying}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
            title="Quét đối soát mật mã SHA-256 toàn bộ chuỗi kiểm toán"
          >
            <RefreshCw className={`w-3 h-3 ${isVerifying ? 'animate-spin' : ''}`} />
            {isVerifying ? 'Đang quét...' : 'Quét ngay'}
          </button>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
          <span
            className="inline-flex items-center gap-1 font-medium text-slate-600"
            title={
              summary?.db_immutability_protected
                ? 'PostgreSQL Trigger trg_audit_events_immutable đang chặn UPDATE/DELETE trực tiếp'
                : 'Cơ chế append-only tầng ứng dụng + nối chuỗi SHA-256'
            }
          >
            <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
            {summary?.db_immutability_protected ? 'DB Trigger Bất biến: BẬT' : 'Append-Only SHA-256'}
          </span>
          {summary?.latest_block_hash && (
            <span className="font-mono text-[10.5px] text-slate-500" title={summary.latest_block_hash}>
              #{formatShortHash(summary.latest_block_hash)}
            </span>
          )}
        </div>
      </div>

      {/* 2. Security Alerts & Anomalies (Actionable) */}
      <button
        type="button"
        onClick={() => onSelectSeverity(activeSeverity === 'SECURITY' ? 'ALL' : 'SECURITY')}
        className={`text-left rounded-2xl border p-4.5 flex flex-col justify-between transition-all cursor-pointer ${
          activeSeverity === 'SECURITY'
            ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20'
            : securityCount > 0
              ? 'bg-white border-rose-200 hover:border-rose-300'
              : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
              Cảnh báo An ninh & RBAC
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`text-2xl font-black font-mono ${
                  securityCount > 0 ? 'text-rose-700' : 'text-slate-800'
                }`}
              >
                {securityCount.toLocaleString('vi-VN')}
              </span>
              <span className="text-xs font-semibold text-slate-500">sự kiện</span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
            AN NINH
          </span>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 flex items-center justify-between">
          <span>Cross-tenant, đăng nhập lỗi, đổi quyền</span>
          <span className="font-bold text-rose-700">
            {activeSeverity === 'SECURITY' ? 'Đang lọc ✓' : 'Lọc xem →'}
          </span>
        </div>
      </button>

      {/* 3. Critical Financial / Legal / OCOP Actions (Actionable) */}
      <button
        type="button"
        onClick={() => onSelectSeverity(activeSeverity === 'CRITICAL' ? 'ALL' : 'CRITICAL')}
        className={`text-left rounded-2xl border p-4.5 flex flex-col justify-between transition-all cursor-pointer ${
          activeSeverity === 'CRITICAL'
            ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-500/20'
            : 'bg-white border-slate-200 hover:border-amber-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              Thao tác Trọng yếu
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-amber-800">
                {criticalCount.toLocaleString('vi-VN')}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                (+{warningCount} cảnh báo)
              </span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
            TRỌNG YẾU
          </span>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 flex items-center justify-between">
          <span>Sổ quỹ, khóa kỳ, duyệt kho, nộp OCOP</span>
          <span className="font-bold text-amber-800">
            {activeSeverity === 'CRITICAL' ? 'Đang lọc ✓' : 'Lọc xem →'}
          </span>
        </div>
      </button>

      {/* 4. Ledger Coverage & Accountability */}
      <button
        type="button"
        onClick={() => onSelectSeverity('ALL')}
        className="text-left rounded-2xl border border-slate-200 bg-white hover:border-slate-300 p-4.5 flex flex-col justify-between transition-all cursor-pointer"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-slate-600" />
              Tổng bản ghi Kiểm toán
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-slate-900">
                {totalEvents.toLocaleString('vi-VN')}
              </span>
              <span className="text-xs font-semibold text-slate-500">bản ghi</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <Activity className="w-3 h-3 text-emerald-600" />
            {uniqueActors} tài khoản
          </span>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 flex items-center justify-between">
          <span>
            Độ phủ:{' '}
            <strong>{Object.keys(summary?.module_breakdown || {}).length} phân hệ</strong>
          </span>
          <span className="text-slate-400 font-mono text-[10.5px]">FIPS 180-4</span>
        </div>
      </button>
    </div>
  );
};
