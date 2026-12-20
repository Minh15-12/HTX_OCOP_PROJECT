import { useState, useMemo, useCallback, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/services/apiClient';
import { ocopServiceFull } from '@/services/ocopService';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import {
  EvidenceRecord,
  EvidenceVaultSummaryData,
  DynamicChecklistSlot,
} from '../components/evidences/evidenceTypes';

export interface EvidenceFilterState {
  search: string;
  scope: 'ALL' | 'VAULT' | string; // 'ALL' | 'VAULT' | dossier applicationId
  status: 'ALL' | 'VALID' | 'PENDING' | 'REJECTED';
  expiry: 'ALL' | 'EXPIRED' | 'EXPIRING_SOON' | 'NEEDS_RENEWAL' | 'VALID';
  sourceMode: 'ALL' | 'MANUAL' | 'AUTO_EXTRACT';
  category: string;
  viewMode: 'table' | 'grid';
  page: number;
  pageSize: number;
}

const DEFAULT_FILTERS: EvidenceFilterState = {
  search: '',
  scope: 'ALL',
  status: 'ALL',
  expiry: 'ALL',
  sourceMode: 'ALL',
  category: 'ALL',
  viewMode: 'table',
  page: 1,
  pageSize: 10,
};

const resolveFormatFromMimeOrName = (
  mimeType?: string | null,
  fileName?: string | null
): 'PDF' | 'JPG' | 'PNG' | 'DOCX' => {
  const mime = (mimeType || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  if (mime.includes('png') || name.endsWith('.png')) return 'PNG';
  if (mime.includes('jpeg') || mime.includes('jpg') || name.endsWith('.jpg') || name.endsWith('.jpeg')) {
    return 'JPG';
  }
  if (mime.includes('wordprocessingml') || mime.includes('msword') || name.endsWith('.docx') || name.endsWith('.doc')) {
    return 'DOCX';
  }
  return 'PDF';
};

export const mapApiEvidenceToRecord = (e: any, index: number): EvidenceRecord => {
  const currentVer = e.current_version;
  const sizeBytes = Number(e.file_size_bytes ?? currentVer?.file_size ?? 0);
  const sizeStr =
    e.file_size ||
    (sizeBytes > 1024 * 1024
      ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : sizeBytes > 0
        ? `${Math.max(1, Math.round(sizeBytes / 1024))} KB`
        : '0 KB');

  const isVerified = e.status === 'VERIFIED';
  const isRejected = e.status === 'REJECTED';
  const sourceUpper = String(e.source_type || 'UPLOAD').toUpperCase();
  const isAutoExtracted = !['UPLOAD', 'FILE_UPLOAD', 'MANUAL', 'VAULT_ATTACH'].includes(sourceUpper);

  const rawIndicators = Array.isArray(e.indicators) ? e.indicators : [];
  const indicators = rawIndicators
    .map((ind: any) => ({
      id: String(ind.id || ind.code || ''),
      code: String(ind.code || ''),
      name: ind.name || '',
    }))
    .filter((ind: any) => Boolean(ind.code));

  const fileName = e.file_name || currentVer?.file_name || e.title || `Minh_chung_${index + 1}.pdf`;
  const mimeType = e.mime_type || currentVer?.mime_type || null;

  const uploaderName =
    e.uploaded_by_name ||
    currentVer?.uploader?.full_name ||
    (isAutoExtracted ? 'Trích xuất hệ thống HTX' : 'Không rõ người tải');

  return {
    stt: index + 1,
    id: String(e.id),
    name: e.title || fileName,
    category: e.category_label || 'Hồ sơ pháp lý',
    categoryCode: e.category || 'LEGAL',
    criterionCode: indicators[0]?.code || e.criterion_code || null,
    indicators,
    dossierCode: e.application?.application_number || e.application?.code || (e.application_id ? `HS-${String(e.application_id).slice(0, 6)}` : ''),
    productName: e.application?.product_name || null,
    size: sizeStr,
    sizeBytes,
    format: resolveFormatFromMimeOrName(mimeType, fileName),
    mimeType,
    checksum: e.checksum || e.file_hash || currentVer?.checksum || '',
    status: isVerified ? 'VALID' : isRejected ? 'REJECTED' : 'PENDING',
    statusLabel: isVerified ? 'Đã thẩm định' : isRejected ? 'Bị từ chối' : 'Chờ thẩm định',
    uploadDate: currentVer?.uploaded_at
      ? new Date(currentVer.uploaded_at).toLocaleString('vi-VN')
      : e.created_at
        ? new Date(e.created_at).toLocaleString('vi-VN')
        : '',
    uploader: uploaderName,
    uploaderUsername: e.uploaded_by_username || currentVer?.uploader?.username || null,
    sourceType: e.source_type,
    isAutoExtracted,
    fileName,
    extractedSnapshot: currentVer?.extracted_snapshot || null,
    downloadUrl: `/api/v1/ocop/evidences/${e.id}/download`,
    evidenceType: e.evidence_type,
    semanticTag: e.semantic_tag ?? null,
    legalReference: e.legal_reference ?? null,
    metadata: e.metadata && typeof e.metadata === 'object' ? e.metadata : null,
    isSharedVault: Boolean(e.is_shared_vault || !e.application_id),
    reusedCount: Number(e.reused_count ?? 0),
    applicationId: e.application_id ?? null,
    applicationStatus: e.application?.status ?? null,
    validFrom: e.valid_from ?? null,
    validTo: e.valid_to ?? null,
    expiryStatus: e.expiry_status ?? 'NO_EXPIRY',
    daysUntilExpiry: e.days_until_expiry !== undefined && e.days_until_expiry !== null ? Number(e.days_until_expiry) : null,
    rejectionReason: e.rejection_reason ?? null,
    versionsCount: Number(e.versions_count ?? (Array.isArray(e.versions) ? e.versions.length : 1)),
    versions: Array.isArray(e.versions) ? e.versions : undefined,
    rawModel: e,
  };
};

export function useEvidencesVaultData() {
  const { activeCooperative } = useTenantContextStore();
  const { hasPermission, hasRole } = useAuthStore();

  const [filters, setFilters] = useState<EvidenceFilterState>(DEFAULT_FILTERS);
  const [selectedCriteriaVersionId, setSelectedCriteriaVersionId] = useState<string>('');
  const [matrixApplicationId, setMatrixApplicationId] = useState<string>('');

  // RBAC flags matching SystemReferenceSeeder & EvidenceController
  const canUpload =
    hasPermission(['OCOP_EVIDENCE.UPLOAD', 'OCOP_APPLICATION.UPDATE', 'OCOP.CREATE', 'OCOP.UPDATE']) ||
    hasRole(['SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'OCOP_PREPARER']);
  const canReplace =
    hasPermission(['OCOP_EVIDENCE.REPLACE', 'OCOP_EVIDENCE.UPLOAD', 'OCOP_APPLICATION.UPDATE']) ||
    hasRole(['SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'OCOP_PREPARER']);
  const canVerify =
    hasPermission(['OCOP_EVIDENCE.VERIFY']) ||
    hasRole(['SYSTEM_ADMIN', 'HTX_OWNER', 'RECEIVING_REVIEWER', 'EVIDENCE_REVIEWER']);
  const canManageSchema =
    hasPermission(['OCOP_CRITERIA.MANAGE', 'SYSTEM.SETTINGS.MANAGE']) ||
    hasRole(['SYSTEM_ADMIN', 'CRITERIA_ADMIN', 'HTX_OWNER']);

  const evidencesQuery = useQuery({
    queryKey: ['ocop-evidences-list', 'vault-hub', activeCooperative?.id],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/evidences');
      const raw = res.data?.data || res.data || [];
      return Array.isArray(raw) ? raw.map(mapApiEvidenceToRecord) : [];
    },
    retry: (count, err: any) => (err?.response?.status === 403 ? false : count < 1),
  });

  const summaryQuery = useQuery({
    queryKey: [
      'ocop-evidences-summary',
      activeCooperative?.id,
      matrixApplicationId || null,
      selectedCriteriaVersionId || null,
    ],
    queryFn: async (): Promise<EvidenceVaultSummaryData> => {
      const params: Record<string, string> = {};
      if (matrixApplicationId) params.application_id = matrixApplicationId;
      if (selectedCriteriaVersionId) params.criteria_version_id = selectedCriteriaVersionId;
      const res: any = await apiClient.get('/ocop/evidences/summary', { params });
      return res.data?.data || res.data || res;
    },
    retry: (count, err: any) => (err?.response?.status === 403 ? false : count < 1),
  });

  const dossiersQuery = useQuery({
    queryKey: ['ocop-dossiers-for-vault', activeCooperative?.id],
    queryFn: () => ocopServiceFull.getDossiersList(),
    staleTime: 60_000,
  });

  const dossiers = dossiersQuery.data ?? [];

  const allEvidences: EvidenceRecord[] = useMemo(() => {
    const raw = evidencesQuery.data ?? [];
    if (dossiers.length === 0) return raw;
    const dossierById = new Map(dossiers.map((d) => [d.id, d]));
    return raw.map((ev) => {
      if (!ev.applicationId) return ev;
      const d = dossierById.get(ev.applicationId);
      if (!d) return ev;
      const isShortHexCode = !ev.dossierCode || /^HS-[0-9a-f]{6}$/i.test(ev.dossierCode);
      return {
        ...ev,
        productName: ev.productName || d.productName || null,
        dossierCode: isShortHexCode ? d.productName || d.code || ev.dossierCode : ev.dossierCode,
      };
    });
  }, [evidencesQuery.data, dossiers]);

  const updateFilter = useCallback(
    <K extends keyof EvidenceFilterState>(key: K, value: EvidenceFilterState[K]) => {
      setFilters((prev) => ({
        ...prev,
        [key]: value,
        page: key === 'page' ? (value as number) : 1,
      }));
    },
    []
  );

  const resetFilters = useCallback(() => {
    setFilters((prev) => ({ ...DEFAULT_FILTERS, viewMode: prev.viewMode }));
  }, []);

  useEffect(() => {
    setFilters((prev) => ({ ...prev, page: 1 }));
  }, [activeCooperative?.id]);

  const filteredEvidences = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return allEvidences.filter((e) => {
      if (q) {
        const hit =
          e.name.toLowerCase().includes(q) ||
          (e.dossierCode || '').toLowerCase().includes(q) ||
          (e.productName || '').toLowerCase().includes(q) ||
          (e.checksum || '').toLowerCase().includes(q) ||
          (e.semanticTag || '').toLowerCase().includes(q) ||
          (e.legalReference || '').toLowerCase().includes(q) ||
          e.indicators.some((i) => i.code.toLowerCase().includes(q));
        if (!hit) return false;
      }

      if (filters.scope === 'VAULT' && !e.isSharedVault) return false;
      if (filters.scope !== 'ALL' && filters.scope !== 'VAULT' && e.applicationId !== filters.scope) {
        return false;
      }

      if (filters.status !== 'ALL' && e.status !== filters.status) return false;

      if (filters.expiry === 'EXPIRED' && e.expiryStatus !== 'EXPIRED') return false;
      if (filters.expiry === 'EXPIRING_SOON' && e.expiryStatus !== 'EXPIRING_SOON') return false;
      if (
        filters.expiry === 'NEEDS_RENEWAL' &&
        e.expiryStatus !== 'EXPIRED' &&
        e.expiryStatus !== 'EXPIRING_SOON'
      ) {
        return false;
      }
      if (filters.expiry === 'VALID' && e.expiryStatus !== 'VALID') return false;

      if (filters.sourceMode === 'AUTO_EXTRACT' && !e.isAutoExtracted) return false;
      if (filters.sourceMode === 'MANUAL' && e.isAutoExtracted) return false;

      if (filters.category !== 'ALL' && e.categoryCode !== filters.category) return false;

      return true;
    });
  }, [allEvidences, filters]);

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.scope !== 'ALL' ||
      filters.status !== 'ALL' ||
      filters.expiry !== 'ALL' ||
      filters.sourceMode !== 'ALL' ||
      filters.category !== 'ALL'
  );

  const refetchAll = useCallback(() => {
    evidencesQuery.refetch();
    summaryQuery.refetch();
  }, [evidencesQuery, summaryQuery]);

  const saveChecklistSchema = useCallback(
    async (versionId: string, items: Partial<DynamicChecklistSlot>[]) => {
      const res: any = await apiClient.put(
        `/ocop/criteria-versions/${versionId}/evidence-checklist-schema`,
        { items }
      );
      await summaryQuery.refetch();
      return res.data?.data || res.data;
    },
    [summaryQuery]
  );

  return {
    allEvidences,
    filteredEvidences,
    summary: summaryQuery.data ?? null,
    dossiers,
    filters,
    hasActiveFilters,
    selectedCriteriaVersionId,
    setSelectedCriteriaVersionId,
    matrixApplicationId,
    setMatrixApplicationId,
    isLoading: evidencesQuery.isLoading,
    isFetching: evidencesQuery.isFetching || summaryQuery.isFetching,
    isLoadingSummary: summaryQuery.isLoading,
    error: evidencesQuery.error as any,
    canUpload,
    canReplace,
    canVerify,
    canManageSchema,
    updateFilter,
    resetFilters,
    refetchAll,
    saveChecklistSchema,
  };
}
