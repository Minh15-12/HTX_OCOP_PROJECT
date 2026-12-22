import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapPin, Building2, UserCheck, Leaf } from 'lucide-react';
import { CriteriaGroup } from '../../data/ocopQd148Data';
import { UploadedEvidence, WizardFormData } from './wizardTypes';
import { apiClient } from '@/services/apiClient';

interface UseWizardEvidencesProps {
  evidences: UploadedEvidence[];
  onAddEvidence: (newEv: UploadedEvidence | UploadedEvidence[]) => void;
  formData?: WizardFormData;
  defaultIndicatorCode?: string;
  criteriaGroups?: CriteriaGroup[];
}

export function useWizardEvidences({
  evidences,
  onAddEvidence,
  formData,
  defaultIndicatorCode,
  criteriaGroups,
}: UseWizardEvidencesProps) {
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [simulatedCameraActive, setSimulatedCameraActive] = useState<boolean>(false);
  const [uploadTitle, setUploadTitle] = useState<string>('');
  const [uploadCriterion, setUploadCriterion] = useState<string>(defaultIndicatorCode || 'TC-A.1.1');
  const [previewingEvidence, setPreviewingEvidence] = useState<UploadedEvidence | null>(null);

  const [isExtractModalOpen, setIsExtractModalOpen] = useState<boolean>(false);
  const [isVaultModalOpen, setIsVaultModalOpen] = useState<boolean>(false);
  const [vaultSearch, setVaultSearch] = useState<string>('');
  const [vaultEvidences, setVaultEvidences] = useState<any[]>([]);
  const [isLoadingVault, setIsLoadingVault] = useState<boolean>(false);
  const [selectedVaultIds, setSelectedVaultIds] = useState<string[]>([]);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const showNotification = (msg: string, type: 'success' | 'info' = 'success') => {
    setNotification({ message: msg, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const plotCount = formData?.selectedPlots?.length ?? 0;
  const plotArea = formData?.area || 'theo vùng trồng đã chọn';
  const plotLocation = formData?.rawLocation?.split('(')[0]?.trim() || 'CSDL vùng trồng HTX';
  const quotaYield = formData?.yield || 'theo hồ sơ sản lượng thực tế';

  const resolveTargetCode = React.useCallback(
    (fallbackCode: string, metricKey: string, semanticTag: string): string => {
      const flat = criteriaGroups?.flatMap((g) => g.indicators) ?? [];
      if (flat.length === 0) return fallbackCode;
      const byCode = flat.find((i) => i.code === fallbackCode);
      if (byCode) return byCode.code;
      const byMetric = flat.find(
        (i) => i.metricKey === metricKey || i.requiredEvidenceTags?.includes(semanticTag)
      );
      return byMetric?.code ?? flat[0].code;
    },
    [criteriaGroups]
  );

  const extractionSources = useMemo(
    () => [
      {
        id: 'FARM_PLOT',
        title: `Báo cáo số hóa vùng trồng ${plotLocation}${plotCount > 0 ? ` & ${plotCount} thửa đất` : ''} (Mẫu 01-PUC)`,
        criterionCode: resolveTargetCode('TC-A.1.1', 'FARM_PLOT_OR_LAND_USE', 'RAW_MATERIAL_REGION'),
        category: 'Vùng nguyên liệu',
        description: `Trích xuất dữ liệu vùng trồng (${plotArea}) và danh mục thửa đất canh tác VietGAP từ CSDL khi lưu hồ sơ.`,
        icon: MapPin,
        badge: 'Mẫu 01-PUC',
        filePrefix: 'farm_plots_puc_evidence',
      },
      {
        id: 'MEMBER_CHAIN',
        title: `Báo cáo chuỗi liên kết thu mua & sản lượng thu hoạch (${quotaYield})`,
        criterionCode: resolveTargetCode('TC-A.3.1', 'SUPPLY_CONTRACT', 'VALUE_CHAIN_LINKAGE'),
        category: 'Liên kết chuỗi & Thanh toán',
        description: `Trích xuất hợp đồng liên kết chuỗi giá trị và phiếu thu hoạch thực tế (${quotaYield}) từ CSDL HTX.`,
        icon: Building2,
        badge: 'Liên kết chuỗi',
        filePrefix: 'member_chain_evidence',
      },
      {
        id: 'MEMBER_LIST',
        title: 'Báo cáo số hóa tỷ lệ sử dụng lao động địa phương (tính từ sổ xã viên ACTIVE)',
        criterionCode: resolveTargetCode('TC-A.2.1', 'MEMBER_LIST_OR_LABOR_CONTRACT', 'LOCAL_LABOR'),
        category: 'Lao động địa phương',
        description: 'Đối soát địa chỉ thường trú của thành viên ACTIVE toàn HTX theo bộ tiêu chí OCOP hiện hành.',
        icon: UserCheck,
        badge: 'Theo Sổ Xã Viên',
        filePrefix: 'local_labor_evidence',
      },
      {
        id: 'PHI_JOURNAL',
        title: 'Sổ nhật ký canh tác điện tử & Báo cáo kiểm soát thời gian cách ly (PHI)',
        criterionCode: resolveTargetCode('TC-C.2.2', 'PHI_LOG', 'PHI_COMPLIANCE'),
        category: 'An toàn ATTP & VietGAP',
        description:
          'Trích xuất nhật ký canh tác hợp lệ (loại trừ bản ghi REJECTED) và đối soát vi phạm PHI theo VietGAP TCVN 11892-1:2017.',
        icon: Leaf,
        badge: 'Chuẩn VietGAP',
        filePrefix: 'phi_journal_evidence',
      },
    ],
    [plotCount, plotArea, plotLocation, quotaYield, resolveTargetCode]
  );

  useEffect(() => {
    if (isVaultModalOpen) {
      loadVaultEvidences();
    }
  }, [isVaultModalOpen]);

  const loadVaultEvidences = async () => {
    try {
      setIsLoadingVault(true);
      const res: any = await apiClient.get('/ocop/evidences');
      const list = res.data?.data || res.data || [];
      setVaultEvidences(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load vault evidences from backend API:', err);
      setVaultEvidences([]);
    } finally {
      setIsLoadingVault(false);
    }
  };

  const handleExtractFromHTX = (typeId?: string) => {
    const targets = typeId ? extractionSources.filter((s) => s.id === typeId) : extractionSources;
    const newItems: UploadedEvidence[] = [];

    targets.forEach((src) => {
      const exists = evidences.some((e) => e.criterionCode === src.criterionCode && e.extractedType === src.id);
      if (exists) return;

      let extractedData: any = undefined;
      if ((src.id === 'FARM_PLOT' || src.id === 'MEMBER_CHAIN') && formData?.selectedPlots?.length) {
        extractedData = { plots: formData.selectedPlots };
      }

      newItems.push({
        id: `PENDING-EXTRACT-${src.id}`,
        title: src.title,
        criterionCode: src.criterionCode,
        category: src.category,
        fileName: `${src.filePrefix}_pending.pdf`,
        fileSize: 'Chờ tạo PDF trên máy chủ',
        sha256: 'PENDING_SERVER_SHA256',
        status: 'Chờ duyệt',
        sourceType: 'AUTO_EXTRACTED',
        extractedType: src.id as any,
        extractedData,
        uploadedAt: new Date().toLocaleString('vi-VN'),
      });
    });

    if (newItems.length > 0) {
      onAddEvidence(newItems);
    }

    setIsExtractModalOpen(false);
    if (newItems.length > 0) {
      showNotification(
        `Đã đưa ${newItems.length} nguồn dữ liệu HTX vào hàng đợi trích xuất PDF & băm SHA-256 thật khi lưu hồ sơ!`
      );
    } else {
      showNotification('Tất cả tài liệu được chọn đã có trong danh sách minh chứng.', 'info');
    }
  };

  const handleAttachFromVault = () => {
    if (selectedVaultIds.length === 0) return;

    let addedCount = 0;
    selectedVaultIds.forEach((vId) => {
      const item = vaultEvidences.find((x) => x.id === vId);
      if (!item || evidences.some((e) => e.id === item.id)) return;

      const indCode = item.indicators?.[0]?.code || 'TC-A.1.1';
      const curVer = item.current_version;

      onAddEvidence({
        id: item.id,
        title: item.title || curVer?.file_name || 'Tài liệu từ kho minh chứng',
        criterionCode: indCode,
        category: item.evidence_type || 'Kho minh chứng',
        fileName: curVer?.file_name || `${item.id}.pdf`,
        fileSize: curVer?.file_size
          ? `${Math.round((curVer.file_size / 1024 / 1024) * 10) / 10} MB`
          : '—',
        sha256: curVer?.checksum || 'PENDING_SERVER_SHA256',
        status: 'Hợp lệ',
        sourceType: 'VAULT_PICK',
        uploadedAt: new Date().toLocaleString('vi-VN'),
      });
      addedCount++;
    });

    setIsVaultModalOpen(false);
    setSelectedVaultIds([]);
    showNotification(`Đã đính kèm ${addedCount} tài liệu từ Kho minh chứng số!`);
  };

  const handleRealFileSelect = (e: React.ChangeEvent<HTMLInputElement>, isCamera: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const title =
      uploadTitle.trim() ||
      file.name.replace(/\.[^.]+$/, '') ||
      (isCamera ? 'Ảnh hiện trường OCOP' : 'Tài liệu minh chứng OCOP');
    const sizeMb = file.size / 1024 / 1024;
    const fileSizeStr =
      sizeMb >= 0.1 ? `${sizeMb.toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;

    onAddEvidence({
      id: `EV-${Date.now().toString().slice(-4)}-${Math.random().toString(36).slice(2, 5)}`,
      title,
      criterionCode: uploadCriterion,
      category: isCamera ? 'Ảnh hiện trường' : 'Tài liệu số',
      fileName: file.name,
      fileSize: fileSizeStr,
      sha256: 'PENDING_SERVER_SHA256',
      status: 'Chờ duyệt',
      sourceType: 'UPLOAD',
      previewUrl,
      mimeType: file.type,
      file,
      uploadedAt: new Date().toLocaleString('vi-VN'),
    });

    setUploadTitle('');
    setIsUploading(false);
    setSimulatedCameraActive(false);
    e.target.value = '';
    showNotification(
      'Đã đính kèm tệp minh chứng thật! Tệp sẽ được tải lên và băm SHA-256 trên máy chủ khi lưu hồ sơ.'
    );
  };

  return {
    isUploading,
    setIsUploading,
    simulatedCameraActive,
    setSimulatedCameraActive,
    uploadTitle,
    setUploadTitle,
    uploadCriterion,
    setUploadCriterion,
    previewingEvidence,
    setPreviewingEvidence,
    isExtractModalOpen,
    setIsExtractModalOpen,
    isVaultModalOpen,
    setIsVaultModalOpen,
    vaultSearch,
    setVaultSearch,
    vaultEvidences,
    isLoadingVault,
    selectedVaultIds,
    setSelectedVaultIds,
    notification,
    setNotification,
    fileInputRef,
    cameraInputRef,
    extractionSources,
    handleExtractFromHTX,
    handleAttachFromVault,
    handleRealFileSelect,
  };
}
