export interface EvidenceLinkedIndicator {
  id: string;
  code: string;
  name?: string;
}

export interface EvidenceVersionItem {
  id: string;
  version_number: number;
  file_name: string;
  file_size?: number;
  mime_type?: string;
  checksum?: string;
  status?: string;
  uploaded_by?: string;
  uploader?: { id?: string; full_name?: string; username?: string } | null;
  uploaded_at?: string;
  replacement_reason?: string | null;
}

export interface EvidenceRecord {
  stt: number;
  id: string;
  name: string;
  category: string;
  categoryCode?: string;
  dossierCode: string;
  productName?: string | null;
  size: string;
  sizeBytes?: number;
  format: 'PDF' | 'JPG' | 'PNG' | 'DOCX';
  mimeType?: string | null;
  checksum: string;
  status: 'VALID' | 'PENDING' | 'EXPIRING' | 'REJECTED';
  statusLabel: string;
  uploadDate: string;
  uploader: string;
  uploaderUsername?: string | null;
  sourceType?: string;
  isAutoExtracted?: boolean;
  criterionCode?: string | null;
  indicators: EvidenceLinkedIndicator[];
  rawModel?: any;
  extractedSnapshot?: any;
  downloadUrl?: string;
  fileName?: string;
  evidenceType?: string;
  semanticTag?: string | null;
  legalReference?: string | null;
  metadata?: Record<string, any> | null;
  isSharedVault?: boolean;
  reusedCount?: number;
  applicationId?: string | null;
  applicationStatus?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  expiryStatus?: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';
  daysUntilExpiry?: number | null;
  rejectionReason?: string | null;
  versionsCount?: number;
  versions?: EvidenceVersionItem[];
}

export interface ExtraFieldSchemaItem {
  key: string;
  label: string;
  type: string;
  required?: boolean;
}

export interface DynamicChecklistMatchedEvidence {
  id: string;
  title: string;
  status: string;
  expiry_status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';
  valid_to: string | null;
  is_shared_vault: boolean;
  application_number: string | null;
  semantic_tag: string | null;
  legal_reference: string | null;
}

export interface DynamicChecklistSlot {
  code: string;
  stt: number;
  label: string;
  group: string;
  mandatory_level: 'REQUIRED' | 'CONDITIONAL' | 'OPTIONAL';
  legal_basis: string;
  issuing_authority: string;
  max_validity_months: number | null;
  recommended_evidence_type: string;
  required_semantic_tags: string[];
  auto_extract_source: string | null;
  extra_fields_schema: ExtraFieldSchemaItem[];
  status:
    | 'SATISFIED'
    | 'PENDING_REVIEW'
    | 'EXPIRING_SOON'
    | 'EXPIRED'
    | 'REJECTED'
    | 'MISSING'
    | 'OPTIONAL_EMPTY';
  matched_count: number;
  matched_evidences: DynamicChecklistMatchedEvidence[];
  drift_warnings: Array<{
    evidence_id: string;
    title: string;
    message: string;
  }>;
}

export interface DynamicIndicatorOption {
  id: string;
  code: string;
  name: string;
  criterion_name?: string;
  group_code?: string;
  group_name?: string;
  required_evidence_tags?: string[];
  mandatory?: boolean;
}

export interface CriteriaVersionSummaryOption {
  id: string;
  version_code: string;
  name: string;
  status: string;
  effective_from: string | null;
  is_custom_schema: boolean;
  checklist_count: number;
}

export interface EvidenceVaultSummaryData {
  stats: {
    total_count: number;
    vault_count: number;
    dossier_count: number;
    verified_count: number;
    pending_count: number;
    rejected_count: number;
    expired_count: number;
    expiring_soon_count: number;
    valid_expiry_count: number;
    total_size_bytes: number;
    sha256_verified_count: number;
    auto_extracted_count: number;
    drift_alert_count: number;
    checklist_total_items: number;
    checklist_covered_items: number;
    checklist_required_total: number;
    checklist_required_covered: number;
  };
  criteria_version: {
    id: string;
    version_code: string;
    name: string;
    status: string;
    effective_from: string | null;
    is_custom_schema: boolean;
  } | null;
  checklist_matrix: DynamicChecklistSlot[];
  available_criteria_versions: CriteriaVersionSummaryOption[];
  available_indicators: DynamicIndicatorOption[];
  allowed_evidence_types: string[];
}

export interface UploadPrefillContext {
  title?: string;
  evidenceType?: string;
  semanticTag?: string;
  legalReference?: string;
  extraFieldsSchema?: ExtraFieldSchemaItem[];
  initialTab?: 'UPLOAD' | 'AUTO_EXTRACT';
  autoExtractSource?: string | null;
}

export const EVIDENCE_TYPE_LABELS: Record<string, string> = {
  CERTIFICATE: 'Chứng nhận tiêu chuẩn (VietGAP, ISO, ATTP...)',
  LAB_REPORT: 'Phiếu kiểm nghiệm Lab / ATTP (ISO 17025)',
  PROCESS_PHOTO: 'Hình ảnh quy trình / Bao bì / Tem nhãn QR',
  LEGAL_DOCUMENT: 'Văn bản pháp lý / Hồ sơ HTX / Hợp đồng',
  ACCOUNTING_RECORD: 'Hồ sơ kế toán & BCTC (TT 71/2024)',
  ICS_RECORD: 'Kế hoạch & Nhật ký Kiểm soát nội bộ (ICS/PHI)',
  ENVIRONMENTAL: 'Hồ sơ Bảo vệ môi trường',
  IP_CERTIFICATE: 'Văn bằng Sở hữu trí tuệ / Nhãn hiệu',
  MARKET_CONTRACT: 'Hợp đồng bao tiêu & Phát triển thị trường',
  PACKAGING_LABEL: 'Thiết kế bao bì, nhãn hàng hóa & Mã số mã vạch',
  PRODUCT_STORY: 'Câu chuyện sản phẩm & Bản sắc địa phương',
  AWARD_CERTIFICATE: 'Giải thưởng & Bình chọn uy tín',
  OTHER: 'Tài liệu minh chứng khác',
};

export interface OcopDossierOption {
  id: string;
  code?: string;
  productName?: string;
  year?: number;
  targetStar?: number;
  evalLevel?: string;
  status?: string;
  statusLabel?: string;
  // Backward-compatible snake_case aliases
  application_number?: string;
  dossier_code?: string;
  product_name?: string;
}

const DOSSIER_STATUS_VI: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SELF_ASSESSING: 'Đang tự đánh giá',
  SELF_EVALUATING: 'Đang tự đánh giá',
  READY_FOR_SUBMISSION: 'Sẵn sàng nộp',
  SUBMITTED: 'Đã nộp hội đồng',
  IN_EVALUATION: 'Đang thẩm định',
  NEED_REVISION: 'Cần bổ sung',
  RETURNED: 'Cần bổ sung',
  APPROVED: 'Đã phê duyệt',
  CERTIFIED: 'Đã công nhận',
  REJECTED: 'Bị từ chối',
};

/**
 * Tạo nhãn hiển thị dễ hiểu cho dropdown chọn Hồ sơ OCOP:
 * Ưu tiên Tên sản phẩm + Năm/Hạng sao + Trạng thái tiếng Việt thay vì chuỗi UUID 8 ký tự.
 */
export const formatOcopDossierOptionLabel = (
  d: OcopDossierOption,
  options?: { includePrefix?: boolean }
): string => {
  const includePrefix = options?.includePrefix ?? true;
  const productName = (d.productName || d.product_name || '').trim();
  const rawCode = (d.application_number || d.dossier_code || d.code || '').trim();
  const isUuidLikeCode = !rawCode || /^(OCOP-|HS-)?[0-9a-f]{6,10}$/i.test(rawCode);
  const statusText = d.statusLabel || (d.status ? DOSSIER_STATUS_VI[d.status] || d.status : '');
  const metaParts: string[] = [];

  if (rawCode && !isUuidLikeCode) {
    metaParts.push(rawCode);
  }
  if (d.targetStar) {
    metaParts.push(`${d.targetStar} sao`);
  }
  if (d.year) {
    metaParts.push(String(d.year));
  }
  if (statusText) {
    metaParts.push(statusText);
  }

  const mainLabel = productName || rawCode || `Hồ sơ #${d.id.slice(0, 6)}`;
  const prefix = includePrefix ? 'Hồ sơ: ' : '';
  return metaParts.length > 0 ? `${prefix}${mainLabel} (${metaParts.join(' • ')})` : `${prefix}${mainLabel}`;
};

export const formatStorageBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};
