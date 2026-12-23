import { apiClient } from './apiClient';

export interface OcopDossierItem {
  id: string;
  stt: number;
  code: string;
  productName: string;
  productImage?: string;
  subjectName: string; // Chủ thể HTX (lấy từ hồ sơ HTX đang đăng nhập)
  productCategory: string; // Nhóm sản phẩm (Thực phẩm, Đồ uống, Thảo dược...)
  targetStar: 3 | 4 | 5;
  evalLevel: string;
  evalLevelCode?: string;
  progress?: any;
  readiness?: any;
  alerts?: any[];
  isSnapshotStale?: boolean; // Cấp đánh giá (4 sao, 3 sao, 5 sao)
  status: 'DRAFT' | 'SELF_ASSESSING' | 'SELF_EVALUATING' | 'READY_FOR_SUBMISSION' | 'IN_EVALUATION' | 'SUBMITTED' | 'NEED_REVISION' | 'APPROVED' | 'CERTIFIED' | 'REJECTED' | 'NOT_STARTED';
  statusLabel: string;
  statusColor: 'blue' | 'green' | 'amber' | 'gray' | 'red';
  year: number;
  submissionDate: string;
  totalScore: number;
  progressPercent: number;
  cooperativeCode: string;
  address: string;
  representative: string;
  phone: string;
  email: string;
  memberCount: number;
  laborCount: number;
  establishedDate: string;
  submittedBy?: string;
  selfScore?: number;
  criteriaVersion?: string;
  criteriaVersionCode?: string;
  criteriaVersionStatus?: string;
  criteriaProductGroupCode?: string;
  criteriaFrameworkLabel?: string;
  criteriaMaxScore?: number;
  criteriaVersionDetail?: any;
  extraFields?: Record<string, string | number | boolean | null> | null;
  mandatoryPassed?: boolean;
  rawMaterialInfo?: {
    location_text?: string | null;
    area_ha?: string | null;
    annual_yield?: string | null;
    plot_ids?: string[];
    production_unit_ids?: string[];
    puc_codes?: string[];
  } | null;
  productSnapshot?: any;
  createdAt?: string;
  updatedAt?: string;
}

export type OcopDossier = OcopDossierItem;

export interface CriteriaGroupSummary {
  id: number;
  name: string;
  weight: number; // Tỉ trọng %
  maxScore: number;
  achievedScore: number;
  percent: number;
}

export interface OcopCriterionDetail {
  id: string;
  groupId: number;
  groupName: string;
  code: string;
  name: string;
  maxScore: number;
  selfScore: number;
  note: string;
  isMandatory: boolean;
  evidenceLinked?: string;
}

export interface EvidenceItem {
  id: string;
  title: string;
  category: 'LEGAL' | 'QUALITY' | 'PROCESS' | 'OTHER';
  categoryLabel: string;
  criterionCode: string;
  uploadedAt: string;
  fileName: string;
  fileSize: string;
  fileHashSha256: string;
  status: 'VALID' | 'PENDING' | 'INVALID';
  verificationStatus?: string;
  rejectionReason?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  expiryStatus?: 'NO_EXPIRY' | 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  evidenceType?: string;
  sourceType?: string;
  format?: 'PDF' | 'JPG' | 'PNG' | 'DOCX';
  downloadUrl?: string;
  previewUrl?: string;
  versionNumber?: number;
  extractedSnapshot?: any;
  rawModel?: any;
}

export interface TimelineScheduleItem {
  id: string;
  date: string;
  title: string;
  productName: string;
  type: 'COMMUNE' | 'PROVINCIAL' | 'COUNCIL';
}

export const mapApiOcopDossierToFrontend = (item: any, index: number = 0): OcopDossierItem => {
  const statusMap: Record<string, { label: string; color: OcopDossierItem['statusColor'] }> = {
    DRAFT: { label: 'Bản nháp', color: 'gray' },
    SELF_ASSESSING: { label: 'Đang tự đánh giá', color: 'amber' },
    SELF_EVALUATING: { label: 'Đang tự đánh giá', color: 'amber' },
    READY_FOR_SUBMISSION: { label: 'Sẵn sàng nộp', color: 'blue' },
    SUBMITTED: { label: 'Đã nộp hội đồng', color: 'blue' },
    IN_EVALUATION: { label: 'Đang thẩm định', color: 'blue' },
    NEED_REVISION: { label: 'Cần bổ sung', color: 'amber' },
    APPROVED: { label: 'Đã phê duyệt', color: 'green' },
    CERTIFIED: { label: 'Đã công nhận', color: 'green' },
    REJECTED: { label: 'Bị từ chối', color: 'red' },
    NOT_STARTED: { label: 'Chưa bắt đầu', color: 'gray' },
  };

  const st = statusMap[item.status] || { label: item.status || 'Khởi tạo', color: 'blue' };

  const rawVersion = item.criteria_version || null;
  let computedMaxScore: number | undefined;
  if (typeof rawVersion?.total_score === 'number' && rawVersion.total_score > 0) {
    computedMaxScore = rawVersion.total_score;
  } else if (Array.isArray(rawVersion?.groups) && rawVersion.groups.length > 0) {
    let sum = 0;
    rawVersion.groups.forEach((g: any) => {
      (g.criteria || []).forEach((c: any) => {
        (c.indicators || []).forEach((ind: any) => {
          sum += Number(ind.max_score ?? 0);
        });
      });
    });
    if (sum > 0) computedMaxScore = Math.round(sum * 100) / 100;
  }
  const frameworkLabel =
    rawVersion?.framework?.legal_document_number ||
    rawVersion?.framework?.name ||
    rawVersion?.framework?.code ||
    undefined;

  return {
    id: item.id,
    stt: index + 1,
    code: item.code || item.application_number || `OCOP-${item.id?.slice(0, 8)}`,
    productName: item.product_name || item.productName || item.product?.product_name || item.product?.name || 'Sản phẩm OCOP',
    productImage: item.product_image || item.productImage || '',
    subjectName: item.cooperative?.legal_name || item.cooperative_name || item.subjectName || 'Hợp tác xã',
    productCategory: item.product_category || item.productCategory || item.product?.category || 'Chưa phân loại',
    targetStar: (Number(item.target_star || item.targetStar || (item.star_rating > 0 ? item.star_rating : 4)) as any) || 4,
    evalLevel: `${item.star_rating > 0 ? item.star_rating : (item.target_star || item.targetStar || 4)} sao`,
    evalLevelCode: item.eval_level || 'PROVINCE',
    status: item.status || 'DRAFT',
    statusLabel: st.label,
    statusColor: st.color,
    year: Number(item.eval_year || item.year || item.created_at?.slice(0, 4) || new Date().getFullYear()),
    submissionDate: item.submitted_at || item.created_at ? String(item.submitted_at || item.created_at).slice(0, 10) : 'Chưa nộp',
    totalScore: Number(item.total_score || item.total_self_assessment_score || item.self_score || item.totalScore || 0),
    progressPercent: Number(
      item.progress?.overall_percentage ??
        item.progress?.percentage ??
        item.progress_percent ??
        item.progressPercent ??
        0
    ),
    progress: item.progress || null,
    readiness: item.readiness || null,
    alerts: Array.isArray(item.alerts) ? item.alerts : [],
    isSnapshotStale: Boolean(item.is_snapshot_stale),
    cooperativeCode: item.cooperative?.cooperative_code || item.cooperative_code || '',
    address: item.cooperative?.address || item.address || 'Chưa cập nhật',
    representative: item.cooperative?.representative_name || item.representative || 'Chưa cập nhật',
    phone: item.cooperative?.phone_number || item.cooperative?.phone || item.phone || 'Chưa cập nhật',
    email: item.cooperative?.email || item.email || 'Chưa cập nhật',
    memberCount: Number(item.cooperative?.total_members_count ?? item.cooperative?.total_members ?? item.member_count ?? 0),
    laborCount: Number(item.cooperative?.total_labor ?? item.labor_count ?? 0),
    establishedDate: item.cooperative?.established_date || item.established_date || 'Chưa cập nhật',
    submittedBy: item.submitted_by_name || item.submittedBy,
    selfScore: Number(item.total_self_assessment_score || item.self_score || item.selfScore || 0),
    criteriaVersion: rawVersion?.name || item.criteria_version_name || item.criteriaVersion || 'QĐ 148/QĐ-TTg',
    criteriaVersionCode: rawVersion?.version_code || undefined,
    criteriaVersionStatus: rawVersion?.status || undefined,
    criteriaProductGroupCode: rawVersion?.product_group_code || undefined,
    criteriaFrameworkLabel: frameworkLabel,
    criteriaMaxScore: computedMaxScore,
    criteriaVersionDetail: rawVersion,
    extraFields: item.extra_fields && typeof item.extra_fields === 'object' ? item.extra_fields : null,
    mandatoryPassed: item.mandatory_passed ?? true,
    rawMaterialInfo: item.raw_material_info ?? item.product_snapshot?.raw_material_info ?? null,
    productSnapshot: item.product_snapshot ?? null,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
};

export const MOCK_OCOP_DOSSIERS_FULL: OcopDossierItem[] = [];
export const MOCK_CRITERIA_GROUPS_SUMMARY: CriteriaGroupSummary[] = [];
export const MOCK_CRITERIA_DETAILS: OcopCriterionDetail[] = [];
export const MOCK_EVIDENCES_FULL: EvidenceItem[] = [];
export const MOCK_TIMELINE_SCHEDULES: TimelineScheduleItem[] = [];


export const ocopServiceFull = {
  async getDossiersList(): Promise<OcopDossierItem[]> {
    try {
      const res = await apiClient.get<any>('/ocop/applications');
      const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
      return data.map((item: any, idx: number) => mapApiOcopDossierToFrontend(item, idx));
    } catch (e) {
      console.error('Failed to fetch OCOP dossiers:', e);
      throw e;
    }
  },

  async getDossierDetail(id: string): Promise<OcopDossierItem> {
    const res = await apiClient.get<any>(`/ocop/applications/${id}`);
    const data = res.data?.data || res.data;
    if (data) {
      return mapApiOcopDossierToFrontend(data, 0);
    }
    throw new Error('Dossier not found');
  },

  async createDossier(payload: {
    product_id: string;
    criteria_version_id: string;
    target_star: number;
    raw_material_info?: {
      location_text?: string;
      area_ha?: string;
      annual_yield?: string;
      plot_ids?: string[];
      sync_to_product?: boolean;
    };
    [key: string]: any;
  }): Promise<OcopDossierItem> {
    const res = await apiClient.post<any>('/ocop/applications', payload);
    return mapApiOcopDossierToFrontend(res.data?.data || res.data, 0);
  },

  async readyForSubmission(id: string): Promise<OcopDossierItem> {
    const res = await apiClient.post<any>(`/ocop/applications/${id}/ready-for-submission`);
    return mapApiOcopDossierToFrontend(res.data?.data || res.data, 0);
  },

  async submitDossier(id: string): Promise<OcopDossierItem> {
    const res = await apiClient.post<any>(`/ocop/applications/${id}/submit`);
    return mapApiOcopDossierToFrontend(res.data?.data || res.data, 0);
  },

  async deleteDossier(id: string): Promise<void> {
    await apiClient.delete(`/ocop/applications/${id}`);
  },

  async getReadiness(applicationId: string): Promise<any> {
    const res = await apiClient.get<any>(`/reports/ocop-readiness/${applicationId}`);
    return res.data?.data || res.data;
  },

  async getOcopAuditTrace(applicationId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/audit-logs/trace/ocop/${applicationId}`);
    const data = res.data?.data || res.data;
    return Array.isArray(data) ? data : (data?.audit_timeline || data?.logs || []);
  },

  async verifyEvidence(
    evidenceId: string,
    payload: { status: 'VERIFIED' | 'REJECTED'; reason?: string; verification_note?: string }
  ): Promise<any> {
    const body = {
      status: payload.status,
      reason: payload.reason ?? payload.verification_note,
    };
    const res = await apiClient.post<any>(`/ocop/evidences/${evidenceId}/verify`, body);
    return res.data?.data || res.data;
  },

  async attachVaultEvidence(
    applicationId: string,
    payload: { evidence_id?: string; source_evidence_id?: string; indicator_id?: string; note?: string }
  ): Promise<any> {
    const body = {
      evidence_id: payload.evidence_id ?? payload.source_evidence_id,
      ...(payload.indicator_id ? { indicator_id: payload.indicator_id } : {}),
      ...(payload.note ? { note: payload.note } : {}),
    };
    const res = await apiClient.post<any>(`/ocop/applications/${applicationId}/evidences/attach`, body);
    return res.data?.data || res.data;
  },

  async updateEvidenceMetadata(
    evidenceId: string,
    payload: { title?: string; evidence_type?: string; valid_from?: string | null; valid_to?: string | null }
  ): Promise<any> {
    const res = await apiClient.patch<any>(`/ocop/evidences/${evidenceId}`, payload);
    return res.data?.data || res.data;
  },

  async linkEvidence(evidenceId: string, indicatorId: string): Promise<any> {
    const res = await apiClient.post<any>(`/ocop/evidences/${evidenceId}/links`, { indicator_id: indicatorId });
    return res.data?.data || res.data;
  },

  async deleteEvidence(evidenceId: string): Promise<void> {
    await apiClient.delete(`/ocop/evidences/${evidenceId}`);
  },

  async getEvidenceDownloadUrl(evidenceId: string): Promise<string> {
    const res = await apiClient.get<any>(`/ocop/evidences/${evidenceId}/download`);
    const payload = res.data?.data || res.data;
    return payload?.signed_url || payload?.url || '';
  },

  async getEvidences(applicationId: string): Promise<EvidenceItem[]> {
    const res = await apiClient.get<any>(`/ocop/applications/${applicationId}/evidences`);
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    return data.map((item: any) => {
      const curVer = item.current_version;
      const rawSize = curVer?.file_size || item.file_size_bytes || 0;
      const sizeFormatted = item.file_size || (
        rawSize > 1024 * 1024
          ? (rawSize / (1024 * 1024)).toFixed(1) + ' MB'
          : (rawSize > 0 ? (rawSize / 1024).toFixed(0) + ' KB' : '0 KB')
      );

      const checksum = curVer?.checksum || item.checksum || item.file_hash || '';
      const criterionCode = item.criterion_code || item.indicators?.[0]?.code || 'TC-A.1.1';
      const fileName = curVer?.file_name || item.file_name || `${item.title}.pdf`;

      let category: 'LEGAL' | 'QUALITY' | 'PROCESS' | 'OTHER' = item.category || 'LEGAL';
      let categoryLabel = item.category_label || 'Hồ sơ pháp lý';

      if (!item.category) {
        if (criterionCode.startsWith('TC-C.1') || criterionCode.startsWith('TC-C.2') || item.evidence_type === 'LAB_REPORT' || item.evidence_type === 'CERTIFICATE') {
          category = 'QUALITY';
          categoryLabel = 'Chất lượng & ATTP';
        } else if (criterionCode.startsWith('TC-A.4') || criterionCode.startsWith('TC-B') || criterionCode.startsWith('TC-A.3') || item.evidence_type === 'PROCESS_PHOTO') {
          category = 'PROCESS';
          categoryLabel = 'Quy trình canh tác';
        }
      }

      const isVerified = item.status === 'VERIFIED' || item.status === 'ACTIVE';

      const rawVersion = item.criteria_version || null;
  let computedMaxScore: number | undefined;
  if (typeof rawVersion?.total_score === 'number' && rawVersion.total_score > 0) {
    computedMaxScore = rawVersion.total_score;
  } else if (Array.isArray(rawVersion?.groups) && rawVersion.groups.length > 0) {
    let sum = 0;
    rawVersion.groups.forEach((g: any) => {
      (g.criteria || []).forEach((c: any) => {
        (c.indicators || []).forEach((ind: any) => {
          sum += Number(ind.max_score ?? 0);
        });
      });
    });
    if (sum > 0) computedMaxScore = Math.round(sum * 100) / 100;
  }
  const frameworkLabel =
    rawVersion?.framework?.legal_document_number ||
    rawVersion?.framework?.name ||
    rawVersion?.framework?.code ||
    undefined;

  return {
        id: item.id,
        title: item.title || item.name || 'Minh chứng OCOP',
        category,
        categoryLabel,
        criterionCode,
        uploadedAt: curVer?.uploaded_at ? String(curVer.uploaded_at).slice(0, 10) : (item.created_at ? String(item.created_at).slice(0, 10) : ''),
        fileName,
        fileSize: sizeFormatted,
        fileHashSha256: checksum,
        status: isVerified ? 'VALID' : item.status === 'REJECTED' ? 'INVALID' : 'PENDING',
        verificationStatus: item.status || 'ACTIVE',
        rejectionReason: item.rejection_reason || null,
        validFrom: item.valid_from || null,
        validTo: item.valid_to || null,
        expiryStatus: item.expiry_status || 'NO_EXPIRY',
        evidenceType: item.evidence_type,
        sourceType: item.source_type,
        format: (curVer?.mime_type === 'image/jpeg' ? 'JPG' : 'PDF') as 'PDF' | 'JPG' | 'PNG' | 'DOCX',
        downloadUrl: `/api/v1/ocop/evidences/${item.id}/download`,
        versionNumber: curVer?.version_number ? Number(curVer.version_number) : undefined,
        extractedSnapshot: curVer?.extracted_snapshot || null,
        rawModel: item,
      };
    });
  },

  async getSelfAssessments(applicationId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/ocop/applications/${applicationId}/self-assessments`);
    return Array.isArray(res.data) ? res.data : (res.data?.data || []);
  },

  async getScoreSuggestions(applicationId: string): Promise<any> {
    try {
      const res = await apiClient.get<any>(`/ocop/applications/${applicationId}/score-suggestions`);
      return res?.data ?? res;
    } catch (e) {
      console.warn('Could not fetch score suggestions:', e);
      return null;
    }
  },

  async saveSelfAssessment(applicationId: string, payload: { indicator_id: string; score: number; explanation?: string }): Promise<any> {
    const res = await apiClient.post<any>(`/ocop/applications/${applicationId}/self-assessments`, payload);
    return res?.data ?? res;
  },

  async updateDossier(applicationId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.patch<any>(`/ocop/applications/${applicationId}`, payload);
    return res?.data ?? res;
  },

  async syncDossierSnapshots(applicationId: string): Promise<any> {
    const res = await apiClient.post<any>(`/ocop/applications/${applicationId}/sync-snapshots`);
    return res?.data ?? res;
  },

  async updateDossierChecklist(
    applicationId: string,
    items: Record<string, { status: 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE'; linked_evidence_id?: string | null }>
  ): Promise<any> {
    const res = await apiClient.patch<any>(`/ocop/applications/${applicationId}/checklist`, { items });
    return res?.data ?? res;
  },

  async exportDossierDocument(
    applicationId: string,
    type: 'FORM_01' | 'FORM_02' | 'FORM_03' | 'SELF_ASSESSMENT' | 'FULL_BUNDLE',
    format: 'pdf' | 'docx' | 'zip'
  ): Promise<void> {
    const res = await apiClient.get<any>(`/ocop/applications/${applicationId}/documents/export`, {
      params: { type, format },
      responseType: 'blob',
    });
    const rawBlobData = res instanceof Blob ? res : (res?.data instanceof Blob ? res.data : res?.data ?? res);
    const mimeType =
      type === 'FULL_BUNDLE' || format === 'zip'
        ? 'application/zip'
        : format === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf';
    const blob = rawBlobData instanceof Blob ? rawBlobData : new Blob([rawBlobData], { type: mimeType });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ext = type === 'FULL_BUNDLE' ? 'zip' : format;
    a.download = `OCOP_${type}_${applicationId.slice(0, 8)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // ---------------------------------------------------------------------------
  // Đánh giá hội đồng: phiên, phân công, phiếu chấm, khóa phiếu, tổng hợp
  // ---------------------------------------------------------------------------

  async getEvaluationSessions(): Promise<any> {
    const res = await apiClient.get<any>('/ocop/evaluation-sessions');
    return res?.data ?? res;
  },

  async assignEvaluators(
    sessionId: string,
    evaluators: { evaluator_id: string; role: 'CHAIRMAN' | 'SECRETARY' | 'REVIEWER' | 'MEMBER' }[]
  ): Promise<any> {
    const res = await apiClient.post(`/ocop/evaluation-sessions/${sessionId}/assignments`, { evaluators });
    return res?.data ?? res;
  },

  async getSessionAssignments(sessionId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/ocop/evaluation-sessions/${sessionId}/assignments`);
    const data = res?.data ?? res;
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async getSessionScores(sessionId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/ocop/evaluation-sessions/${sessionId}/scores`);
    const data = res?.data ?? res;
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async saveEvaluatorScores(
    sessionId: string,
    scores: { indicator_id: string; score: number; comment?: string }[]
  ): Promise<any> {
    const res = await apiClient.post(`/ocop/evaluation-sessions/${sessionId}/scores`, { scores });
    return res?.data ?? res;
  },

  async lockEvaluatorScore(assignmentId: string): Promise<any> {
    const res = await apiClient.post(`/ocop/evaluation-scores/${assignmentId}/lock`);
    return res?.data ?? res;
  },

  async getConsolidation(sessionId: string, applicationId?: string): Promise<any> {
    const params = applicationId ? { application_id: applicationId } : {};
    const res = await apiClient.get<any>(`/ocop/evaluation-sessions/${sessionId}/consolidation`, { params });
    return res?.data?.data ?? res?.data ?? res;
  },

  async consolidateSession(sessionId: string, applicationId?: string): Promise<any> {
    const res = await apiClient.post(`/ocop/evaluation-sessions/${sessionId}/consolidate`, {
      application_id: applicationId,
    });
    return res?.data ?? res;
  },

  // Version Builder: quy tắc chấm điểm & điều kiện bắt buộc theo phiên bản tiêu chí

  async getVersionScoringRules(versionId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/ocop/criteria-versions/${versionId}/scoring-rules`);
    const data = res?.data ?? res;
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async saveVersionScoringRule(versionId: string, payload: Record<string, any>, ruleId?: string): Promise<any> {
    const res = ruleId
      ? await apiClient.patch(`/ocop/scoring-rules/${ruleId}`, payload)
      : await apiClient.post(`/ocop/criteria-versions/${versionId}/scoring-rules`, payload);
    return res?.data ?? res;
  },

  async getVersionMandatoryConditions(versionId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/ocop/criteria-versions/${versionId}/mandatory-conditions`);
    const data = res?.data ?? res;
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async saveVersionMandatoryCondition(versionId: string, payload: Record<string, any>, conditionId?: string): Promise<any> {
    const res = conditionId
      ? await apiClient.patch(`/ocop/mandatory-conditions/${conditionId}`, payload)
      : await apiClient.post(`/ocop/criteria-versions/${versionId}/mandatory-conditions`, payload);
    return res?.data ?? res;
  },

  async deleteVersionScoringRule(ruleId: string): Promise<void> {
    await apiClient.delete(`/ocop/scoring-rules/${ruleId}`);
  },

  async deleteVersionMandatoryCondition(conditionId: string): Promise<void> {
    await apiClient.delete(`/ocop/mandatory-conditions/${conditionId}`);
  },

  async archiveCriteriaVersion(versionId: string): Promise<any> {
    const res = await apiClient.post(`/ocop/criteria-versions/${versionId}/archive`);
    return res?.data ?? res;
  },

  async deleteCriteriaVersion(versionId: string): Promise<void> {
    await apiClient.delete(`/ocop/criteria-versions/${versionId}`);
  },

  async updateCriteriaVersion(versionId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.patch(`/ocop/criteria-versions/${versionId}`, payload);
    return res?.data ?? res;
  },

  async createCriteriaGroup(versionId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.post(`/ocop/criteria-versions/${versionId}/groups`, payload);
    return res?.data ?? res;
  },

  async updateCriteriaGroup(groupId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.patch(`/ocop/criteria-groups/${groupId}`, payload);
    return res?.data ?? res;
  },

  async deleteCriteriaGroup(groupId: string): Promise<void> {
    await apiClient.delete(`/ocop/criteria-groups/${groupId}`);
  },

  async createCriterion(groupId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.post(`/ocop/criteria-groups/${groupId}/criteria`, payload);
    return res?.data ?? res;
  },

  async updateCriterion(criterionId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.patch(`/ocop/criteria/${criterionId}`, payload);
    return res?.data ?? res;
  },

  async deleteCriterion(criterionId: string): Promise<void> {
    await apiClient.delete(`/ocop/criteria/${criterionId}`);
  },

  async createIndicator(criterionId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.post(`/ocop/criteria/${criterionId}/indicators`, payload);
    return res?.data ?? res;
  },

  async updateIndicator(indicatorId: string, payload: Record<string, any>): Promise<any> {
    const res = await apiClient.patch(`/ocop/indicators/${indicatorId}`, payload);
    return res?.data ?? res;
  },

  async deleteIndicator(indicatorId: string): Promise<void> {
    await apiClient.delete(`/ocop/indicators/${indicatorId}`);
  },
};

