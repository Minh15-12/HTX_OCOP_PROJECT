import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, X } from 'lucide-react';
import { ocopServiceFull } from '../../../services/ocopService';
import { Qd148DocumentModal } from '../components/Qd148DocumentModal';
import { DossierSelfEvalTab } from '../components/DossierSelfEvalTab';
import { DossierEvidencesTab } from '../components/DossierEvidencesTab';
import { DossierPackageAndWorkflowTab } from '../components/DossierPackageAndWorkflowTab';
import { DossierReadinessAlertsBanner } from '../components/dossier/DossierReadinessAlertsBanner';
import { DossierChecklistTab } from '../components/dossier/DossierChecklistTab';
import { DossierExtraFieldsSection } from '../components/dossier/DossierExtraFieldsSection';
import { LiveEvidenceDocumentViewer } from '../components/evidences/LiveEvidenceDocumentViewer';
import { AddEvidenceModal } from '../components/AddEvidenceModal';
import { DossierDetailHeroHeader } from '../components/dossier/DossierDetailHeroHeader';
import { DossierTabKey, useDossierDetailData } from '../components/dossier/useDossierDetailData';
import { FarmPlotMultiSelectModal } from '../components/wizard/FarmPlotMultiSelectModal';

export const DossierDetailPage: React.FC = () => {
  const navigate = useNavigate();
  const vm = useDossierDetailData();

  if (vm.loadingDossier) {
    return (
      <div className="p-8 space-y-4 max-w-5xl mx-auto animate-pulse">
        <div className="h-12 bg-slate-200 rounded-2xl w-1/3" />
        <div className="h-40 bg-slate-100 rounded-3xl" />
        <div className="h-96 bg-slate-100 rounded-3xl" />
      </div>
    );
  }

  if (vm.isErrorDossier || !vm.dossier) {
    const err: any = vm.dossierError;
    const status = err?.response?.status ?? err?.status;
    const isNotFound = !vm.isErrorDossier || status === 404;
    const isForbidden = status === 403;

    return (
      <div
        role="alert"
        className="my-12 p-8 text-center bg-white border border-slate-200 rounded-2xl shadow-subtle max-w-xl mx-auto space-y-3"
      >
        <h3 className="text-base font-black text-slate-900">
          {isForbidden
            ? 'Bạn không có quyền xem hồ sơ OCOP này'
            : isNotFound
            ? 'Không tìm thấy hồ sơ OCOP'
            : 'Không thể tải thông tin hồ sơ OCOP'}
        </h3>
        <p className="text-xs text-slate-500">
          {isForbidden
            ? 'Hồ sơ có thể thuộc Hợp tác xã khác hoặc vượt ngoài phạm vi phân quyền của tài khoản hiện tại.'
            : isNotFound
            ? 'Hồ sơ có thể đã bị xóa hoặc mã đường dẫn không chính xác.'
            : err?.message || 'Đã xảy ra lỗi kết nối máy chủ. Vui lòng thử lại.'}
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          {!isNotFound && !isForbidden && (
            <button
              type="button"
              onClick={() => vm.refetchDossier()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Thử lại
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/ocop/dossiers')}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Quay lại danh sách hồ sơ
          </button>
        </div>
      </div>
    );
  }

  const dossier = vm.dossier;

  return (
    <div className="space-y-6 pb-20 animate-fade-in text-slate-800">
      {vm.toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl flex items-center gap-3 animate-slide-in-right text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>{vm.toastMessage}</span>
          <button onClick={() => vm.setToastMessage(null)} className="text-slate-400 hover:text-white ml-2 text-sm">
            &times;
          </button>
        </div>
      )}

      <DossierDetailHeroHeader
        dossier={dossier}
        isReadOnly={vm.isReadOnly}
        calculation={vm.calculation}
        onBack={() => navigate('/ocop/dossiers')}
        onExportExcel={vm.handleExportCriteriaExcel}
        onOpenPrintModal={() => vm.setIsFormModalOpen(true)}
      />

      <DossierReadinessAlertsBanner
        alerts={(dossier as any)?.alerts || []}
        submissionBlockers={(dossier as any)?.readiness?.submission_blockers || []}
        isSnapshotStale={Boolean((dossier as any)?.isSnapshotStale)}
        onSyncSnapshots={async () => {
          if (!dossier.id) return;
          await ocopServiceFull.syncDossierSnapshots(dossier.id);
          vm.setToastMessage('Đã đồng bộ thông tin Chủ thể & Sản phẩm mới nhất!');
          vm.queryClient.invalidateQueries({ queryKey: ['ocop-dossier', vm.id] });
        }}
        onSwitchTab={(tab) => vm.setActiveTab(tab === 'self-eval' ? 'self_eval' : (tab as DossierTabKey))}
      />

      <div className="flex flex-wrap border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-2 gap-1 text-xs font-bold">
        {[
          { key: 'self_eval', label: '1. Tự đánh giá & Minh chứng tại chỗ' },
          { key: 'evidences', label: `2. Kho Minh chứng Số hóa (${vm.allEvidences.length})` },
          {
            key: 'checklist',
            label: `3. Checklist ${
              (dossier as any)?.readiness?.checklist?.items?.length ??
              (dossier as any)?.readiness?.checklist?.total_count ??
              (dossier as any)?.readiness?.checklist?.total ??
              0
            } mục minh chứng (${
              (dossier as any)?.readiness?.checklist?.completed_count ??
              (dossier as any)?.readiness?.checklist?.completed ??
              (dossier as any)?.progress?.checklist_completed ??
              0
            }/${
              (dossier as any)?.readiness?.checklist?.items?.length ??
              (dossier as any)?.readiness?.checklist?.total_count ??
              (dossier as any)?.readiness?.checklist?.total ??
              0
            })`,
          },
          {
            key: 'package_workflow',
            label: `4. Bộ Hồ sơ (${(dossier as any)?.criteriaVersionDetail?.version_code || 'OCOP'}) & Xuất PDF/DOCX/ZIP`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => vm.setActiveTab(tab.key as DossierTabKey)}
            className={`py-2.5 px-4 border-b-2 transition-all cursor-pointer ${
              vm.activeTab === tab.key
                ? 'border-emerald-700 text-emerald-900 font-black bg-emerald-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {vm.activeTab === 'self_eval' && (
        <div className="space-y-5">
          <DossierExtraFieldsSection
            dossierId={dossier.id}
            schema={dossier.criteriaVersionDetail?.custom_fields_schema}
            initialValues={dossier.extraFields}
            isReadOnly={vm.isReadOnly}
            onSaved={() => vm.queryClient.invalidateQueries({ queryKey: ['ocop-dossier', vm.id] })}
          />
          <DossierSelfEvalTab
          calculation={vm.calculation}
          criteriaGroups={vm.criteriaGroups}
          criteriaScores={vm.criteriaScores}
          explanations={vm.criteriaExplanations}
          scoreSuggestionsMap={vm.scoreSuggestionsMap}
          evidences={vm.allEvidences}
          rawMaterialInfo={dossier.rawMaterialInfo}
          targetStar={Number((dossier as any)?.targetStar || 4)}
          criteriaVersionCode={dossier.criteriaVersionCode || (dossier as any)?.criteriaVersionDetail?.version_code}
          onEditRawMaterial={() => vm.setIsRawMaterialModalOpen(true)}
          onScoreChange={vm.handleScoreChange}
          onExplanationChange={vm.handleExplanationChange}
          onApplySmartSuggestions={vm.handleApplySmartSuggestions}
          onExportExcel={vm.handleExportCriteriaExcel}
          onOpenPrintModal={() => vm.setIsFormModalOpen(true)}
          onViewEvidenceDetail={(ev) => vm.setSelectedPreviewEvidence(ev)}
          onAttachEvidence={(indicatorCode) => {
            vm.setSelectedAttachCriterion(indicatorCode);
            vm.setIsAddEvidenceModalOpen(true);
          }}
          isReadOnly={vm.isReadOnly}
          onSaveDraft={vm.handleSaveDraft}
        />
        </div>
      )}

      {vm.activeTab === 'evidences' && (
        <DossierEvidencesTab
          evidences={vm.allEvidences}
          onOpenAddModal={() => vm.setIsAddEvidenceModalOpen(true)}
          onScrollToCriterion={vm.scrollToCriterion}
          onAutoExtractAll={vm.handleAutoExtractAll}
          isExtracting={vm.isExtractingAll}
          isReadOnly={vm.isReadOnly}
        />
      )}

      {vm.activeTab === 'checklist' && (
        <DossierChecklistTab
          items={(dossier as any)?.readiness?.checklist?.items || []}
          targetStar={Number((dossier as any)?.targetStar || 4)}
          isLocked={['SUBMITTED', 'APPROVED', 'CERTIFIED'].includes(dossier.status || '')}
          onSaveChecklist={async (updates) => {
            if (!dossier.id) return;
            await ocopServiceFull.updateDossierChecklist(dossier.id, updates);
            const totalItems = (dossier as any)?.readiness?.checklist?.items?.length ?? Object.keys(updates).length;
            vm.setToastMessage(`Đã lưu tiến độ Checklist ${totalItems} mục Biểu 02!`);
            vm.queryClient.invalidateQueries({ queryKey: ['ocop-dossier', vm.id] });
          }}
        />
      )}

      {vm.activeTab === 'package_workflow' && (
        <DossierPackageAndWorkflowTab
          dossier={dossier}
          calculation={vm.calculation}
          onOpenPrintModal={() => vm.setIsFormModalOpen(true)}
          onRefreshDossier={() => vm.queryClient.invalidateQueries({ queryKey: ['ocop-dossier', vm.id] })}
        />
      )}

      <AddEvidenceModal
        isOpen={vm.isAddEvidenceModalOpen}
        onClose={() => vm.setIsAddEvidenceModalOpen(false)}
        onSubmit={vm.handleAddEvidenceSubmit}
        isSubmitting={vm.isSubmittingEvidence}
        indicatorOptions={vm.criteriaGroups.flatMap((g) => g.indicators).map((ind) => ({ code: ind.code, name: ind.name, criterionName: ind.criterionName }))}
      />

      <Qd148DocumentModal
        isOpen={vm.isFormModalOpen}
        onClose={() => vm.setIsFormModalOpen(false)}
        dossier={dossier}
        scores={vm.criteriaScores}
        explanations={vm.criteriaExplanations}
        evidences={vm.allEvidences}
      />

      <FarmPlotMultiSelectModal
        isOpen={vm.isRawMaterialModalOpen}
        onClose={() => vm.setIsRawMaterialModalOpen(false)}
        selectedPlotIds={dossier.rawMaterialInfo?.plot_ids || []}
        initialSelectedUnitIds={dossier.rawMaterialInfo?.production_unit_ids || []}
        onConfirm={vm.handleUpdateRawMaterial}
      />

      {vm.selectedPreviewEvidence && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fade-in"
          onClick={() => vm.setSelectedPreviewEvidence(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <span className="font-extrabold text-xs text-white">Xem minh chứng số hóa</span>
                <span className="font-mono text-[11px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800 font-bold">
                  {vm.selectedPreviewEvidence.criterionCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => vm.setSelectedPreviewEvidence(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <LiveEvidenceDocumentViewer
                evidence={{
                  id: vm.selectedPreviewEvidence.id,
                  title: vm.selectedPreviewEvidence.title,
                  criterionCode: vm.selectedPreviewEvidence.criterionCode,
                  category: vm.selectedPreviewEvidence.categoryLabel,
                  fileName: vm.selectedPreviewEvidence.fileName,
                  fileSize: vm.selectedPreviewEvidence.fileSize,
                  sha256: vm.selectedPreviewEvidence.fileHashSha256,
                  checksum: vm.selectedPreviewEvidence.fileHashSha256,
                  status: vm.selectedPreviewEvidence.status === 'VALID' ? 'Đã thẩm định' : 'Chờ duyệt',
                  format: vm.selectedPreviewEvidence.format || 'PDF',
                  uploadedAt: vm.selectedPreviewEvidence.uploadedAt,
                  downloadUrl: vm.selectedPreviewEvidence.downloadUrl,
                  sourceType: vm.selectedPreviewEvidence.sourceType,
                  extractedSnapshot: vm.selectedPreviewEvidence.extractedSnapshot,
                  versionNumber: vm.selectedPreviewEvidence.versionNumber,
                  uploader: 'Quản trị viên HTX',
                }}
                onClose={() => vm.setSelectedPreviewEvidence(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DossierDetailPage;
