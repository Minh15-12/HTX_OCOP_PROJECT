import React, { useState } from 'react';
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
