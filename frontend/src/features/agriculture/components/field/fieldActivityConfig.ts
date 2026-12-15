import type { ActivityType } from '@/types/agriculture';

export interface FieldEntryActivityDef {
  key: ActivityType;
  label: string;
  shortHint: string;
  icon: string;
  stepTitle: string;
  guideBanner: string;
  requiresGps: boolean;
  requiresPhoto: boolean;
  notePlaceholder: string;
}

/**
 * Đúng 9 công việc chuẩn ngoài đồng (lưới 3x3), không trùng lặp,
 * dùng ngôn ngữ đời thường cho nông dân. Tất cả mã đều hợp lệ 100% với Backend.
 */
export const FIELD_ENTRY_ACTIVITIES: FieldEntryActivityDef[] = [
  {
    key: 'LAND_PREPARATION',
    label: 'Làm đất & Giá thể',
    shortHint: 'Cày xới, rải vôi, xử lý bầu',
    icon: '🚜',
    stepTitle: 'Thông tin làm đất & xử lý giá thể',
    guideBanner: 'Chạm chọn việc vừa làm; nếu có dùng vôi hoặc giá thể từ Kho HTX thì chọn thêm bên dưới.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Xới đất lên luống, rải vôi khử trùng mặt luống...',
  },
  {
    key: 'PLANTING',
    label: 'Trồng cây / Xuống giống',
    shortHint: 'Trồng cây con, gieo hạt, dặm cây',
    icon: '🌱',
    stepTitle: 'Thông tin xuống giống & trồng cây',
    guideBanner: 'Ghi nhanh giống cây đã trồng và số lượng cây giống (nếu lấy từ Kho HTX).',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Trồng mới 500 cây ớt chuông giống đợt 1, khoảng cách đều...',
  },
  {
    key: 'IRRIGATION',
    label: 'Tưới nước',
    shortHint: 'Tưới nước sạch giữ ẩm cho vườn',
    icon: '💧',
    stepTitle: 'Thông tin tưới nước',
    guideBanner: 'Chọn cách tưới và ước lượng lượng nước đã tưới cho thửa đất.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Tưới nước sạch buổi sáng 20 phút, độ ẩm giá thể đạt...',
  },
  {
    key: 'FERTILIZATION',
    label: 'Bón phân',
    shortHint: 'Bón gốc, tưới nhỏ giọt, phun lá',
    icon: '🌿',
    stepTitle: 'Thông tin bón phân',
    guideBanner: 'Chọn cách bón, loại phân và số lượng. Chỉ cần điền thông số máy đo (EC/pH) nếu tưới nhà màng.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Bón lót phân hữu cơ đợt 2, tưới giữ ẩm sau khi bón...',
  },
  {
    key: 'SPRAYING',
    label: 'Phun thuốc sâu bệnh',
    shortHint: 'Tự kiểm tra thuốc cấm & cách ly',
    icon: '🛡️',
    stepTitle: 'Thuốc trừ sâu / bệnh đã phun',
    guideBanner: 'Chọn thuốc từ Kho HTX để hệ thống tự kiểm tra thuốc cấm, xung đột pha chung và ngày được hái bán.',
    requiresGps: true,
    requiresPhoto: true,
    notePlaceholder: 'VD: Phun sáng sớm trời mát, phun kỹ mặt dưới lá và ngọn non...',
  },
  {
    key: 'IPM_SCOUTING',
    label: 'Thăm vườn & Sâu bệnh',
    shortHint: 'Kiểm tra lá, ghi nhận sâu bệnh',
    icon: '🔍',
    stepTitle: 'Kết quả thăm vườn & kiểm tra sâu bệnh',
    guideBanner: 'Chạm chọn "Vườn khỏe" nếu sạch sâu bệnh, hoặc chọn loại sâu bệnh và mức độ vừa thấy.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Kiểm tra 20 cây ngẫu nhiên đầu và cuối luống, cây phát triển đều...',
  },
  {
    key: 'BIOCONTROL',
    label: 'Thả thiên địch',
    shortHint: 'Thả nhện/ong bắt sâu sinh học',
    icon: '🐞',
    stepTitle: 'Thông tin thả thiên địch (sinh học)',
    guideBanner: 'Hệ thống tự kiểm tra lịch phun thuốc 21 ngày gần nhất để bảo vệ thiên địch mới thả.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Treo gói nhện bắt mồi đều các luống buổi chiều mát...',
  },
  {
    key: 'CARE',
    label: 'Chăm sóc & Tỉa cành',
    shortHint: 'Tỉa nhánh, quấn dây, vặt lá, làm cỏ',
    icon: '✂️',
    stepTitle: 'Công việc chăm sóc & tỉa cành',
    guideBanner: 'Chạm chọn nhanh các việc vừa làm ngoài vườn, không cần gõ dài.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Tỉa nhánh phụ dưới chạc chữ Y, quấn dây leo ngọn chính...',
  },
  {
    key: 'HARVEST',
    label: 'Thu hoạch',
    shortHint: 'Thu hái (khóa nếu đang cách ly)',
    icon: '🧺',
    stepTitle: 'Ghi nhận đợt thu hoạch tại ruộng',
    guideBanner: 'Chỉ được thu hoạch khi thửa đất đã hết ngày cách ly thuốc an toàn.',
    requiresGps: false,
    requiresPhoto: false,
    notePlaceholder: 'VD: Thu hái đợt 3 buổi sáng, quả chín đỏ đều, đưa về nhà sơ chế...',
  },
];

export const FIELD_ENTRY_ACTIVITY_MAP: Record<string, FieldEntryActivityDef> = FIELD_ENTRY_ACTIVITIES.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<string, FieldEntryActivityDef>
);

export const FIELD_QUICK_NOTES_BY_ACTIVITY: Record<string, string[]> = {
  LAND_PREPARATION: [
    'Cày xới tơi đất, lên luống thoát nước tốt',
    'Rải vôi bột khử trùng và phơi ải giá thể',
    'Đóng bầu xơ dừa mới, xả chát sạch trước khi trồng',
    'Vệ sinh sạch tàn dư cây vụ trước trong nhà màng',
  ],
  PLANTING: [
    'Trồng cây con khỏe mạnh, rễ trắng đều',
    'Trồng dặm bổ sung các bầu cây bị héo/khuyết',
    'Tưới đẫm giữ ẩm ngay sau khi xuống giống',
    'Cắm cọc và căng lưới che nắng nhẹ cho cây mới trồng',
  ],
  IRRIGATION: [
    'Tưới nước sạch buổi sáng, giữ ẩm đều mặt luống',
    'Đã kiểm tra đầu béc nhỏ giọt, dòng chảy thông suốt',
    'Tưới xả đệm nước sạch giúp rễ thông thoáng',
    'Giảm lượng nước tưới do trời râm mát, độ ẩm cao',
  ],
  FERTILIZATION: [
    'Tưới đệm nước sạch sau khi bón/châm phân',
    'Đã kiểm tra đầu béc nhỏ giọt, dòng chảy thông suốt',
    'Cây đang giai đoạn đậu quả rộ, hấp thu phân tốt',
    'Thời tiết khô ráo, nắng ấm, thuận lợi bón phân',
  ],
  SPRAYING: [
    'Phun lúc sáng sớm trời mát, ít gió, không mưa',
    'Phun đều 2 mặt lá, tập trung kỹ ngọn non',
    'Đã mặc đầy đủ đồ bảo hộ và cắm biển báo cách ly',
    'Thu gom vỏ chai/gói thuốc đúng nơi quy định HTX',
  ],
  IPM_SCOUTING: [
    'Vườn khỏe, lá xanh bóng, chưa phát hiện sâu bệnh',
    'Phát hiện bọ trĩ rải rác mật độ thấp (< 3 con/ngọn)',
    'Kiểm tra bẫy dính vàng, mật độ côn trùng ổn định',
    'Có vài lá già đốm nhẹ ở cuối luống, cần theo dõi thêm',
  ],
  BIOCONTROL: [
    'Thả thiên địch lúc chiều mát, tránh nắng gắt',
    'Treo gói nhện bắt mồi đều các luống ở tán giữa',
    'Đã kiểm tra vườn không phun thuốc hóa học trong 21 ngày',
    'Theo dõi thấy thiên địch đã di chuyển ra lá non tốt',
  ],
  CARE: [
    'Tỉa nhánh phụ và lá già sát gốc cho thoáng vườn',
    'Quấn dây định hướng ngọn leo chắc chắn',
    'Tỉa bỏ hoa/quả dị hình để tập trung nuôi quả chính',
    'Làm cỏ sạch lối đi và vệ sinh nhà màng',
  ],
  HARVEST: [
    'Thu hái buổi sáng sớm khi trời còn mát',
    'Quả chín đều màu, bóng đẹp, không sâu bệnh',
    'Đã phân loại sơ bộ tại ruộng và xếp vào sọt sạch',
    'Vận chuyển ngay về kho sơ chế HTX cân nhập lô',
  ],
};

export const LAND_PREP_CHIPS = [
  'Cày xới, lên luống',
  'Rải vôi khử trùng đất',
  'Trộn & xử lý giá thể xơ dừa',
  'Vệ sinh nhà màng, dọn tàn dư',
];

export const PLANTING_CHIPS = [
  'Trồng cây giống mới',
  'Trồng dặm chỗ khuyết',
  'Gieo hạt trực tiếp',
  'Tưới giữ ẩm sau trồng',
];

export const CARE_CHIPS = [
  'Tỉa nhánh phụ',
  'Quấn dây leo ngọn',
  'Vặt lá già sát gốc',
  'Tỉa hoa / quả dị hình',
  'Làm cỏ lối đi',
  'Vệ sinh nhà màng',
];

export const COMMON_PEST_CHIPS = [
  'Bọ trĩ',
  'Nhện đỏ',
  'Sâu xanh / Sâu ăn lá',
  'Bệnh thán thư',
  'Nấm phấn trắng',
  'Rệp sáp / Rệp muội',
  'Héo xanh vi khuẩn',
];

export const PEST_DENSITY_OPTIONS = [
  { value: 'Không có (Vườn sạch)', label: 'Sạch bệnh', tone: 'emerald' as const },
  { value: 'Ít / Mới chớm (< 5%)', label: 'Ít / Mới chớm', tone: 'amber' as const },
  { value: 'Trung bình (5–15%)', label: 'Trung bình', tone: 'orange' as const },
  { value: 'Nhiều / Cần xử lý sớm (> 15%)', label: 'Nhiều / Nặng', tone: 'rose' as const },
];

export const BIOCONTROL_AGENT_PRESETS = [
  'Nhện bắt mồi Amblyseius swirskii',
  'Nhện đỏ bắt mồi Phytoseiulus persimilis',
  'Ong ký sinh Encarsia / Trichogramma',
  'Bọ rùa bắt rệp',
  'Chế phẩm nấm đối kháng Trichoderma',
];

export const FERTIGATION_METHOD_OPTIONS: Array<{
  value: 'DRENCH' | 'DRIP_EMITTER' | 'FOLIAR';
  label: string;
  hint: string;
  icon: string;
}> = [
  { value: 'DRENCH', label: 'Bón gốc / Rải phân', hint: 'Rải gốc, bón lót, tưới gốc tay', icon: '🧺' },
  { value: 'DRIP_EMITTER', label: 'Tưới nhỏ giọt', hint: 'Hệ thống tưới nhỏ giọt nhà màng', icon: '💧' },
  { value: 'FOLIAR', label: 'Phun qua lá', hint: 'Pha bình phun dinh dưỡng lên lá', icon: '🌿' },
];

export const IRRIGATION_METHOD_OPTIONS: Array<{
  value: 'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR';
  label: string;
  hint: string;
}> = [
  { value: 'DRIP_EMITTER', label: 'Tưới nhỏ giọt', hint: 'Qua hệ thống que ghim / ống nhỏ giọt' },
  { value: 'FOLIAR', label: 'Tưới phun mưa / phun sương', hint: 'Làm mát và giữ ẩm tán lá' },
  { value: 'DRENCH', label: 'Tưới gốc thủ công', hint: 'Tưới trực tiếp bằng vòi hoặc gáo' },
];

const EXACT_UNIT_LABELS: Record<string, string> = {
  kg: 'Kg',
  g: 'Gam (g)',
  gr: 'Gam (g)',
  gram: 'Gam (g)',
  ml: 'ml',
  cc: 'ml (cc)',
  l: 'Lít',
  lit: 'Lít',
  'lít': 'Lít',
  bao: 'Bao',
  goi: 'Gói',
  'gói': 'Gói',
  chai: 'Chai',
  can: 'Can',
  tui: 'Túi',
  'túi': 'Túi',
  cay: 'Cây',
  'cây': 'Cây',
  khay: 'Khay',
  vi: 'Vỉ',
  'vỉ': 'Vỉ',
  hop: 'Hộp',
  'hộp': 'Hộp',
};

const PREFIX_UNIT_LABELS: Record<string, string> = {
  bao: 'Bao',
  chai: 'Chai',
  goi: 'Gói',
  can: 'Can',
  tui: 'Túi',
  hop: 'Hộp',
  thung: 'Thùng',
  lo: 'Lọ',
  binh: 'Bình',
  khay: 'Khay',
  vi: 'Vỉ',
};

/**
 * Chuyển mã đơn vị kỹ thuật trong DB (VD: "bao_10kg", "chai_500ml")
 * sang nhãn tiếng Việt dễ đọc cho nông dân ("Bao (10 kg)", "Chai (500 ml)")
 * mà vẫn giữ nguyên giá trị gốc gửi về Backend.
 */
export function formatFarmerUnitLabel(rawUnit?: string | null): string {
  if (!rawUnit || !rawUnit.trim()) return 'Đơn vị';
  const trimmed = rawUnit.trim();
  const lower = trimmed.toLowerCase();

  if (EXACT_UNIT_LABELS[lower]) {
    return EXACT_UNIT_LABELS[lower];
  }

  // Match pattern like bao_10kg, chai_500ml, goi_100g, can_5l, tui_2.5kg, hop_500con
  const match = lower.match(/^([a-z]+)[_\-\s]+(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|l|lit|lít|cay|vi|goi|con)$/i);
  if (match) {
    const [, prefix, amount, subUnit] = match;
    const nicePrefix = PREFIX_UNIT_LABELS[prefix] || prefix.charAt(0).toUpperCase() + prefix.slice(1);
    const niceSub =
      subUnit === 'l' || subUnit === 'lit' || subUnit === 'lít'
        ? 'lít'
        : subUnit === 'gr'
        ? 'g'
        : subUnit === 'cay'
        ? 'cây'
        : subUnit === 'con'
        ? 'con'
        : subUnit;
    return `${nicePrefix} (${amount} ${niceSub})`;
  }

  return trimmed.replace(/_/g, ' ');
}

/**
 * Định dạng ngày chuẩn DD/MM/YYYY từ chuỗi YYYY-MM-DD.
 */
export function formatVietnamDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Icon hiển thị nhất quán cho mọi loại hoạt động (gồm cả dữ liệu lịch sử cũ).
 */
export function getActivityIcon(activityType?: string | null): string {
  switch (activityType) {
    case 'LAND_PREPARATION':
    case 'SOIL_TILLAGE':
    case 'SUBSTRATE_MIXING':
      return '🚜';
    case 'PLANTING':
      return '🌱';
    case 'IRRIGATION':
      return '💧';
    case 'FERTILIZATION':
    case 'FERTILIZING':
      return '🌿';
    case 'SPRAYING':
    case 'PEST_CONTROL':
      return '🛡️';
    case 'IPM_SCOUTING':
    case 'MONITORING':
      return '🔍';
    case 'BIOCONTROL':
      return '🐞';
    case 'CARE':
    case 'PRUNING':
      return '✂️';
    case 'HARVEST':
      return '🧺';
    default:
      return '📝';
  }
}

export function getActivityFriendlyLabel(activityType?: string | null, fallbackLabel?: string): string {
  if (activityType && FIELD_ENTRY_ACTIVITY_MAP[activityType]) {
    return FIELD_ENTRY_ACTIVITY_MAP[activityType].label;
  }
  return fallbackLabel || activityType || 'Công việc ngoài đồng';
}

export function isCleanPestDensity(density?: string | null, pestTarget?: string | null): boolean {
  const d = (density || '').trim().toLowerCase();
  const t = (pestTarget || '').trim().toLowerCase();
  return (
    d === 'không_phát_hiện' ||
    d === 'khong_phat_hien' ||
    d.includes('không có') ||
    d.includes('vườn sạch') ||
    d.includes('sạch bệnh') ||
    t.includes('không phát hiện')
  );
}

export function formatMethodVietnamese(method?: string | null, activityType?: string | null): string {
  if (!method) return '—';
  const isIrrigation = activityType === 'IRRIGATION';
  switch (method) {
    case 'DRENCH':
      return isIrrigation ? 'Tưới gốc thủ công' : 'Bón gốc / Rải phân';
    case 'DRIP_EMITTER':
      return 'Tưới nhỏ giọt';
    case 'FOLIAR':
      return isIrrigation ? 'Tưới phun mưa / phun sương' : 'Phun qua lá';
    default:
      return method;
  }
}

const REVISION_FIELD_LABELS: Record<string, string> = {
  activity_type: 'Loại công việc',
  activity_date: 'Ngày thực hiện',
  description: 'Ghi chú công việc',
  material_id: 'Vật tư Kho HTX',
  quantity_applied: 'Số lượng dùng',
  unit: 'Đơn vị tính',
  phi_days: 'Số ngày cách ly (PHI)',
  active_ingredient: 'Hoạt chất',
  resistance_group: 'Nhóm IRAC/FRAC',
  is_external_purchase: 'Nguồn mua ngoài tiệm',
  water_volume_liters: 'Lượng nước (Lít)',
  application_equipment: 'Thiết bị phun/tưới',
  fertigation_method: 'Cách bón / Cách tưới',
  ec_solution: 'EC dung dịch tưới',
  ec_drain: 'EC nước thoát',
  ph_solution: 'Độ pH dung dịch',
  tank_composition: 'Công thức Thùng A / Thùng B',
  pest_target: 'Sâu bệnh ghi nhận',
  pest_density: 'Mức độ sâu bệnh',
  biocontrol_agent_name: 'Loài thiên địch',
  biocontrol_release_rate: 'Mật độ thả thiên địch',
  items: 'Danh sách thuốc phối trộn',
};

export function formatRevisionFieldLabel(key: string): string {
  return REVISION_FIELD_LABELS[key] || key;
}

export function formatRevisionValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return 'Trống';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (key === 'activity_date' && typeof val === 'string') return formatVietnamDate(val);
  if (key === 'activity_type' && typeof val === 'string') return getActivityFriendlyLabel(val);
  if (key === 'unit' && typeof val === 'string') return formatFarmerUnitLabel(val);
  if (key === 'fertigation_method' && typeof val === 'string') return formatMethodVietnamese(val);
  if (key === 'items' && Array.isArray(val)) {
    if (val.length === 0) return 'Không có thuốc';
    return val
      .map((it: any) => {
        const name = it?.material_name || it?.item_name || 'Thuốc';
        const qty = it?.quantity_applied != null ? `${it.quantity_applied} ${formatFarmerUnitLabel(it?.unit)}` : '';
        return qty ? `${name} (${qty})` : name;
      })
      .join(' + ');
  }
  if (key === 'tank_composition' && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const parts: string[] = [];
    if (obj.tank_a) parts.push(`Thùng A: ${String(obj.tank_a)}`);
    if (obj.tank_b) parts.push(`Thùng B: ${String(obj.tank_b)}`);
    return parts.length > 0 ? parts.join(' | ') : 'Trống';
  }
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}
