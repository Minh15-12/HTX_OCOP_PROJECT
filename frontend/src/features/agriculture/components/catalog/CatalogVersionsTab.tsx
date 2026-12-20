import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  GitCompare,
  Info,
  Loader2,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { CatalogVersion } from '@/types/agriculture';

interface CatalogVersionsTabProps {
  versions: CatalogVersion[];
  isLoading: boolean;
  error: unknown;
  isGlobalCatalogAdmin: boolean;
  busyVersionId: string | null;
  onOpenCreateModal: () => void;
  onOpenDraftEditor: (ver: CatalogVersion) => void;
  onOpenDiffModal: (ver: CatalogVersion) => void;
  onInspectIngredients: (ver: CatalogVersion) => void;
  onPublishVersion: (ver: CatalogVersion) => void;
  onToggleSchedule: (ver: CatalogVersion, nextStatus: 'DRAFT' | 'SCHEDULED') => void;
  onDeleteDraft: (ver: CatalogVersion) => void;
  onUploadDocument: (ver: CatalogVersion, file: File) => void;
  onDownloadDocument: (ver: CatalogVersion) => void;
  onGoToCoopDictionary: () => void;
}

export const CatalogVersionsTab: React.FC<CatalogVersionsTabProps> = ({
  versions,
  isLoading,
  error,
  isGlobalCatalogAdmin,
  busyVersionId,
  onOpenCreateModal,
  onOpenDraftEditor,
  onOpenDiffModal,
  onInspectIngredients,
  onPublishVersion,
  onToggleSchedule,
  onDeleteDraft,
  onUploadDocument,
  onDownloadDocument,
  onGoToCoopDictionary,
}) => {
  return (
    <div className="space-y-4">
      {/* Thanh ngữ cảnh & hành động ngay trong Tab 1 */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 print:hidden">
        <div className="space-y-0.5 max-w-2xl">
          <h3 className="text-sm font-black text-slate-900">
            Quản trị Phiên bản Thông tư Pháp lý Quốc gia (Time-Travel Versioning)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Mọi nhật ký canh tác được đối chiếu theo đúng phiên bản Thông tư có hiệu lực tại ngày sử dụng. Khi ban hành bản mới, hệ thống tự động khóa xuất kho vật tư chứa hoạt chất mới bị cấm.
          </p>
        </div>

        {isGlobalCatalogAdmin ? (
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo / Import Phiên bản Thông tư mới</span>
          </button>
        ) : (
          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11.5px]">
            <Info className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Chế độ chỉ xem:</strong> Phiên bản Thông tư do <code>Chủ tịch HTX</code> /{' '}
              <code>SYSTEM_ADMIN</code> / <code>CRITERIA_ADMIN</code> ban hành. Để bổ sung thuốc thương mại riêng cho HTX, hãy thao tác tại tab Hoạt chất.
            </span>
            <button
              type="button"
              onClick={onGoToCoopDictionary}
              className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer"
            >
              Mở Từ điển HTX
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{(error as any)?.message || 'Không thể tải danh sách phiên bản Thông tư.'}</span>
        </div>
      ) : versions.length === 0 ? (
        <div className="p-8 text-center text-slate-500 text-xs border border-dashed border-slate-200 rounded-2xl space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-slate-300" />
          <p>Chưa có phiên bản Danh mục Thuốc BVTV nào được phát hành.</p>
          {isGlobalCatalogAdmin && (
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo phiên bản đầu tiên</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {versions.map((ver) => {
            const isBusy = busyVersionId === ver.id;
            const canInspect = isGlobalCatalogAdmin || ver.status === 'PUBLISHED' || ver.status === 'RETIRED';
            return (
              <div
                key={ver.id}
                className={`p-4 rounded-2xl border flex flex-wrap items-start justify-between gap-4 print:break-inside-avoid ${
                  ver.status === 'PUBLISHED'
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : ver.status === 'SCHEDULED'
                    ? 'bg-blue-50/40 border-blue-200'
                    : ver.status === 'DRAFT'
                    ? 'bg-amber-50/40 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-full bg-white border border-slate-300 text-slate-900">
                      {ver.version_code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                        ver.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : ver.status === 'SCHEDULED'
                          ? 'bg-blue-100 text-blue-900 border-blue-300'
                          : ver.status === 'RETIRED'
                          ? 'bg-slate-200 text-slate-700 border-slate-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {ver.status === 'PUBLISHED' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : ver.status === 'SCHEDULED' ? (
                        <CalendarClock className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {ver.status}
                    </span>
                    {ver.legal_document_no && (
                      <span className="text-xs font-bold text-slate-700 break-words whitespace-normal">
                        {ver.legal_document_no}
                      </span>
                    )}
                    {ver.source_url && (
                      <a
                        href={ver.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline print:hidden"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Công báo gốc</span>
                      </a>
                    )}
                  </div>

                  <h4 className="text-sm font-black text-slate-900 whitespace-normal break-words">{ver.name}</h4>

                  <p className="text-xs text-slate-600 whitespace-normal break-words">
                    Hiệu lực từ <strong>{ver.effective_from}</strong>
                    {ver.effective_to ? ` đến ${ver.effective_to}` : ' (đang lưu hành hiện tại)'} • Được phép:{' '}
                    <strong className="text-emerald-700">{ver.allowed_count ?? 0}</strong> • Hạn chế:{' '}
                    <strong className="text-amber-700">{ver.restricted_count ?? 0}</strong> • Cấm:{' '}
                    <strong className="text-rose-700">{ver.banned_count ?? 0}</strong>
                  </p>

                  {ver.source_document && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                      <span
                        title={`SHA-256: ${ver.source_document.sha256_hash}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-900 font-semibold"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="break-words whitespace-normal">{ver.source_document.original_name}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          ({Math.max(1, Math.round(ver.source_document.size_bytes / 1024))} KB • SHA-256:{' '}
                          {ver.source_document.sha256_hash.slice(0, 10)}…)
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onDownloadDocument(ver)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50 print:hidden"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Tải tệp gốc</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  {isGlobalCatalogAdmin && ver.status !== 'RETIRED' && (
                    <label
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold cursor-pointer ${
                        isBusy ? 'opacity-50 pointer-events-none' : ''
                      }`}
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{ver.source_document ? 'Đổi PDF gốc' : 'Đính kèm PDF gốc'}</span>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onUploadDocument(ver, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                  {canInspect && (
                    <button
                      type="button"
                      onClick={() => onInspectIngredients(ver)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-900 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Xem hoạt chất</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenDiffModal(ver)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <GitCompare className="w-3.5 h-3.5 text-indigo-700" />
                    <span>So sánh Diff</span>
                  </button>

                  {isGlobalCatalogAdmin && ver.status === 'DRAFT' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onOpenDraftEditor(ver)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa nháp &amp; Hoạt chất</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onToggleSchedule(ver, 'SCHEDULED')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Hẹn lịch</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onDeleteDraft(ver)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                        title="Xóa bản nháp chưa ban hành"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {isGlobalCatalogAdmin && ver.status === 'SCHEDULED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleSchedule(ver, 'DRAFT')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Hủy hẹn lịch</span>
                    </button>
                  )}

                  {isGlobalCatalogAdmin && (ver.status === 'DRAFT' || ver.status === 'SCHEDULED') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onPublishVersion(ver)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Ban hành chính thức</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
