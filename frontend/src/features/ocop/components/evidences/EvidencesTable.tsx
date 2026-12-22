import React, { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Eye,
  Download,
  Inbox,
  Copy,
  Check,
  Sparkles,
  Archive,
  FolderPlus,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { Pagination } from '@/components/ui/Pagination';
import { formatDate } from '@/utils/formatters';
import { EvidenceRecord } from './evidenceTypes';

interface EvidencesTableProps {
  evidences: EvidenceRecord[];
  activeRecord: EvidenceRecord | null;
  viewMode: 'table' | 'grid';
  currentPage: number;
  pageSize: number;
  hasActiveFilters: boolean;
  canUpload: boolean;
  onSelectRecord: (item: EvidenceRecord) => void;
  onPageChange: (p: number) => void;
  onPageSizeChange: (size: number) => void;
  onDownload: (item: EvidenceRecord) => void;
  onAttachToDossier?: (item: EvidenceRecord) => void;
  onResetFilters: () => void;
}

const renderExpiryBadge = (item: EvidenceRecord) => {
  if (!item.validTo) {
    return <span className="text-[10.5px] text-slate-400">Không giới hạn</span>;
  }
  const days = item.daysUntilExpiry;
  if (item.expiryStatus === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
        <AlertTriangle className="w-3 h-3" />
        Quá hạn {typeof days === 'number' ? `${Math.abs(days)} ngày` : ''}
      </span>
    );
  }
  if (item.expiryStatus === 'EXPIRING_SOON') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
        <Clock className="w-3 h-3" />
        Còn {days ?? '≤30'} ngày ({formatDate(item.validTo)})
      </span>
    );
  }
  return (
    <span className="text-[10.5px] font-mono text-slate-600">
      Đến {formatDate(item.validTo)}
    </span>
  );
};

export const EvidencesTable: React.FC<EvidencesTableProps> = ({
  evidences,
  activeRecord,
  viewMode,
  currentPage,
  pageSize,
  hasActiveFilters,
  canUpload,
  onSelectRecord,
  onPageChange,
  onPageSizeChange,
  onDownload,
  onAttachToDossier,
  onResetFilters,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const safeEvidences = Array.isArray(evidences) ? evidences : [];
  const paginatedEvidences = safeEvidences.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleCopyHash = (e: React.MouseEvent, item: EvidenceRecord) => {
    e.stopPropagation();
    if (!item.checksum) return;
    navigator.clipboard.writeText(item.checksum);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  if (safeEvidences.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-14 px-6 text-slate-500 gap-2.5">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
          <Inbox className="w-6 h-6" />
        </div>
        <p className="text-sm font-bold text-slate-700">
          {hasActiveFilters
            ? 'Không tìm thấy minh chứng nào khớp với bộ lọc hiện tại'
            : 'Kho minh chứng số hiện chưa có tài liệu nào'}
        </p>
        <p className="text-xs text-slate-500">
          {hasActiveFilters
            ? 'Hãy thử thay đổi điều kiện lọc hoặc đặt lại bộ lọc.'
            : 'Bắt đầu bằng cách tải lên giấy tờ pháp lý vào Kho dùng chung hoặc trích xuất tự động từ dữ liệu HTX.'}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-1 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            Đặt lại bộ lọc
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {viewMode === 'grid' ? (
        /* GRID CARD VIEW */
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedEvidences.map((item) => {
            const isImg = item.format === 'JPG' || item.format === 'PNG';
            return (
              <div
                key={item.id}
                onClick={() => onSelectRecord(item)}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition cursor-pointer ${
                  activeRecord?.id === item.id
                    ? 'border-emerald-400 bg-emerald-50/40 ring-2 ring-emerald-500/15'
                    : 'border-slate-200 bg-white hover:border-emerald-300 shadow-2xs'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isImg
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {isImg ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-xs text-slate-900 break-words line-clamp-2">
                          {item.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[10px]">
                          <span className="font-mono font-bold text-slate-500">
                            {item.format} • {item.size}
                          </span>
                          {(item.versionsCount || 1) > 1 && (
                            <span className="px-1.5 py-0.25 rounded bg-slate-100 text-slate-700 font-bold">
                              v{item.versionsCount}
                            </span>
                          )}
                          {item.isAutoExtracted && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.25 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                              <Sparkles className="w-2.5 h-2.5" /> Tự động HTX
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`pill-badge text-[10px] shrink-0 ${
                        item.status === 'VALID'
                          ? 'pill-green'
                          : item.status === 'PENDING'
                            ? 'pill-amber'
                            : 'pill-red'
                      }`}
                    >
                      {item.statusLabel}
                    </span>
                  </div>

                  {/* Scope & Indicators */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    {item.isSharedVault ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">
                        <Archive className="w-3 h-3" /> Kho dùng chung
                        {(item.reusedCount || 0) > 0 ? ` (${item.reusedCount} hồ sơ)` : ''}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono font-bold">
                        {item.dossierCode}
                      </span>
                    )}
                    {(Array.isArray(item.indicators) ? item.indicators : []).slice(0, 3).map((ind) => (
                      <span
                        key={ind.id || ind.code}
                        className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[10px] font-bold"
                      >
                        {ind.code}
                      </span>
                    ))}
                    {(Array.isArray(item.indicators) ? item.indicators : []).length > 3 && (
                      <span className="text-[10px] font-bold text-slate-500">
                        +{(Array.isArray(item.indicators) ? item.indicators : []).length - 3}
                      </span>
                    )}
                  </div>

                  {item.legalReference && (
                    <div className="text-[10.5px] text-slate-500 break-words">
                      Căn cứ: <strong className="text-slate-700">{item.legalReference}</strong>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>{renderExpiryBadge(item)}</div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {item.isSharedVault && canUpload && onAttachToDossier && (
                      <button
                        type="button"
                        onClick={() => onAttachToDossier(item)}
                        title="Đính kèm vào Hồ sơ OCOP"
                        className="p-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectRecord(item)}
                      title="Xem chi tiết tài liệu"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownload(item)}
                      title="Tải xuống an toàn (Signed URL)"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* DETAILED TABLE VIEW */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100/80 text-[10.5px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Tài liệu minh chứng & Nguồn</th>
                <th className="py-3 px-3 w-44">Chỉ tiêu & Tag ngữ nghĩa</th>
                <th className="py-3 px-3 w-44">Phạm vi / Hồ sơ</th>
                <th className="py-3 px-3 w-36">Hiệu lực</th>
                <th className="py-3 px-3 w-36">SHA-256</th>
                <th className="py-3 px-3 w-32">Trạng thái</th>
                <th className="py-3 px-4 w-28 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedEvidences.map((item) => {
                const isSelected = activeRecord?.id === item.id;
                const isImg = item.format === 'JPG' || item.format === 'PNG';
                return (
                  <tr
                    key={item.id}
                    onClick={() => onSelectRecord(item)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50/90'
                    }`}
                  >
                    {/* Title & Meta */}
                    <td className="py-3 px-4 align-top">
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`mt-0.5 p-1.5 rounded-lg border shrink-0 ${
                            isImg
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isImg ? (
                            <ImageIcon className="w-3.5 h-3.5" />
                          ) : (
                            <FileText className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-bold text-slate-900 break-words flex items-center gap-1.5 flex-wrap">
                            <span>{item.name}</span>
                            {(item.versionsCount || 1) > 1 && (
                              <span className="px-1.5 py-0.25 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-mono font-bold">
                                v{item.versionsCount}
                              </span>
                            )}
                            {item.isAutoExtracted && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.25 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                <Sparkles className="w-2.5 h-2.5" /> Tự động HTX
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500 flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold">
                              {item.format} ({item.size})
                            </span>
                            <span>•</span>
                            <span>{item.uploader}</span>
                            {item.legalReference && (
                              <>
                                <span>•</span>
                                <span className="text-slate-600 font-semibold">
                                  {item.legalReference}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Indicators & Semantic Tag */}
                    <td className="py-3 px-3 align-top space-y-1">
                      {(Array.isArray(item.indicators) ? item.indicators : []).length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {(Array.isArray(item.indicators) ? item.indicators : []).slice(0, 3).map((ind) => (
                            <span
                              key={ind.id || ind.code}
                              title={ind.name}
                              className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold"
                            >
                              {ind.code}
                            </span>
                          ))}
                          {(Array.isArray(item.indicators) ? item.indicators : []).length > 3 && (
                            <span className="text-[10px] font-bold text-slate-500">
                              +{(Array.isArray(item.indicators) ? item.indicators : []).length - 3}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10.5px] text-slate-400 italic">Chưa gán chỉ tiêu</span>
                      )}
                      {item.semanticTag && (
                        <div className="font-mono text-[10px] text-indigo-700 break-all">
                          #{item.semanticTag}
                        </div>
                      )}
                    </td>

                    {/* Scope / Dossier */}
                    <td className="py-3 px-3 align-top">
                      {item.isSharedVault ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10.5px] font-bold">
                            <Archive className="w-3 h-3" /> Kho dùng chung
                          </span>
                          {(item.reusedCount || 0) > 0 && (
                            <div className="text-[10px] text-slate-500">
                              Đang gắn vào <strong>{item.reusedCount}</strong> hồ sơ
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <div className="font-mono font-bold text-emerald-800 text-[11px]">
                            {item.dossierCode}
                          </div>
                          {item.productName && (
                            <div className="text-[10.5px] text-slate-500 break-words">
                              {item.productName}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Expiry */}
                    <td className="py-3 px-3 align-top">{renderExpiryBadge(item)}</td>

                    {/* SHA-256 */}
                    <td className="py-3 px-3 align-top">
                      {item.checksum ? (
                        <div className="inline-flex items-center gap-1">
                          <span
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200"
                            title={item.checksum}
                          >
                            <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                            {item.checksum.slice(0, 10)}…
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyHash(e, item)}
                            aria-label="Sao chép mã SHA-256"
                            className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10.5px] text-slate-400 italic">Chưa có</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-3 align-top">
                      <span
                        className={`pill-badge text-[10px] ${
                          item.status === 'VALID'
                            ? 'pill-green'
                            : item.status === 'PENDING'
                              ? 'pill-amber'
                              : 'pill-red'
                        }`}
                      >
                        {item.statusLabel}
                      </span>
                    </td>

                    {/* Actions */}
                    <td
                      className="py-3 px-4 align-top text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        {item.isSharedVault && canUpload && onAttachToDossier && (
                          <button
                            type="button"
                            onClick={() => onAttachToDossier(item)}
                            title="Đính kèm từ Kho dùng chung vào Hồ sơ OCOP"
                            className="p-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectRecord(item)}
                          title="Xem & quản trị tài liệu"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownload(item)}
                          title="Tải xuống bảo mật (Signed URL)"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="p-4 border-t border-slate-200 bg-white">
        <Pagination
          currentPage={currentPage}
          totalItems={safeEvidences.length}
          pageSize={pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={(newSize) => {
            onPageSizeChange(newSize);
            onPageChange(1);
          }}
          pageSizeOptions={[10, 20, 50]}
        />
      </div>
    </div>
  );
};
