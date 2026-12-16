import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, GitCompare, Loader2, ShieldAlert, X } from 'lucide-react';
import type { CatalogVersion } from '@/types/agriculture';
import { fetchCatalogVersionDiff, type CatalogVersionDiffResult } from '@/services/agrochemicalApi';

interface CatalogVersionDiffModalProps {
  targetVersion: CatalogVersion | null;
  allVersions: CatalogVersion[];
  onClose: () => void;
}

export const CatalogVersionDiffModal: React.FC<CatalogVersionDiffModalProps> = ({
  targetVersion,
  allVersions,
  onClose,
}) => {
  const [compareToId, setCompareToId] = useState<string>('');

  const {
    data: diff,
    isLoading,
    error,
  } = useQuery<CatalogVersionDiffResult>({
    queryKey: ['agrochemical-version-diff', targetVersion?.id, compareToId],
    queryFn: () => fetchCatalogVersionDiff(targetVersion!.id, compareToId || undefined),
    enabled: Boolean(targetVersion?.id),
  });

  if (!targetVersion) return null;

  const otherVersions = allVersions.filter((v) => v.id !== targetVersion.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-emerald-700" />
              <span>So Sánh Thay Đổi Phiên Bản Thông Tư ({targetVersion.version_code})</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 break-words whitespace-normal">
              {targetVersion.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {otherVersions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700">So sánh với phiên bản gốc:</span>
              <select
                value={compareToId}
                onChange={(e) => setCompareToId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold"
              >
                <option value="">(Mặc định: Phiên bản liền trước theo ngày hiệu lực)</option>
                {otherVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.version_code} — {v.legal_document_no || v.name} ({v.effective_from})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
              <span>Đang phân tích sai khác giữa các phiên bản...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{(error as any)?.message || 'Không thể tải dữ liệu so sánh phiên bản.'}</span>
            </div>
          ) : diff ? (
            <>
              <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-600">Bản gốc: </span>
                  <strong className="font-mono text-slate-900">
                    {diff.base_version
                      ? `${diff.base_version.version_code} (${diff.base_version.total_ingredients} hoạt chất)`
                      : 'Chưa có phiên bản trước đó (Bản khởi tạo đầu tiên)'}
                  </strong>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-700 hidden sm:block" />
                <div>
                  <span className="font-bold text-slate-600">Bản đích: </span>
                  <strong className="font-mono text-emerald-900">
                    {diff.target_version.version_code} ({diff.target_version.total_ingredients} hoạt chất)
                  </strong>
                </div>
              </div>

              {/* KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-700 uppercase">Thêm mới</div>
                  <div className="text-lg font-black text-emerald-900">+{diff.summary.added_count}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700 uppercase">Mới bị CẤM</div>
                  <div className="text-lg font-black text-rose-900">{diff.summary.newly_banned_count}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-700 uppercase">Đổi trạng thái</div>
                  <div className="text-lg font-black text-amber-900">{diff.summary.status_changed_count}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-[10px] font-bold text-indigo-700 uppercase">Đổi ngày PHI</div>
                  <div className="text-lg font-black text-indigo-900">{diff.summary.phi_changed_count}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-600 uppercase">Gỡ bỏ</div>
                  <div className="text-lg font-black text-slate-800">-{diff.summary.removed_count}</div>
                </div>
              </div>

              {diff.status_changed.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-black text-rose-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <span>Thay đổi trạng thái pháp quy ({diff.status_changed.length})</span>
                  </h4>
                  <div className="space-y-1">
                    {diff.status_changed.map((c) => (
                      <div
                        key={c.canonical_name}
                        className={`px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                          c.is_newly_banned ? 'bg-rose-50 border-rose-300' : 'bg-amber-50 border-amber-200'
                        }`}
                      >
                        <strong className="text-slate-900 break-words whitespace-normal">{c.canonical_name}</strong>
                        <span className="font-mono font-bold">
                          {c.from_status} → <span className={c.is_newly_banned ? 'text-rose-700' : 'text-amber-800'}>{c.to_status}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {diff.phi_changed.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-black text-indigo-900">Thay đổi thời gian cách ly PHI ({diff.phi_changed.length})</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {diff.phi_changed.map((p) => (
                      <div key={p.canonical_name} className="px-3 py-2 rounded-xl bg-indigo-50/60 border border-indigo-200 flex items-center justify-between gap-2">
                        <strong className="text-slate-900 break-words whitespace-normal">{p.canonical_name}</strong>
                        <span className="font-mono font-bold text-indigo-900 shrink-0">
                          {p.from_phi}d → {p.to_phi}d
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {diff.added.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-black text-emerald-900">
                    Hoạt chất có mới trong phiên bản này ({diff.added.length})
                  </h4>
                  <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {diff.added.map((a) => (
                      <div key={a.canonical_name} className="px-3 py-1.5 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 break-words whitespace-normal">{a.canonical_name}</span>
                        <span className="font-mono text-[10.5px] font-bold text-slate-600 shrink-0">
                          {a.regulatory_status} • PHI {a.default_phi_days}d
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {diff.removed.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-black text-slate-700">Hoạt chất không còn trong phiên bản mới ({diff.removed.length})</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {diff.removed.map((r) => (
                      <span key={r.canonical_name} className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                        {r.canonical_name} ({r.regulatory_status})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
