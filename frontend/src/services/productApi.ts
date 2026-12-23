import { apiClient } from './apiClient';
import { tokenStorage } from './tokenStorage';

export type OcopProductStatus = 'CANDIDATE' | 'IN_EVALUATION' | 'CERTIFIED' | 'EXPIRED_RENEWAL';

export const OCOP_STANDARDS_CATEGORIES = [
  'Thực phẩm tươi sống (Rau củ quả)',
  'Thực phẩm chế biến (Sấy khô, đóng hộp, gia vị)',
  'Đồ uống không cồn (Trà, cà phê, nước quả)',
  'Đồ uống có cồn (Rượu vang, rượu lên men)',
  'Thảo dược & Mỹ phẩm thiên nhiên',
  'Thủ công mỹ nghệ & Sinh vật cảnh',
  'Dịch vụ du lịch cộng đồng & sinh thái',
];

export interface ProductItem {
  id: string;
  product_code: string;
  product_name: string;
  category: string;
  product_group_code?: string | null;
  specification?: string;
  brand?: string;
  puc_code?: string;
  production_unit_id?: string;
  production_unit_ids?: string[];
  production_unit_name?: string;
  production_unit_code?: string;
  production_units_summary?: Array<{
    id: string;
    unit_code: string;
    puc_code?: string;
    name: string;
    area?: number;
  }>;
  farm_plot_id?: string;
  farm_plot_ids?: string[];
  farm_plot_name?: string;
  farm_plot_names?: string[];
  farm_plots_summary?: Array<{
    id: string;
    plot_code: string;
    area: number;
    unit_id?: string;
    unit_code?: string;
    unit_name?: string;
  }>;
  gtin_barcode?: string;
  standard_applied?: string;
  product_story?: string;
  ocop_status?: OcopProductStatus;
  decision_number?: string;
  decision_date?: string;
  expiry_date?: string;
  dossier_id?: string;
  image_url?: string;
  quality_information?: {
    star_rating?: number;
    ocop_stars?: number;
    ocop_cert_number?: string;
    cert_date?: string;
    shelf_life_days?: number;
    storage_condition?: string;
    price?: number;
    unit?: string;
    image_url?: string;
    [key: string]: any;
  };
  star_rating?: number;
  price?: number;
  unit?: string;
  status: 'ACTIVE' | 'INACTIVE';
  cooperative_id?: string;
  created_at?: string;
  lots_count?: number;
  lots?: any[];
}

export interface CreateProductPayload {
  product_code: string;
  product_name: string;
  category: string;
  product_group_code?: string | null;
  specification?: string;
  brand?: string;
  puc_code?: string;
  production_unit_id?: string;
  production_unit_ids?: string[];
  farm_plot_id?: string;
  farm_plot_ids?: string[];
  farm_plot_name?: string;
  gtin_barcode?: string;
  standard_applied?: string;
  product_story?: string;
  ocop_status?: OcopProductStatus;
  decision_number?: string;
  decision_date?: string;
  expiry_date?: string;
  dossier_id?: string;
  star_rating?: number;
  price?: number;
  unit?: string;
  image_url?: string;
  quality_information?: any;
  cooperative_id?: string;
}

export interface AttachProductLotPayload {
  lot_id: string;
  quantity?: number;
}

const PRODUCTS_STORAGE_KEY = 'htx_ocop_products_db';

export function getStoredProducts(): ProductItem[] {
  try {
    localStorage.removeItem(PRODUCTS_STORAGE_KEY);
    const raw = localStorage.getItem(tokenStorage.getTenantScopedKey(PRODUCTS_STORAGE_KEY));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Error reading products from storage', e);
  }
  return [];
}

export function saveProductsToStorage(products: ProductItem[]): void {
  try {
    localStorage.removeItem(PRODUCTS_STORAGE_KEY);
    localStorage.setItem(tokenStorage.getTenantScopedKey(PRODUCTS_STORAGE_KEY), JSON.stringify(products));
  } catch (e) {
    console.error('Error saving products to storage', e);
  }
}

const mapApiProductItem = (item: any): ProductItem => ({
  id: item.id,
  product_code: item.product_code || item.code || item.id,
  product_name: item.product_name || item.name || 'Sản phẩm OCOP',
  category: item.category || item.quality_information?.category || 'Nông sản OCOP',
  product_group_code: item.product_group_code || null,
  specification:
    typeof item.specification === 'string'
      ? item.specification
      : item.specification?.package ||
        item.specification?.packaging ||
        (item.specification ? Object.values(item.specification).join(' • ') : ''),
  brand: item.brand || '',
  puc_code: item.puc_code,
  production_unit_id: item.production_unit_id || undefined,
  production_unit_ids: Array.isArray(item.production_unit_ids)
    ? item.production_unit_ids
    : item.production_unit_id
      ? [item.production_unit_id]
      : [],
  production_units_summary: Array.isArray(item.production_units_summary) ? item.production_units_summary : [],
  production_unit_name: item.production_unit_name || undefined,
  production_unit_code: item.production_unit_code || undefined,
  farm_plot_id: item.farm_plot_id,
  farm_plot_ids: Array.isArray(item.farm_plot_ids)
    ? item.farm_plot_ids
    : item.farm_plot_id
    ? [item.farm_plot_id]
    : [],
  farm_plot_name: item.farm_plot_name || item.plot?.plot_code || undefined,
  farm_plot_names: Array.isArray(item.farm_plot_names) ? item.farm_plot_names : [],
  farm_plots_summary: Array.isArray(item.farm_plots_summary) ? item.farm_plots_summary : [],
  gtin_barcode: item.gtin_barcode,
  standard_applied: item.standard_applied,
  product_story: item.product_story,
  ocop_status:
    item.ocop_status ||
    (item.decision_number || item.quality_information?.ocop_cert_number ? 'CERTIFIED' : 'CANDIDATE'),
  decision_number: item.decision_number,
  decision_date: item.decision_date,
  expiry_date: item.expiry_date,
  dossier_id: item.dossier_id,
  image_url: item.image_url || item.quality_information?.image_url,
  quality_information: item.quality_information || {},
  star_rating: item.quality_information?.star_rating || item.star_rating || undefined,
  price: Number(item.quality_information?.price || item.price || 0),
  unit: item.quality_information?.unit || item.unit || 'Kg',
  status: item.status || 'ACTIVE',
  created_at: item.created_at,
  lots_count: item.lots_count ?? (Array.isArray(item.lots) ? item.lots.length : 0),
  lots: item.lots || [],
});

export const productApi = {
  async getProducts(params: any = {}): Promise<ProductItem[]> {
    const res: any = await apiClient.get('/products', { params });
    const rawList = Array.isArray(res.data) ? res.data : (res.data?.data || res || []);
    const mapped = Array.isArray(rawList) ? rawList.map(mapApiProductItem) : [];
    saveProductsToStorage(mapped);
    return mapped;
  },

  async createProduct(payload: CreateProductPayload): Promise<ProductItem> {
    const spec =
      typeof payload.specification === 'string'
        ? { package: payload.specification, packaging: payload.specification }
        : payload.specification || { package: 'Chuẩn OCOP', packaging: 'Túi/Hộp' };

    const backendPayload = {
      product_code: payload.product_code,
      product_name: payload.product_name,
      category: payload.category,
      product_group_code: payload.product_group_code ? payload.product_group_code.trim() : null,
      specification: spec,
      brand: payload.brand || '',
      puc_code: payload.puc_code,
      production_unit_id: payload.production_unit_id || (payload.production_unit_ids?.[0] ?? null),
      production_unit_ids:
        payload.production_unit_ids ?? (payload.production_unit_id ? [payload.production_unit_id] : []),
      farm_plot_id: payload.farm_plot_id || (payload.farm_plot_ids?.[0] ?? null),
      farm_plot_ids: payload.farm_plot_ids ?? (payload.farm_plot_id ? [payload.farm_plot_id] : []),
      gtin_barcode: payload.gtin_barcode,
      standard_applied: payload.standard_applied,
      product_story: payload.product_story,
      ocop_status: payload.ocop_status || 'CANDIDATE',
      decision_number: payload.decision_number,
      decision_date: payload.decision_date,
      expiry_date: payload.expiry_date,
      dossier_id: payload.dossier_id,
      quality_information: {
        ...(payload.quality_information || {}),
        image_url: payload.image_url,
        ...(payload.star_rating !== undefined ? { star_rating: payload.star_rating } : {}),
        price: payload.price || 0,
        unit: payload.unit || 'Kg',
      },
    };

    const res: any = await apiClient.post('/products', backendPayload);
    const data = res.data?.data || res.data || res;
    return mapApiProductItem(data);
  },

  async updateProduct(
    id: string,
    payload: Partial<CreateProductPayload> & { status?: 'ACTIVE' | 'INACTIVE' }
  ): Promise<ProductItem> {
    const spec =
      payload.specification !== undefined
        ? typeof payload.specification === 'string'
          ? { package: payload.specification, packaging: payload.specification }
          : payload.specification
        : undefined;

    const backendPayload: Record<string, any> = {
      ...(payload.product_name !== undefined ? { product_name: payload.product_name } : {}),
      ...(payload.category !== undefined ? { category: payload.category } : {}),
      ...(payload.product_group_code !== undefined
        ? { product_group_code: payload.product_group_code ? payload.product_group_code.trim() : null }
        : {}),
      ...(spec !== undefined ? { specification: spec } : {}),
      ...(payload.brand !== undefined ? { brand: payload.brand } : {}),
      ...(payload.puc_code !== undefined ? { puc_code: payload.puc_code } : {}),
      ...(payload.production_unit_id !== undefined ? { production_unit_id: payload.production_unit_id || null } : {}),
      ...(payload.farm_plot_id !== undefined ? { farm_plot_id: payload.farm_plot_id || null } : {}),
      ...(payload.farm_plot_ids !== undefined ? { farm_plot_ids: payload.farm_plot_ids } : {}),
      ...(payload.gtin_barcode !== undefined ? { gtin_barcode: payload.gtin_barcode } : {}),
      ...(payload.standard_applied !== undefined ? { standard_applied: payload.standard_applied } : {}),
      ...(payload.product_story !== undefined ? { product_story: payload.product_story } : {}),
      ...(payload.ocop_status !== undefined ? { ocop_status: payload.ocop_status } : {}),
      ...(payload.decision_number !== undefined ? { decision_number: payload.decision_number } : {}),
      ...(payload.decision_date !== undefined ? { decision_date: payload.decision_date } : {}),
      ...(payload.expiry_date !== undefined ? { expiry_date: payload.expiry_date } : {}),
      ...(payload.dossier_id !== undefined ? { dossier_id: payload.dossier_id } : {}),
      ...(payload.status !== undefined ? { status: payload.status } : {}),
      quality_information: {
        ...(payload.quality_information || {}),
        ...(payload.image_url !== undefined ? { image_url: payload.image_url } : {}),
        ...(payload.star_rating !== undefined ? { star_rating: payload.star_rating } : {}),
        ...(payload.price !== undefined ? { price: payload.price } : {}),
        ...(payload.unit !== undefined ? { unit: payload.unit } : {}),
      },
    };

    const res: any = await apiClient.patch(`/products/${id}`, backendPayload);
    const data = res.data?.data || res.data || res;
    return mapApiProductItem(data);
  },

  async attachLotToProduct(productId: string, payload: AttachProductLotPayload): Promise<any> {
    const res = await apiClient.post(`/products/${productId}/lots`, payload);
    return res.data;
  },

  async getProductLots(productId: string): Promise<any[]> {
    const res: any = await apiClient.get(`/products/${productId}/lots`);
    return Array.isArray(res.data) ? res.data : (res.data?.data || []);
  },

  async detachLotFromProduct(productId: string, lotId: string): Promise<any> {
    const res: any = await apiClient.delete(`/products/${productId}/lots/${lotId}`);
    return res.data;
  },

  async deleteProduct(id: string): Promise<void> {
    await apiClient.delete(`/products/${id}`);
  },
};

