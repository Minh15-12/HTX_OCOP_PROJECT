import { apiClient } from './apiClient';
import type { HarvestItem, HarvestPayload } from '@/types/agriculture';

/**
 * Fetch all harvests with search and filters.
 */
export async function fetchHarvests(params?: {
  search?: string;
  plot_id?: string;
  season_id?: string;
  crop_season_id?: string;
  per_page?: number;
}): Promise<HarvestItem[]> {
  const queryParams = {
    search: params?.search,
    plot_id: params?.plot_id,
    crop_season_id: params?.crop_season_id || params?.season_id,
    per_page: params?.per_page ?? 100,
  };
  const res: any = await apiClient.get('/harvests', { params: queryParams });
  const remoteData = res?.data?.data !== undefined ? res.data.data : (Array.isArray(res?.data) ? res.data : []);
  return (Array.isArray(remoteData) ? remoteData : []).map((h: any) => ({
    ...h,
    quantity_kg: Number(h.quantity_kg ?? h.quantity) || 0,
    grade_a_kg: Number(h.grade_a_kg ?? (h.grade === 'GRADE_A' ? h.quantity : 0)) || 0,
    grade_b_kg: Number(h.grade_b_kg ?? (h.grade === 'GRADE_B' ? h.quantity : 0)) || 0,
    reject_kg: Number(h.reject_kg ?? (h.grade === 'REJECT' ? h.quantity : 0)) || 0,
    rejection_weight_kg: Number(h.rejection_weight_kg) || 0,
    quality_grade: h.quality_grade || h.grade || 'GRADE_A',
    stage_number: h.stage_number ?? 1,
    last_spray_date: h.last_spray_date,
    last_active_ingredient: h.last_active_ingredient,
    days_since_last_spray: h.days_since_last_spray,
    weighing_slip_code: h.weighing_slip_code,
    harvest_code: h.harvest_code || (h.id ? `TH-${String(h.id).replace(/-/g, '').slice(-6).toUpperCase()}` : ''),
    plot_code: h.plot_code || (h.plot ? h.plot.plot_code : ''),
    plot_name: h.plot_name || (h.plot ? h.plot.name : 'Thửa đất'),
    member_name: h.member_name || (h.plot?.assignments?.[0]?.member?.identity_information?.full_name),
    member_code: h.member_code || (h.plot?.assignments?.[0]?.member?.member_code),
    lot_code: h.lot_code || (h.lot ? h.lot.lot_code : ''),
  }));
}

/**
 * Create a new harvest with 3-tier KCS and PHI Guard enforcement (BR-FARM-001).
 */
export async function createHarvest(payload: HarvestPayload): Promise<HarvestItem> {
  let finalGrade = payload.quality_grade;
  let finalKcsStatus = payload.kcs_status || 'PASSED';

  if (payload.kcs_quick_lab?.test_result === 'LAB_REJECTED') {
    finalGrade = 'REJECT';
    finalKcsStatus = 'REJECTED';
  } else if (finalGrade === 'GRADE_A') {
    if (
      (payload.brix_level !== undefined && payload.brix_level < 7.0) ||
      (payload.uniformity_rate !== undefined && payload.uniformity_rate < 90.0)
    ) {
      finalGrade = 'GRADE_B';
    }
  }

  const backendPayload: Record<string, any> = {
    crop_season_id: payload.crop_season_id,
    plot_id: payload.plot_id,
    harvest_date: payload.harvest_date,
    quantity: Number(payload.quantity_kg),
    unit: 'kg',
    grade: finalGrade,
    quality_grade: finalGrade,
    ...(payload.brix_level !== undefined && { brix_level: Number(payload.brix_level) }),
    ...(payload.uniformity_rate !== undefined && { uniformity_rate: Number(payload.uniformity_rate) }),
    grade_a_kg: payload.grade_a_kg !== undefined ? Number(payload.grade_a_kg) : undefined,
    grade_b_kg: payload.grade_b_kg !== undefined ? Number(payload.grade_b_kg) : undefined,
    reject_kg: payload.reject_kg !== undefined ? Number(payload.reject_kg) : undefined,
    rejection_weight_kg: payload.rejection_weight_kg !== undefined ? Number(payload.rejection_weight_kg) : Number(payload.reject_kg || 0),
    weighing_slip_code: payload.weighing_slip_code,
    scale_slip_photo_url: payload.scale_slip_photo_url,
    stage_number: payload.stage_number,
    kcs_status: finalKcsStatus,
    kcs_gate_check: payload.kcs_gate_check,
    kcs_quick_lab: payload.kcs_quick_lab,
    ...(payload.harvest_ripeness_percent !== undefined && { harvest_ripeness_percent: Number(payload.harvest_ripeness_percent) }),
    ...(payload.cutting_tool_sterilized !== undefined && { cutting_tool_sterilized: Boolean(payload.cutting_tool_sterilized) }),
    ...(payload.stem_length_cm !== undefined && { stem_length_cm: Number(payload.stem_length_cm) }),
    ...(payload.crate_layer_count !== undefined && { crate_layer_count: Number(payload.crate_layer_count) }),
    ...(payload.transport_duration_hours !== undefined && { transport_duration_hours: Number(payload.transport_duration_hours) }),
    ...(payload.cold_storage_temp_c !== undefined && { cold_storage_temp_c: Number(payload.cold_storage_temp_c) }),
    ...(payload.cold_storage_humidity_percent !== undefined && { cold_storage_humidity_percent: Number(payload.cold_storage_humidity_percent) }),
  };

  const res: any = await apiClient.post('/harvests', backendPayload);
  const item = res?.data?.data || res?.data;
  if (!item) {
    throw new Error('Máy chủ không trả về dữ liệu phiếu thu hoạch.');
  }
  return {
    ...item,
    quantity_kg: Number(item.quantity_kg ?? item.quantity) || 0,
    grade_a_kg: Number(item.grade_a_kg ?? (item.grade === 'GRADE_A' ? item.quantity : 0)) || 0,
    grade_b_kg: Number(item.grade_b_kg ?? (item.grade === 'GRADE_B' ? item.quantity : 0)) || 0,
    reject_kg: Number(item.reject_kg ?? (item.grade === 'REJECT' ? item.quantity : 0)) || 0,
    quality_grade: item.quality_grade || item.grade || finalGrade,
    harvest_code: item.harvest_code || '',
    plot_code: item.plot_code || '',
    plot_name: item.plot_name || 'Thửa đất',
    lot_code: item.lot_code || '',
  };
}

/**
 * Get harvest by ID.
 */
export async function getHarvestById(id: string): Promise<HarvestItem | undefined> {
  const res: any = await apiClient.get(`/harvests/${id}`);
  return res?.data?.data || res?.data;
}

/**
 * Update an existing harvest record (KCS re-grading, test lab results, volume distribution).
 */
export async function updateHarvest(
  id: string,
  payload: Partial<HarvestPayload> & { notes?: string }
): Promise<HarvestItem> {
  let finalGrade = payload.quality_grade;
  let finalKcsStatus = payload.kcs_status;

  if (payload.kcs_quick_lab?.test_result === 'LAB_REJECTED') {
    finalGrade = 'REJECT';
    finalKcsStatus = 'REJECTED';
  } else if (finalGrade === 'GRADE_A') {
    if (
      (payload.brix_level !== undefined && payload.brix_level < 7.0) ||
      (payload.uniformity_rate !== undefined && payload.uniformity_rate < 90.0)
    ) {
      finalGrade = 'GRADE_B';
    }
  }

  const backendPayload: Record<string, any> = {
    ...(payload.harvest_date !== undefined && { harvest_date: payload.harvest_date }),
    ...(payload.quantity_kg !== undefined && { quantity: Number(payload.quantity_kg) }),
    ...(finalGrade !== undefined && { grade: finalGrade }),
    ...(finalKcsStatus !== undefined && { kcs_status: finalKcsStatus }),
    ...(payload.brix_level !== undefined && { brix_level: Number(payload.brix_level) }),
    ...(payload.uniformity_rate !== undefined && { uniformity_rate: Number(payload.uniformity_rate) }),
    ...(payload.grade_a_kg !== undefined && { grade_a_kg: Number(payload.grade_a_kg) }),
    ...(payload.grade_b_kg !== undefined && { grade_b_kg: Number(payload.grade_b_kg) }),
    ...(payload.reject_kg !== undefined && { reject_kg: Number(payload.reject_kg) }),
    ...(payload.rejection_weight_kg !== undefined && { rejection_weight_kg: Number(payload.rejection_weight_kg) }),
    ...(payload.stage_number !== undefined && { stage_number: Number(payload.stage_number) }),
    ...(payload.weighing_slip_code !== undefined && { weighing_slip_code: payload.weighing_slip_code }),
    ...(payload.kcs_gate_check !== undefined && { kcs_gate_check: payload.kcs_gate_check }),
    ...(payload.kcs_quick_lab !== undefined && { kcs_quick_lab: payload.kcs_quick_lab }),
  };

  const res: any = await apiClient.patch(`/harvests/${id}`, backendPayload);
  return res?.data?.data || res?.data || res;
}

export async function deleteHarvest(id: string): Promise<void> {
  await apiClient.delete(`/harvests/${id}`);
}

export async function auditQuotaHarvest(
  id: string,
  payload: { status: 'APPROVED' | 'REJECTED'; note?: string }
): Promise<HarvestItem> {
  const res: any = await apiClient.post(`/harvests/${id}/audit-quota`, payload);
  return res.data?.data || res.data;
}

export async function kcsGateCheck(id: string, payload: Record<string, any>): Promise<HarvestItem> {
  const res: any = await apiClient.post(`/harvests/${id}/kcs/gate-check`, payload);
  return res.data?.data || res.data;
}

export async function kcsQuickLab(id: string, payload: Record<string, any>): Promise<HarvestItem> {
  const res: any = await apiClient.post(`/harvests/${id}/kcs/quick-lab`, payload);
  return res.data?.data || res.data;
}

export async function kcsGrading(id: string, payload: Record<string, any>): Promise<HarvestItem> {
  const res: any = await apiClient.post(`/harvests/${id}/kcs/grading`, payload);
  return res.data?.data || res.data;
}

export const harvestApi = {
  getHarvests: fetchHarvests,
  fetchHarvests,
  fetchHarvestWindow,
  deleteHarvest,
  auditQuotaHarvest,
  kcsGateCheck,
  kcsQuickLab,
  kcsGrading,
};

/**
 * Tính toán cửa sổ thu hoạch tối ưu (dựa trên chu kỳ sinh trưởng và cách ly PHI)
 */
export async function fetchHarvestWindow(plotId: string, seasonId: string) {
  const res: any = await apiClient.get('/harvests/harvest-window', {
    params: { plot_id: plotId, season_id: seasonId },
  });
  return res.data?.data || res.data;
}

