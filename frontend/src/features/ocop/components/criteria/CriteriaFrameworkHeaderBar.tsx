import React from 'react';
import {
  Archive,
  BookOpen,
  Edit3,
  FileUp,
  FolderPlus,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { CriteriaFrameworkItem } from '../../api/criteriaApi';

interface CriteriaFrameworkHeaderBarProps {
  frameworks: CriteriaFrameworkItem[];
  selectedFrameworkId: string;
  onSelectFramework: (id: string) => void;
  unassignedCount: number;
  canManageCriteria: boolean;
  onCreateFramework: () => void;
  onEditFramework: () => void;
  onOpenImport: () => void;
  onPublishFramework: () => void;
  onArchiveFramework: () => void;
  onDeleteFramework: () => void;
  isBusy?: boolean;
}

export const UNASSIGNED_FRAMEWORK_KEY = '__UNASSIGNED__';

export const CriteriaFrameworkHeaderBar: React.FC<CriteriaFrameworkHeaderBarProps> = ({
  frameworks,
  selectedFrameworkId,
  onSelectFramework,
  unassignedCount,
  canManageCriteria,
  onCreateFramework,
  onEditFramework,
  onOpenImport,
  onPublishFramework,
  onArchiveFramework,
  onDeleteFramework,
  isBusy = false,
}) => {
  const activeFramework =
    selectedFrameworkId === UNASSIGNED_FRAMEWORK_KEY
      ? null
      : frameworks.find((f) => f.id === selectedFrameworkId) || null;

  const isUnassigned = selectedFrameworkId === UNASSIGNED_FRAMEWORK_KEY;
  const coveredCount = activeFramework?.covered_product_groups.length ?? 0;
  const totalVersions = activeFramework?.version_count ?? 0;
  const publishedCount = activeFramework?.published_count ?? 0;
  const progressPct = totalVersions > 0 ? Math.min(100, Math.round((publishedCount / totalVersions) * 100)) : 0;
  const canDeleteFw =
    activeFramework !== null &&
    activeFramework.status === 'DRAFT' &&
    activeFramework.published_count === 0 &&
    activeFramework.archived_count === 0;
  const canPublishFw =
    activeFramework !== null &&
    activeFramework.status !== 'ARCHIVED' &&
    (activeFramework.status === 'DRAFT' || activeFramework.draft_count > 0);

  return (
    <Card className="p-5 border-t-4 border-t-emerald-700">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black text-emerald-700 tracking-wider uppercase inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Tầng 1 · Bộ Tiêu Chí Tổng Thể (Quyết định Nhà nước)
            </span>
            {activeFramework?.legal_document_number && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono text-[11px] font-bold">
                {activeFramework.legal_document_number}
              </span>
            )}
            {activeFramework && (
              <StatusBadge
                status={activeFramework.status}
                label={
                  activeFramework.status === 'DRAFT'
                    ? 'Đang soạn thảo (Nháp)'
                    : activeFramework.status === 'ARCHIVED'
                    ? 'Đã lưu trữ'
                    : 'Đang ban hành'
                }
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-w-[260px] flex-1 max-w-xl">
              <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
              <select
                aria-label="Chọn Bộ tiêu chí tổng thể OCOP"
                value={selectedFrameworkId}
                onChange={(e) => onSelectFramework(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-900 outline-none w-full cursor-pointer"
              >
                {frameworks.map((fw) => (
                  <option key={fw.id} value={fw.id}>
                    [{fw.code}] {fw.name} ({fw.version_count} bộ SP)
                  </option>
                ))}
                {unassignedCount > 0 && (
                  <option value={UNASSIGNED_FRAMEWORK_KEY}>
                    Phiên bản độc lập chưa gắn Bộ tổng thể ({unassignedCount} phiên bản)
                  </option>
                )}
              </select>
            </div>
          </div>

          {activeFramework && (
            <div className="pt-1 space-y-1.5">
              {activeFramework.description && (
                <p className="text-xs text-slate-600 break-words">{activeFramework.description}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                <span>
                  Hiệu lực:{' '}
                  <b className="text-slate-800">
                    {activeFramework.effective_from || 'Chưa đặt'}
                    {activeFramework.effective_to ? ` → ${activeFramework.effective_to}` : ' → Hiện hành'}
                  </b>
                </span>
                <span>
                  Đã nhập: <b className="text-emerald-800">{Math.max(coveredCount, totalVersions)} bộ SP</b>
                </span>
                <span>
                  Đã phát hành: <b className="text-emerald-700">{publishedCount}</b>
                </span>
                <span>
                  Bản nháp: <b className="text-amber-700">{activeFramework.draft_count}</b>
                </span>
              </div>
              {totalVersions > 0 && (
                <div className="w-full max-w-md h-1.5 bg-slate-100 rounded-full overflow-hidden" title={`Tỷ lệ phát hành: ${publishedCount}/${totalVersions} bộ SP`}>
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {isUnassigned && (
            <p className="text-xs text-slate-600 pt-1">
              Danh sách các phiên bản tiêu chí được tạo độc lập trước đây chưa gắn vào Bộ tiêu chí tổng thể nào.
            </p>
          )}
        </div>

        {canManageCriteria && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCreateFramework}
              disabled={isBusy}
              className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5" /> Tạo Bộ tổng thể mới
            </button>
            <button
              type="button"
              onClick={onOpenImport}
              disabled={isBusy}
              className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100 disabled:opacity-50"
            >
              <FileUp className="w-3.5 h-3.5" /> Nhập từ Word (1 bộ / nhiều bộ)
            </button>
            {activeFramework && (
              <>
                <button
                  type="button"
                  onClick={onEditFramework}
                  disabled={isBusy}
                  className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-white border-slate-300 text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Sửa QĐ
                </button>
                {canPublishFw && (
                  <button
                    type="button"
                    onClick={onPublishFramework}
                    disabled={isBusy}
                    title="Phát hành Bộ tổng thể và tất cả các bản nháp con đã đủ 100.0đ"
                    className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" /> Phát hành bộ QĐ
                  </button>
                )}
                {activeFramework.status === 'PUBLISHED' && (
                  <button
                    type="button"
                    onClick={onArchiveFramework}
                    disabled={isBusy}
                    className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200 disabled:opacity-50"
                  >
                    <Archive className="w-3.5 h-3.5" /> Lưu trữ cả QĐ
                  </button>
                )}
                {canDeleteFw && (
                  <button
                    type="button"
                    onClick={onDeleteFramework}
                    disabled={isBusy}
                    className="px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa bộ QĐ nháp
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Card>
  );
};
