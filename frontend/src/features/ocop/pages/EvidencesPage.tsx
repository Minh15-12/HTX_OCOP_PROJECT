import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Plus, Loader2, AlertCircle } from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import { EvidenceRecord } from '../components/evidences/evidenceTypes';
import { EvidenceKpiCards } from '../components/evidences/EvidenceKpiCards';
import { EvidencesTable } from '../components/evidences/EvidencesTable';
import { EvidencePreviewDrawer } from '../components/evidences/EvidencePreviewDrawer';
import { EvidenceFeatureCards } from '../components/evidences/EvidenceFeatureCards';
import { AddEvidenceModal } from '../components/AddEvidenceModal';
import { useToast } from '@/components/ui/ToastNotification';
import { ocopServiceFull } from '@/services/ocopService';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { ALL_INDICATORS } from '../data/ocopQd148Data';

export const EvidencesPage: React.FC = () => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();
  const [search, setSearch] = useState<string>('');
  const [activeTabCategory, setActiveTabCategory] = useState<string>('ALL');
  const [selectedFile, setSelectedFile] = useState<EvidenceRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [linkingTarget, setLinkingTarget] = useState<EvidenceRecord | null>(null);
  const [linkingIndicatorCode, setLinkingIndicatorCode] = useState<string>('TC-A.1.1');
  const [isLinking, setIsLinking] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(5);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [deleteTarget, setDeleteTarget] = useState<EvidenceRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const {
    data: apiEvidencesData = [],
    isLoading,
    error: evidencesError,
    refetch,
  } = useQuery({
    queryKey: ['ocop-evidences-list', activeCooperative?.id],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/evidences');
      return res.data?.data || res.data || [];
    },
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeTabCategory]);

  // Map API evidences strictly without silent mock fallback
  const displayEvidences: EvidenceRecord[] = Array.isArray(apiEvidencesData)
    ? apiEvidencesData.map((e: any, index: number) => {
        const currentVer = e.current_version;
        const sizeBytes = currentVer?.file_size || 0;
        const sizeStr =
          sizeBytes > 1024 * 1024
            ? (sizeBytes / (1024 * 1024)).toFixed(1) + ' MB'
            : (sizeBytes / 1024).toFixed(0) + ' KB';

        let category = 'Pháp lý chủ thể';
        if (
          e.evidence_type === 'LAB_REPORT' ||
          e.title?.includes('QUATEST') ||
          e.title?.includes('Pasteur')
        ) {
          category = 'Chất lượng & ATTP';
        } else if (
          e.evidence_type === 'PROCESS_PHOTO' ||
          e.title?.includes('Bao bì') ||
          e.title?.includes('Mã vạch') ||
          e.title?.includes('GS1')
        ) {
          category = 'Bao bì & Truy xuất';
        } else if (
          e.title?.includes('Hợp đồng') ||
          e.title?.includes('bao tiêu') ||
          e.title?.includes('Phân phối')
        ) {
          category = 'Thị trường tiêu thụ';
        } else if (e.evidence_type === 'CERTIFICATE') {
          category = 'Chứng nhận tiêu chuẩn';
        }

        const isVerified = e.status === 'VERIFIED';
        const isRejected = e.status === 'REJECTED';

        const genuineChecksum =
          e.checksum ||
          e.file_hash ||
          currentVer?.checksum ||
          '';

        return {
          stt: index + 1,
          id: e.id,
          name: e.title || currentVer?.file_name || `Minh_chứng_${index + 1}.pdf`,
          category,
          criterionCode: e.criterion_code || e.indicators?.[0]?.code || 'TC-A.1.1',
          dossierCode: e.application?.code || e.application?.application_number || 'OCOP-DOSSIER',
          size: sizeStr,
          format: (currentVer?.mime_type === 'image/jpeg' ? 'JPG' : 'PDF') as
            | 'PDF'
            | 'JPG'
            | 'PNG'
            | 'DOCX',
          checksum: genuineChecksum,
          status: (isVerified ? 'VALID' : isRejected ? 'REJECTED' : 'PENDING') as
            | 'VALID'
            | 'PENDING'
            | 'EXPIRING'
            | 'REJECTED',
          statusLabel: isVerified ? 'Đã thẩm định' : isRejected ? 'Bị từ chối' : 'Chờ duyệt',
          uploadDate: currentVer?.uploaded_at
            ? new Date(currentVer.uploaded_at).toLocaleString('vi-VN')
            : (e.created_at ? new Date(e.created_at).toLocaleString('vi-VN') : ''),
          uploader: e.uploaded_by_name || currentVer?.uploaded_by_name || 'Cán bộ HTX',
          sourceType: e.source_type,
          fileName: currentVer?.file_name || e.title,
          extractedSnapshot: currentVer?.extracted_snapshot || null,
          downloadUrl: `/api/v1/ocop/evidences/${e.id}/download`,
          evidenceType: e.evidence_type,
          isSharedVault: Boolean(e.is_shared_vault || !e.application_id),
          applicationId: e.application_id ?? null,
          applicationStatus: e.application?.status ?? null,
          validFrom: e.valid_from ?? null,
          validTo: e.valid_to ?? null,
          expiryStatus: e.expiry_status ?? 'NO_EXPIRY',
          rejectionReason: e.rejection_reason ?? null,
          versionsCount: e.versions_count ?? (Array.isArray(e.versions) ? e.versions.length : 1),
          versions: Array.isArray(e.versions) ? e.versions : undefined,
          rawModel: e,
        };
      })
    : [];

  const activeRecord = selectedFile;

  const filteredEvidences = displayEvidences.filter((e) => {
    const matchesSearch =
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.dossierCode.toLowerCase().includes(search.toLowerCase());
    const matchesCategory =
      activeTabCategory === 'ALL'
        ? true
        : activeTabCategory === 'VAULT'
        ? Boolean(e.isSharedVault)
        : activeTabCategory === 'EXPIRING'
        ? e.expiryStatus === 'EXPIRING_SOON' || e.expiryStatus === 'EXPIRED'
        : e.category.includes(activeTabCategory);
    return matchesSearch && matchesCategory;
  });

  const totalCount = displayEvidences.length;
  const validCount = displayEvidences.filter((e) => e.status === 'VALID').length;
  const pendingCount = displayEvidences.filter((e) => e.status === 'PENDING').length;
  const rejectedCount = displayEvidences.filter((e) => e.status === 'REJECTED').length;
  const expiringCount = displayEvidences.filter((e) => e.expiryStatus === 'EXPIRING_SOON').length;
  const expiredCount = displayEvidences.filter((e) => e.expiryStatus === 'EXPIRED').length;

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-500 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        <span className="text-sm font-semibold">Đang tải kho tài liệu minh chứng số...</span>
      </div>
    );
  }

  if (evidencesError) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between gap-4 text-rose-800">
        <div className="flex items-center gap-3 text-sm font-bold">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>
            Không thể tải danh sách minh chứng số OCOP từ máy chủ ({(evidencesError as any)?.message || 'Lỗi kết nối'}).
          </span>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl bg-white border border-rose-300 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const handleDownload = async (item: EvidenceRecord) => {
    try {
      showToast(`Đang tạo liên kết bảo mật tải tài liệu [${item.name}]...`);
      const res: any = await apiClient.get(`/ocop/evidences/${item.id}/download`);
      const downloadUrl = res.data?.data?.signed_url || res.data?.signed_url || res.data?.data?.url || res.data?.url;
      if (downloadUrl) {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        showToast('Máy chủ không trả về liên kết tải có chữ ký. Vui lòng thử lại.', 'error');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.message || err?.message || 'lỗi không xác định';
      showToast(`Không thể tải tài liệu${status ? ` (HTTP ${status})` : ''}: ${detail}`, 'error');
    }
  };

  const handleUploadEvidence = async (data: {
    indicatorCode: string;
    title: string;
    evidenceType: 'CERTIFICATE' | 'LAB_REPORT' | 'PROCESS_PHOTO' | 'LEGAL_DOCUMENT';
    file?: File;
    sourceType?: string;
    sourceRef?: string;
    productionUnitId?: string;
    cropSeasonId?: string;
    dateFrom?: string;
    dateTo?: string;
    validFrom?: string;
    validTo?: string;
  }) => {
    try {
      setIsUploading(true);
      if (data.sourceType === 'FILE_UPLOAD' && data.file) {
        const formData = new FormData();
        formData.append('file', data.file);
        formData.append('title', data.title);
        formData.append('evidence_type', data.evidenceType);
        if (data.validFrom) formData.append('valid_from', data.validFrom);
        if (data.validTo) formData.append('valid_to', data.validTo);

        const res: any = await apiClient.post('/ocop/evidences', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        const newEvidenceId = res.data?.data?.id || res.data?.id;

        if (newEvidenceId && data.indicatorCode) {
          try {
            await apiClient.post(`/ocop/evidences/${newEvidenceId}/links`, {
              indicator_id: data.indicatorCode,
            });
          } catch (linkErr) {
            console.warn('Auto link indicator notice:', linkErr);
          }
        }

        showToast(`Tải lên minh chứng [${data.title}] thành công với mã băm SHA-256 an toàn!`);
      } else {
        // Auto extract from genuine HTX database into the latest editable draft dossier
        const appRes: any = await apiClient.get('/ocop/applications');
        const apps = appRes.data?.data || appRes.data || [];
        const draftApp = apps.find(
          (a: any) =>
            !a.status ||
            ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION'].includes(a.status)
        );
        const targetAppId = draftApp?.id;

        if (!targetAppId) {
          showToast(
            'Không có hồ sơ OCOP ở trạng thái Bản nháp/Cần bổ sung để trích xuất. Vui lòng tạo hồ sơ mới trước.',
            'error'
          );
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

        showToast(`Đã trích xuất thành công minh chứng số hóa [${data.title}] với mã băm SHA-256 tamper-evident!`);
      }

      setIsAddModalOpen(false);
      refetch();
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Lỗi khi tải lên minh chứng';
      showToast(`Lỗi: ${errorMsg}`, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleReplaceVersion = (item: EvidenceRecord) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.jpg,.jpeg,.png';
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast(`Đang tải lên phiên bản mới cho [${item.name}]...`);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('replacement_reason', 'Cập nhật tài liệu phiên bản mới');

        await apiClient.post(`/ocop/evidences/${item.id}/versions`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        showToast(`Cập nhật phiên bản mới cho [${item.name}] thành công!`);
        refetch();
      } catch (err: any) {
        const errMsg = err?.message || err?.response?.data?.message || 'Lỗi cập nhật';
        showToast(`Lỗi cập nhật phiên bản: ${errMsg}`, 'error');
      }
    };
    input.click();
  };

  const handleVerifyEvidence = async (item: EvidenceRecord, status: 'VERIFIED' | 'REJECTED') => {
    try {
      await ocopServiceFull.verifyEvidence(item.id, {
        status,
        verification_note: status === 'VERIFIED' ? 'Đã thẩm định hợp lệ' : 'Từ chối minh chứng chưa đạt yêu cầu',
      });
      showToast(status === 'VERIFIED' ? `Đã duyệt minh chứng [${item.name}]` : `Đã từ chối minh chứng [${item.name}]`);
      setSelectedFile(null);
      refetch();
    } catch (err: any) {
      showToast(`Lỗi thẩm định: ${err?.message || err?.response?.data?.message || 'Không thể cập nhật'}`, 'error');
    }
  };

  const handleConfirmLinkIndicator = async () => {
    if (!linkingTarget || !linkingIndicatorCode) return;
    try {
      setIsLinking(true);
      await ocopServiceFull.linkEvidence(linkingTarget.id, linkingIndicatorCode);
      showToast(`Đã liên kết minh chứng [${linkingTarget.name}] với chỉ tiêu ${linkingIndicatorCode}!`);
      setLinkingTarget(null);
      refetch();
    } catch (err: any) {
      showToast(`Lỗi liên kết chỉ tiêu: ${err?.message || err?.response?.data?.message || 'Không thể liên kết'}`, 'error');
    } finally {
      setIsLinking(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeleting(true);
      await ocopServiceFull.deleteEvidence(deleteTarget.id);
      showToast(`Đã xóa minh chứng [${deleteTarget.name}] thành công!`);
      setDeleteTarget(null);
      setSelectedFile(null);
      refetch();
    } catch (err: any) {
      showToast(`Lỗi khi xóa minh chứng: ${err?.message || err?.response?.data?.message || 'Không thể xóa'}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5 pb-20 animate-fade-in text-slate-800">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Kho minh chứng số
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Quản lý và lưu trữ tập trung tất cả các tài liệu minh chứng phục vụ đánh giá, phân hạng
            OCOP.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition-all active:scale-98 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-sm transition-all shrink-0 active:scale-98 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" /> Tải lên tài liệu
          </button>
        </div>
      </div>

      {/* 4 KPI Top Stat Cards */}
      <EvidenceKpiCards
        totalCount={totalCount}
        validCount={validCount}
        pendingCount={pendingCount}
        rejectedCount={rejectedCount}
      />

      {/* Full-Width Evidence Table & Feature Cards */}
      <div className="space-y-6">
        <EvidencesTable
          evidences={filteredEvidences}
          allEvidences={displayEvidences}
          activeRecord={activeRecord}
          onSelectRecord={(item) => setSelectedFile(item)}
          search={search}
          setSearch={setSearch}
          activeTabCategory={activeTabCategory}
          setActiveTabCategory={setActiveTabCategory}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          pageSize={pageSize}
          setPageSize={setPageSize}
          onDownload={(item) => handleDownload(item)}
          onPreview={(item) => setSelectedFile(item)}
        />

        {/* Bottom 4 Feature Cards */}
        <EvidenceFeatureCards
          expiringCount={expiringCount}
          expiredCount={expiredCount}
          onFilterExpiring={() => {
            setActiveTabCategory('EXPIRING');
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Slide-over Evidence Preview Drawer */}
      <EvidencePreviewDrawer
        isOpen={Boolean(selectedFile)}
        onClose={() => setSelectedFile(null)}
        activeRecord={activeRecord}
        onDownload={(item) => handleDownload(item)}
        onLinkIndicator={(item) => {
          setLinkingIndicatorCode(item.criterionCode || 'TC-A.1.1');
          setLinkingTarget(item);
        }}
        onReplaceVersion={(item) => handleReplaceVersion(item)}
        onVerify={(item, status) => handleVerifyEvidence(item, status)}
        onDelete={(item) => setDeleteTarget(item)}
      />

      {/* Delete Evidence Confirmation Modal */}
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
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Evidence to Indicator Modal */}
      {linkingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <h3 className="text-sm font-black text-slate-900">
              Liên kết Minh chứng với Chỉ tiêu OCOP
            </h3>
            <p className="text-slate-600">
              Minh chứng: <strong className="text-slate-900">{linkingTarget.name}</strong>
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chọn chỉ tiêu QĐ 148 (*)</label>
              <select
                value={linkingIndicatorCode}
                onChange={(e) => setLinkingIndicatorCode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-bold text-slate-800"
              >
                {ALL_INDICATORS.map((ind) => (
                  <option key={ind.code} value={ind.code}>
                    {ind.code} - {ind.criterionName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setLinkingTarget(null)}
                disabled={isLinking}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmLinkIndicator}
                disabled={isLinking}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isLinking ? 'Đang liên kết...' : 'Xác nhận liên kết'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Evidence Modal with Dual-tab Manual & Auto Cross-Reference */}
      <AddEvidenceModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleUploadEvidence}
        isSubmitting={isUploading}
      />
    </div>
  );
};

export default EvidencesPage;
