import React from 'react';
import {
  ClipboardCheck,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Archive,
  Sparkles,
} from 'lucide-react';
import { EvidenceVaultSummaryData, formatStorageBytes } from './evidenceTypes';

interface EvidenceHealthRibbonProps {
  summary: EvidenceVaultSummaryData | null;
  isLoading: boolean;
  onOpenChecklistMatrix: () => void;
  onFilterPendingOrRejected: (status: 'PENDING' | 'REJECTED') => void;
  onOpenExpiryTab: () => void;
  onFilterSharedVault: () => void;
}

export const EvidenceHealthRibbon: React.FC<EvidenceHealthRibbonProps> = ({
  summary,
  isLoading,
  onOpenChecklistMatrix,
  onFilterPendingOrRejected,
  onOpenExpiryTab,
  onFilterSharedVault,
}) => {
  if (isLoading && !summary) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl border border-slate-200 bg-white p-4.5 animate-pulse space-y-3"
          >
            <div className="h-3.5 w-32 bg-slate-200 rounded" />
            <div className="h-7 w-24 bg-slate-200 rounded" />
            <div className="h-3 w-44 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  const stats = summary?.stats;
  const covered = stats?.checklist_covered_items ?? 0;
  const totalSlots = stats?.checklist_total_items ?? 14;
  const pct = totalSlots > 0 ? Math.round((covered / totalSlots) * 100) : 0;
  const driftCount = stats?.drift_alert_count ?? 0;

  const verified = stats?.verified_count ?? 0;
  const pending = stats?.pending_count ?? 0;
  const rejected = stats?.rejected_count ?? 0;

  const expired = stats?.expired_count ?? 0;
  const expiringSoon = stats?.expiring_soon_count ?? 0;

  const vaultCount = stats?.vault_count ?? 0;
  const totalCount = stats?.total_count ?? 0;
  const shaCount = stats?.sha256_verified_count ?? 0;
  const autoCount = stats?.auto_extracted_count ?? 0;
  const totalSize = formatStorageBytes(stats?.total_size_bytes ?? 0);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* 1. Dynamic Decree Checklist Coverage */}
      <button
        type="button"
        onClick={onOpenChecklistMatrix}
        className="text-left rounded-2xl border border-slate-200 bg-white hover:border-emerald-300 p-4.5 flex flex-col justify-between transition cursor-pointer"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
              Độ phủ Quy chuẩn Minh chứng
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-slate-900">
                {covered}/{totalSlots}
              </span>
              <span className="text-xs font-bold text-emerald-700">đầu mục ({pct}%)</span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            {summary?.criteria_version?.is_custom_schema ? 'Cấu trúc động' : 'Biểu 02'}
          </span>
        </div>

        <div className="mt-2.5 space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className={driftCount > 0 ? 'font-bold text-amber-700' : 'text-slate-500'}>
              {driftCount > 0
                ? `${driftCount} cảnh báo văn bản cũ`
                : `Bắt buộc: ${stats?.checklist_required_covered ?? 0}/${stats?.checklist_required_total ?? 0}`}
            </span>
            <span className="font-bold text-emerald-700">Ma trận →</span>
          </div>
        </div>
      </button>

      {/* 2. Verification Queue & Rejections */}
      <button
        type="button"
        onClick={() => onFilterPendingOrRejected(rejected > 0 ? 'REJECTED' : 'PENDING')}
        className={`text-left rounded-2xl border p-4.5 flex flex-col justify-between transition cursor-pointer ${
          rejected > 0
            ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300'
            : 'bg-white border-slate-200 hover:border-amber-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              Tiến độ Thẩm định Nội bộ
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-slate-900">{verified}</span>
              <span className="text-xs font-semibold text-emerald-700">đã duyệt</span>
            </div>
          </div>
          {rejected > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">
              {rejected} bị từ chối
            </span>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
          <span className="text-slate-600">
            Chờ duyệt: <strong className="text-amber-700">{pending}</strong> • Từ chối:{' '}
            <strong className={rejected > 0 ? 'text-rose-700' : 'text-slate-700'}>{rejected}</strong>
          </span>
          <span className="font-bold text-amber-700">Lọc xử lý →</span>
        </div>
      </button>

      {/* 3. Expiry Governance Alert */}
      <button
        type="button"
        onClick={onOpenExpiryTab}
        className={`text-left rounded-2xl border p-4.5 flex flex-col justify-between transition cursor-pointer ${
          expired > 0
            ? 'bg-rose-50/50 border-rose-200 hover:border-rose-300'
            : expiringSoon > 0
              ? 'bg-amber-50/50 border-amber-200 hover:border-amber-300'
              : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <AlertTriangle
                className={`w-3.5 h-3.5 ${
                  expired > 0 ? 'text-rose-600' : expiringSoon > 0 ? 'text-amber-600' : 'text-emerald-600'
                }`}
              />
              Kiểm soát Hiệu lực Pháp lý
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`text-2xl font-black font-mono ${
                  expired > 0 ? 'text-rose-700' : expiringSoon > 0 ? 'text-amber-800' : 'text-emerald-700'
                }`}
              >
                {expired + expiringSoon}
              </span>
              <span className="text-xs font-semibold text-slate-500">cần gia hạn</span>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              expired > 0
                ? 'bg-rose-100 text-rose-800 border-rose-200'
                : expiringSoon > 0
                  ? 'bg-amber-100 text-amber-900 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {expired > 0 ? `${expired} quá hạn` : expiringSoon > 0 ? '≤ 30 ngày' : 'An toàn'}
          </span>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
          <span className="text-slate-600">
            Hết hạn: <strong className="text-rose-700">{expired}</strong> • Sắp hết:{' '}
            <strong className="text-amber-700">{expiringSoon}</strong>
          </span>
          <span className="font-bold text-slate-800">Lịch gia hạn →</span>
        </div>
      </button>

      {/* 4. Shared Vault & Cryptographic Integrity */}
      <button
        type="button"
        onClick={onFilterSharedVault}
        className="text-left rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 p-4.5 flex flex-col justify-between transition cursor-pointer"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Archive className="w-3.5 h-3.5 text-indigo-600" />
              Kho Dùng chung & SHA-256
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black font-mono text-slate-900">{vaultCount}</span>
              <span className="text-xs font-semibold text-slate-500">/ {totalCount} tệp</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
            <Sparkles className="w-3 h-3" />
            {autoCount} tự trích xuất
          </span>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-600">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            SHA-256: <strong>{shaCount}/{totalCount}</strong>
          </span>
          <span className="font-mono text-slate-500 font-semibold">{totalSize}</span>
        </div>
      </button>
    </div>
  );
};
