import React, { useEffect, useState } from 'react';
import { FileText, Table2 } from 'lucide-react';
import { exportEvidenceToExcel } from './viewer/evidenceExcelExporter';
import { LiveEvidenceContent } from './viewer/LiveEvidenceContent';
import { LiveEvidenceToolbar } from './viewer/LiveEvidenceToolbar';
import { LiveEvidenceInput, useLiveEvidenceData } from './viewer/useLiveEvidenceData';

export interface LiveEvidenceProps {
  evidence: LiveEvidenceInput;
  onClose?: () => void;
}

export const LiveEvidenceDocumentViewer: React.FC<LiveEvidenceProps> = ({ evidence, onClose }) => {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [phiDocTab, setPhiDocTab] = useState<'COMBINED' | 'TIMELINE' | 'TABLE'>('COMBINED');
  const [chainTab, setChainTab] = useState<'COMBINED' | 'CONTRACTS' | 'PAYMENTS'>('COMBINED');
  const [viewMode, setViewMode] = useState<'STRUCTURED' | 'PDF'>('STRUCTURED');

  useEffect(() => {
    setViewMode('STRUCTURED');
  }, [evidence.id]);

  const {
    activeCooperative,
    snapshot,
    snapType,
    hasSnapshot,
    isDownloadingPdf,
    handleSignedDownload,
    farmPlots,
    memberChain,
    harvestPayments,
    localLabor,
    phiLogs,
    capitalRows,
    totalPlotArea,
    totalPlotYield,
    totalPurchasedVolumeTons,
    totalDebtOffsetBillion,
    totalNetPayoutBillion,
    sha256,
    title,
    criterionCode,
    uploadedDate,
    flags,
  } = useLiveEvidenceData(evidence);

  const handleExportExcel = () =>
    exportEvidenceToExcel({
      evidenceId: evidence.id,
      title,
      criterionCode,
      sha256,
      uploadedDate,
      uploader: evidence.uploader,
      cooperativeLegalName: activeCooperative?.legal_name,
      cooperativeAddress: activeCooperative?.address,
      chainTab,
      flags,
      data: {
        farmPlots,
        harvestPayments,
        memberChain,
        capitalRows,
        localLabor,
        phiLogs,
        snapshot,
      },
    });

  return (
    <div
      className={`bg-white rounded-2xl flex flex-col transition-all duration-200 ${
        isFullScreen
          ? 'fixed inset-4 z-50 shadow-2xl border-2 border-emerald-500 overflow-hidden'
          : 'w-full border border-slate-200 shadow-sm overflow-hidden'
      }`}
    >
      <LiveEvidenceToolbar
        evidenceId={evidence.id}
        title={title}
        criterionCode={criterionCode}
        uploadedDate={uploadedDate}
        sha256={sha256}
        versionNumber={evidence.versionNumber}
        hasSnapshot={hasSnapshot}
        snapshot={snapshot}
        isFullScreen={isFullScreen}
        setIsFullScreen={setIsFullScreen}
        isDownloadingPdf={isDownloadingPdf}
        flags={flags}
        onPrint={() => window.print()}
        onExportExcel={handleExportExcel}
        onSignedDownload={handleSignedDownload}
      />

      {hasSnapshot && evidence.id && !evidence.id.startsWith('PENDING-') && (
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-2 flex items-center justify-between gap-2 text-xs print:hidden">
          <span className="text-[11px] font-semibold text-slate-600">
            Chế độ hiển thị minh chứng trích xuất từ CSDL HTX:
          </span>
          <div className="inline-flex bg-slate-200/80 p-0.5 rounded-lg border border-slate-300">
            <button
              type="button"
              onClick={() => setViewMode('STRUCTURED')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                viewMode === 'STRUCTURED'
                  ? 'bg-white text-emerald-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Bảng số liệu trích xuất
            </button>
            <button
              type="button"
              onClick={() => setViewMode('PDF')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                viewMode === 'PDF'
                  ? 'bg-white text-emerald-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Xem bản PDF gốc đã ký số
            </button>
          </div>
        </div>
      )}

      <LiveEvidenceContent
        evidence={evidence}
        activeCooperative={activeCooperative}
        snapshot={snapshot}
        snapType={snapType}
        sha256={sha256}
        title={title}
        criterionCode={criterionCode}
        farmPlots={farmPlots}
        memberChain={memberChain}
        harvestPayments={harvestPayments}
        localLabor={localLabor}
        phiLogs={phiLogs}
        capitalRows={capitalRows}
        totalPlotArea={totalPlotArea}
        totalPlotYield={totalPlotYield}
        totalPurchasedVolumeTons={totalPurchasedVolumeTons}
        totalDebtOffsetBillion={totalDebtOffsetBillion}
        totalNetPayoutBillion={totalNetPayoutBillion}
        phiDocTab={phiDocTab}
        setPhiDocTab={setPhiDocTab}
        chainTab={chainTab}
        setChainTab={setChainTab}
        isDownloadingPdf={isDownloadingPdf}
        onSignedDownload={handleSignedDownload}
        forcePhysicalPdf={hasSnapshot && viewMode === 'PDF'}
        flags={flags}
      />

      {onClose && (
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex justify-end print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Đóng xem tài liệu
          </button>
        </div>
      )}
    </div>
  );
};
