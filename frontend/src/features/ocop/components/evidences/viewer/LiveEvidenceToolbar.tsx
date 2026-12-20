import React from 'react';
import {
  Printer,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  CheckCircle2,
  FileText,
  Building2,
  MapPin,
  Calendar,
  Maximize2,
  Minimize2,
  UserCheck,
  Leaf,
} from 'lucide-react';

interface LiveEvidenceToolbarProps {
  evidenceId: string;
  title: string;
  criterionCode: string;
  uploadedDate: string;
  sha256: string;
  versionNumber?: number;
  hasSnapshot: boolean;
  snapshot: any;
  isFullScreen: boolean;
  setIsFullScreen: (value: boolean) => void;
  isDownloadingPdf: boolean;
  flags: {
    isFarmPlot: boolean;
    isMemberChain: boolean;
    isLabor: boolean;
    isPhi: boolean;
  };
  onPrint: () => void;
  onExportExcel: () => void;
  onSignedDownload: () => void;
}

export const LiveEvidenceToolbar: React.FC<LiveEvidenceToolbarProps> = ({
  evidenceId,
  title,
  criterionCode,
  uploadedDate,
  sha256,
  versionNumber,
  hasSnapshot,
  snapshot,
  isFullScreen,
  setIsFullScreen,
  isDownloadingPdf,
  flags,
  onPrint,
  onExportExcel,
  onSignedDownload,
}) => {
  return (
    <>
      <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
            {flags.isFarmPlot ? (
              <MapPin className="w-4.5 h-4.5" />
            ) : flags.isMemberChain ? (
              <Building2 className="w-4.5 h-4.5" />
            ) : flags.isLabor ? (
              <UserCheck className="w-4.5 h-4.5" />
            ) : flags.isPhi ? (
              <Leaf className="w-4.5 h-4.5" />
            ) : (
              <FileText className="w-4.5 h-4.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-xs text-emerald-400 tracking-wide font-mono uppercase bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800 shrink-0">
                {criterionCode}
              </span>
              <span className="text-[11px] text-slate-200 font-semibold break-words whitespace-normal leading-snug">
                {title}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
              <span>
                Mã minh chứng: <strong className="text-slate-200">{evidenceId}</strong>
              </span>
              <span>&bull;</span>
              <span>Cập nhật: {uploadedDate}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onPrint}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
            title="In trực tiếp ra máy in (A4)"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">In văn bản</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-emerald-900/60 text-slate-200 hover:text-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
            title="Xuất file bảng tính Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Xuất Excel</span>
          </button>

          {evidenceId && !evidenceId.startsWith('PENDING-') && (
            <button
              type="button"
              onClick={onSignedDownload}
              disabled={isDownloadingPdf}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-xs font-black flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              title="Tải tệp tin PDF đã ký liên kết bảo mật"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isDownloadingPdf ? 'Đang tạo link...' : 'Tải PDF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg border border-slate-700 hover:bg-slate-800 transition cursor-pointer"
            title={isFullScreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
          >
            {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="bg-emerald-50/90 border-b border-emerald-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs print:bg-white print:border-slate-300">
        <div className="flex items-center gap-2 text-emerald-950 font-bold text-[11px]">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Mã băm toàn vẹn SHA-256:</span>
          <span className="font-mono text-[10.5px] bg-white px-2 py-0.5 rounded border border-emerald-300 text-emerald-900 select-all font-semibold">
            {sha256 || 'Chưa tạo mã băm trên máy chủ'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-[10.5px]">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>{sha256 ? 'Đã ký số điện tử & xác thực toàn vẹn' : 'Chờ máy chủ tạo tệp & mã băm'}</span>
        </div>
      </div>

      {hasSnapshot && (
        <div
          data-testid="evidence-snapshot-scope-banner"
          className="bg-blue-50/90 border-b border-blue-200 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-950 print:bg-white print:border-slate-300"
        >
          <div className="flex items-center gap-2 font-bold">
            <Calendar className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span>Phạm vi trích xuất đóng băng (v{versionNumber || 1}):</span>
            <span className="px-2 py-0.5 bg-white border border-blue-200 rounded font-extrabold text-blue-900">
              {snapshot?.scope?.scope_label || 'Lũy kế đến mốc khóa hồ sơ'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-blue-800 font-mono text-[10.5px]">
            {snapshot?.scope?.date_from && (
              <span>
                Kỳ: {snapshot.scope.date_from} &rarr; {snapshot.scope.date_to || 'hiện tại'}
              </span>
            )}
            {snapshot?.extracted_at && (
              <span>Chụp lúc: {new Date(snapshot.extracted_at).toLocaleString('vi-VN')}</span>
            )}
          </div>
        </div>
      )}
    </>
  );
};
