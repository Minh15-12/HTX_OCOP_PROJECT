import { AuditSeverity } from '@/services/auditApi';
import { formatCurrency, formatDate, formatDateTime } from '@/utils/formatters';

export interface SeverityMeta {
  code: AuditSeverity;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  description: string;
}

export const SEVERITY_META: Record<AuditSeverity, SeverityMeta> = {
  SECURITY: {
    code: 'SECURITY',
    label: 'Cảnh báo An ninh',
    shortLabel: 'AN NINH',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-600',
    description: 'Truy cập chéo HTX, đăng nhập thất bại, đổi phân quyền RBAC hoặc phục hồi hệ thống',
  },
  CRITICAL: {
    code: 'CRITICAL',
    label: 'Trọng yếu Tài chính / Pháp lý',
    shortLabel: 'TRỌNG YẾU',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-500',
    description: 'Duyệt kho, ghi sổ/đảo bút toán, khóa kỳ kế toán, quyết toán mùa vụ, chia thặng dư, nộp OCOP',
  },
  WARNING: {
    code: 'WARNING',
    label: 'Biến động / Điều chỉnh',
    shortLabel: 'CẢNH BÁO',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-500',
    description: 'Hủy mềm, đảo bút toán, đính chính nhật ký sau thu hoạch, vượt định mức, trả hồ sơ',
  },
  INFO: {
    code: 'INFO',
    label: 'Nghiệp vụ Chuẩn',
    shortLabel: 'NGHIỆP VỤ',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
    description: 'Thao tác tạo lập, cập nhật và vận hành nghiệp vụ thường kỳ',
  },
};

export interface ModuleMeta {
  code: string;
  label: string;
  badgeClass: string;
}

export const MODULE_META: Record<string, ModuleMeta> = {
  Agriculture: {
    code: 'Agriculture',
    label: 'Canh tác & ICS',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  Ocop: {
    code: 'Ocop',
    label: 'Hồ sơ OCOP',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  Finance: {
    code: 'Finance',
    label: 'Tài chính & Kế toán',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  Inventory: {
    code: 'Inventory',
    label: 'Kho & Vật tư',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  Cooperative: {
    code: 'Cooperative',
    label: 'Xã viên & Quản trị HTX',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  Identity: {
    code: 'Identity',
    label: 'Bảo mật & Phân quyền',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  Product: {
    code: 'Product',
    label: 'Sản phẩm',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  Report: {
    code: 'Report',
    label: 'Báo cáo & Chứng từ',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  System: {
    code: 'System',
    label: 'Hệ thống',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export const getModuleMeta = (moduleCode?: string): ModuleMeta =>
  MODULE_META[moduleCode || 'System'] || MODULE_META.System;

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  AccountingPeriod: 'Kỳ kế toán',
  CapitalContribution: 'Góp vốn xã viên',
  CashTransaction: 'Phiếu thu/chi Sổ quỹ',
  ConsolidatedResult: 'Tổng hợp điểm Hội đồng OCOP',
  Cooperative: 'Hồ sơ Hợp tác xã',
  CriteriaGroup: 'Nhóm tiêu chí OCOP',
  CriteriaVersion: 'Phiên bản bộ tiêu chí OCOP',
  Criterion: 'Tiêu chí OCOP',
  CropSeason: 'Mùa vụ sản xuất',
  CropSeasonBom: 'Định mức vật tư mùa vụ (BOM)',
  CropSeasonPlot: 'Phân bổ thửa đất theo mùa vụ',
  DebtSettlement: 'Thanh toán & Cấn trừ công nợ',
  EvaluationSession: 'Phiên thẩm định OCOP',
  EvaluatorAssignment: 'Phân công thẩm định viên',
  Evidence: 'Minh chứng số OCOP',
  EvidenceLink: 'Liên kết minh chứng – tiêu chí',
  FarmPlot: 'Thửa đất vùng trồng',
  FarmingLog: 'Nhật ký canh tác VietGAP',
  FarmingLogAmendment: 'Bút toán đính chính nhật ký',
  FarmingLogBatch: 'Duyệt lô nhật ký ICS',
  FinalDecision: 'Quyết định phân hạng OCOP',
  GeneratedDocument: 'Tài liệu kết xuất PDF/Word',
  Harvest: 'Phiếu thu hoạch & KCS',
  Indicator: 'Chỉ tiêu thành phần OCOP',
  JournalEntry: 'Bút toán sổ nhật ký chung',
  LandContribution: 'Góp vốn bằng QSDĐ',
  Lot: 'Lô nông sản GS1',
  MandatoryCondition: 'Điều kiện khống chế OCOP',
  Material: 'Danh mục vật tư nông nghiệp',
  MaterialBatch: 'Lô vật tư tồn kho',
  MaterialUsage: 'Sử dụng vật tư thực địa',
  Meeting: 'Đại hội & Cuộc họp HTX',
  Member: 'Hồ sơ xã viên',
  MemberPlotAssignment: 'Giao khoán thửa đất cho xã viên',
  MemberToolTracking: 'Theo dõi công cụ dụng cụ xã viên',
  OcopApplication: 'Hồ sơ đăng ký OCOP',
  PasswordResetRequest: 'Yêu cầu đặt lại mật khẩu',
  PesticideActiveIngredient: 'Hoạt chất thuốc BVTV',
  PesticideCatalogVersion: 'Phiên bản danh mục nông dược',
  PhiCalculation: 'Kiểm soát thời gian cách ly PHI',
  Product: 'Sản phẩm HTX/OCOP',
  ProductionUnit: 'Đơn vị/Vùng sản xuất',
  ReceivablePayable: 'Công nợ phải thu/phải trả',
  Role: 'Vai trò & Ma trận quyền RBAC',
  ScoringRule: 'Quy tắc chấm điểm OCOP',
  SelfAssessment: 'Tự đánh giá OCOP nội bộ',
  StockCount: 'Phiếu kiểm kê kho',
  StockIssue: 'Phiếu xuất kho vật tư',
  StockReceipt: 'Phiếu nhập kho vật tư',
  SurplusDistributionPlan: 'Phương án phân phối thặng dư',
  SystemBackup: 'Sao lưu & Phục hồi CSDL',
  SystemSetting: 'Cấu hình hệ thống & Quy chế ICS',
  TankMixCompatibilityRule: 'Quy tắc tương kỵ Tank-Mix',
  User: 'Tài khoản người dùng',
  Vote: 'Biểu quyết Đại hội thành viên',
  Warehouse: 'Kho vật tư HTX',
};

export const getEntityTypeLabel = (entityType: string): string =>
  ENTITY_TYPE_LABELS[entityType] || entityType;

export const getEntityDeepLink = (entityType: string, entityId?: string): string | null => {
  switch (entityType) {
    case 'OcopApplication':
      return entityId ? `/ocop/dossiers/${entityId}` : '/ocop/dossiers';
    case 'Evidence':
    case 'EvidenceLink':
    case 'SelfAssessment':
      return '/ocop/dossiers';
    case 'CriteriaVersion':
    case 'CriteriaGroup':
    case 'Criterion':
    case 'Indicator':
    case 'ScoringRule':
    case 'MandatoryCondition':
      return '/ocop/criteria';
    case 'Member':
    case 'MemberPlotAssignment':
      return '/members';
    case 'CapitalContribution':
    case 'LandContribution':
      return '/capital';
    case 'Cooperative':
      return '/cooperative';
    case 'CashTransaction':
    case 'JournalEntry':
    case 'AccountingPeriod':
    case 'DebtSettlement':
    case 'ReceivablePayable':
      return '/finance';
    case 'SurplusDistributionPlan':
      return '/profit-distribution';
    case 'Material':
    case 'MaterialBatch':
    case 'StockReceipt':
    case 'StockIssue':
    case 'StockCount':
    case 'Warehouse':
    case 'MemberToolTracking':
      return '/inventory/materials';
    case 'Product':
      return '/products';
    case 'FarmPlot':
    case 'ProductionUnit':
      return '/agriculture/farm-plots';
    case 'CropSeason':
    case 'CropSeasonBom':
    case 'CropSeasonPlot':
      return '/agriculture/crop-seasons';
    case 'FarmingLog':
    case 'FarmingLogAmendment':
    case 'FarmingLogBatch':
    case 'MaterialUsage':
    case 'PhiCalculation':
    case 'PesticideActiveIngredient':
    case 'PesticideCatalogVersion':
    case 'TankMixCompatibilityRule':
      return '/agriculture/farming-logs';
    case 'Harvest':
      return '/agriculture/harvests';
    case 'Lot':
      return '/agriculture/traceability';
    case 'User':
    case 'Role':
    case 'SystemSetting':
    case 'SystemBackup':
    case 'PasswordResetRequest':
      return '/system/settings';
    case 'GeneratedDocument':
      return '/reports';
    default:
      return null;
  }
};

const EXACT_ACTION_LABELS: Record<string, string> = {
  SECURITY_ALERT_TENANT_TAMPERING: 'Cảnh báo xâm phạm cô lập đa HTX',
  AUTH_LOGIN: 'Đăng nhập hệ thống',
  AUTH_LOGIN_FAILED: 'Đăng nhập thất bại',
  AUTH_LOGOUT: 'Đăng xuất hệ thống',
  AUTH_PASSWORD_CHANGED: 'Đổi mật khẩu tài khoản',
  AUTH_PASSWORD_RESET_REQUESTED: 'Yêu cầu đặt lại mật khẩu',
  AUTH_PASSWORD_RESET_COMPLETED: 'Hoàn tất đặt lại mật khẩu',
  USER_PASSWORD_RESET_BY_ADMIN: 'Quản trị viên cấp lại mật khẩu',
  ROLE_PERMISSIONS_UPDATED: 'Cập nhật ma trận phân quyền RBAC',
  SYSTEM_BACKUP_CREATED: 'Tạo bản sao lưu hệ thống',
  SYSTEM_BACKUP_RESTORED: 'Khôi phục dữ liệu từ bản sao lưu',
  STOCK_RECEIPT_APPROVED: 'Phê duyệt phiếu nhập kho',
  STOCK_ISSUE_APPROVED: 'Phê duyệt phiếu xuất kho',
  STOCK_COUNT_APPROVED: 'Phê duyệt kiểm kê điều chỉnh kho',
  CASH_TRANSACTION_CREATED: 'Lập phiếu thu/chi sổ quỹ',
  CASH_TRANSACTION_APPROVED: 'Phê duyệt phiếu thu/chi',
  CASH_TRANSACTION_POSTED: 'Ghi sổ kế toán (Sổ cái)',
  CASH_TRANSACTION_REVERSED: 'Đảo bút toán sổ quỹ',
  ACCOUNTING_PERIOD_OPENED: 'Mở kỳ kế toán mới',
  ACCOUNTING_PERIOD_CLOSED: 'Khóa sổ kỳ kế toán',
  ACCOUNTING_PERIOD_REOPENED: 'Mở lại kỳ kế toán đã khóa',
  ACCOUNTING_PERIOD_ARCHIVED: 'Lưu trữ hồ sơ kỳ kế toán',
  DEBT_SETTLEMENT_CREATED: 'Ghi nhận thanh toán/cấn trừ công nợ',
  SEASON_HARVEST_SETTLEMENT_COMPLETED: 'Quyết toán thu mua cuối vụ',
  CAPITAL_CONTRIBUTION_CREATED: 'Ghi nhận giao dịch góp vốn',
  SURPLUS_DISTRIBUTION_EXECUTED: 'Thực thi phân phối thặng dư cuối năm',
  OCOP_APPLICATION_CREATED: 'Khởi tạo hồ sơ đăng ký OCOP',
  OCOP_APPLICATION_SUBMITTED: 'Nộp chính thức hồ sơ OCOP',
  FINAL_DECISION_APPROVED: 'Phê duyệt quyết định phân hạng OCOP',
  FARMING_LOG_CREATED: 'Ghi nhật ký canh tác thực địa',
  FARMING_LOG_VERIFIED: 'Thẩm định nhật ký canh tác (ICS)',
  FARMING_LOG_VOIDED: 'Hủy mềm nhật ký canh tác',
  FARMING_LOG_AMENDED: 'Lập bút toán đính chính sau thu hoạch',
  MEMBER_CREATED: 'Tạo mới hồ sơ xã viên',
  MEMBER_APPROVED: 'Phê duyệt kết nạp xã viên',
  MEMBER_SUSPENDED: 'Tạm đình chỉ tư cách xã viên',
  MEMBER_TERMINATED: 'Chấm dứt tư cách xã viên (Soft Delete)',
  DOCUMENT_GENERATED: 'Kết xuất bộ hồ sơ / tài liệu số',
  CERTIFICATE_GENERATED: 'Kết xuất giấy chứng nhận OCOP',
  EVIDENCE_UPLOADED: 'Tải lên minh chứng số OCOP',
};

const ACTION_VERB_MAP: Record<string, string> = {
  CREATED: 'Tạo mới',
  UPDATED: 'Cập nhật',
  DELETED: 'Xóa',
  APPROVED: 'Phê duyệt',
  REJECTED: 'Từ chối',
  SUBMITTED: 'Gửi duyệt / Nộp',
  POSTED: 'Ghi sổ',
  REVERSED: 'Đảo bút toán',
  CLOSED: 'Đóng / Khóa',
  OPENED: 'Mở',
  REOPENED: 'Mở lại',
  ARCHIVED: 'Lưu trữ',
  PUBLISHED: 'Ban hành',
  VERIFIED: 'Thẩm định / Xác thực',
  VOIDED: 'Hủy mềm',
  AMENDED: 'Đính chính bổ sung',
  LOCKED: 'Khóa dữ liệu',
  ASSIGNED: 'Phân công',
  UPLOADED: 'Tải lên',
  LINKED: 'Liên kết',
  UNLINKED: 'Gỡ liên kết',
  RETURNED: 'Trả lại bổ sung',
  SUSPENDED: 'Tạm ngưng',
  TERMINATED: 'Chấm dứt',
  CANCELLED: 'Hủy bỏ',
  COMPLETED: 'Hoàn tất',
  EXECUTED: 'Thực thi',
  GENERATED: 'Kết xuất',
  ALLOCATED: 'Phân bổ',
  REMOVED: 'Gỡ bỏ',
  SAVED: 'Lưu thiết lập',
  CLONED: 'Nhân bản phiên bản',
  CONSOLIDATED: 'Tổng hợp kết quả',
  RESTORED: 'Khôi phục',
  DEACTIVATED: 'Ngừng kích hoạt',
  PROMOTED: 'Chuẩn hóa danh mục',
  MAPPED: 'Ánh xạ đồng bộ',
};

export const getActionLabel = (action: string, entityType?: string): string => {
  const upper = String(action || '').toUpperCase();
  if (EXACT_ACTION_LABELS[upper]) {
    return EXACT_ACTION_LABELS[upper];
  }

  const parts = upper.split('_');
  const lastWord = parts[parts.length - 1];
  const verb = ACTION_VERB_MAP[lastWord];
  if (verb && entityType) {
    return `${verb} ${getEntityTypeLabel(entityType).toLowerCase()}`;
  }
  if (verb) {
    return `${verb} (${parts.slice(0, -1).join(' ').toLowerCase()})`;
  }
  return action;
};

export const FIELD_LABELS_VI: Record<string, string> = {
  status: 'Trạng thái',
  amount: 'Số tiền',
  total_amount: 'Tổng giá trị',
  net_amount: 'Thực nhận',
  fee_amount: 'Phí dịch vụ HTX',
  debt_deducted: 'Công nợ cấn trừ',
  committed_capital: 'Vốn góp cam kết',
  paid_capital: 'Vốn đã góp',
  credit_limit: 'Hạn mức tín dụng',
  quantity: 'Số lượng',
  unit_price: 'Đơn giá',
  dosage: 'Liều lượng',
  phi_days: 'Thời gian cách ly (PHI)',
  safe_harvest_date: 'Ngày thu hoạch an toàn',
  harvest_date: 'Ngày thu hoạch',
  activity_date: 'Ngày thực hiện',
  reason: 'Lý do / Giải trình',
  note: 'Ghi chú',
  notes: 'Ghi chú',
  full_name: 'Họ và tên',
  username: 'Tên đăng nhập',
  email: 'Email',
  role: 'Vai trò',
  roles: 'Danh sách vai trò',
  permissions: 'Danh sách quyền',
  assigned_cooperative_id: 'HTX được phân quyền',
  requested_cooperative_id: 'HTX bị truy vấn trái phép',
  ip_address: 'Địa chỉ IP',
  application_number: 'Số hồ sơ OCOP',
  total_score: 'Tổng điểm',
  final_classification: 'Xếp hạng sao',
  quota_audit_status: 'Trạng thái đối soát định mức',
  quota_excess_kg: 'Sản lượng vượt trần (kg)',
  withheld_excess_kg: 'Sản lượng tạm giữ (kg)',
  ics_lane: 'Phân luồng ICS',
  transaction_date: 'Ngày chứng từ',
  posting_date: 'Ngày ghi sổ',
  period_code: 'Mã kỳ kế toán',
  is_closed: 'Đã khóa kỳ',
  member_code: 'Mã xã viên',
  lot_code: 'Mã lô GS1',
  voucher_number: 'Số chứng từ',
  receipt_code: 'Mã phiếu nhập',
  issue_code: 'Mã phiếu xuất',
};

export const getFieldLabel = (key: string): string => FIELD_LABELS_VI[key] || key;

const CURRENCY_KEYS = new Set([
  'amount',
  'total_amount',
  'net_amount',
  'fee_amount',
  'debt_deducted',
  'committed_capital',
  'paid_capital',
  'credit_limit',
  'unit_price',
  'opening_balance',
  'closing_balance',
  'balance',
  'distributable_surplus',
]);

export const formatDiffValue = (key: string, value: unknown): string => {
  if (value === null) return 'null';
  if (value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Có (true)' : 'Không (false)';
  if (typeof value === 'number') {
    if (CURRENCY_KEYS.has(key)) {
      return formatCurrency(value);
    }
    return new Intl.NumberFormat('vi-VN').format(value);
  }
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return formatDate(value);
    }
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      return formatDateTime(value);
    }
    return value;
  }
  return JSON.stringify(value);
};

export const extractStateTransitionSummary = (
  before?: Record<string, any> | null,
  after?: Record<string, any> | null
): { from?: string; to?: string; detail?: string } | null => {
  const beforeStatus = before && typeof before === 'object' ? before.status : undefined;
  const afterStatus = after && typeof after === 'object' ? after.status : undefined;

  if (beforeStatus && afterStatus && beforeStatus !== afterStatus) {
    return { from: String(beforeStatus), to: String(afterStatus) };
  }

  if (!beforeStatus && afterStatus) {
    return { to: String(afterStatus) };
  }

  if (after && typeof after === 'object') {
    if (typeof after.amount === 'number' && after.amount > 0) {
      return { detail: formatCurrency(after.amount) };
    }
    if (typeof after.total_amount === 'number' && after.total_amount > 0) {
      return { detail: formatCurrency(after.total_amount) };
    }
    if (typeof after.requested_cooperative_id === 'string') {
      return { detail: `HTX đích: ${after.requested_cooperative_id.slice(0, 8)}...` };
    }
  }

  return null;
};

export const formatShortHash = (hash?: string | null): string => {
  if (!hash) return '';
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-8)}`;
};
