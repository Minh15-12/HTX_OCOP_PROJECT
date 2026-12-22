import React, { useEffect, useState } from 'react';
import {
  FileText,
  ShieldCheck,
  Download,
  Link,
  RefreshCw,
  Trash2,
  X,
  Edit3,
  FolderPlus,
  Lock,
  History,
  Unlink,
} from 'lucide-react';
import { formatDate } from '@/utils/formatters';
import { EvidenceRecord } from './evidenceTypes';
import { LiveEvidenceDocumentViewer } from './LiveEvidenceDocumentViewer';

interface EvidencePreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeRecord: EvidenceRecord | null;
  onDownload?: (item: EvidenceRecord) => void;
  onLinkIndicator?: (item: EvidenceRecord) => void;
  onUnlinkIndicator?: (item: EvidenceRecord, indicatorId: string) => void;
  onEditMetadata?: (item: EvidenceRecord) => void;
  onAttachToDossier?: (item: EvidenceRecord) => void;
  onReplaceVersion?: (item: EvidenceRecord) => void;
  onVerify?: (item: EvidenceRecord, status: 'VERIFIED' | 'REJECTED') => void;
  onDelete?: (item: EvidenceRecord) => void;
  canVerify?: boolean;
  canEdit?: boolean;
  canReplace?: boolean;
}

export const EvidencePreviewDrawer: React.FC<EvidencePreviewDrawerProps> = ({
  isOpen,
  onClose,
  activeRecord,
  onDownload,
  onLinkIndicator,
  onUnlinkIndicator,
  onEditMetadata,
  onAttachToDossier,
  onReplaceVersion,
  onVerify,
  onDelete,
  canVerify = false,
  canEdit = false,
  canReplace = false,
}) => {
  const [activeTab, setActiveTab] = useState<'DOCUMENT' | 'METADATA' | 'VERSIONS'>('DOCUMENT');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (activeRecord) setActiveTab('DOCUMENT');
  }, [activeRecord?.id]);

  if (!isOpen || !activeRecord) return null;

  const isLockedDossier = Boolean(
    activeRecord.applicationStatus &&
      !['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION', 'RETURNED'].includes(
        activeRecord.applicationStatus
      )
  );
  const linkedIndicators = Array.isArray(activeRecord.indicators) ? activeRecord.indicators : [];
  const canMutateRecord = canEdit && !isLockedDossier;
  const canReplaceRecord = (canReplace || canEdit) && !isLockedDossier;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-xs transition-opacity animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        id="evidence-preview-sheet"
        className="fixed inset-y-0 right-0 z-50 w-full max-w-4xl bg-white shadow-2xl flex flex-col border-l border-slate-200 animate-slide-in-right overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        {/* Sticky Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-white sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
              <FileText className="w-4.5 h-4.5 text-emerald-600" />
              <span>Hồ sơ Minh chứng số</span>
            </h3>
            <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('DOCUMENT')}
                className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                  activeTab === 'DOCUMENT'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Văn bản & Số liệu
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('METADATA')}
                className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                  activeTab === 'METADATA'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Thuộc tính & Liên kết
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('VERSIONS')}
                className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                  activeTab === 'VERSIONS'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Phiên bản ({activeRecord.versions?.length || activeRecord.versionsCount || 1})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`pill-badge text-[10px] ${
                activeRecord.status === 'VALID'
                  ? 'pill-green'
                  : activeRecord.status === 'PENDING'
                    ? 'pill-amber'
                    : 'pill-red'
              }`}
            >
              {activeRecord.statusLabel}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết minh chứng"
              className="p-1.5 rounded-xl border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Locked Dossier Read-only Notice */}
        {isLockedDossier && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center gap-2 font-semibold">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            Hồ sơ {activeRecord.dossierCode} đang ở trạng thái <strong>{activeRecord.applicationStatus}</strong> (chỉ đọc) — bị khóa sửa, thay phiên bản hoặc xóa minh chứng.
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {activeTab === 'DOCUMENT' && (
            <LiveEvidenceDocumentViewer
              evidence={{
                id: activeRecord.id,
                title: activeRecord.name,
                criterionCode: activeRecord.criterionCode || undefined,
                category: activeRecord.category,
                fileName: activeRecord.fileName || activeRecord.name,
                fileSize: activeRecord.size,
                sha256: activeRecord.checksum,
                checksum: activeRecord.checksum,
                status: activeRecord.statusLabel,
                format: activeRecord.format,
                uploadedAt: activeRecord.uploadDate,
                downloadUrl: activeRecord.downloadUrl,
                sourceType: activeRecord.sourceType,
                extractedSnapshot: activeRecord.extractedSnapshot,
                rawModel: activeRecord.rawModel,
                dossierCode: activeRecord.dossierCode,
                uploader: activeRecord.uploader,
                legalReference: activeRecord.legalReference || undefined,
                semanticTag: activeRecord.semanticTag || undefined,
                validFrom: activeRecord.validFrom || undefined,
                validTo: activeRecord.validTo || undefined,
                metadata: activeRecord.metadata || undefined,
              }}
            />
          )}

          {activeTab === 'METADATA' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-extrabold text-slate-900 text-sm break-words">
                    {activeRecord.name}
                  </div>
                  {canMutateRecord && onEditMetadata && (
                    <button
                      type="button"
                      onClick={() => onEditMetadata(activeRecord)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Chỉnh sửa
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11.5px]">
                  <div>
                    <span className="text-slate-500">Nhóm lĩnh vực:</span>{' '}
                    <strong className="text-slate-800">{activeRecord.category}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Phạm vi lưu trữ:</span>{' '}
                    <strong className="text-emerald-800">
                      {activeRecord.isSharedVault
                        ? `Kho dùng chung HTX (${activeRecord.reusedCount || 0} hồ sơ tái sử dụng)`
                        : activeRecord.dossierCode}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Tag ngữ nghĩa:</span>{' '}
                    <span className="font-mono font-bold text-indigo-700">
                      {activeRecord.semanticTag ? `#${activeRecord.semanticTag}` : 'Chưa gắn'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Căn cứ pháp lý:</span>{' '}
                    <strong className="text-slate-800">
                      {activeRecord.legalReference || 'Chưa khai báo'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Hiệu lực:</span>{' '}
                    <strong className="text-slate-800 font-mono">
                      {activeRecord.validFrom ? formatDate(activeRecord.validFrom) : '—'} →{' '}
                      {activeRecord.validTo ? formatDate(activeRecord.validTo) : 'Không thời hạn'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Người tải lên:</span>{' '}
                    <strong className="text-slate-800">{activeRecord.uploader}</strong>
                    {activeRecord.uploaderUsername ? ` (@${activeRecord.uploaderUsername})` : ''}
                  </div>
                </div>

                {activeRecord.metadata && Object.keys(activeRecord.metadata).length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <div className="text-[11px] font-bold text-slate-600">
                      Thuộc tính mở rộng theo Nghị định (Metadata JSONB):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(activeRecord.metadata).map(([k, v]) => (
                        <span
                          key={k}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px]"
                        >
                          <span className="text-slate-500 font-mono">{k}:</span>{' '}
                          <strong className="text-slate-900">{String(v)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {activeRecord.status === 'REJECTED' && activeRecord.rejectionReason && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800">
                    <span className="font-bold">Lý do từ chối: </span>
                    <span>{activeRecord.rejectionReason}</span>
                  </div>
                )}
              </div>

              {/* Linked Indicators (N-N management with Unlink!) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-extrabold text-slate-900 text-xs">
                    Chỉ tiêu OCOP đang liên kết ({linkedIndicators.length})
                  </h4>
                  {canMutateRecord && onLinkIndicator && (
                    <button
                      type="button"
                      onClick={() => onLinkIndicator(activeRecord)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                    >
                      <Link className="w-3.5 h-3.5" />
                      Gắn thêm chỉ tiêu
                    </button>
                  )}
                </div>

                {linkedIndicators.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Chưa gắn vào chỉ tiêu OCOP cụ thể nào. Bạn có thể gắn nhiều chỉ tiêu cho cùng 1 minh chứng.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {linkedIndicators.map((ind) => (
                      <div
                        key={ind.id || ind.code}
                        className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-emerald-800">{ind.code}</span>
                          {ind.name && (
                            <span className="text-slate-600 ml-2 break-words">{ind.name}</span>
                          )}
                        </div>
                        {canMutateRecord && onUnlinkIndicator && (
                          <button
                            type="button"
                            onClick={() => onUnlinkIndicator(activeRecord, ind.id || ind.code)}
                            title="Gỡ liên kết chỉ tiêu này"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                          >
                            <Unlink className="w-3 h-3" />
                            Gỡ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'VERSIONS' && (
            <div className="space-y-4 text-xs">
              <div className="p-3.5 bg-slate-900 text-slate-100 rounded-2xl space-y-1">
                <div className="text-[11px] text-slate-400 font-semibold">
                  Mã băm SHA-256 phiên bản hiện hành (NIST FIPS 180-4):
                </div>
                <div className="font-mono text-[11px] text-emerald-300 break-all select-all">
                  {activeRecord.checksum || 'Chưa có mã băm SHA-256'}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <History className="w-4 h-4 text-emerald-600" />
                    Lịch sử phiên bản bất biến ({activeRecord.versions?.length || 1})
                  </h4>
                  {canReplaceRecord && onReplaceVersion && (
                    <button
                      type="button"
                      onClick={() => onReplaceVersion(activeRecord)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Tải phiên bản v{(activeRecord.versionsCount || 1) + 1}.0
                    </button>
                  )}
                </div>

                {activeRecord.versions && activeRecord.versions.length > 0 ? (
                  activeRecord.versions.map((v) => (
                    <div
                      key={v.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-black text-slate-900 font-mono">v{v.version_number}.0</span>{' '}
                          • <span className="font-semibold text-slate-700">{v.file_name}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            v.status === 'VERIFIED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : v.status === 'REJECTED'
                                ? 'bg-rose-100 text-rose-700'
                                : v.status === 'SUPERSEDED'
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {v.status || 'ACTIVE'}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        Thời gian:{' '}
                        {v.uploaded_at ? new Date(v.uploaded_at).toLocaleString('vi-VN') : activeRecord.uploadDate}
                        {v.uploader?.full_name ? ` • Người tải: ${v.uploader.full_name}` : ''}
                      </div>
                      {v.replacement_reason && (
                        <div className="text-[11px] text-slate-700 italic">
                          Lý do cập nhật: "{v.replacement_reason}"
                        </div>
                      )}
                      {v.checksum && (
                        <div className="font-mono text-[10px] text-slate-500 break-all">
                          SHA-256: {v.checksum}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-bold">v1.0</span> • {activeRecord.uploadDate} (Phiên bản gốc)
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Contextual Action Bar */}
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDownload?.(activeRecord)}
                className="py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-4 h-4" /> Tải xuống an toàn (Signed URL)
              </button>

              {activeRecord.isSharedVault && canEdit && onAttachToDossier && (
                <button
                  type="button"
                  onClick={() => onAttachToDossier(activeRecord)}
                  className="py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" /> Đính kèm vào Hồ sơ OCOP
                </button>
              )}
            </div>

            {canMutateRecord && (
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onEditMetadata?.(activeRecord)}
                  className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Sửa thông tin
                </button>
                <button
                  type="button"
                  onClick={() => onLinkIndicator?.(activeRecord)}
                  className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <Link className="w-3.5 h-3.5" /> Gắn chỉ tiêu
                </button>
                <button
                  type="button"
                  onClick={() => onReplaceVersion?.(activeRecord)}
                  disabled={!canReplaceRecord}
                  className="py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Thay phiên bản
                </button>
              </div>
            )}

            {onVerify && canVerify && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onVerify(activeRecord, 'VERIFIED')}
                  className="py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-xl border border-emerald-200 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Thẩm định Đạt
                </button>
                <button
                  type="button"
                  onClick={() => onVerify(activeRecord, 'REJECTED')}
                  className="py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl border border-rose-200 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Từ chối (nhập lý do)
                </button>
              </div>
            )}

            {onDelete && canMutateRecord && (
              <button
                type="button"
                onClick={() => onDelete(activeRecord)}
                className="w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Xóa tệp minh chứng
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
