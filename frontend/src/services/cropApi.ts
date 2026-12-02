import { apiClient } from './apiClient';
import type { CropItem } from '@/types/agriculture';

function mapCropFromApi(item: any): CropItem {
  return {
    id: item.id,
    crop_code: item.crop_code,
    name: item.name,
    scientific_name: item.scientific_name || '',
    category: item.category || 'Nông sản',
    growth_duration_days: Number(item.growth_duration_days ?? 120),
    days_to_first_harvest: Number(item.days_to_first_harvest ?? 75),
    standard_yield_ton_ha: Number(item.standard_yield_ton_ha ?? 70),
    planting_density_per_sqm:
      item.planting_density_per_sqm !== null && item.planting_density_per_sqm !== undefined
        ? Number(item.planting_density_per_sqm)
        : null,
    default_phi_days: Number(item.default_phi_days ?? 7),
    quality_standard: item.quality_standard || '',
    origin: item.origin || '',
    description: item.description || '',
    status: (item.status as 'ACTIVE' | 'INACTIVE') || 'ACTIVE',
    seasons_count: item.seasons_count !== undefined ? Number(item.seasons_count) : undefined,
    related_seasons: Array.isArray(item.related_seasons) ? item.related_seasons : undefined,
  };
}

export async function fetchCrops(params?: { category?: string; search?: string; status?: string }): Promise<CropItem[]> {
  const res: any = await apiClient.get('/crops', { params });
  const apiData = Array.isArray(res.data) ? res.data : (res.data?.data || []);
  return apiData.map(mapCropFromApi);
}

export async function fetchCropDetail(id: string): Promise<CropItem> {
  const res: any = await apiClient.get(`/crops/${id}`);
  const item = res.data?.data ?? res.data;
  return mapCropFromApi(item);
}

export async function createCrop(payload: Omit<CropItem, 'id'>): Promise<CropItem> {
  const res: any = await apiClient.post('/crops', payload);
  const item = res.data?.data ?? res.data;
  return mapCropFromApi(item);
}

export async function updateCrop(id: string, payload: Partial<CropItem>): Promise<CropItem> {
  const res: any = await apiClient.patch(`/crops/${id}`, payload);
  const item = res.data?.data ?? res.data;
  return mapCropFromApi(item);
}

export async function deleteCrop(id: string): Promise<void> {
  await apiClient.delete(`/crops/${id}`);
}
