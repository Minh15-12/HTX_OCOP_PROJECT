import { apiClient } from './apiClient';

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
  specification?: string;
  brand?: string;
  puc_code?: string;
  farm_plot_id?: string;
  farm_plot_name?: string;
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
  specification?: string;
  brand?: string;
  puc_code?: string;
  farm_plot_id?: string;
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

const fallbackProducts: ProductItem[] = [
  {
    id: 'prd-palermo-red',
    product_code: 'PRD-PALERMO-RED',
    product_name: 'Ớt Chuông Sweet Palermo Đỏ (OCOP 4 Sao)',
    category: 'Thực phẩm tươi sống (Rau củ quả)',
    specification: 'Túi hút chân không 500g, tem chống giả GS1',
    brand: 'HTX Nông nghiệp Tân Tiến',
    puc_code: 'PUC-49-015-9923',
    farm_plot_name: 'Nhà kính CNC 01',
    gtin_barcode: '8938501234015',
    standard_applied: 'VietGAP TCVN 11892-1:2017',
    product_story: 'Ớt chuông Sweet Palermo giống Rijk Zwaan thuần chủng canh tác bán thủy canh trên mùn xơ dừa hữu cơ vi sinh, tưới nhỏ giọt bù áp Israel đạt độ ngọt Brix ≥ 8.5°Bx, giàu vitamin C và chất chống oxy hóa bản sắc xứ sở sương mù Đà Lạt.',
    ocop_status: 'CERTIFIED',
    decision_number: 'QĐ-UBND-2026-089',
    decision_date: '2026-01-15',
    expiry_date: '2029-01-15',
    quality_information: {
      star_rating: 4,
      ocop_cert_number: 'QĐ-UBND-2026-089',
      cert_date: '2026-01-15',
      shelf_life_days: 21,
      storage_condition: 'Bảo quản mát 8-12°C',
    },
    star_rating: 4,
    price: 65000,
    unit: 'Túi 500g',
    status: 'ACTIVE',
    lots_count: 2,
  },
  {
    id: 'prd-palermo-yellow',
    product_code: 'PRD-PALERMO-YEL',
    product_name: 'Ớt Chuông Sweet Palermo Vàng (OCOP 4 Sao)',
    category: 'Thực phẩm tươi sống (Rau củ quả)',
    specification: 'Hộp carton 1kg có màng thoáng khí',
    brand: 'HTX Nông nghiệp Tân Tiến',
    puc_code: 'PUC-49-015-9924',
    farm_plot_name: 'Nhà kính CNC 02',
    gtin_barcode: '8938501234022',
    standard_applied: 'VietGAP TCVN 11892-1:2017',
    product_story: 'Palermo Vàng đạt độ ngọt thanh Brix 9.0°Bx, màu vàng ánh kim đồng đều, kiểm soát dư lượng PHI 0 ngày thu hoạch an toàn tuyệt đối.',
    ocop_status: 'CERTIFIED',
    decision_number: 'QĐ-UBND-2026-089',
    decision_date: '2026-01-15',
    expiry_date: '2029-01-15',
    quality_information: {
      star_rating: 4,
      ocop_cert_number: 'QĐ-UBND-2026-089',
      cert_date: '2026-01-15',
      shelf_life_days: 21,
      storage_condition: 'Bảo quản mát 8-12°C',
    },
    star_rating: 4,
    price: 120000,
    unit: 'Hộp 1kg',
    status: 'ACTIVE',
    lots_count: 1,
  },
  {
    id: 'prd-lettuce-hydro',
    product_code: 'PRD-LETTUCE-01',
    product_name: 'Xà Lách Thủy Canh Mỡ Đà Lạt (OCOP 3 Sao)',
    category: 'Thực phẩm tươi sống (Rau củ quả)',
    specification: 'Túi màng sinh học 300g giữ nguyên rễ',
    brand: 'HTX Nông nghiệp Tân Tiến',
    puc_code: 'PUC-49-015-9925',
    farm_plot_name: 'Nhà màng Thủy canh 03',
    gtin_barcode: '8938501234039',
    standard_applied: 'VietGAP TCVN 11892-1:2017',
    product_story: 'Xà lách mỡ đóng túi màng thở sinh học giữ nguyên bầu rễ dinh dưỡng, tươi giòn tự nhiên không dùng thuốc trừ sâu hóa học.',
    ocop_status: 'CERTIFIED',
    decision_number: 'QĐ-UBND-2023-334',
    decision_date: '2023-08-20',
    expiry_date: '2026-08-20',
    quality_information: {
      star_rating: 3,
      ocop_cert_number: 'QĐ-UBND-2023-334',
      cert_date: '2023-08-20',
      shelf_life_days: 10,
      storage_condition: 'Nhiệt độ 5-10°C',
    },
    star_rating: 3,
    price: 35000,
    unit: 'Túi 300g',
    status: 'ACTIVE',
    lots_count: 1,
  },
  {
    id: 'prd-strawberry-fresh',
    product_code: 'PRD-STRAW-01',
    product_name: 'Dâu Tây New Zealand Canh Tác Hữu Cơ Đà Lạt',
    category: 'Thực phẩm tươi sống (Rau củ quả)',
    specification: 'Hộp giấy Kraft quai xách sinh học 500g',
    brand: 'HTX Nông nghiệp Tân Tiến',
    puc_code: 'PUC-49-015-9928',
    farm_plot_name: 'Vùng dâu giàn treo công nghệ cao',
    gtin_barcode: '8938501234088',
    standard_applied: 'Hữu cơ VietGAP',
    product_story: 'Dâu tây giống New Zealand thụ phấn tự nhiên bằng ong mật, thu hoạch lúc sáng sớm khi quả còn phủ sương.',
    ocop_status: 'CANDIDATE',
    star_rating: 4,
    price: 180000,
    unit: 'Hộp 500g',
    status: 'ACTIVE',
    lots_count: 1,
  },
];

export function getStoredProducts(): ProductItem[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Error reading products from storage', e);
  }
  return fallbackProducts;
}

export function saveProductsToStorage(products: ProductItem[]): void {
  try {
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
  } catch (e) {
    console.error('Error saving products to storage', e);
  }
}

export const productApi = {
  async getProducts(params: any = {}): Promise<ProductItem[]> {
    try {
      const res: any = await apiClient.get('/products', { params });
      const rawList = Array.isArray(res.data) ? res.data : (res.data?.data || res || []);
      if (Array.isArray(rawList)) {
        const mapped = rawList.map((item: any) => ({
          id: item.id,
          product_code: item.product_code || item.code || item.id,
          product_name: item.product_name || item.name || 'Sản phẩm OCOP',
          category: item.category || item.quality_information?.category || 'Nông sản OCOP',
          specification: typeof item.specification === 'string'
            ? item.specification
            : (item.specification?.package || item.specification?.packaging || (item.specification ? Object.values(item.specification).join(' • ') : '')),
          brand: item.brand || 'HTX',
          puc_code: item.puc_code,
          farm_plot_id: item.farm_plot_id,
          farm_plot_name: item.farm_plot_name || (item.farm_plot_id ? 'Thửa đất HTX' : undefined),
          gtin_barcode: item.gtin_barcode,
          standard_applied: item.standard_applied,
          product_story: item.product_story,
          ocop_status: item.ocop_status || (item.decision_number || item.quality_information?.ocop_cert_number ? 'CERTIFIED' : 'CANDIDATE'),
          decision_number: item.decision_number,
          decision_date: item.decision_date,
          expiry_date: item.expiry_date,
          dossier_id: item.dossier_id,
          image_url: item.image_url || item.quality_information?.image_url,
          quality_information: item.quality_information || {},
          star_rating: item.quality_information?.star_rating || item.star_rating || (item.decision_number ? 4 : undefined),
          price: Number(item.quality_information?.price || item.price || 0),
          unit: item.quality_information?.unit || item.unit || 'Kg',
          status: item.status || 'ACTIVE',
          created_at: item.created_at,
          lots_count: item.lots_count || (Array.isArray(item.lots) ? item.lots.length : 0),
          lots: item.lots || [],
        }));
        saveProductsToStorage(mapped);
        return mapped;
      }
    } catch (err) {
      console.warn('API getProducts notice, using fallback storage:', err);
    }
    return getStoredProducts();
  },

  async createProduct(payload: CreateProductPayload): Promise<ProductItem> {
    const spec = typeof payload.specification === 'string'
      ? { package: payload.specification, packaging: payload.specification }
      : (payload.specification || { package: 'Chuẩn OCOP', packaging: 'Túi/Hộp' });

    const backendPayload = {
      product_code: payload.product_code,
      product_name: payload.product_name,
      category: payload.category,
      specification: spec,
      brand: payload.brand || 'HTX',
      puc_code: payload.puc_code,
      farm_plot_id: payload.farm_plot_id,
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
        star_rating: payload.star_rating || (payload.ocop_status === 'CERTIFIED' ? 4 : undefined),
        price: payload.price || 0,
        unit: payload.unit || 'Kg',
      },
    };

    let data: any = {};
    try {
      const res: any = await apiClient.post('/products', backendPayload);
      data = res.data?.data || res.data || res;
    } catch (apiErr) {
      console.warn('API createProduct error, saving locally:', apiErr);
    }

    const formatted: ProductItem = {
      id: data.id || `prd-${Date.now()}`,
      product_code: data.product_code || payload.product_code,
      product_name: data.product_name || payload.product_name,
      category: data.category || payload.category,
      specification: typeof data.specification === 'object' ? data.specification?.package || JSON.stringify(data.specification) : (data.specification || payload.specification),
      brand: data.brand || payload.brand,
      puc_code: data.puc_code || payload.puc_code,
      farm_plot_id: data.farm_plot_id || payload.farm_plot_id,
      farm_plot_name: payload.farm_plot_name || (payload.farm_plot_id ? 'Thửa đất HTX' : undefined),
      gtin_barcode: data.gtin_barcode || payload.gtin_barcode,
      standard_applied: data.standard_applied || payload.standard_applied,
      product_story: data.product_story || payload.product_story,
      ocop_status: data.ocop_status || payload.ocop_status || 'CANDIDATE',
      decision_number: data.decision_number || payload.decision_number,
      decision_date: data.decision_date || payload.decision_date,
      expiry_date: data.expiry_date || payload.expiry_date,
      dossier_id: data.dossier_id || payload.dossier_id,
      image_url: payload.image_url || data.quality_information?.image_url,
      star_rating: payload.star_rating,
      price: payload.price || 0,
      unit: payload.unit || 'Kg',
      quality_information: data.quality_information || backendPayload.quality_information,
      status: data.status || 'ACTIVE',
      lots_count: 0,
    };

    const list = getStoredProducts();
    saveProductsToStorage([formatted, ...list]);
    return formatted;
  },

  async attachLotToProduct(productId: string, payload: AttachProductLotPayload): Promise<any> {
    const res = await apiClient.post(`/products/${productId}/lots`, payload);
    const list = getStoredProducts();
    const updated = list.map((p) => {
      if (p.id === productId) {
        return {
          ...p,
          lots_count: (p.lots_count || 0) + 1,
          lots: [...(p.lots || []), { lot_id: payload.lot_id, quantity: payload.quantity }],
        };
      }
      return p;
    });
    saveProductsToStorage(updated);
    return res.data;
  },

  async getProductLots(productId: string): Promise<any[]> {
    try {
      const res: any = await apiClient.get(`/products/${productId}/lots`);
      return Array.isArray(res.data) ? res.data : (res.data?.data || []);
    } catch (err) {
      return [];
    }
  },

  async detachLotFromProduct(productId: string, lotId: string): Promise<any> {
    try {
      await apiClient.delete(`/products/${productId}/lots/${lotId}`);
    } catch (err) {
      console.warn('API detachLot notice, updating local storage:', err);
    }
    const list = getStoredProducts();
    const updated = list.map((p) => {
      if (p.id === productId) {
        const remaining = (p.lots || []).filter(
          (l: any) => l.lot_id !== lotId && l.id !== lotId && l.harvest_code !== lotId
        );
        return {
          ...p,
          lots: remaining,
          lots_count: Math.max(0, remaining.length),
        };
      }
      return p;
    });
    saveProductsToStorage(updated);
    return { success: true };
  },
};

