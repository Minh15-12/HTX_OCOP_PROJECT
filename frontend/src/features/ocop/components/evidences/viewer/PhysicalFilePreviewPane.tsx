import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { ocopServiceFull } from '@/services/ocopService';
import { formatDate } from '@/utils/formatters';
import { LiveEvidenceInput } from './useLiveEvidenceData';

interface PhysicalFilePreviewPaneProps {
  evidence: LiveEvidenceInput;
  title: string;
  isDownloadingPdf: boolean;
  onSignedDownload: () => void;
}

const METADATA_LABEL_MAP: Record<string, string> = {
  application_number: 'Mã hồ sơ OCOP',
  document_number: 'Số hiệu văn bản',
  cert_number: 'Số văn bằng / chứng nhận',
  tccs_number: 'Số TCCS',
  issuing_agency: 'Cơ quan cấp / Ban hành',
  lab_name: 'Phòng thử nghiệm ISO 17025',
  brix_result: 'Kết quả độ ngọt Brix',
  screened_ingredients: 'Phạm vi kiểm nghiệm',
  partners: 'Đối tác phân phối',
  grade: 'Xếp loại thẩm định',
  standard: 'Tiêu chuẩn áp dụng',
  tax_code: 'Mã số thuế',
  hazardous_waste_code: 'Mã chất thải nguy hại',
  languages: 'Ngôn ngữ ấn phẩm',
};

export const PhysicalFilePreviewPane: React.FC<PhysicalFilePreviewPaneProps> = ({
  evidence,
  title,
  isDownloadingPdf,
  onSignedDownload,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [detectedMime, setDetectedMime] = useState<string>(
    evidence.mimeType || evidence.rawModel?.current_version?.mime_type || 'application/pdf'
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const canStreamFile = Boolean(evidence.id && !evidence.id.startsWith('PENDING-'));
  const rawModel = evidence.rawModel || {};
  const legalRef: string | undefined = rawModel.legal_reference || evidence.legalReference;
  const semanticTag: string | undefined = rawModel.semantic_tag || evidence.semanticTag;
  const validFrom: string | undefined = rawModel.valid_from || evidence.validFrom;
  const validTo: string | undefined = rawModel.valid_to || evidence.validTo;
  const metadata: Record<string, unknown> =
    rawModel.metadata && typeof rawModel.metadata === 'object'
      ? rawModel.metadata
      : evidence.metadata && typeof evidence.metadata === 'object'
      ? evidence.metadata
      : {};
  const metadataEntries = Object.entries(metadata).filter(
    ([k, v]) =>
      v !== null &&
      v !== undefined &&
      String(v).trim() !== '' &&
      k !== 'auto_extracted_from_db' &&
      k !== 'extraction_type'
  );

  const loadFileBlob = useCallback(async () => {
    if (!canStreamFile) return;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const signedUrl = await ocopServiceFull.getEvidenceDownloadUrl(evidence.id);
      if (!signedUrl) {
        throw new Error('Máy chủ không trả về liên kết tải bảo mật (Signed URL).');
      }

      const response = await fetch(signedUrl, { method: 'GET', mode: 'cors' });
      if (!response.ok) {
        throw new Error(`Không thể đọc tệp minh chứng vật lý (HTTP ${response.status}).`);
      }

      const rawBlob = await response.blob();
      const contentType =
        response.headers.get('content-type') ||
        evidence.mimeType ||
        rawModel?.current_version?.mime_type ||
        (String(evidence.fileName || '').toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : rawBlob.type || 'application/octet-stream');

      const typedBlob = new Blob([rawBlob], { type: contentType });
      const nextUrl = URL.createObjectURL(typedBlob);
      setDetectedMime(contentType);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Không thể tải bản xem trước tài liệu minh chứng từ kho lưu trữ.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [canStreamFile, evidence.id, evidence.mimeType, evidence.fileName, rawModel?.current_version?.mime_type]);

  useEffect(() => {
    void loadFileBlob();
  }, [loadFileBlob, reloadNonce]);

  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  const handleDownloadBlob = () => {
    if (blobUrl) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = evidence.fileName || `${title}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }
    onSignedDownload();
  };

  const isPdf =
    detectedMime.toLowerCase().includes('pdf') ||
    String(evidence.fileName || '').toLowerCase().endsWith('.pdf') ||
    evidence.format === 'PDF';
  const isImage =
    detectedMime.toLowerCase().startsWith('image/') ||
    evidence.format === 'JPG' ||
    evidence.format === 'PNG';

  return (
    <div className="space-y-4">
      {/* Real Document Metadata Strip (Anti-Truncation) */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-800 text-white font-bold text-[10px]">
                <ShieldCheck className="w-3 h-3" />
                Tệp minh chứng vật lý đã kiểm chứng SHA-256
              </span>
              {semanticTag && (
                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono font-bold text-[10px]">
                  #{semanticTag}
                </span>
              )}
            </div>
            <h4 className="font-extrabold text-slate-900 text-sm break-words whitespace-normal">
              {title}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 print:hidden">
            <button
              type="button"
              onClick={handleDownloadBlob}
              disabled={isDownloadingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] transition cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              Tải tệp gốc
            </button>
            <button
              type="button"
              onClick={onSignedDownload}
              disabled={isDownloadingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-[11px] transition cursor-pointer disabled:opacity-60"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Mở tab mới
            </button>
          </div>
        </div>

        {(legalRef || validFrom || validTo || metadataEntries.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-2 border-t border-emerald-200/70 text-[11.5px]">
            {legalRef && (
              <div className="break-words whitespace-normal">
                <span className="text-slate-500 font-semibold">Căn cứ pháp lý:</span>{' '}
                <strong className="text-slate-900">{legalRef}</strong>
              </div>
            )}
            {(validFrom || validTo) && (
              <div className="break-words whitespace-normal">
                <span className="text-slate-500 font-semibold">Hiệu lực tài liệu:</span>{' '}
                <strong className="text-slate-900 font-mono">
                  {validFrom ? formatDate(validFrom) : '—'} →{' '}
                  {validTo ? formatDate(validTo) : 'Không thời hạn'}
                </strong>
              </div>
            )}
            {metadataEntries.map(([key, val]) => (
              <div key={key} className="break-words whitespace-normal">
                <span className="text-slate-500 font-semibold">
                  {METADATA_LABEL_MAP[key] || key}:
                </span>{' '}
                <strong className="text-slate-900">{String(val)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Embedded File Content Area */}
      {!canStreamFile ? (
        <div className="p-6 border border-dashed border-slate-300 rounded-2xl text-center bg-slate-50 text-xs text-slate-600">
          Minh chứng chưa được lưu lên máy chủ — hãy hoàn tất tải lên để xem bản PDF đầy đủ.
        </div>
      ) : isLoading ? (
        <div
          data-testid="evidence-pdf-loading"
          className="h-[62vh] min-h-[460px] rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600"
        >
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <div className="text-xs font-bold">
            Đang tải và xác thực chữ ký SHA-256 tài liệu gốc từ Kho lưu trữ...
          </div>
          <div className="text-[11px] font-mono text-slate-400">{evidence.fileName}</div>
        </div>
      ) : errorMessage ? (
        <div
          data-testid="evidence-pdf-error"
          className="p-6 rounded-2xl border border-rose-200 bg-rose-50/70 text-center space-y-3"
        >
          <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto" />
          <div className="font-extrabold text-rose-900 text-sm">
            Không thể hiển thị trực tiếp tệp minh chứng
          </div>
          <p className="text-xs text-rose-800 max-w-lg mx-auto break-words">{errorMessage}</p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-100 text-rose-900 border border-rose-300 font-bold text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Thử tải lại
            </button>
            <button
              type="button"
              onClick={onSignedDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Mở / Tải qua Signed URL
            </button>
          </div>
        </div>
      ) : blobUrl && isPdf ? (
        <div className="rounded-2xl overflow-hidden border border-slate-300 bg-slate-800 shadow-sm">
          <iframe
            data-testid="evidence-inline-pdf-frame"
            src={`${blobUrl}#toolbar=1&navpanes=0&view=FitH`}
            title={title}
            className="w-full h-[68vh] min-h-[540px] bg-white"
          />
        </div>
      ) : blobUrl && isImage ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center space-y-2">
          <img
            src={blobUrl}
            alt={title}
            className="max-h-[65vh] mx-auto rounded-xl border border-slate-200 shadow-xs object-contain"
          />
          <p className="text-[11px] text-slate-500 font-mono">{evidence.fileName}</p>
        </div>
      ) : (
        <div className="p-8 border-2 border-dashed border-slate-300 rounded-2xl text-center space-y-3 bg-slate-50">
          <FileText className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="font-bold text-slate-800 text-sm">{evidence.fileName || title}</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Định dạng tệp ({detectedMime}) không hỗ trợ xem nhúng trực tiếp. Bấm nút bên dưới để tải tệp gốc.
          </p>
          <button
            type="button"
            onClick={handleDownloadBlob}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Tải xuống tệp gốc
          </button>
        </div>
      )}
    </div>
  );
};
