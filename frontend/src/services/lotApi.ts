import { apiClient } from './apiClient';
import type { Gs1LotItem, LotLifecycleStatus } from '@/types/agriculture';
import { initialHarvests, getStoredHarvests } from './harvestApi';

const LOTS_STORAGE_KEY = 'htx_ocop_gs1_lots_db';

// Initial seed lots derived from demo harvests
export const initialLots: Gs1LotItem[] = initialHarvests.map((h, idx) => ({
  id: h.lot_id || `lot-${idx + 1}`,
  lot_code: h.lot_code || `LOT-TT-DEFAULT-${idx + 1}`,
  harvest_id: h.id,
  harvest_date: h.harvest_date,
  quantity: Number(h.quantity_kg) || 0,
  remaining_quantity: Number(h.quantity_kg) || 0,
  unit: 'KG',
  status: idx === 2 ? 'PACKED' : idx === 3 ? 'DISTRIBUTED' : 'AVAILABLE',
  source_information: `Thu hoạch từ ${h.plot_name} (${h.plot_code}) - Vụ ${h.crop_season_name}`,
  season_name: h.crop_season_name,
  plot_code: h.plot_code,
  crop_name: 'Ớt chuông Sweet Palermo',
  created_at: h.created_at || new Date().toISOString(),
}));

function getStoredLots(): Gs1LotItem[] {
  let lots: Gs1LotItem[] = initialLots;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LOTS_STORAGE_KEY);
      if (raw) {
        lots = JSON.parse(raw);
      }
    } catch {
      lots = initialLots;
    }
  }

  // Auto-sync with stored harvests to ensure every harvest has a corresponding lot
  const storedHarvests = getStoredHarvests();
  const existingCodes = new Set(lots.map((l) => l.lot_code));

  for (const h of storedHarvests) {
    if (h.lot_code && !existingCodes.has(h.lot_code)) {
      const newLot: Gs1LotItem = {
        id: h.lot_id || `lot-${h.id}`,
        lot_code: h.lot_code,
        harvest_id: h.id,
        harvest_date: h.harvest_date,
        quantity: Number(h.quantity_kg) || 0,
        remaining_quantity: Number(h.quantity_kg) || 0,
        unit: 'KG',
        status: 'AVAILABLE',
        source_information: `Thu hoạch từ ${h.plot_name || h.plot_code} - Vụ ${h.crop_season_name || 'Vụ OCOP'}`,
        season_name: h.crop_season_name || 'Vụ Canh Tác OCOP',
        plot_code: h.plot_code || '',
        crop_name: 'Ớt chuông Sweet Palermo',
        created_at: h.created_at || new Date().toISOString(),
      };
      lots.unshift(newLot);
      existingCodes.add(h.lot_code);
    }
  }

  return lots;
}

function saveStoredLots(lots: Gs1LotItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOTS_STORAGE_KEY, JSON.stringify(lots));
  } catch (err) {
    console.error('Failed to save lots to localStorage', err);
  }
}

export async function fetchLots(params?: { status?: string; search?: string }): Promise<Gs1LotItem[]> {
  let resultLots: Gs1LotItem[] = [];

  try {
    const res: any = await apiClient.get('/lots', { params });
    const apiData = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    if (apiData.length > 0) {
      resultLots = apiData.map((item: any) => ({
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
    }
  } catch (err) {
    console.warn('API /lots unavailable, falling back to local lots store:', err);
  }

  // Merge with locally stored lots to ensure zero data gap
  const localLots = getStoredLots();
  const existingCodes = new Set(resultLots.map((l) => l.lot_code));
  for (const l of localLots) {
    if (!existingCodes.has(l.lot_code)) {
      resultLots.push(l);
      existingCodes.add(l.lot_code);
    }
  }

  let lots = resultLots;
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

export async function updateLotStatus(id: string, status: LotLifecycleStatus): Promise<Gs1LotItem> {
  try {
    const res: any = await apiClient.patch(`/lots/${id}`, { status });
    if (res.data) return res.data;
  } catch (err) {
    console.warn('API PATCH /lots failed, updating local store:', err);
  }

  const lots = getStoredLots();
  const index = lots.findIndex((l) => l.id === id || l.lot_code === id);
  if (index === -1) {
    throw new Error(`Không tìm thấy lô hàng với ID: ${id}`);
  }
  lots[index].status = status;
  saveStoredLots(lots);
  return lots[index];
}

/**
 * Kích hoạt Thu hồi khẩn cấp lô sản phẩm (VietGAP Mục 4.10)
 */
export async function recallLot(id: string, reason: string): Promise<Gs1LotItem> {
  const res: any = await apiClient.post(`/lots/${id}/recall`, { reason });
  const item = res?.data?.data || res?.data;

  const lots = getStoredLots();
  const index = lots.findIndex((l) => l.id === id || l.lot_code === id);
  if (index !== -1) {
    lots[index].status = 'RECALLED';
    lots[index].is_recalled = true;
    lots[index].recall_reason = reason;
    lots[index].recalled_at = new Date().toISOString();
    saveStoredLots(lots);
  }

  return item || lots[index];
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

  // Cập nhật local storage
  const lots = getStoredLots();
  const parentIdx = lots.findIndex((l) => l.id === id || l.lot_code === id);
  if (parentIdx !== -1) {
    lots[parentIdx].status = 'TRANSFORMED';
    lots[parentIdx].tare_loss_kg = payload.tare_loss_kg || 0;
  }

  if (Array.isArray(items)) {
    const newLots: Gs1LotItem[] = items.map((c: any) => ({
      id: c.id,
      lot_code: c.lot_code,
      harvest_id: c.harvest_id,
      harvest_date: c.harvest_date || new Date().toISOString().slice(0, 10),
      quantity: Number(c.quantity),
      remaining_quantity: Number(c.quantity),
      unit: c.unit || 'KG',
      status: 'PACKED',
      gtin: c.gtin,
      expiry_date: c.expiry_date,
      parent_lot_id: id,
      transformation_type: 'SPLIT',
      source_information: c.source_information,
      season_name: c.season_name,
      plot_code: c.plot_code,
      created_at: c.created_at || new Date().toISOString(),
    }));
    saveStoredLots([...newLots, ...lots]);
    return newLots;
  }

  saveStoredLots(lots);
  return [];
}
