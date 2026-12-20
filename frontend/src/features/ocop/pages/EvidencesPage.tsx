import React, { useState, useCallback } from 'react';
import {
  RefreshCw,
  Plus,
  AlertCircle,
  ShieldCheck,
  Building2,
  ClipboardCheck,
  FolderArchive,
  Clock,
  Printer,
  Sparkles,
  ShieldOff,
} from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import { ocopServiceFull } from '@/services/ocopService';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useToast } from '@/components/ui/ToastNotification';

import { useEvidencesVaultData } from '../hooks/useEvidencesVaultData';
import { EvidenceRecord, UploadPrefillContext } from '../components/evidences/evidenceTypes';
import { EvidenceHealthRibbon } from '../components/evidences/EvidenceHealthRibbon';
import { EvidenceVaultFilterBar } from '../components/evidences/EvidenceVaultFilterBar';
import { EvidencesTable } from '../components/evidences/EvidencesTable';
import { EvidenceChecklistMatrixTab } from '../components/evidences/EvidenceChecklistMatrixTab';
import { EvidenceExpiryAndReuseTab } from '../components/evidences/EvidenceExpiryAndReuseTab';
import { EvidencePreviewDrawer } from '../components/evidences/EvidencePreviewDrawer';
import {
  EditEvidenceMetadataModal,
  ReplaceVersionModal,
  RejectEvidenceModal,
  AttachVaultToDossierModal,
  LinkIndicatorModal,
} from '../components/evidences/EvidenceActionModals';
import { EvidenceSchemaConfigModal } from '../components/evidences/EvidenceSchemaConfigModal';
import { EvidenceChecklistPrintModal } from '../components/evidences/EvidenceChecklistPrintModal';
import { AddEvidenceModal } from '../components/AddEvidenceModal';

type VaultTab = 'repository' | 'matrix' | 'lifecycle';

export const EvidencesPage: React.FC = () => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();

  const {
    allEvidences,
    filteredEvidences,
    summary,
    dossiers,
    filters,
    hasActiveFilters,
    selectedCriteriaVersionId,
    setSelectedCriteriaVersionId,
    matrixApplicationId,
    setMatrixApplicationId,
    isLoading,
    isFetching,
    isLoadingSummary,
    error,
    canUpload,
    canReplace,
    canVerify,
    canManageSchema,
    updateFilter,
    resetFilters,
    refetchAll,
    saveChecklistSchema,
  } = useEvidencesVaultData();

  const [activeTab, setActiveTab] = useState<VaultTab>('repository');
  const [selectedFile, setSelectedFile] = useState<EvidenceRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [uploadPrefill, setUploadPrefill] = useState<UploadPrefillContext | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const [editTarget, setEditTarget] = useState<EvidenceRecord | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<EvidenceRecord | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EvidenceRecord | null>(null);
  const [attachTarget, setAttachTarget] = useState<EvidenceRecord | null>(null);
  const [linkTarget, setLinkTarget] = useState<EvidenceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EvidenceRecord | null>(null);
  const [isActionBusy, setIsActionBusy] = useState(false);

  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const coopName =
    activeCooperative?.legal_name || activeCooperative?.display_name || 'Hợp tác xã hiện tại';

  const handleDownload = useCallback(
    async (item: EvidenceRecord) => {
      try {
        showToast(`Đang tạo liên kết bảo mật tải tài liệu [${item.name}]...`, 'info');
        const res: any = await apiClient.get(`/ocop/evidences/${item.id}/download`);
        const url =
          res.data?.data?.signed_url || res.data?.signed_url || res.data?.data?.url || res.data?.url;
        if (url) {
          window.open(url, '_blank', 'noopener,noreferrer');
        } else {
          showToast('Máy chủ không trả về liên kết tải hợp lệ.', 'error');
        }
      } catch (err: any) {
        showToast(
          `Không thể tải tài liệu: ${err?.response?.data?.message || err?.message || 'Lỗi kết nối'}`,
          'error'
        );
      }
    },
    [showToast]
  );

  const handleUploadOrExtract = async (data: any) => {
    try {
      setIsUploading(true);
      if (data.sourceType === 'FILE_UPLOAD' && data.file) {
        const formData = new FormData();
        formData.append('file', data.file);
        formData.append('title', data.title);
        formData.append('evidence_type', data.evidenceType);
        if (data.validFrom) formData.append('valid_from', data.validFrom);
        if (data.validTo) formData.append('valid_to', data.validTo);
        if (data.semanticTag) formData.append('semantic_tag', data.semanticTag);
        if (data.legalReference) formData.append('legal_reference', data.legalReference);
        if (data.metadata) formData.append('metadata', JSON.stringify(data.metadata));
        if (data.targetApplicationId) formData.append('application_id', data.targetApplicationId);

        const endpoint = data.targetApplicationId
          ? `/ocop/applications/${data.targetApplicationId}/evidences`
          : '/ocop/evidences';

        const res: any = await apiClient.post(endpoint, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const newId = res.data?.data?.id || res.data?.id;
        if (newId && data.indicatorCode) {
          try {
            await apiClient.post(`/ocop/evidences/${newId}/links`, {
              indicator_id: data.indicatorCode,
            });
          } catch {
            // Optional indicator link fallback
          }
        }
        showToast(`Đã tải lên minh chứng [${data.title}] với mã băm SHA-256 an toàn!`, 'success');
      } else {
        const editableApp = dossiers.find(
          (a: any) =>
            !a.status ||
            ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION', 'RETURNED'].includes(
              a.status
            )
        );
        const targetAppId = matrixApplicationId || editableApp?.id;
        if (!targetAppId) {
          showToast('Cần có tối thiểu một Hồ sơ OCOP ở trạng thái Nháp/Đang tự đánh giá để trích xuất.', 'error');
          return;
        }
        await apiClient.post(`/ocop/applications/${targetAppId}/extract-evidence`, {
          extraction_type: data.sourceType || 'FARM_PLOT',
          production_unit_id: data.productionUnitId || null,
          crop_season_id: data.cropSeasonId || null,
          date_from: data.dateFrom || null,
          date_to: data.dateTo || null,
          target_indicator_code: data.indicatorCode || null,
        });
        showToast(`Trích xuất tự động minh chứng [${data.title}] thành công!`, 'success');
      }
      setIsAddModalOpen(false);
      setUploadPrefill(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi: ${err?.response?.data?.message || err?.message || 'Không thể lưu minh chứng'}`, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveMetadata = async (payload: any) => {
    try {
      setIsActionBusy(true);
      await apiClient.patch(`/ocop/evidences/${payload.id}`, payload);
      showToast('Cập nhật thuộc tính minh chứng thành công!', 'success');
      setEditTarget(null);
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi cập nhật: ${err?.response?.data?.message || err?.message}`, 'error');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleConfirmReplaceVersion = async (payload: any) => {
    try {
      setIsActionBusy(true);
      const fd = new FormData();
      fd.append('file', payload.file);
      fd.append('replacement_reason', payload.replacement_reason);
      if (payload.valid_from) fd.append('valid_from', payload.valid_from);
      if (payload.valid_to) fd.append('valid_to', payload.valid_to);
      if (payload.legal_reference) fd.append('legal_reference', payload.legal_reference);

      await apiClient.post(`/ocop/evidences/${payload.id}/versions`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('Đã tải lên phiên bản mới và bảo toàn lịch sử phiên bản cũ!', 'success');
      setReplaceTarget(null);
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi thay phiên bản: ${err?.response?.data?.message || err?.message}`, 'error');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleVerifyOrOpenReject = async (item: EvidenceRecord, status: 'VERIFIED' | 'REJECTED') => {
    if (status === 'REJECTED') {
      setRejectTarget(item);
      return;
    }
    try {
      await ocopServiceFull.verifyEvidence(item.id, {
        status: 'VERIFIED',
        verification_note: 'Đã thẩm định đạt yêu cầu hồ sơ OCOP',
      });
      showToast(`Đã thẩm định Đạt cho minh chứng [${item.name}]!`, 'success');
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi thẩm định: ${err?.response?.data?.message || err?.message}`, 'error');
    }
  };

  const handleConfirmReject = async (item: EvidenceRecord, reason: string) => {
    try {
      setIsActionBusy(true);
      await ocopServiceFull.verifyEvidence(item.id, {
        status: 'REJECTED',
        reason,
        verification_note: reason,
      });
      showToast(`Đã từ chối minh chứng [${item.name}].`, 'info');
      setRejectTarget(null);
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi từ chối: ${err?.response?.data?.message || err?.message}`, 'error');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleConfirmAttach = async (payload: {
    evidenceId: string;
    applicationId: string;
    indicatorId?: string;
  }) => {
    try {
      setIsActionBusy(true);
      await apiClient.post(`/ocop/applications/${payload.applicationId}/evidences/attach`, {
        evidence_id: payload.evidenceId,
        indicator_id: payload.indicatorId || null,
      });
      showToast('Đính kèm minh chứng từ Kho dùng chung vào Hồ sơ OCOP thành công!', 'success');
      setAttachTarget(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi đính kèm: ${err?.response?.data?.message || err?.message}`, 'error');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleConfirmLinkIndicator = async (evidenceId: string, indicatorCode: string) => {
    try {
      setIsActionBusy(true);
      await ocopServiceFull.linkEvidence(evidenceId, indicatorCode);
      showToast(`Đã liên kết minh chứng với chỉ tiêu ${indicatorCode}!`, 'success');
      setLinkTarget(null);
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi liên kết chỉ tiêu: ${err?.response?.data?.message || err?.message}`, 'error');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleUnlinkIndicator = async (item: EvidenceRecord, indicatorId: string) => {
    try {
      await apiClient.delete(`/ocop/evidences/${item.id}/links/${indicatorId}`);
      showToast('Đã gỡ liên kết chỉ tiêu thành công.', 'success');
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Lỗi gỡ liên kết: ${err?.response?.data?.message || err?.message}`, 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setIsActionBusy(true);
      await ocopServiceFull.deleteEvidence(deleteTarget.id);
      showToast(`Đã xóa minh chứng [${deleteTarget.name}]!`, 'success');
      setDeleteTarget(null);
      setSelectedFile(null);
      refetchAll();
    } catch (err: any) {
      showToast(`Không thể xóa: ${err?.response?.data?.message || err?.message}`, 'error');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleSelectEvidenceById = (evidenceId: string) => {
    const found = allEvidences.find((e) => e.id === evidenceId);
    if (found) setSelectedFile(found);
  };

  const dynamicIndicators = summary?.available_indicators ?? [];
  const modalIndicatorOptions = dynamicIndicators.map((ind) => ({
    code: ind.code,
    name: ind.name,
    criterionName: ind.criterion_name,
  }));

  if (error?.response?.status === 403) {
    return (
      <div className="p-12 text-center space-y-3 bg-white rounded-2xl border border-slate-200 max-w-xl mx-auto mt-10">
        <ShieldOff className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="text-base font-extrabold text-slate-900">Không có quyền truy cập Kho Minh chứng số (403)</h2>
        <p className="text-xs text-slate-600">
          Tài khoản của bạn chưa được cấp quyền <code className="font-mono">OCOP_EVIDENCE.READ</code>.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="evidence-vault-hub"
      className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300 font-sans"
    >
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 lg:p-7 text-white shadow-lg border border-slate-700/60">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                {summary?.criteria_version
                  ? `Quy chuẩn: ${summary.criteria_version.version_code}`
                  : 'QĐ 148 & QĐ 1489/QĐ-TTg'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-slate-200 border border-white/15 font-semibold">
                <Building2 className="w-3.5 h-3.5 text-sky-300" />
                {coopName}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-white/10 rounded-2xl border border-white/10 shrink-0">
                <FolderArchive className="w-7 h-7 text-emerald-400" />
              </div>
              <div>
                <h1 className="text-2xl lg:text-3xl font-black tracking-tight">
                  Trung tâm Quản trị Kho Minh chứng số OCOP
                </h1>
                <p className="text-slate-300 text-xs lg:text-sm max-w-3xl mt-1 leading-relaxed">
                  Lưu trữ tập trung pháp lý HTX, đối chiếu động đầu mục minh chứng theo từng phiên bản Nghị định, kiểm soát hiệu lực gia hạn và bảo chứng toàn vẹn SHA-256.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={refetchAll}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => setIsPrintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4 text-emerald-700" />
              Bảng kê A4 / PDF / Excel
            </button>
            {canUpload && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setUploadPrefill({ initialTab: 'AUTO_EXTRACT' });
                    setIsAddModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Trích xuất từ HTX
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadPrefill(null);
                    setIsAddModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  Tải lên tài liệu
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Error State Banner */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between gap-4 text-rose-800 text-xs">
          <div className="flex items-center gap-2.5 font-bold">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              Không thể tải danh sách Kho Minh chứng số ({error?.response?.data?.message || error?.message}).
            </span>
          </div>
          <button
            type="button"
            onClick={refetchAll}
            className="px-3.5 py-1.5 rounded-xl bg-rose-700 text-white font-bold cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Health Ribbon */}
      <EvidenceHealthRibbon
        summary={summary}
        isLoading={isLoadingSummary}
        onOpenChecklistMatrix={() => setActiveTab('matrix')}
        onFilterPendingOrRejected={(st) => {
          updateFilter('status', st);
          setActiveTab('repository');
        }}
        onOpenExpiryTab={() => setActiveTab('lifecycle')}
        onFilterSharedVault={() => {
          updateFilter('scope', 'VAULT');
          setActiveTab('repository');
        }}
      />

      {/* 3-Tab Workspace Container */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 pt-3 border-b border-slate-200 bg-slate-50/70 flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('repository')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'repository'
                ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FolderArchive className="w-4 h-4" />
            Kho Tài liệu Minh chứng
            <span className="px-1.5 py-0.25 rounded-full bg-slate-100 text-slate-700 font-mono text-[10.5px]">
              {allEvidences.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('matrix')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'matrix'
                ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Ma trận Đầu mục Quy chuẩn ({summary?.stats.checklist_covered_items ?? 0}/
            {summary?.stats.checklist_total_items ?? 14})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lifecycle')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'lifecycle'
                ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            Hiệu lực Gia hạn & Kho Dùng chung
          </button>
        </div>

        {/* Tab 1 */}
        {activeTab === 'repository' && (
          <>
            <EvidenceVaultFilterBar
              filters={filters}
              hasActiveFilters={hasActiveFilters}
              dossiers={dossiers}
              totalFiltered={filteredEvidences.length}
              totalAll={allEvidences.length}
              onUpdateFilter={updateFilter}
              onReset={resetFilters}
            />
            {isLoading ? (
              <div className="p-8 space-y-3 animate-pulse">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded-xl" />
                ))}
              </div>
            ) : (
              <EvidencesTable
                evidences={filteredEvidences}
                activeRecord={selectedFile}
                viewMode={filters.viewMode}
                currentPage={filters.page}
                pageSize={filters.pageSize}
                hasActiveFilters={hasActiveFilters}
                canUpload={canUpload}
                onSelectRecord={setSelectedFile}
                onPageChange={(p) => updateFilter('page', p)}
                onPageSizeChange={(s) => updateFilter('pageSize', s)}
                onDownload={handleDownload}
                onAttachToDossier={setAttachTarget}
                onResetFilters={resetFilters}
              />
            )}
          </>
        )}

        {/* Tab 2 */}
        {activeTab === 'matrix' && (
          <EvidenceChecklistMatrixTab
            summary={summary}
            allEvidences={allEvidences}
            dossiers={dossiers}
            selectedCriteriaVersionId={selectedCriteriaVersionId}
            onChangeCriteriaVersion={setSelectedCriteriaVersionId}
            matrixApplicationId={matrixApplicationId}
            onChangeMatrixApplication={setMatrixApplicationId}
            canUpload={canUpload}
            canManageSchema={canManageSchema}
            onOpenUploadWithPrefill={(prefill) => {
              setUploadPrefill(prefill);
              setIsAddModalOpen(true);
            }}
            onSelectEvidenceById={handleSelectEvidenceById}
            onOpenSchemaConfig={() => setIsSchemaModalOpen(true)}
          />
        )}

        {/* Tab 3 */}
        {activeTab === 'lifecycle' && (
          <EvidenceExpiryAndReuseTab
            allEvidences={allEvidences}
            canUpload={canUpload}
            canReplace={canReplace}
            onSelectRecord={setSelectedFile}
            onOpenReplaceVersion={setReplaceTarget}
            onOpenAttachToDossier={setAttachTarget}
          />
        )}
      </div>

      {/* Preview & Management Drawer */}
      <EvidencePreviewDrawer
        isOpen={Boolean(selectedFile)}
        onClose={() => setSelectedFile(null)}
        activeRecord={selectedFile}
        canEdit={canUpload}
        canReplace={canReplace}
        canVerify={canVerify}
        onDownload={handleDownload}
        onEditMetadata={setEditTarget}
        onAttachToDossier={setAttachTarget}
        onLinkIndicator={setLinkTarget}
        onUnlinkIndicator={handleUnlinkIndicator}
        onReplaceVersion={setReplaceTarget}
        onVerify={handleVerifyOrOpenReject}
        onDelete={setDeleteTarget}
      />

      {/* Action Modals */}
      <EditEvidenceMetadataModal
        target={editTarget}
        allowedTypes={summary?.allowed_evidence_types ?? ['CERTIFICATE', 'LAB_REPORT', 'PROCESS_PHOTO', 'LEGAL_DOCUMENT']}
        isSubmitting={isActionBusy}
        onClose={() => setEditTarget(null)}
        onSubmit={handleSaveMetadata}
      />

      <ReplaceVersionModal
        target={replaceTarget}
        isSubmitting={isActionBusy}
        onClose={() => setReplaceTarget(null)}
        onSubmit={handleConfirmReplaceVersion}
      />

      <RejectEvidenceModal
        target={rejectTarget}
        isSubmitting={isActionBusy}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />

      <AttachVaultToDossierModal
        target={attachTarget}
        dossiers={dossiers}
        indicators={dynamicIndicators}
        isSubmitting={isActionBusy}
        onClose={() => setAttachTarget(null)}
        onConfirm={handleConfirmAttach}
      />

      <LinkIndicatorModal
        target={linkTarget}
        indicators={dynamicIndicators}
        isSubmitting={isActionBusy}
        onClose={() => setLinkTarget(null)}
        onConfirm={handleConfirmLinkIndicator}
      />

      <EvidenceSchemaConfigModal
        isOpen={isSchemaModalOpen}
        onClose={() => setIsSchemaModalOpen(false)}
        criteriaVersion={summary?.criteria_version ?? null}
        initialItems={summary?.checklist_matrix ?? []}
        isSaving={isActionBusy}
        onSave={async (versionId, items) => {
          try {
            setIsActionBusy(true);
            await saveChecklistSchema(versionId, items);
            showToast('Đã lưu cấu trúc danh mục minh chứng mới theo phiên bản Nghị định!', 'success');
          } catch (err: any) {
            showToast(`Lỗi lưu cấu trúc: ${err?.response?.data?.message || err?.message}`, 'error');
            throw err;
          } finally {
            setIsActionBusy(false);
          }
        }}
      />

      <EvidenceChecklistPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        evidences={filteredEvidences}
        summary={summary}
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <h3 className="text-sm font-black text-slate-900">Xác nhận xóa tài liệu minh chứng</h3>
            <p className="text-slate-600">
              Bạn chắc chắn muốn xóa minh chứng <strong className="text-slate-900">{deleteTarget.name}</strong>? Tài liệu thuộc hồ sơ đã nộp sẽ bị khóa không cho xóa.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isActionBusy}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isActionBusy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isActionBusy ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AddEvidenceModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setUploadPrefill(null);
        }}
        onSubmit={handleUploadOrExtract}
        isSubmitting={isUploading}
        enableTargetSelector
        dossiers={dossiers}
        indicatorOptions={modalIndicatorOptions}
        prefill={uploadPrefill}
        allowedEvidenceTypes={summary?.allowed_evidence_types}
      />
    </div>
  );
};

export default EvidencesPage;
