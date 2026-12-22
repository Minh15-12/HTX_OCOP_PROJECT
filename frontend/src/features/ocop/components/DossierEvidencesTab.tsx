import React, { useState } from 'react';
import { Plus, Link as LinkIcon, Download, Eye, FileText, X, Sparkles, Loader2, Lock } from 'lucide-react';
import { EvidenceItem, ocopServiceFull } from '@/services/ocopService';
import { LiveEvidenceDocumentViewer } from './evidences/LiveEvidenceDocumentViewer';

interface DossierEvidencesTabProps {
  evidences: EvidenceItem[];
  onOpenAddModal: () => void;
  onScrollToCriterion: (code: string) => void;
  onAutoExtractAll?: () => Promise<void> | void;
  isExtracting?: boolean;
  isReadOnly?: boolean;
}

export const DossierEvidencesTab: React.FC<DossierEvidencesTabProps> = ({
  evidences,
  onOpenAddModal,
  onScrollToCriterion,
  onAutoExtractAll,
  isExtracting = false,
  isReadOnly = false,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);

  const filtered = evidences.filter((ev) => {
    if (categoryFilter === 'ALL') return true;
    return ev.category === categoryFilter;
  });

  const handleDownload = async (ev: EvidenceItem) => {
    const signedUrl = await ocopServiceFull.getEvidenceDownloadUrl(ev.id);
    if (signedUrl) {
      window.open(signedUrl, '_blank');
    } else if (ev.downloadUrl) {
      window.open(ev.downloadUrl, '_blank');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-200">
        <div>
          <h3 className="font-extrabold text-slate-900 text-sm">Kho Minh chứng Số hóa & Toàn vẹn SHA-256</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mỗi tệp tài liệu được lưu trữ kèm mã băm SHA-256 để chống giả mạo hồ sơ theo Luật Giao dịch điện tử. Bấm vào bất kỳ dòng nào để xem chi tiết tài liệu.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isReadOnly ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 font-bold text-xs">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              Hồ sơ đã nộp — Khóa chỉnh sửa minh chứng
            </span>
          ) : (
            <>
              {onAutoExtractAll && (
                <button
                  type="button"
                  onClick={onAutoExtractAll}
                  disabled={isExtracting}
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-98 transition-all"
                  title="Tự động trích xuất Mẫu 01-PUC, Sổ VietGAP, Chuỗi thu mua, Lao động địa phương từ CSDL HTX"
                >
                  {isExtracting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                      Đang trích xuất CSDL...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-emerald-700" />
                      ⚡ Trích xuất tự động từ HTX
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddModal}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-98 transition-all"
              >
                <Plus className="w-4 h-4" /> Thêm minh chứng
              </button>
            </>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex gap-2 border-b border-slate-100 pb-2 text-xs font-bold overflow-x-auto">
        <button
          type="button"
          onClick={() => setCategoryFilter('ALL')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            categoryFilter === 'ALL'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Tất cả ({evidences.length})
        </button>
        <button
          type="button"
          onClick={() => setCategoryFilter('LEGAL')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            categoryFilter === 'LEGAL'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Hồ sơ pháp lý ({evidences.filter((e) => e.category === 'LEGAL').length})
        </button>
        <button
          type="button"
          onClick={() => setCategoryFilter('QUALITY')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            categoryFilter === 'QUALITY'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Chất lượng & ATTP ({evidences.filter((e) => e.category === 'QUALITY').length})
        </button>
        <button
          type="button"
          onClick={() => setCategoryFilter('PROCESS')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            categoryFilter === 'PROCESS'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Quy trình canh tác ({evidences.filter((e) => e.category === 'PROCESS').length})
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
              <th className="py-3 px-3 w-10 text-center">STT</th>
              <th className="py-3 px-3">Tên minh chứng</th>
              <th className="py-3 px-3">Loại</th>
              <th className="py-3 px-3 text-center">Chỉ tiêu OCOP</th>
              <th className="py-3 px-3 font-mono text-[10px]">Mã băm SHA-256</th>
              <th className="py-3 px-3 text-center">Ngày tải lên</th>
              <th className="py-3 px-3 text-center w-24">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  Chưa có tài liệu minh chứng nào trong nhóm này.
                </td>
              </tr>
            ) : (
              filtered.map((ev, idx) => {
                const badgeClass =
                  ev.category === 'QUALITY'
                    ? 'pill-badge pill-green'
                    : ev.category === 'LEGAL'
                    ? 'pill-badge pill-blue'
                    : 'pill-badge pill-amber';

                const displaySha = ev.fileHashSha256 && ev.fileHashSha256.length >= 16
                  ? `${ev.fileHashSha256.slice(0, 16)}...`
                  : (ev.fileHashSha256 || 'Chưa tạo mã băm');

                return (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEvidence(ev)}
                    className="hover:bg-emerald-50/60 cursor-pointer transition-colors group"
                  >
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-400 group-hover:text-emerald-700">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <div className="font-bold text-slate-900 group-hover:text-emerald-900 transition-colors">
                            {ev.title}
                          </div>
                          <span className="text-[11px] text-slate-500 font-mono">
                            {ev.fileName} ({ev.fileSize})
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={badgeClass}>{ev.categoryLabel}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onScrollToCriterion(ev.criterionCode);
                        }}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1 cursor-pointer shadow-2xs hover:scale-105"
                        title="Bấm để cuộn mượt xem vị trí tiêu chí này trong bảng tự đánh giá"
                      >
                        <LinkIcon className="w-3 h-3 text-amber-600" /> {ev.criterionCode}
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-[10px] text-slate-500" title={ev.fileHashSha256}>
                      <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200 select-all font-semibold text-slate-700">
                        {displaySha}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center text-slate-500 font-mono">{ev.uploadedAt}</td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedEvidence(ev)}
                          className="p-1.5 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-colors cursor-pointer"
                          title="Xem chi tiết tài liệu minh chứng số"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(ev)}
                          className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-emerald-800 rounded-lg transition-colors cursor-pointer"
                          title="Tải xuống tệp tin"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal View Document */}
      {selectedEvidence && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fade-in"
          onClick={() => setSelectedEvidence(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <span className="font-extrabold text-xs text-white">Xem minh chứng số hóa</span>
                <span className="font-mono text-[11px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800 font-bold">
                  {selectedEvidence.criterionCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvidence(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Document Viewer Body */}
            <div className="flex-1 overflow-y-auto">
              <LiveEvidenceDocumentViewer
                evidence={{
                  id: selectedEvidence.id,
                  title: selectedEvidence.title,
                  criterionCode: selectedEvidence.criterionCode,
                  category: selectedEvidence.categoryLabel,
                  fileName: selectedEvidence.fileName,
                  fileSize: selectedEvidence.fileSize,
                  sha256: selectedEvidence.fileHashSha256,
                  checksum: selectedEvidence.fileHashSha256,
                  status: selectedEvidence.status === 'VALID' ? 'Đã thẩm định' : 'Chờ duyệt',
                  format: selectedEvidence.format || 'PDF',
                  uploadedAt: selectedEvidence.uploadedAt,
                  downloadUrl: selectedEvidence.downloadUrl,
                  sourceType: selectedEvidence.sourceType,
                  extractedSnapshot: selectedEvidence.extractedSnapshot,
                  rawModel: selectedEvidence.rawModel,
                  uploader: 'Quản trị viên HTX',
                }}
                onClose={() => setSelectedEvidence(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
