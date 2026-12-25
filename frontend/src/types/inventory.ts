export type MaterialCategory = 'Phân bón' | 'Thuốc BVTV Sinh học' | 'Vật tư đóng gói' | 'Nông cụ';

export interface Material {
  id: string;
  code: string;
  name: string;
  category: MaterialCategory;
  accountCode?: string; // TK 1521 -> 1525 theo Thông tư 71/2024/TT-BTC
  isDurableTool?: boolean; // CCDC lâu bền theo dõi ngoài bảng TK 005
  stockQty: number;
  unit: string;
  usageUnit?: string;
  conversionFactor?: number;
  minSafetyStock: number;
  unitPrice: number;
  supplierName?: string;
  warehouseName?: string;
  expiryDate?: string; // ISO date YYYY-MM-DD (cho phân bón/thuốc BVTV sinh học)
  description?: string;
  phiDays?: number;
  activeIngredient?: string;
  resistanceGroup?: string;
  formulation?: string;
  dosage?: string;
  recommendedDoseMin?: number | null;
  recommendedDoseMax?: number | null;
  doseUnit?: string;
  compatibilityTags?: string[];
  usageGroup?: 'BIO_MICROBIAL' | 'INSECTICIDE' | 'FUNGICIDE' | 'FOLIAR_NUTRIENT' | string;
  farmerUsageHint?: string;
  pestTargets?: string[];
  isBiocontrolAgent?: boolean;
  batches?: Array<{
    id: string;
    warehouse_id?: string;
    warehouse_name?: string;
    batch_code: string;
    quantity: number;
    expired_at?: string | null;
    status?: string;
  }>;
  rawCategory?: string;
  regulatoryStatus?: 'ALLOWED' | 'REGULATORY_RESTRICTED' | 'DISCONTINUED' | string;
  restrictedReason?: string | null;
  activeIngredientId?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export type StockReceiptType = 'IN' | 'OUT';

export interface StockReceipt {
  id: string;
  rawId?: string;
  status?: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'CANCELLED' | string;
  type: StockReceiptType;
  itemId: string;
  itemName: string;
  qty: number;
  unit: string;
  unitPrice?: number;
  totalAmount?: number;
  paymentMode?: 'CREDIT_PAYABLE' | 'CASH_111' | 'BANK_112' | string;
  warehouseId?: string;
  warehouseName?: string;
  supplierName?: string;
  lines?: any[];
  date: string; // YYYY-MM-DD
  note: string;
  person: string;
  createdBy?: string;
  approvedBy?: string;
  approverName?: string;

  // Luồng mở rộng: Cấp phát Mùa vụ & Xã viên/Vùng trồng
  seasonId?: string;
  seasonName?: string;
  memberName?: string;
  farmPlotName?: string;
}

export interface SeasonAllocationGroup {
  seasonName: string;
  memberName: string;
  materialName: string;
  totalQty: number;
  unit: string;
  totalCost: number;
  latestDate: string;
}

export interface MaterialBatch {
  id: string;
  materialId: string;
  materialName: string;
  materialSku?: string;
  warehouseId?: string;
  warehouseName?: string;
  batchCode: string;
  quantity: number;
  initialQuantity?: number;
  unitCost?: number;
  unit: string;
  manufactureDate?: string;
  expiredAt?: string;
  status: 'ACTIVE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'DISPOSED';
  daysUntilExpiry?: number;
}

export interface StockIssue {
  id: string;
  issueCode: string;
  warehouseId?: string;
  warehouseName?: string;
  memberId?: string;
  memberName?: string;
  cropSeasonId?: string;
  cropSeasonName?: string;
  issueType: 'SALE_CASH' | 'CREDIT_ADVANCE' | 'INTERNAL_USE';
  fundChannel?: 'CASH_111' | 'BANK_112' | string;
  isCredit?: boolean;
  totalAmount: number;
  issueDate: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'COMPLETED' | 'CANCELLED';
  itemsCount?: number;
  lines?: any[];
  purpose?: string;
  note?: string;
  createdBy?: string;
  creatorName?: string;
  approvedBy?: string;
  approverName?: string;

  // Quản lý thu hồi vỏ bao bì thuốc BVTV (TTLT 05/2016 & Tiêu chí OCOP)
  packagingReturnedStatus?: 'NOT_REQUIRED' | 'PENDING' | 'PARTIALLY_RETURNED' | 'COMPLETED';
  emptyBottlesExpected?: number;
  emptyBottlesReturned?: number;
  packagingProofUrl?: string;
  packagingReturnedAt?: string;
}

export interface StockCount {
  id: string;
  countCode: string;
  warehouseId?: string;
  warehouseName?: string;
  countDate: string;
  status: 'DRAFT' | 'COMPLETED' | 'APPROVED' | 'CANCELLED';
  totalItems: number;
  discrepancyCount: number;
  lines?: any[];
  scope?: Record<string, any>;
  note?: string;
  createdBy?: string;
  creatorName?: string;
  approverName?: string;
}

// Quản lý Nông cụ ngoài bảng TK 005 (Thông tư 71/2024/TT-BTC)
export type ToolDeviceType = 'MEASURING_DEVICE' | 'MECHANICAL_TOOL' | 'PROTECTIVE_EQUIPMENT';
export type ToolCalibrationStatus = 'CALIBRATED' | 'DUE_SOON' | 'OVERDUE';

export interface MemberToolTracking {
  id: string;
  cooperative_id?: string;
  member_id: string;
  member_name?: string;
  member_code?: string;
  material_id: string;
  material_name?: string;
  material_code?: string;
  farm_plot_id?: string;
  farm_plot_name?: string;
  stock_issue_id?: string;
  serial_number?: string;
  quantity: number;
  assigned_date: string;
  status: 'IN_USE' | 'MAINTENANCE' | 'DAMAGED_RETURNED' | 'LOST' | 'REPLACED';
  device_type?: ToolDeviceType | string;
  brand?: string; // Ví dụ: Atago (Nhật Bản), Bluelab (New Zealand), Felco (Thụy Sĩ)
  last_calibration_date?: string;
  next_calibration_date?: string;
  calibration_status?: ToolCalibrationStatus | string;
  calibration_certificate_url?: string;
  replaced_by_tracking_id?: string;
  replacement_proof_url?: string;
  note?: string;
  created_at?: string;
}

// Chứng từ Mẫu 02-VT: Phiếu xuất kho kiêm Sổ chia vật tư tập trung
export interface Voucher02Item {
  material_code: string;
  material_name: string;
  account_code: string;
  unit: string;
  quantity: number;
  unit_price: number;
  amount: number;
  is_durable_tool: boolean;
}

export interface Voucher02Data {
  voucher_number: string;
  issue_date: string;
  cooperative: {
    name: string;
    address?: string;
    tax_code?: string;
  };
  recipient: {
    member_name: string;
    member_code?: string;
    farm_plot_name?: string;
  };
  warehouse: {
    name: string;
    code?: string;
  };
  issue_type: string;
  is_credit: boolean;
  note?: string;
  items: Voucher02Item[];
  total_amount: number;
  total_amount_in_words?: string;
  signers: {
    director?: string;
    accountant?: string;
    storekeeper?: string;
    receiver?: string;
  };
}

// Đối soát cân bằng vật tư & vỏ thuốc cuối vụ (Reconciliation)
export interface MaterialReconciliationItem {
  material_id: string;
  material_name: string;
  category: string;
  account_code: string;
  unit: string;
  usage_unit?: string;
  conversion_factor?: number;
  total_issued_qty: number;
  total_used_qty: number;
  verified_used_qty?: number;
  unverified_used_qty?: number;
  external_purchase_qty?: number;
  unit_mismatch?: boolean;
  unit_mismatch_details?: string[];
  variance_qty: number;
  variance_percent: number;
  unit_price: number;
  total_issued_cost: number;
  actual_cost: number;
  issues_count?: number;
  logs_count?: number;
  status: 'BALANCED' | 'OVER_USED' | 'UNDER_USED';
  recommendation: string;
}

export interface MaterialReconciliationReport {
  crop_season: {
    id: string;
    name: string;
    crop_name: string;
    plot_name?: string;
    member_name?: string;
    standard_yield_kg?: number;
    actual_yield_kg?: number;
  };
  materials: MaterialReconciliationItem[];
  pesticide_packaging: {
    total_expected_bottles: number;
    total_returned_bottles: number;
    return_rate_percent: number;
    compliant: boolean;
    note: string;
  };
  financials: {
    total_advance_cost: number;
    settled_revenue: number;
    margin_after_material: number;
  };
}


