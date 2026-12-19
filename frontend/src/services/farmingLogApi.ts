import { apiClient } from './apiClient';
import { addDaysVietnamDateString } from '@/utils/formatters';
import type {
  FarmingLog,
  FarmingLogAmendment,
  FarmingLogItem,
  FarmingLogPayload,
  IcsRiskTier,
  TankMixCheckResult,
} from '@/types/agriculture';

const isValidUuid = (val?: string): boolean =>
  typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

function buildFarmingLogBackendPayload(payload: Partial<FarmingLogPayload>): Record<string, any> {
  const phiDays = payload.phi_days !== undefined ? Number(payload.phi_days) : undefined;
  const cleanDescription =
    payload.performed_by && !isValidUuid(payload.performed_by)
      ? `${payload.description || ''} (Người thực hiện: ${payload.performed_by})`.trim()
      : payload.description;

  const body: Record<string, any> = {
    ...(payload.crop_season_id !== undefined && { crop_season_id: payload.crop_season_id }),
    ...(payload.plot_id !== undefined && { plot_id: payload.plot_id }),
    ...(payload.activity_type !== undefined && { activity_type: payload.activity_type }),
    ...(payload.activity_date !== undefined && { activity_date: payload.activity_date }),
    ...(cleanDescription !== undefined && { description: cleanDescription }),
    ...(isValidUuid(payload.material_id) && { material_id: payload.material_id }),
    ...(payload.material_name !== undefined && payload.material_name !== '' && { material_name: payload.material_name }),
    ...(payload.is_external_purchase !== undefined && { is_external_purchase: Boolean(payload.is_external_purchase) }),
    ...(payload.material_batch_number !== undefined && { material_batch_number: payload.material_batch_number || undefined }),
    ...(payload.quantity_applied !== undefined && {
      quantity_applied: payload.quantity_applied !== null ? Number(payload.quantity_applied) : undefined,
    }),
    ...(payload.unit !== undefined && { unit: payload.unit || 'Lít' }),
    ...(phiDays !== undefined && { phi_days: phiDays }),
    ...(payload.gps_latitude !== undefined && { gps_latitude: payload.gps_latitude }),
    ...(payload.gps_longitude !== undefined && { gps_longitude: payload.gps_longitude }),
    ...(payload.attachment_reference !== undefined && { attachment_reference: payload.attachment_reference }),
    ...(isValidUuid(payload.performed_by) ? { performed_by: payload.performed_by } : {}),
    ...(payload.fertigation_method !== undefined && { fertigation_method: payload.fertigation_method }),
    ...(payload.ec_solution !== undefined && { ec_solution: payload.ec_solution }),
    ...(payload.ec_drain !== undefined && { ec_drain: payload.ec_drain }),
    ...(payload.ph_solution !== undefined && { ph_solution: payload.ph_solution }),
    ...(payload.tank_composition !== undefined && { tank_composition: payload.tank_composition }),
    ...(payload.pest_target !== undefined && { pest_target: payload.pest_target }),
    ...(payload.pest_density !== undefined && { pest_density: payload.pest_density }),
    ...(payload.active_ingredient !== undefined && { active_ingredient: payload.active_ingredient }),
    ...(payload.resistance_group !== undefined && { resistance_group: payload.resistance_group }),
    ...(payload.material_lot_number !== undefined && { material_lot_number: payload.material_lot_number }),
    ...(payload.material_export_slip_code !== undefined && { material_export_slip_code: payload.material_export_slip_code }),
    ...(payload.biocontrol_agent_name !== undefined && { biocontrol_agent_name: payload.biocontrol_agent_name }),
    ...(payload.biocontrol_release_rate !== undefined && { biocontrol_release_rate: payload.biocontrol_release_rate }),
    ...(payload.water_volume_liters !== undefined && { water_volume_liters: payload.water_volume_liters }),
    ...(payload.application_equipment !== undefined && { application_equipment: payload.application_equipment }),
    ...(payload.client_uuid !== undefined && { client_uuid: payload.client_uuid }),
    ...(payload.items !== undefined && { items: payload.items }),
    ...(payload.voice_raw_text !== undefined && { voice_raw_text: payload.voice_raw_text }),
    ...(payload.conflict_acknowledged !== undefined && { conflict_acknowledged: Boolean(payload.conflict_acknowledged) }),
    ...(payload.conflict_acknowledgement_note !== undefined && {
      conflict_acknowledgement_note: payload.conflict_acknowledgement_note,
    }),
    ...(payload.client_captured_at !== undefined && {
      client_captured_at: payload.client_captured_at,
    }),
  };

  return body;
}

/**
 * Calculates safe harvest date based on activity date and PHI days.
 */
export function calculateSafeHarvestDate(activityDateStr: string, phiDays: number): string {
  if (!phiDays || phiDays <= 0) return activityDateStr;
  const trimmed = activityDateStr.trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00+07:00`)
    : new Date(trimmed);
  if (isNaN(parsed.getTime())) return activityDateStr;
  return addDaysVietnamDateString(phiDays, parsed);
}

function normalizeFarmingLogItem(log: any): FarmingLog {
  return {
    ...log,
    plot_name: log.plot_name || (log.plot_code ? `Thửa ${log.plot_code}` : 'Thửa đất'),
    safe_harvest_date: log.safe_harvest_date || calculateSafeHarvestDate(log.activity_date, log.phi_days || 0),
    performer_name: log.performer_name || log.performed_by_name || 'Xã viên / Kỹ thuật viên',
  };
}

/**
 * Resolve usable image URLs for a farming log from structured attachments first,
 * falling back cleanly to normalized attachment_reference arrays or legacy { photo_url } objects.
 */
export function resolveFarmingLogPhotoUrls(
  log?: Pick<FarmingLog, 'attachments' | 'attachment_reference'> | null
): string[] {
  if (!log) return [];

  const fromAttachments = Array.isArray(log.attachments)
    ? log.attachments.map((a) => a?.url).filter((u): u is string => typeof u === 'string' && u.trim() !== '')
    : [];
  if (fromAttachments.length > 0) {
    return fromAttachments;
  }

  const raw = log.attachment_reference as any;
  if (!raw) return [];
  if (typeof raw === 'string') {
    const val = raw.trim();
    return val && (val.startsWith('http') || val.startsWith('/') || val.startsWith('data:')) ? [val] : [];
  }
  if (!Array.isArray(raw) && typeof raw === 'object' && typeof raw.photo_url === 'string') {
    const val = raw.photo_url.trim();
    return val ? [val] : [];
  }
  if (Array.isArray(raw)) {
    return raw
      .map((item: any) =>
        typeof item === 'string'
          ? item.trim()
          : typeof item === 'object' && item !== null
            ? String(item.url || item.photo_url || item.data || '').trim()
            : ''
      )
      .filter((u) => u !== '' && (u.startsWith('http') || u.startsWith('/') || u.startsWith('data:')));
  }

  return [];
}

function extractPagedRows(res: any): { rows: any[]; lastPage: number } {
  const rows = Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
  const lastPage = Number(res?.meta?.last_page ?? res?.data?.meta?.last_page ?? 1);
  return { rows, lastPage: Number.isFinite(lastPage) && lastPage > 0 ? lastPage : 1 };
}

/**
 * Fetch all farming logs with search and filter.
 * When `page` is not explicitly specified, automatically fetches remaining pages
 * so cooperatives with >100 logs still load complete ICS triage and logbook data.
 */
export async function fetchFarmingLogs(params?: {
  search?: string;
  plot_id?: string;
  crop_season_id?: string;
  activity_type?: string;
  status?: string;
  ics_risk_tier?: IcsRiskTier | 'ALL';
  compatibility_status?: string;
  performed_by?: string;
  is_external_purchase?: boolean;
  has_duplicate_photo?: boolean;
  is_backdated?: boolean;
  date_from?: string;
  date_to?: string;
  per_page?: number;
  page?: number;
}): Promise<FarmingLog[]> {
  const queryParams = { per_page: 100, ...params };
  const firstRes: any = await apiClient.get('/farming-logs', { params: queryParams });
  const { rows: firstRows, lastPage } = extractPagedRows(firstRes);

  if (params?.page || lastPage <= 1) {
    return firstRows.map(normalizeFarmingLogItem);
  }

  const maxAutoPages = Math.min(lastPage, 25);
  const pageRequests: Promise<any>[] = [];
  for (let p = 2; p <= maxAutoPages; p += 1) {
    pageRequests.push(apiClient.get('/farming-logs', { params: { ...queryParams, page: p } }));
  }

  const extraResponses = await Promise.all(pageRequests);
  const combined = [...firstRows];
  for (const extraRes of extraResponses) {
    const { rows } = extractPagedRows(extraRes);
    combined.push(...rows);
  }

  return combined.map(normalizeFarmingLogItem);
}

export interface MemberIssuedMaterial {
  issue_id: string;
  issue_code: string;
  issue_date?: string | null;
  member_id?: string | null;
  crop_season_id?: string | null;
  material_id: string;
  material_sku: string;
  material_name: string;
  material_category: string;
  unit: string;
  usage_unit: string;
  conversion_factor: number;
  batch_id?: string | null;
  batch_number?: string | null;
  expired_at?: string | null;
  days_until_expiry?: number | null;
  is_expired: boolean;
  issued_quantity: number;
  issued_usage_quantity: number;
  used_usage_quantity: number;
  remaining_usage_quantity: number;
  active_ingredient_id?: string | null;
  active_ingredient?: string | null;
  phi_days: number;
  formulation?: string | null;
  dosage?: string | null;
  regulatory_status: string;
  is_biocontrol_agent: boolean;
}

export async function fetchMemberIssuedMaterials(params?: {
  crop_season_id?: string;
  plot_id?: string;
}): Promise<MemberIssuedMaterial[]> {
  const res: any = await apiClient.get('/farming-logs/member-issued-materials', { params });
  const data = res?.data?.data ?? res?.data ?? [];
  return Array.isArray(data) ? data : [];
}

/**
 * Create a new farming log compliant with TCVN 12850:2019 & TT 17/2021/TT-BNNPTNT.
 * Enforces BR-FARM-003: GPS is mandatory for Spraying activity!
 */
export async function createFarmingLog(payload: FarmingLogPayload): Promise<FarmingLog> {
  if (payload.activity_type === 'SPRAYING') {
    if (
      payload.gps_latitude === undefined ||
      payload.gps_longitude === undefined ||
      isNaN(payload.gps_latitude) ||
      isNaN(payload.gps_longitude) ||
      (payload.gps_latitude === 0 && payload.gps_longitude === 0)
    ) {
      throw new Error(
        'ERR_GPS_LOCATION_REQUIRED: Hoạt động phun thuốc BVTV bắt buộc phải có tọa độ GPS tại hiện trường theo quy định TCVN 12850:2019 / Thông tư 17/2021/TT-BNNPTNT và quy tắc an toàn BR-FARM-003!'
      );
    }
  }

  if (!payload.crop_season_id || !payload.plot_id) {
    throw new Error('Vui lòng chọn đầy đủ Mùa vụ và Thửa đất trước khi ghi nhật ký canh tác.');
  }

  const backendPayload = buildFarmingLogBackendPayload({
    ...payload,
    unit: payload.unit || 'Lít',
    phi_days: payload.phi_days ? Number(payload.phi_days) : 0,
    attachment_reference: payload.attachment_reference || [],
  });

  const res: any = await apiClient.post('/farming-logs', backendPayload);
  return res?.data?.data || res?.data || res;
}

/**
 * Get farming log by ID.
 */
export async function getFarmingLogById(id: string): Promise<FarmingLog | undefined> {
  const res: any = await apiClient.get(`/farming-logs/${id}`);
  return res?.data?.data || res?.data;
}

/**
 * Update an existing farming log.
 */
export async function updateFarmingLog(
  id: string,
  payload: Partial<FarmingLogPayload>
): Promise<FarmingLog> {
  const backendPayload = buildFarmingLogBackendPayload(payload);
  const res: any = await apiClient.patch(`/farming-logs/${id}`, backendPayload);
  return res?.data?.data || res?.data || res;
}

/**
 * Delete a farming log by ID.
 */
export async function deleteFarmingLog(id: string): Promise<boolean> {
  await apiClient.delete(`/farming-logs/${id}`);
  return true;
}

/**
 * Thẩm định và duyệt nhật ký canh tác (Hệ thống Kiểm soát Nội bộ ICS)
 */
export async function verifyFarmingLog(
  id: string,
  params?: { is_compliant?: boolean; notes?: string; dismissed_checks?: string[] } | string
): Promise<FarmingLog> {
  const payload = typeof params === 'string' ? { notes: params } : params || {};
  const response = await apiClient.post<{ data: FarmingLog }>(`/farming-logs/${id}/verify`, payload);
  return (response as any).data || response;
}

/**
 * Từ chối nhật ký canh tác kèm lý do giải trình (ICS Rejection)
 */
export async function rejectFarmingLog(
  id: string,
  reason: { rejection_reason: string } | string
): Promise<FarmingLog> {
  const payload = typeof reason === 'string' ? { rejection_reason: reason } : reason;
  const response = await apiClient.post<{ data: FarmingLog }>(`/farming-logs/${id}/reject`, payload);
  return (response as any).data || response;
}

/**
 * Thu hồi thẩm định nhật ký canh tác (ICS Unverify)
 */
export async function unverifyFarmingLog(
  id: string,
  reason?: string
): Promise<FarmingLog> {
  const payload = reason ? { reason } : {};
  const response = await apiClient.post<{ data: FarmingLog }>(`/farming-logs/${id}/unverify`, payload);
  return (response as any).data || response;
}

/**
 * Lấy danh mục 31 hoạt chất cấm theo Thông tư 75/2025/TT-BNNMT
 */
export async function fetchBannedPesticides(): Promise<string[]> {
  const response = await apiClient.get<{ data: string[] }>('/farming-logs/banned-pesticides');
  return (response as any).data || response;
}

/**
 * Đồng bộ hàng loạt nhật ký ngoại tuyến (Offline PWA Sync)
 */
export async function batchSyncFarmingLogs(logs: FarmingLogPayload[]): Promise<any[]> {
  const response = await apiClient.post<{ data: any[] }>('/farming-logs/batch-sync', { logs });
  return (response as any).data || response;
}

export interface FarmingLogsPendingSummary {
  pending_count: number;
  rejected_count: number;
  anomaly_count: number;
  green_pending_count?: number;
  yellow_pending_count?: number;
  red_pending_count?: number;
  critical_conflict_count?: number;
  latest_pending_id?: string | null;
  latest_plot_code?: string | null;
  latest_pending_at?: string | null;
  pending_by_season?: Array<{
    crop_season_id: string;
    crop_season_name: string;
    pending_count: number;
  }>;
}

export async function fetchFarmingLogsPendingSummary(): Promise<FarmingLogsPendingSummary> {
  const res: any = await apiClient.get('/farming-logs/pending-summary');
  return res?.data?.data || res?.data || { pending_count: 0, rejected_count: 0, anomaly_count: 0 };
}

/**
 * Kiểm tra tương thích phối trộn Tank-Mix 2 tầng + lịch sử thửa đất
 */
export async function checkTankMixCompatibility(payload: {
  plot_id?: string;
  activity_date?: string;
  activity_type?: string;
  items: FarmingLogItem[];
}): Promise<TankMixCheckResult> {
  const res: any = await apiClient.post('/farming-logs/check-compatibility', payload);
  return res?.data?.data ?? res?.data ?? res;
}

/**
 * Duyệt nhanh hàng loạt có kiểm soát cho các nhật ký Luồng Xanh (GREEN)
 */
export async function batchVerifyFarmingLogs(payload: {
  log_ids: string[];
  spot_checked_ids: string[];
  notes?: string;
}): Promise<{
  batch_verify_id: string;
  verified_count: number;
  spot_checked_count: number;
  log_ids: string[];
}> {
  const res: any = await apiClient.post('/farming-logs/batch-verify', payload);
  return res?.data?.data ?? res?.data ?? res;
}

/**
 * Sửa giải trình và gửi lại nhật ký bị từ chối hoặc chưa thẩm định trước thu hoạch (Revision)
 */
export async function correctAndResubmitFarmingLog(
  id: string,
  payload: Partial<FarmingLogPayload> & { correction_reason: string }
): Promise<FarmingLog> {
  const backendPayload = {
    ...buildFarmingLogBackendPayload(payload),
    correction_reason: payload.correction_reason,
  };
  const res: any = await apiClient.post(`/farming-logs/${id}/correct`, backendPayload);
  return res?.data?.data ?? res?.data ?? res;
}

/**
 * Đánh dấu hủy nhật ký nhầm lẫn trước thu hoạch (VOIDED - không xóa cứng)
 */
export async function voidFarmingLog(id: string, void_reason: string): Promise<FarmingLog> {
  const res: any = await apiClient.post(`/farming-logs/${id}/void`, { void_reason });
  return res?.data?.data ?? res?.data ?? res;
}

/**
 * Lập Bút toán Đính chính bất biến sau thu hoạch hoặc sau khi sổ nhật ký đóng băng
 */
export async function createFarmingLogAmendment(
  id: string,
  payload: {
    amendment_type: 'TYPO_NOTE' | 'MATERIAL_CORRECTION' | 'PHI_CORRECTION' | 'DOSAGE_CORRECTION' | 'LATE_VOID_DISCLOSURE';
    reason: string;
    corrected_fields: Record<string, any>;
    approve_immediately?: boolean;
  }
): Promise<FarmingLogAmendment> {
  const res: any = await apiClient.post(`/farming-logs/${id}/amendments`, payload);
  return res?.data?.data ?? res?.data ?? res;
}


