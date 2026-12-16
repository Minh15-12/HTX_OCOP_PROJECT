export interface CompatibilityTagOption {
  code: string;
  label: string;
  group: 'BIO' | 'CHEMICAL' | 'MINERAL' | 'NUTRIENT';
  hint: string;
}

/**
 * Bộ Taxonomy chuẩn khớp 100% với bảng tank_mix_compatibility_rules ở Backend.
 * Cấm gõ tay tự do để tránh lệch khóa làm mất tác dụng kiểm tra tương kỵ Tank-Mix.
 */
export const COMPATIBILITY_TAG_OPTIONS: CompatibilityTagOption[] = [
  { code: 'BIO_FUNGUS', label: 'Nấm đối kháng sống', group: 'BIO', hint: 'Trichoderma, Beauveria, Metarhizium — kỵ thuốc nấm hóa học & gốc Đồng' },
  { code: 'BIO_BACTERIA', label: 'Vi khuẩn đối kháng (Bt)', group: 'BIO', hint: 'Bacillus thuringiensis — kỵ kháng sinh & gốc Đồng' },
  { code: 'BIO_BOTANICAL', label: 'Thảo mộc sinh học', group: 'BIO', hint: 'Matrine, Azadirachtin (Neem)' },
  { code: 'BIO_FERMENT', label: 'Sinh học lên men', group: 'BIO', hint: 'Abamectin, Emamectin, Spinosad, Spinetoram' },
  { code: 'BIO_ELICITOR', label: 'Kích kháng sinh học', group: 'BIO', hint: 'Chitosan / Oligochitosan' },
  { code: 'BIOCONTROL', label: 'Thiên địch sống', group: 'BIO', hint: 'Bọ xít bắt mồi Orius, nhện bắt mồi (khóa cách ly 21 ngày)' },
  { code: 'CHEM_FUNGICIDE', label: 'Thuốc trừ nấm hóa học', group: 'CHEMICAL', hint: 'Diệt nấm phổ rộng — kỵ nấm đối kháng BIO_FUNGUS' },
  { code: 'BROAD_FUNGICIDE', label: 'Nấm phổ rộng', group: 'CHEMICAL', hint: 'Azoxystrobin, Difenoconazole...' },
  { code: 'CHEM_INSECTICIDE', label: 'Thuốc trừ sâu hóa học', group: 'CHEMICAL', hint: 'Kỵ thiên địch BIOCONTROL trong cửa sổ bảo vệ' },
  { code: 'BROAD_INSECTICIDE', label: 'Trừ sâu phổ rộng', group: 'CHEMICAL', hint: 'Tác động mạnh đến thiên địch sống trong nhà màng' },
  { code: 'DITHIOCARBAMATE', label: 'Nhóm Dithiocarbamate', group: 'CHEMICAL', hint: 'Mancozeb, Propineb — thận trọng khi phối dầu khoáng' },
  { code: 'ACYLALANINE', label: 'Nhóm Acylalanine', group: 'CHEMICAL', hint: 'Metalaxyl, Metalaxyl-M' },
  { code: 'AVERMECTIN', label: 'Nhóm Avermectin', group: 'CHEMICAL', hint: 'Abamectin, Emamectin benzoate' },
  { code: 'ANTIBIOTIC', label: 'Kháng sinh nông nghiệp', group: 'CHEMICAL', hint: 'Validamycin, Kasugamycin' },
  { code: 'BACTERICIDE', label: 'Thuốc trị vi khuẩn', group: 'CHEMICAL', hint: 'Kỵ vi sinh có lợi BIO_BACTERIA' },
  { code: 'ACARICIDE', label: 'Thuốc trừ nhện', group: 'CHEMICAL', hint: 'Spiromesifen, Fenpyroximate...' },
  { code: 'COPPER_ALKALINE', label: 'Gốc Đồng / Tính kiềm', group: 'MINERAL', hint: 'Copper Hydroxide / Oxychloride — kỵ dầu khoáng, Canxi, vi sinh' },
  { code: 'SULFUR', label: 'Lưu huỳnh (Sulfur)', group: 'MINERAL', hint: 'Kỵ dầu khoáng / Neem Oil (cháy lá, cách ly 14 ngày)' },
  { code: 'OIL_NEEM', label: 'Dầu khoáng / Dầu Neem', group: 'MINERAL', hint: 'Kỵ Lưu huỳnh, gốc Đồng và thuốc dạng bột dễ vón' },
  { code: 'MINERAL_OIL', label: 'Dầu khoáng nông nghiệp', group: 'MINERAL', hint: 'SK Enspray, Citrole' },
  { code: 'CALCIUM', label: 'Phân giàu Canxi (Ca)', group: 'NUTRIENT', hint: 'Kỵ Lân/Sunfat gây kết tủa CaSO4/Ca3(PO4)2' },
  { code: 'PHOSPHATE_SULFATE', label: 'Phân giàu Lân / Sunfat', group: 'NUTRIENT', hint: 'MKP, K2SO4, MgSO4 — không pha chung với Canxi' },
];

export const FORMULATION_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'SC', label: 'SC — Huyền phù đậm đặc (dạng sữa)' },
  { code: 'SL', label: 'SL — Dung dịch hòa tan nước' },
  { code: 'EC', label: 'EC — Nhũ dầu đậm đặc' },
  { code: 'WP', label: 'WP — Bột thấm nước' },
  { code: 'WG', label: 'WG / WDG — Cốm phân tán trong nước' },
  { code: 'OD', label: 'OD — Huyền phù dầu' },
  { code: 'DC', label: 'DC — Dung dịch phân tán' },
  { code: 'EW', label: 'EW — Nhũ tương dầu trong nước' },
  { code: 'GR', label: 'GR — Dạng hạt rải' },
  { code: 'SG', label: 'SG — Hạt tan trong nước' },
];

export const COMMON_PEST_TARGET_CHIPS: string[] = [
  'Bọ trĩ (Thrips)',
  'Nhện đỏ',
  'Rầy mềm / Rệp muội',
  'Bọ phấn trắng',
  'Sâu xanh / Sâu tơ',
  'Bệnh phấn trắng',
  'Bệnh thán thư',
  'Lở cổ rễ / Nấm rễ',
  'Đốm lá vi khuẩn',
];

export const SPRAY_EQUIPMENT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Bình điện đeo vai 16-20L', label: 'Bình điện đeo vai 16–20L' },
  { value: 'Máy phun dây áp lực cao', label: 'Máy phun dây áp lực' },
  { value: 'Hệ thống phun mù nhà màng', label: 'Phun mù nhà màng' },
  { value: 'Tưới gốc / Đổ gốc', label: 'Tưới gốc / Đổ gốc' },
];

/**
 * Quy đổi đơn vị bao gói kho (chai_1L, goi_1kg, can_5L, bao_25kg) sang đơn vị sử dụng ngoài đồng (ml / g / kg).
 */
export function resolveFieldUsageUnit(unit?: string | null, usageUnit?: string | null): string {
  const preferred = String(usageUnit || '').trim();
  if (preferred && !/^[a-z0-9]+_\d+/i.test(preferred)) {
    return preferred;
  }
  const raw = String(unit || '').trim().toLowerCase();
  const packMatch = raw.match(/^[a-z0-9]+_(\d+(?:\.\d+)?)(ml|l|g|kg|con|hat)$/i);
  if (packMatch) {
    const suffix = packMatch[2].toLowerCase();
    if (suffix === 'ml' || suffix === 'l') return 'ml';
    if (suffix === 'g' || suffix === 'kg') return 'g';
    return suffix;
  }
  if (['l', 'lít', 'lit', 'chai', 'can'].includes(raw)) return 'ml';
  if (['kg', 'gói', 'goi', 'bao'].includes(raw)) return 'g';
  return preferred || unit || 'ml';
}

/**
 * Ước tính liều lượng tham chiếu (ml hoặc g) dựa theo định mức/ha và diện tích thửa (m2).
 */
export function computePlotSuggestedDose(
  doseMin?: number | null,
  doseMax?: number | null,
  doseUnit?: string | null,
  plotAreaM2?: number | null
): { min: number; max: number; unit: string; text: string } | null {
  if (!plotAreaM2 || plotAreaM2 <= 0) return null;
  if (doseMin == null && doseMax == null) return null;
  const rawUnit = String(doseUnit || '').trim().toLowerCase();
  const areaHa = plotAreaM2 / 10000;
  let multiplier = 1;
  let targetUnit = 'ml';

  if (rawUnit.includes('ml/ha')) {
    multiplier = 1;
    targetUnit = 'ml';
  } else if (rawUnit.includes('l/ha')) {
    multiplier = 1000;
    targetUnit = 'ml';
  } else if (rawUnit.includes('g/ha')) {
    multiplier = 1;
    targetUnit = 'g';
  } else if (rawUnit.includes('kg/ha')) {
    multiplier = 1000;
    targetUnit = 'g';
  } else {
    return null;
  }

  const rawMin = Number(doseMin ?? doseMax ?? 0);
  const rawMax = Number(doseMax ?? doseMin ?? 0);
  if (rawMin <= 0 && rawMax <= 0) return null;

  const minVal = Math.max(1, Math.round(rawMin * multiplier * areaHa));
  const maxVal = Math.max(minVal, Math.round(rawMax * multiplier * areaHa));
  const text = minVal === maxVal ? `${minVal} ${targetUnit}` : `${minVal}–${maxVal} ${targetUnit}`;
  return { min: minVal, max: maxVal, unit: targetUnit, text };
}
