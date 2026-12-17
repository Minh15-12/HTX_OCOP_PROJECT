import { apiClient } from './apiClient';
import { getVietnamDateString } from '@/utils/formatters';
import type { Gs1LotItem, LotLifecycleStatus } from '@/types/agriculture';

export async function fetchLots(params?: { status?: string; search?: string }): Promise<Gs1LotItem[]> {
  const res: any = await apiClient.get('/lots', { params });
  const apiData = Array.isArray(res.data) ? res.data : (res.data?.data || []);

  let lots: Gs1LotItem[] = (Array.isArray(apiData) ? apiData : []).map((item: any) => ({
    id: item.id,
    lot_code: item.lot_code,
    harvest_id: item.harvest_id,
    harvest_date: item.harvest_date || item.created_at?.slice(0, 10),
    quantity: Number(item.quantity || 0),
    remaining_quantity: Number(item.remaining_quantity ?? item.quantity ?? 0),
    unit: item.unit || 'KG',
    status: (item.status as LotLifecycleStatus) || 'AVAILABLE',
    gtin: item.gtin,
    expiry_date: item.expiry_date,
    is_recalled: item.status === 'RECALLED' || Boolean(item.is_recalled),
    recalled_at: item.recalled_at,
    recall_reason: item.recall_reason,
    parent_lot_id: item.parent_lot_id,
    transformation_type: item.transformation_type || 'DIRECT',
    tare_loss_kg: Number(item.tare_loss_kg || 0),
    source_information: item.source_information || '',
    season_name: item.season_name || '',
    plot_code: item.plot_code || '',
    crop_name: item.crop_name || 'Nông sản OCOP',
    created_at: item.created_at || new Date().toISOString(),
  }));

  if (params?.status && params.status !== 'ALL') {
    lots = lots.filter((l) => l.status === params.status);
  }
  if (params?.search) {
    const q = params.search.toLowerCase().trim();
    lots = lots.filter(
      (l) =>
        l.lot_code.toLowerCase().includes(q) ||
        (l.plot_code && l.plot_code.toLowerCase().includes(q)) ||
        (l.season_name && l.season_name.toLowerCase().includes(q))
    );
  }
  return lots;
}

/**
 * Kích hoạt Thu hồi khẩn cấp lô sản phẩm (VietGAP Mục 4.10)
 */
export async function recallLot(id: string, reason: string): Promise<Gs1LotItem> {
  const res: any = await apiClient.post(`/lots/${id}/recall`, { reason });
  return res?.data?.data || res?.data;
}

/**
 * Chia tách lô thô thành các lô đóng gói thành phẩm
 */
export async function splitLot(
  id: string,
  payload: { split_items: Array<{ quantity: number; packaging_type?: string }>; tare_loss_kg?: number }
): Promise<Gs1LotItem[]> {
  const res: any = await apiClient.post(`/lots/${id}/split`, payload);
  const items = res?.data?.data || res?.data;
  if (!Array.isArray(items)) return [];

  return items.map((c: any) => ({
    id: c.id,
    lot_code: c.lot_code,
    harvest_id: c.harvest_id,
    harvest_date: c.harvest_date || getVietnamDateString(),
    quantity: Number(c.quantity),
    remaining_quantity: Number(c.quantity),
    unit: c.unit || 'KG',
    status: (c.status as LotLifecycleStatus) || 'PACKED',
    gtin: c.gtin,
    expiry_date: c.expiry_date,
    parent_lot_id: id,
    transformation_type: 'SPLIT',
    source_information: c.source_information,
    season_name: c.season_name,
    plot_code: c.plot_code,
    created_at: c.created_at || new Date().toISOString(),
  }));
}
