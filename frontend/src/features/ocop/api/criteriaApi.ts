import { apiClient } from '@/services/apiClient';

export type NodeLevel = 'group' | 'criterion' | 'indicator';

export interface EditableNode {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  max_score?: number | string;
  mandatory?: boolean;
}

export interface NodeTarget {
  level: NodeLevel;
  parentId: string; // versionId | groupId | criterionId
  node?: EditableNode; // không có node = tạo mới
}

export interface NodePayload {
  code?: string;
  name: string;
  description?: string;
  max_score?: number;
  mandatory?: boolean;
  display_order?: number;
}

export const LEVEL_LABEL: Record<NodeLevel, string> = {
  group: 'nhóm',
  criterion: 'tiêu chí',
  indicator: 'chỉ tiêu',
};

const createUrl = ({ level, parentId }: NodeTarget) =>
  ({
    group: `/ocop/criteria-versions/${parentId}/groups`,
    criterion: `/ocop/criteria-groups/${parentId}/criteria`,
    indicator: `/ocop/criteria/${parentId}/indicators`,
  })[level];

const nodeUrl = (target: NodeTarget) =>
  target.level === 'indicator'
    ? `/ocop/indicators/${target.node?.id}`
    : `${createUrl(target)}/${target.node?.id}`;

export const saveNode = (target: NodeTarget, payload: NodePayload) =>
  target.node ? apiClient.patch(nodeUrl(target), payload) : apiClient.post(createUrl(target), payload);

export const deleteNode = (target: NodeTarget) => apiClient.delete(nodeUrl(target));

export const archiveVersion = (id: string) => apiClient.post(`/ocop/criteria-versions/${id}/archive`);

export const deleteVersion = (id: string) => apiClient.delete(`/ocop/criteria-versions/${id}`);

interface ScoredGroup {
  criteria?: { indicators?: { max_score?: number | string }[] }[];
}

/** Chỉ cộng cấp chỉ tiêu, giống cách backend kiểm tra khi phát hành. */
export const totalScoreOf = (groups: ScoredGroup[]): number => {
  const cents = groups
    .flatMap((g) => g.criteria ?? [])
    .flatMap((c) => c.indicators ?? [])
    .reduce((sum, i) => sum + Math.round(Number(i.max_score ?? 0) * 100), 0);
  return cents / 100;
};

export const scoreState = (total: number) => {
  const diff = Math.round(total * 100) - 10000;
  if (diff === 0) return { valid: true, tone: 'ok' as const, message: 'Đủ 100.0đ' };
  const amount = Number((Math.abs(diff) / 100).toFixed(2));
  return diff < 0
    ? { valid: false, tone: 'under' as const, message: `Còn thiếu ${amount}đ` }
    : { valid: false, tone: 'over' as const, message: `Thừa ${amount}đ` };
};

// ---------------------------------------------------------------------------
// FE-04: nhập bộ tiêu chí từ tệp Word (BE-05)
// ---------------------------------------------------------------------------

export interface ImportWarning {
  row: number | null;
  code: string | null;
  level: string;
  message: string;
}

export interface ImportRawRow {
  row: number;
  cells: string[];
}

export interface ImportedIndicator {
  id: string;
  code: string;
  name: string;
  max_score: number | string;
  mandatory?: boolean;
}

export interface ImportedCriterion {
  id: string;
  code: string;
  name: string;
  indicators?: ImportedIndicator[];
}

export interface ImportedGroup {
  id: string;
  code: string;
  name: string;
  criteria?: ImportedCriterion[];
}

export interface ImportedVersion {
  id: string;
  version_code: string;
  name: string;
  status: string;
  source_reference?: {
    import?: {
      original_name?: string;
      warnings?: ImportWarning[];
      raw_rows?: ImportRawRow[];
    };
  } | null;
  groups?: ImportedGroup[];
}

export interface ImportDocumentPayload {
  file: File;
  version_code: string;
  name: string;
  effective_from?: string;
}

/** Gửi tệp .docx lên backend, nhận về bản nháp đã bóc tách kèm cảnh báo. */
export async function importCriteriaDocument(payload: ImportDocumentPayload): Promise<ImportedVersion> {
  const form = new FormData();
  form.append('file', payload.file);
  form.append('version_code', payload.version_code.trim());
  form.append('name', payload.name.trim());
  if (payload.effective_from) form.append('effective_from', payload.effective_from);

  const res: any = await apiClient.post('/ocop/criteria-versions/import-document', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  // Tùy interceptor, dữ liệu nằm ở res, res.data hoặc res.data.data.
  return (res?.data?.data ?? res?.data ?? res) as ImportedVersion;
}

export interface DetectedWordCriteriaSet {
  index: number;
  suggested_product_group_code: string;
  suggested_name: string;
  group_count: number;
  indicator_count: number;
  total_score: number;
  warning_count: number;
}

export interface PreviewMultiDocxResult {
  is_multi_set: boolean;
  set_count: number;
  detected_sets: DetectedWordCriteriaSet[];
}

export async function previewCriteriaDocument(file: File): Promise<PreviewMultiDocxResult> {
  const form = new FormData();
  form.append('file', file);
  const res: any = await apiClient.post('/ocop/criteria-versions/import-document/preview', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return (res?.data?.data ?? res?.data ?? res) as PreviewMultiDocxResult;
}

export async function importBatchCriteriaDocument(payload: {
  file: File;
  version_code_prefix: string;
  selected_indexes: number[];
}): Promise<Array<{ version: ImportedVersion; warnings: ImportWarning[] }>> {
  const form = new FormData();
  form.append('file', payload.file);
  form.append('version_code_prefix', payload.version_code_prefix.trim());
  payload.selected_indexes.forEach((idx) => form.append('selected_indexes[]', String(idx)));
  const res: any = await apiClient.post('/ocop/criteria-versions/import-document/batch', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return (res?.data?.data ?? res?.data ?? res) as Array<{ version: ImportedVersion; warnings: ImportWarning[] }>;
}

/** Tải tệp gốc đã dùng để nhập, lưu về máy bằng tên tệp ban đầu. */
export async function downloadCriteriaSource(versionId: string, fileName: string): Promise<void> {
  const res: any = await apiClient.get(`/ocop/criteria-versions/${versionId}/source-document`, {
    responseType: 'blob',
  });
  const raw = res instanceof Blob ? res : res?.data instanceof Blob ? res.data : new Blob([res?.data ?? res]);
  const url = URL.createObjectURL(raw);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'bo-tieu-chi.docx';
  a.click();
  URL.revokeObjectURL(url);
}
