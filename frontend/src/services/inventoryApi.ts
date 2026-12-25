import { apiClient, createIdempotencyKey } from './apiClient';
import { getVietnamDateString } from '@/utils/formatters';
import {
  Material,
  StockReceipt,
  MaterialCategory,
  MemberToolTracking,
  Voucher02Data,
  MaterialReconciliationReport,
} from '../types/inventory';

const mapCategory = (cat?: string): MaterialCategory => {
  if (!cat) return 'Phân bón';
  const c = cat.toUpperCase();
  if (c.includes('FERTILIZER') || c.includes('PHÂN BÓN') || c.includes('PHAN_BON') || c.includes('PHÂN')) return 'Phân bón';
  if (c.includes('PESTICIDE') || c.includes('BVTV') || c.includes('THUỐC') || c.includes('THUOC')) return 'Thuốc BVTV Sinh học';
  if (c.includes('TOOL') || c.includes('NÔNG CỤ') || c.includes('NONG_CU') || c.includes('CCDC')) return 'Nông cụ';
  if (c.includes('OTHER') || c.includes('SEED') || c.includes('BAO BÌ') || c.includes('ĐÓNG GÓI') || c.includes('PACKAGING') || c.includes('GIONG')) return 'Vật tư đóng gói';
  return (cat as MaterialCategory) || 'Phân bón';
};

const toBackendCategory = (cat?: string): string => {
  if (!cat) return 'FERTILIZER';
  const c = cat.toUpperCase();
  if (c === 'FERTILIZER' || c === 'PESTICIDE' || c === 'TOOL' || c === 'PACKAGING' || c === 'SEED' || c === 'OTHER') {
    return c;
  }
  if (c.includes('PHÂN')) return 'FERTILIZER';
  if (c.includes('BVTV') || c.includes('THUỐC')) return 'PESTICIDE';
  if (c.includes('NÔNG CỤ')) return 'TOOL';
  if (c.includes('ĐÓNG GÓI') || c.includes('BAO BÌ')) return 'PACKAGING';
  return 'OTHER';
};

export interface PendingInventorySummary {
  pending_issues_count: number;
  pending_bom_issues_count: number;
  pending_credit_issues_count: number;
  pending_receipts_count: number;
  open_stock_counts_count: number;
  total_pending_actions: number;
}

export const mapApiMaterialToFrontend = (item: any): Material => {
  const category = mapCategory(item.category || item.type);
  const isDurable = Boolean(item.is_durable_tool ?? item.isDurableTool ?? (category === 'Nông cụ' || item.category === 'TOOL'));
  const safety = item.safety_information || {};
  return {
    id: item.id || item.code,
    code: item.sku || item.code || item.id,
    name: item.name || '',
    category,
    accountCode: item.account_code || item.accountCode || (isDurable ? '1525' : '1521'),
    isDurableTool: isDurable,
    stockQty: Number(item.available_stock ?? item.current_stock ?? item.stock_qty ?? item.stockQty ?? 0),
    unit: item.unit || 'kg',
    usageUnit: item.usage_unit || item.unit || 'kg',
    conversionFactor: Number(item.conversion_factor ?? 1),
    minSafetyStock: Number(item.min_safety_stock ?? item.reorder_threshold ?? item.minSafetyStock ?? 0),
    unitPrice: Number(item.unit_price ?? safety.unit_price ?? item.latest_unit_price ?? item.unitPrice ?? 0),
    supplierName: item.supplier_name || safety.supplier_name || item.supplierName || '',
    warehouseName: item.warehouse_name || safety.warehouse_name || item.warehouseName || '',
    expiryDate: item.expiry_date || safety.expiry_date || item.expiryDate || '',
    description: item.description || safety.description || '',
    phiDays: safety.phi_days !== undefined ? Number(safety.phi_days) : undefined,
    activeIngredient: safety.active_ingredient || '',
    resistanceGroup: safety.resistance_group || '',
    formulation: safety.formulation || '',
    dosage: safety.dosage || '',
    recommendedDoseMin: safety.recommended_dose_min !== undefined && safety.recommended_dose_min !== null ? Number(safety.recommended_dose_min) : null,
    recommendedDoseMax: safety.recommended_dose_max !== undefined && safety.recommended_dose_max !== null ? Number(safety.recommended_dose_max) : null,
    doseUnit: safety.dose_unit || '',
    compatibilityTags: Array.isArray(safety.compatibility_tags) ? safety.compatibility_tags : [],
    usageGroup: safety.usage_group || '',
    farmerUsageHint: safety.farmer_usage_hint || '',
    pestTargets: Array.isArray(safety.pest_targets) ? safety.pest_targets : [],
    isBiocontrolAgent: Boolean(safety.is_biocontrol_agent),
    batches: Array.isArray(item.batches) ? item.batches : [],
    rawCategory: item.category || '',
    regulatoryStatus: item.regulatory_status || 'ALLOWED',
    restrictedReason: item.restricted_reason || null,
    activeIngredientId: item.active_ingredient_id || null,
    status: item.status || 'ACTIVE',
  };
};

export const mapApiReceiptToFrontend = (item: any): StockReceipt => {
  const lines = Array.isArray(item.lines) ? item.lines : [];
  const firstLine = lines[0];
  const summedQty = lines.length > 0
    ? lines.reduce((sum: number, l: any) => sum + Number(l.quantity || 0), 0)
    : Number(item.quantity ?? item.qty ?? 0);
  const resolvedName =
    lines.length > 1
      ? `${firstLine?.material?.name || firstLine?.material_name || 'Vật tư'} (+${lines.length - 1} mục)`
      : (firstLine?.material?.name || firstLine?.material_name || item.material_name || item.itemName || 'Vật tư Nông nghiệp');

  return {
    id: item.receipt_number || item.issue_number || item.id,
    rawId: item.id,
    status: item.status || 'DRAFT',
    type: item.type || (item.receipt_number ? 'IN' : 'OUT'),
    itemId: firstLine?.material_id || item.material_id || item.itemId || '',
    itemName: resolvedName,
    qty: summedQty,
    unit: firstLine?.material?.unit || firstLine?.material_unit || item.unit || 'kg',
    unitPrice: Number(firstLine?.unit_price ?? item.unit_price ?? item.unitPrice ?? 0),
    totalAmount: Number(item.total_amount ?? (summedQty * Number(firstLine?.unit_price ?? item.unit_price ?? 0))),
    paymentMode: item.payment_mode,
    warehouseId: item.warehouse_id,
    warehouseName: item.warehouse_name || item.warehouse?.name || '',
    supplierName: item.supplier_information?.name || item.supplier_information?.supplier_name || '',
    lines,
    date: (item.receipt_date || item.issue_date || item.transaction_date || item.created_at)
      ? String(item.receipt_date || item.issue_date || item.transaction_date || item.created_at).slice(0, 10)
      : getVietnamDateString(),
    note:
      item.evidence_reference?.note ||
      item.purpose ||
      item.note ||
      item.reason ||
      '',
    person:
      item.creator_name ||
      item.creator?.full_name ||
      item.created_by_name ||
      item.person ||
      'Thủ kho HTX',
    createdBy: item.created_by,
    approvedBy: item.approved_by,
    approverName: item.approver_name || item.approver?.full_name,
    seasonId: item.crop_season_id,
    seasonName: item.crop_season_name || item.crop_season?.name || item.season_name || item.seasonName || '',
    memberName: item.member_name || item.member?.identity_information?.full_name || item.memberName || '',
    farmPlotName: item.farm_plot_name || item.farmPlotName || '',
  } as StockReceipt;
};

export const inventoryApi = {
  async getPendingSummary(): Promise<PendingInventorySummary> {
    const res = await apiClient.get<any>('/inventory/pending-summary');
    return res.data?.data || res.data || {
      pending_issues_count: 0,
      pending_bom_issues_count: 0,
      pending_credit_issues_count: 0,
      pending_receipts_count: 0,
      open_stock_counts_count: 0,
      total_pending_actions: 0,
    };
  },

  async getMaterials(): Promise<Material[]> {
    const res = await apiClient.get<any>('/materials', { params: { per_page: 100, status: 'ACTIVE' } });
    const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    return data.map(mapApiMaterialToFrontend);
  },

  async createMaterial(payload: Partial<Material>): Promise<Material> {
    const backendPayload = {
      sku: (payload.code || '').trim(),
      name: payload.name,
      category: toBackendCategory(payload.category),
      unit: payload.unit,
      usage_unit: payload.usageUnit || payload.unit,
      conversion_factor: Number(payload.conversionFactor ?? 1) > 0 ? Number(payload.conversionFactor) : 1,
      account_code: payload.accountCode || (payload.isDurableTool ? '1525' : '1521'),
      is_durable_tool: payload.isDurableTool ?? (payload.category === 'Nông cụ'),
      reorder_threshold: Number(payload.minSafetyStock ?? 0),
      active_ingredient_id: payload.activeIngredientId || null,
      safety_information: {
        unit_price: Number(payload.unitPrice ?? 0),
        supplier_name: payload.supplierName || '',
        warehouse_name: payload.warehouseName || '',
        expiry_date: payload.expiryDate || null,
        description: payload.description || '',
        ...(payload.dosage ? { dosage: payload.dosage } : {}),
        ...(payload.formulation ? { formulation: payload.formulation } : {}),
        ...(payload.resistanceGroup ? { resistance_group: payload.resistanceGroup } : {}),
        ...(payload.compatibilityTags && payload.compatibilityTags.length > 0 ? { compatibility_tags: payload.compatibilityTags } : {}),
        ...(payload.phiDays !== undefined ? { phi_days: Number(payload.phiDays) } : {}),
        ...(payload.activeIngredient ? { active_ingredient: payload.activeIngredient } : {}),
      },
    };
    const res = await apiClient.post<any>('/materials', backendPayload);
    return mapApiMaterialToFrontend(res.data?.data || res.data || res);
  },

  async updateMaterial(id: string, payload: Partial<Material>): Promise<Material> {
    const backendPayload: Record<string, any> = {};
    if (payload.name !== undefined) backendPayload.name = payload.name;
    if (payload.category !== undefined) backendPayload.category = toBackendCategory(payload.category);
    if (payload.unit !== undefined) backendPayload.unit = payload.unit;
    if (payload.usageUnit !== undefined) backendPayload.usage_unit = payload.usageUnit;
    if (payload.conversionFactor !== undefined && Number(payload.conversionFactor) > 0) {
      backendPayload.conversion_factor = Number(payload.conversionFactor);
    }
    if (payload.accountCode !== undefined) backendPayload.account_code = payload.accountCode;
    if (payload.isDurableTool !== undefined) backendPayload.is_durable_tool = payload.isDurableTool;
    if (payload.minSafetyStock !== undefined) backendPayload.reorder_threshold = Number(payload.minSafetyStock);
    if (payload.activeIngredientId !== undefined) backendPayload.active_ingredient_id = payload.activeIngredientId || null;
    if (payload.status !== undefined) backendPayload.status = payload.status;
    if (
      payload.unitPrice !== undefined ||
      payload.supplierName !== undefined ||
      payload.warehouseName !== undefined ||
      payload.expiryDate !== undefined ||
      payload.description !== undefined ||
      payload.dosage !== undefined ||
      payload.formulation !== undefined ||
      payload.resistanceGroup !== undefined ||
      payload.compatibilityTags !== undefined ||
      payload.phiDays !== undefined ||
      payload.activeIngredient !== undefined
    ) {
      backendPayload.safety_information = {
        unit_price: Number(payload.unitPrice ?? 0),
        supplier_name: payload.supplierName || '',
        warehouse_name: payload.warehouseName || '',
        expiry_date: payload.expiryDate || null,
        description: payload.description || '',
        ...(payload.dosage ? { dosage: payload.dosage } : {}),
        ...(payload.formulation ? { formulation: payload.formulation } : {}),
        ...(payload.resistanceGroup ? { resistance_group: payload.resistanceGroup } : {}),
        ...(payload.compatibilityTags && payload.compatibilityTags.length > 0 ? { compatibility_tags: payload.compatibilityTags } : {}),
        ...(payload.phiDays !== undefined ? { phi_days: Number(payload.phiDays) } : {}),
        ...(payload.activeIngredient ? { active_ingredient: payload.activeIngredient } : {}),
      };
    }
    const res = await apiClient.patch<any>(`/materials/${id}`, backendPayload);
    return mapApiMaterialToFrontend(res.data?.data || res.data || res);
  },

  // Stock Receipts (IN only — no mixing with issues, no swallowed errors)
  async getStockReceipts(params?: { status?: string; search?: string }): Promise<StockReceipt[]> {
    const res = await apiClient.get<any>('/stock-receipts', { params: { per_page: 100, ...params } });
    const receipts = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    return receipts
      .map((r: any) => mapApiReceiptToFrontend({ ...r, type: 'IN' }))
      .sort((a: StockReceipt, b: StockReceipt) => b.date.localeCompare(a.date));
  },

  // Combined IN/OUT movement log specifically for MaterialTabHistory
  async getStockMovements(): Promise<StockReceipt[]> {
    const [receiptsRes, issuesRes] = await Promise.all([
      apiClient.get<any>('/stock-receipts', { params: { per_page: 100 } }),
      apiClient.get<any>('/stock-issues', { params: { per_page: 100 } }),
    ]);
    const receipts = Array.isArray(receiptsRes.data) ? receiptsRes.data : (receiptsRes.data?.data || []);
    const issues = Array.isArray(issuesRes.data) ? issuesRes.data : (issuesRes.data?.data || []);
    return [
      ...receipts.map((r: any) => mapApiReceiptToFrontend({ ...r, type: 'IN' })),
      ...issues.map((i: any) => mapApiReceiptToFrontend({ ...i, type: 'OUT' })),
    ].sort((a, b) => b.date.localeCompare(a.date));
  },

  async createStockReceipt(payload: {
    receipt_date?: string;
    warehouse_id?: string;
    payment_mode?: 'CREDIT_PAYABLE' | 'CASH_111' | 'BANK_112';
    supplier_information?: Record<string, any>;
    evidence_reference?: Record<string, any>;
    lines?: Array<{
      material_id: string;
      quantity: number;
      unit_price?: number;
      batch_code?: string;
      expiry_date?: string;
    }>;
    material_id?: string;
    quantity?: number;
    unit_price?: number;
    note?: string;
  }): Promise<StockReceipt> {
    const normalizedPayload = payload.lines?.length
      ? {
          receipt_date: payload.receipt_date || getVietnamDateString(),
          ...(payload.warehouse_id ? { warehouse_id: payload.warehouse_id } : {}),
          payment_mode: payload.payment_mode || 'CREDIT_PAYABLE',
          supplier_information: payload.supplier_information,
          evidence_reference: payload.evidence_reference || (payload.note ? { note: payload.note } : undefined),
          lines: payload.lines,
        }
      : {
          receipt_date: payload.receipt_date || getVietnamDateString(),
          ...(payload.warehouse_id ? { warehouse_id: payload.warehouse_id } : {}),
          payment_mode: payload.payment_mode || 'CREDIT_PAYABLE',
          supplier_information: payload.supplier_information,
          evidence_reference: payload.note ? { note: payload.note } : undefined,
          lines: [
            {
              material_id: payload.material_id!,
              quantity: Number(payload.quantity || 0),
              unit_price: Number(payload.unit_price || 0),
            },
          ],
        };
    const res = await apiClient.post<any>('/stock-receipts', normalizedPayload);
    return mapApiReceiptToFrontend({ ...(res.data?.data || res.data || res), type: 'IN' });
  },

  async updateStockReceipt(id: string, payload: any): Promise<StockReceipt> {
    const res = await apiClient.patch<any>(`/stock-receipts/${id}`, payload);
    return mapApiReceiptToFrontend({ ...(res.data?.data || res.data || res), type: 'IN' });
  },

  async deleteStockReceipt(id: string): Promise<void> {
    await apiClient.delete(`/stock-receipts/${id}`);
  },

  async submitStockReceipt(id: string): Promise<any> {
    return apiClient.post(`/stock-receipts/${id}/submit`);
  },

  async approveStockReceipt(id: string, idempotencyKey?: string): Promise<any> {
    return apiClient.post(
      `/stock-receipts/${id}/approve`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
  },

  async cancelStockReceipt(id: string, idempotencyKey?: string): Promise<any> {
    return apiClient.post(
      `/stock-receipts/${id}/cancel`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
  },

  async createStockIssue(payload: {
    material_id?: string;
    quantity?: number;
    warehouse_id?: string;
    issue_type?: 'CREDIT_ADVANCE' | 'SALE_CASH' | 'SALE_BANK' | 'INTERNAL_USE';
    fund_channel?: 'CASH_111' | 'BANK_112';
    auto_submit?: boolean;
    note?: string;
    issue_date?: string;
    member_id?: string;
    crop_season_id?: string;
    is_credit?: boolean;
    purpose?: string;
    lines?: Array<{
      material_id: string;
      quantity: number;
      unit_price?: number;
      batch_code?: string;
      notes?: string;
    }>;
    [key: string]: any;
  }): Promise<any> {
    const res = await apiClient.post<any>('/stock-issues', payload);
    return mapApiReceiptToFrontend({ ...(res.data?.data || res.data || res), type: 'OUT' });
  },

  async getStockIssues(params?: {
    status?: string;
    search?: string;
    crop_season_id?: string;
    from_bom?: boolean;
  }): Promise<any[]> {
    const res = await apiClient.get<any>('/stock-issues', { params: { per_page: 100, ...params } });
    const raw = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    return raw.map((i: any) => ({
      id: i.id,
      issueCode: i.issue_number || i.issue_code || i.id,
      warehouseId: i.warehouse_id,
      warehouseName: i.warehouse_name || i.warehouse?.name || 'Kho HTX',
      memberId: i.member_id,
      memberName: i.member_name || i.member?.identity_information?.full_name || (i.issue_type === 'INTERNAL_USE' ? 'Sử dụng nội bộ' : 'Khách hàng / HTX'),
      cropSeasonId: i.crop_season_id,
      cropSeasonName: i.crop_season_name || i.crop_season?.name || '',
      issueType: i.issue_type || (i.is_credit ? 'CREDIT_ADVANCE' : 'SALE_CASH'),
      fundChannel: i.fund_channel || 'CASH_111',
      isCredit: Boolean(i.is_credit),
      totalAmount: Number(i.total_amount || 0),
      issueDate: i.issue_date || (i.created_at ? String(i.created_at).slice(0, 10) : getVietnamDateString()),
      status: i.status || 'DRAFT',
      itemsCount: Array.isArray(i.lines) ? i.lines.length : 1,
      lines: Array.isArray(i.lines) ? i.lines : [],
      purpose: i.purpose || i.note || '',
      note: i.purpose || i.note || '',
      createdBy: i.created_by,
      creatorName: i.creator_name || i.creator?.full_name,
      approvedBy: i.approved_by,
      approverName: i.approver_name || i.approver?.full_name,
      emptyBottlesExpected: Number(i.empty_bottles_expected || 0),
      emptyBottlesReturned: Number(i.empty_bottles_returned || 0),
      packagingReturnedStatus: i.packaging_returned_status || 'NOT_REQUIRED',
      packagingProofUrl: i.packaging_proof_url,
      packagingReturnedAt: i.packaging_returned_at,
    }));
  },

  async updateStockIssue(id: string, payload: any): Promise<any> {
    const res = await apiClient.patch<any>(`/stock-issues/${id}`, payload);
    return res.data?.data || res.data;
  },

  async deleteStockIssue(id: string): Promise<void> {
    await apiClient.delete(`/stock-issues/${id}`);
  },

  async submitStockIssue(id: string): Promise<any> {
    return apiClient.post(`/stock-issues/${id}/submit`);
  },

  async approveStockIssue(id: string, idempotencyKey?: string): Promise<any> {
    return apiClient.post(
      `/stock-issues/${id}/approve`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
  },

  async cancelStockIssue(id: string, idempotencyKey?: string): Promise<any> {
    return apiClient.post(
      `/stock-issues/${id}/cancel`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
  },

  // Material Batches FEFO API (real endpoint, no fake batches)
  async getMaterialBatches(params?: {
    material_id?: string;
    warehouse_id?: string;
    status?: string;
    search?: string;
  }): Promise<any[]> {
    const res = await apiClient.get<any>('/material-batches', { params: { per_page: 100, ...params } });
    const raw = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    return raw.map((b: any) => {
      const diffDays = b.expired_at
        ? Math.ceil((new Date(b.expired_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : 999;
      return {
        id: b.id,
        materialId: b.material_id,
        materialName: b.material_name || 'Vật tư',
        materialSku: b.material_sku || '',
        warehouseId: b.warehouse_id,
        warehouseName: b.warehouse_name || 'Kho HTX',
        batchCode: b.batch_code || b.batch_number,
        quantity: Number(b.quantity || 0),
        initialQuantity: Number(b.initial_quantity || 0),
        unitCost: Number(b.unit_cost || 0),
        unit: b.material_unit || 'đơn vị',
        manufactureDate: b.manufacture_date || undefined,
        expiredAt: b.expired_at || undefined,
        status: b.status === 'DISPOSED'
          ? 'DISPOSED'
          : (b.is_expired || diffDays <= 0 ? 'EXPIRED' : (diffDays <= 30 ? 'NEAR_EXPIRY' : 'ACTIVE')),
        daysUntilExpiry: diffDays,
      };
    });
  },

  async disposeMaterialBatch(id: string, reason?: string, idempotencyKey?: string): Promise<any> {
    const res = await apiClient.post<any>(
      `/material-batches/${id}/dispose`,
      { reason },
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data;
  },

  // Stock Counts
  async getStockCounts(params?: { status?: string; search?: string }): Promise<any[]> {
    const res = await apiClient.get<any>('/stock-counts', { params: { per_page: 100, ...params } });
    const raw = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    return raw.map((c: any) => ({
      id: c.id,
      countCode: c.count_number || c.count_code || c.id,
      warehouseId: c.scope?.warehouse_id || c.warehouse_id,
      warehouseName: c.scope?.warehouse_name || c.warehouse?.name || 'Toàn hệ thống kho',
      countDate: c.count_date || (c.created_at ? String(c.created_at).slice(0, 10) : getVietnamDateString()),
      status: c.status || 'DRAFT',
      totalItems: Array.isArray(c.lines) ? c.lines.length : 0,
      discrepancyCount: Array.isArray(c.lines) ? c.lines.filter((l: any) => Number(l.difference) !== 0).length : 0,
      lines: Array.isArray(c.lines) ? c.lines : [],
      scope: c.scope,
      note: c.notes || c.reason || '',
      createdBy: c.created_by,
      creatorName: c.creator_name,
      approverName: c.approver_name,
    }));
  },

  async createStockCount(payload: {
    count_date: string;
    reason?: string;
    scope?: Record<string, any>;
    lines: Array<{
      material_id: string;
      actual_quantity: number;
      reason?: string;
    }>;
  }): Promise<any> {
    const res = await apiClient.post<any>('/stock-counts', payload);
    return res.data?.data || res.data;
  },

  async updateStockCount(id: string, payload: any): Promise<any> {
    const res = await apiClient.patch<any>(`/stock-counts/${id}`, payload);
    return res.data?.data || res.data;
  },

  async deleteStockCount(id: string): Promise<void> {
    await apiClient.delete(`/stock-counts/${id}`);
  },

  async completeStockCount(id: string): Promise<any> {
    return apiClient.post(`/stock-counts/${id}/complete`);
  },

  async approveStockCount(id: string, idempotencyKey?: string): Promise<any> {
    return apiClient.post(
      `/stock-counts/${id}/approve`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
  },

  async cancelStockCount(id: string, idempotencyKey?: string): Promise<any> {
    return apiClient.post(
      `/stock-counts/${id}/cancel`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
  },

  async getVoucher02Data(id: string): Promise<Voucher02Data> {
    const res = await apiClient.get<any>(`/stock-issues/${id}/voucher-02`);
    return res.data?.data || res.data;
  },

  async recordPackagingReturn(id: string, payload: { returned_count: number; proof_photo_url?: string }): Promise<any> {
    const res = await apiClient.post<any>(`/stock-issues/${id}/return-packaging`, payload);
    return res.data?.data || res.data;
  },

  async getToolTrackings(params?: {
    member_id?: string;
    status?: string;
    search?: string;
    calibration_status?: string;
  }): Promise<MemberToolTracking[]> {
    const res = await apiClient.get<any>('/tool-trackings', { params: { per_page: 100, ...params } });
    return Array.isArray(res.data) ? res.data : (res.data?.data || []);
  },

  async getToolTrackingById(idOrSerial: string): Promise<MemberToolTracking> {
    const res = await apiClient.get<any>(`/tool-trackings/${encodeURIComponent(idOrSerial)}`);
    return res.data?.data || res.data;
  },

  async assignTool(payload: {
    member_id: string;
    material_id: string;
    farm_plot_id?: string;
    serial_number?: string;
    device_type?: string;
    brand?: string;
    last_calibration_date?: string;
    next_calibration_date?: string;
    calibration_status?: string;
    calibration_certificate_url?: string;
    quantity?: number;
    assigned_date?: string;
    note?: string;
  }): Promise<MemberToolTracking> {
    const res = await apiClient.post<any>('/tool-trackings', payload);
    return res.data?.data || res.data;
  },

  async updateToolTracking(id: string, payload: Partial<MemberToolTracking>): Promise<MemberToolTracking> {
    const res = await apiClient.patch<any>(`/tool-trackings/${id}`, payload);
    return res.data?.data || res.data;
  },

  async updateToolStatus(id: string, payload: {
    action: string;
    note?: string;
    last_calibration_date?: string;
    next_calibration_date?: string;
    calibration_certificate_url?: string;
  }): Promise<MemberToolTracking> {
    const res = await apiClient.patch<any>(`/tool-trackings/${id}/status`, payload);
    return res.data?.data || res.data;
  },

  async getMaterialReconciliation(
    cropSeasonId: string,
    memberId?: string,
    includeEvidence = false
  ): Promise<MaterialReconciliationReport> {
    const res = await apiClient.get<any>('/inventory/reconciliation', {
      params: {
        crop_season_id: cropSeasonId,
        ...(memberId ? { member_id: memberId } : {}),
        ...(includeEvidence ? { include_evidence: 1 } : {}),
      },
    });
    return res.data?.data || res.data;
  },

  async getMaterialReconciliationEvidence(
    cropSeasonId: string,
    materialId?: string,
    memberId?: string
  ): Promise<any> {
    const res = await apiClient.get<any>('/inventory/reconciliation/evidence', {
      params: {
        crop_season_id: cropSeasonId,
        ...(materialId ? { material_id: materialId } : {}),
        ...(memberId ? { member_id: memberId } : {}),
      },
    });
    return res.data?.data || res.data;
  },
};
