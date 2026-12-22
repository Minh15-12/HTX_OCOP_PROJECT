import React from 'react';
import { VietgapCertDocument } from '../documents/VietgapCertDocument';
import { Quatest3ReportDocument } from '../documents/Quatest3ReportDocument';
import { PasteurReportDocument } from '../documents/PasteurReportDocument';
import { Gs1BarcodeDocument } from '../documents/Gs1BarcodeDocument';
import { ShttDecisionDocument } from '../documents/ShttDecisionDocument';
import { EnvProtectionDocument } from '../documents/EnvProtectionDocument';
import { MarketDistributionDocument } from '../documents/MarketDistributionDocument';
import { ProductStoryDocument } from '../documents/ProductStoryDocument';
import { FarmPlotPucDocument } from '../documents/FarmPlotPucDocument';
import { MemberChainDocument } from '../documents/MemberChainDocument';
import { LocalLaborDocument } from '../documents/LocalLaborDocument';
import { VietgapPhiLogDocument } from '../documents/VietgapPhiLogDocument';
import { CoopRegistrationDocument } from '../documents/CoopRegistrationDocument';
import { ProductSelfDeclarationDocument } from '../documents/ProductSelfDeclarationDocument';
import { AccountingReportDocument } from '../documents/AccountingReportDocument';
import { CapitalEquitySection } from './CapitalEquitySection';
import { PhysicalFilePreviewPane } from './PhysicalFilePreviewPane';
import { SnapshotTableSection } from './SnapshotTableSection';
import { LiveEvidenceInput } from './useLiveEvidenceData';

interface LiveEvidenceContentProps {
  evidence: LiveEvidenceInput;
  activeCooperative: any;
  snapshot: any;
  snapType?: string;
  sha256: string;
  title: string;
  criterionCode: string;
  farmPlots: any[];
  memberChain: any[];
  harvestPayments: any[];
  localLabor: any[];
  phiLogs: any[];
  capitalRows: any[];
  totalPlotArea: number;
  totalPlotYield: number;
  totalPurchasedVolumeTons: number;
  totalDebtOffsetBillion: number;
  totalNetPayoutBillion: number;
  phiDocTab: 'COMBINED' | 'TIMELINE' | 'TABLE';
  setPhiDocTab: (tab: 'COMBINED' | 'TIMELINE' | 'TABLE') => void;
  chainTab: 'COMBINED' | 'CONTRACTS' | 'PAYMENTS';
  setChainTab: (tab: 'COMBINED' | 'CONTRACTS' | 'PAYMENTS') => void;
  isDownloadingPdf: boolean;
  onSignedDownload: () => void;
  forcePhysicalPdf?: boolean;
  flags: {
    isCapital: boolean;
    isFarmPlot: boolean;
    isLabor: boolean;
    isMemberChain: boolean;
    isEnvPlan: boolean;
    isMarketWinmart: boolean;
    isGs1: boolean;
    isProductStory: boolean;
    isQuatest: boolean;
    isVietgapCert: boolean;
    isPasteur: boolean;
    isPhi: boolean;
    isIpShtt: boolean;
    isCoopReg: boolean;
    isSelfDecl: boolean;
    isAccounting: boolean;
    isAccountingSnapshot?: boolean;
    isBarcodeQrSnapshot?: boolean;
    isImage: boolean;
  };
}

export const LiveEvidenceContent: React.FC<LiveEvidenceContentProps> = ({
  evidence,
  activeCooperative,
  snapshot,
  snapType,
  sha256,
  title,
  criterionCode,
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
  phiDocTab,
  setPhiDocTab,
  chainTab,
  setChainTab,
  isDownloadingPdf,
  onSignedDownload,
  forcePhysicalPdf = false,
  flags,
}) => {
  const isFallbackFile =
    !flags.isFarmPlot &&
    !flags.isMemberChain &&
    !flags.isLabor &&
    !flags.isPhi &&
    !flags.isCapital &&
    !flags.isAccountingSnapshot &&
    !flags.isBarcodeQrSnapshot &&
    !flags.isVietgapCert &&
    !flags.isQuatest &&
    !flags.isPasteur &&
    !flags.isGs1 &&
    !flags.isIpShtt &&
    !flags.isEnvPlan &&
    !flags.isMarketWinmart &&
    !flags.isProductStory &&
    !flags.isCoopReg &&
    !flags.isSelfDecl &&
    !flags.isAccounting &&
    !flags.isImage;

  if (forcePhysicalPdf || isFallbackFile) {
    return (
      <div className="p-4 sm:p-6 overflow-y-auto max-h-[78vh] print:max-h-none print:overflow-visible print:p-0 text-slate-800">
        <PhysicalFilePreviewPane
          evidence={evidence}
          title={title}
          isDownloadingPdf={isDownloadingPdf}
          onSignedDownload={onSignedDownload}
        />
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 overflow-y-auto max-h-[75vh] print:max-h-none print:overflow-visible print:p-0 space-y-6 text-slate-800">
      {flags.isAccountingSnapshot && (
        <SnapshotTableSection
          snapType="MC_10_ACCOUNTING"
          snapshot={snapshot}
          cooperativeName={activeCooperative?.legal_name}
        />
      )}

      {flags.isBarcodeQrSnapshot && (
        <SnapshotTableSection
          snapType="MC_06_BARCODE_QR"
          snapshot={snapshot}
          cooperativeName={activeCooperative?.legal_name}
        />
      )}
      {flags.isFarmPlot && (
        <FarmPlotPucDocument
          activeCooperative={activeCooperative}
          totalPlotArea={totalPlotArea}
          totalPlotYield={totalPlotYield}
          farmPlots={farmPlots}
          cropName={snapshot?.product?.name || farmPlots[0]?.crop}
          unitCode={farmPlots[0]?.unitCode}
          gps={farmPlots[0]?.gps}
        />
      )}

      {flags.isMemberChain && (
        <MemberChainDocument
          activeCooperative={activeCooperative}
          memberChain={memberChain}
          harvestPayments={harvestPayments}
          totalPurchasedVolumeTons={totalPurchasedVolumeTons}
          totalDebtOffsetBillion={totalDebtOffsetBillion}
          totalNetPayoutBillion={totalNetPayoutBillion}
          chainTab={chainTab}
          setChainTab={setChainTab}
        />
      )}

      {flags.isLabor && (
        <LocalLaborDocument
          localLabor={localLabor}
          summary={snapType === 'MEMBER_LIST' ? snapshot?.summary : undefined}
        />
      )}

      {flags.isPhi && (
        <VietgapPhiLogDocument
          activeCooperative={activeCooperative}
          phiLogs={phiLogs}
          phiDocTab={phiDocTab}
          setPhiDocTab={setPhiDocTab}
          summary={snapType === 'PHI_JOURNAL' ? snapshot?.summary : undefined}
        />
      )}

      {flags.isCapital && (
        <CapitalEquitySection
          criterionCode={criterionCode}
          snapshot={snapshot}
          capitalRows={capitalRows}
        />
      )}

      {flags.isVietgapCert && (
        <VietgapCertDocument
          cooperativeName={activeCooperative?.legal_name}
          taxCode={activeCooperative?.tax_code}
          address={activeCooperative?.address}
          sha256={sha256}
        />
      )}

      {flags.isQuatest && (
        <Quatest3ReportDocument cooperativeName={activeCooperative?.legal_name} sha256={sha256} />
      )}

      {flags.isPasteur && (
        <PasteurReportDocument cooperativeName={activeCooperative?.legal_name} sha256={sha256} />
      )}

      {flags.isGs1 && (
        <Gs1BarcodeDocument
          cooperativeName={activeCooperative?.legal_name}
          taxCode={activeCooperative?.tax_code}
          sha256={sha256}
        />
      )}

      {flags.isIpShtt && (
        <ShttDecisionDocument cooperativeName={activeCooperative?.legal_name} sha256={sha256} />
      )}

      {flags.isEnvPlan && (
        <EnvProtectionDocument cooperativeName={activeCooperative?.legal_name} sha256={sha256} />
      )}

      {flags.isMarketWinmart && (
        <MarketDistributionDocument cooperativeName={activeCooperative?.legal_name} sha256={sha256} />
      )}

      {flags.isProductStory && (
        <ProductStoryDocument cooperativeName={activeCooperative?.legal_name} sha256={sha256} />
      )}

      {flags.isCoopReg && <CoopRegistrationDocument title={evidence.title} />}
      {flags.isSelfDecl && <ProductSelfDeclarationDocument title={evidence.title} />}
      {flags.isAccounting && <AccountingReportDocument title={evidence.title} />}

      {flags.isImage && evidence.previewUrl && (
        <div className="space-y-4 text-center">
          <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md inline-block max-w-full">
            <img src={evidence.previewUrl} alt={title} className="max-h-[500px] object-contain mx-auto" />
          </div>
          <p className="text-xs text-slate-500 italic">
            Ảnh hiện trường chụp thực tế từ vùng trồng hoặc giấy phép scan số hóa.
          </p>
        </div>
      )}
    </div>
  );
};
