import type { AgrochemicalIngredient, TankMixCheckResult } from '@/types/agriculture';
import { COMPATIBILITY_TAG_OPTIONS } from '../../../constants/agrochemicalTaxonomy';

export interface SimulatorRow {
  id: string;
  source: 'WAREHOUSE' | 'CATALOG' | 'CUSTOM';
  material_id: string;
  material_name: string;
  active_ingredient: string;
  phi_days: number;
  quantity_applied: number;
  unit: string;
  formulation?: string | null;
  category?: string | null;
  regulatory_status?: 'ALLOWED' | 'BANNED' | 'RESTRICTED' | string | null;
  compatibility_tags?: string[];
  resistance_group?: string | null;
}

export type BeakerPhenomenon =
  | 'idle'
  | 'mixing'
  | 'safe'
  | 'caution'
  | 'precipitate'
  | 'burn'
  | 'biocide'
  | 'critical'
  | 'prohibited';

export interface LabPresetScenario {
  id: string;
  label: string;
  shortTag: string;
  description: string;
  tone: 'emerald' | 'amber' | 'rose' | 'red';
  rows: SimulatorRow[];
}

export interface ReagentVisualStyle {
  bottleBg: string;
  bottleBorder: string;
  liquidHex: string;
  capHex: string;
  badgeClass: string;
  categoryLabel: string;
}

const TAG_LABEL_MAP: Record<string, string> = COMPATIBILITY_TAG_OPTIONS.reduce(
  (acc, opt) => {
    acc[opt.code] = opt.label;
    return acc;
  },
  {} as Record<string, string>
);

export function getTagVietnameseLabel(code: string): string {
  if (code === 'PROHIBITED_SUBSTANCE') return 'Chất cấm lưu hành';
  return TAG_LABEL_MAP[code] || code;
}

export const WALES_META: Record<
  'W' | 'A' | 'L' | 'E' | 'S',
  {
    code: 'W' | 'A' | 'L' | 'E' | 'S';
    shortName: string;
    plainGuide: string;
    badgeBg: string;
    liquidHex: string;
  }
> = {
  W: {
    code: 'W',
    shortName: 'Bột / Cốm (WP, WG)',
    plainGuide: 'Cho vào đầu tiên sau khi đã đổ 1/2 bình nước sạch, khuấy kỹ cho tan hết hạt bột.',
    badgeBg: 'bg-sky-100 text-sky-900 border-sky-300',
    liquidHex: '#38bdf8',
  },
  A: {
    code: 'A',
    shortName: 'Huyền phù / Sinh học (SC, OD)',
    plainGuide: 'Đổ tiếp thuốc dạng sữa đậm đặc hoặc chế phẩm vi sinh, khuấy đều tay nhẹ nhàng.',
    badgeBg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    liquidHex: '#34d399',
  },
  L: {
    code: 'L',
    shortName: 'Dung dịch lỏng (SL, Phân lá)',
    plainGuide: 'Đổ các dung dịch hòa tan hoàn toàn hoặc phân bón lá dạng nước.',
    badgeBg: 'bg-teal-100 text-teal-900 border-teal-300',
    liquidHex: '#2dd4bf',
  },
  E: {
    code: 'E',
    shortName: 'Nhũ dầu / Dầu khoáng (EC, Oil)',
    plainGuide: 'Đổ thuốc nhũ dầu / tinh dầu Neem sau khi các dạng bột & nước đã hòa tan ổn định.',
    badgeBg: 'bg-amber-100 text-amber-900 border-amber-300',
    liquidHex: '#f59e0b',
  },
  S: {
    code: 'S',
    shortName: 'Phụ gia / Bám dính',
    plainGuide: 'Cho vào sau cùng khi bình gần đầy để tránh tạo bọt quá mức.',
    badgeBg: 'bg-slate-200 text-slate-900 border-slate-300',
    liquidHex: '#94a3b8',
  },
};

export function inferWalesCode(
  formulation?: string | null,
  tags?: string[] | null
): 'W' | 'A' | 'L' | 'E' | 'S' {
  const form = String(formulation || '').toUpperCase().trim();
  const tagList = (tags || []).map((t) => t.toUpperCase());

  if (['WP', 'WG', 'WDG', 'DF', 'SP'].includes(form)) return 'W';
  if (
    ['SC', 'FS', 'SE', 'OD'].includes(form) ||
    tagList.includes('BIO_FUNGUS') ||
    tagList.includes('BIO_BACTERIA')
  ) {
    return 'A';
  }
  if (
    ['SL', 'AS', 'SG'].includes(form) ||
    tagList.includes('CALCIUM') ||
    tagList.includes('PHOSPHATE_SULFATE')
  ) {
    return 'L';
  }
  if (['EC', 'EW', 'ME', 'DC'].includes(form) || tagList.includes('OIL_NEEM')) {
    return 'E';
  }
  return 'S';
}

export function getReagentVisualStyle(
  category?: string | null,
  regulatoryStatus?: string | null
): ReagentVisualStyle {
  if (regulatoryStatus === 'BANNED') {
    return {
      bottleBg: 'bg-rose-50',
      bottleBorder: 'border-rose-300',
      liquidHex: '#dc2626',
      capHex: '#7f1d1d',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
      categoryLabel: 'CẤM LƯU HÀNH',
    };
  }

  switch (String(category || '').toUpperCase()) {
    case 'BIO':
      return {
        bottleBg: 'bg-emerald-50/70',
        bottleBorder: 'border-emerald-200',
        liquidHex: '#10b981',
        capHex: '#065f46',
        badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        categoryLabel: 'Sinh học',
      };
    case 'MINERAL':
    case 'FERTILIZER':
      return {
        bottleBg: 'bg-amber-50/70',
        bottleBorder: 'border-amber-200',
        liquidHex: '#d97706',
        capHex: '#78350f',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
        categoryLabel: 'Khoáng / Dinh dưỡng',
      };
    case 'ADJUVANT':
      return {
        bottleBg: 'bg-slate-100',
        bottleBorder: 'border-slate-300',
        liquidHex: '#64748b',
        capHex: '#334155',
        badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
        categoryLabel: 'Phụ gia',
      };
    default:
      return {
        bottleBg: 'bg-sky-50/70',
        bottleBorder: 'border-sky-200',
        liquidHex: '#0284c7',
        capHex: '#0c4a6e',
        badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
        categoryLabel: 'Hóa học',
      };
  }
}

export function createRowFromIngredient(
  ing: AgrochemicalIngredient,
  defaultQty?: number
): SimulatorRow {
  const isSolid = ['WP', 'WG', 'WDG', 'DF', 'SP', 'SG', 'GR'].includes(
    String(ing.formulation || '').toUpperCase()
  );
  const unitFromDose = String(ing.dose_unit || '').toLowerCase();
  const unit = unitFromDose.startsWith('g/') || unitFromDose.startsWith('kg/') || isSolid ? 'g' : 'ml';
  const qty = defaultQty ?? (unit === 'g' ? 50 : 25);

  return {
    id: `cat-${ing.id}-${Math.random().toString(36).slice(2, 7)}`,
    source: 'CATALOG',
    material_id: '',
    material_name: ing.canonical_name,
    active_ingredient: ing.canonical_name,
    phi_days: ing.default_phi_days ?? 0,
    quantity_applied: qty,
    unit,
    formulation: ing.formulation,
    category: ing.category,
    regulatory_status: ing.regulatory_status,
    compatibility_tags: ing.compatibility_tags || [],
    resistance_group: ing.resistance_group,
  };
}

/**
 * Resolve real-time visual phenomenon inside the glass beaker strictly from backend API result.
 */
export function resolveBeakerPhenomenon(
  result: TankMixCheckResult | null,
  isChecking: boolean,
  activeItemCount: number
): BeakerPhenomenon {
  if (isChecking) return 'mixing';
  if (!result || activeItemCount === 0) return 'idle';

  if (result.overall_severity === 'PROHIBITED') return 'prohibited';
  if (result.overall_severity === 'SAFE') return 'safe';
  if (result.overall_severity === 'CAUTION') return 'caution';

  // CRITICAL_CONFLICT -> inspect specific real chemical/biological mechanism from backend rules
  const joinedCodes = result.warnings.map((w) => `${w.rule_code} ${w.reason}`).join(' ').toUpperCase();

  if (
    joinedCodes.includes('CALCIUM') ||
    joinedCodes.includes('KẾT TỦA') ||
    joinedCodes.includes('PHOSPHATE')
  ) {
    return 'precipitate';
  }
  if (
    joinedCodes.includes('SULFUR') ||
    joinedCodes.includes('OIL_NEEM') ||
    joinedCodes.includes('CHÁY LÁ') ||
    joinedCodes.includes('BỎNG LÁ')
  ) {
    return 'burn';
  }
  if (
    joinedCodes.includes('BIO_FUNGUS') ||
    joinedCodes.includes('BIO_BACTERIA') ||
    joinedCodes.includes('BIOCONTROL') ||
    joinedCodes.includes('TIÊU DIỆT')
  ) {
    return 'biocide';
  }
  return 'critical';
}

/**
 * Dynamically builds 1-click real laboratory demonstration presets using ONLY real ingredients
 * currently loaded from the database catalog (zero hardcoded fake records).
 */
export function buildDynamicLabPresets(
  ingredients: AgrochemicalIngredient[]
): LabPresetScenario[] {
  if (!ingredients || ingredients.length === 0) return [];

  const findByTag = (tag: string, excludeId?: string) =>
    ingredients.find(
      (i) =>
        i.regulatory_status !== 'BANNED' &&
        i.id !== excludeId &&
        (i.compatibility_tags || []).includes(tag)
    );

  const presets: LabPresetScenario[] = [];

  // 1. Safe combination: Bio botanical/elicitor + Bio ferment (e.g., Matrine + Chitosan)
  const safeA =
    ingredients.find(
      (i) =>
        i.regulatory_status === 'ALLOWED' &&
        (i.compatibility_tags || []).includes('BIO_BOTANICAL') &&
        !(i.compatibility_tags || []).includes('OIL_NEEM')
    ) ||
    ingredients.find((i) => i.regulatory_status === 'ALLOWED' && i.category === 'BIO');
  const safeB =
    ingredients.find(
      (i) =>
        i.regulatory_status === 'ALLOWED' &&
        i.id !== safeA?.id &&
        (i.compatibility_tags || []).includes('BIO_ELICITOR')
    ) ||
    ingredients.find(
      (i) =>
        i.regulatory_status === 'ALLOWED' &&
        i.id !== safeA?.id &&
        (i.compatibility_tags || []).includes('BIO_FERMENT')
    );

  if (safeA && safeB) {
    presets.push({
      id: 'preset-safe',
      label: 'Pha An toàn',
      shortTag: 'Đèn Xanh',
      description: `${safeA.canonical_name} + ${safeB.canonical_name} (tương thích sinh học)`,
      tone: 'emerald',
      rows: [createRowFromIngredient(safeA, 25), createRowFromIngredient(safeB, 30)],
    });
  }

  // 2. Precipitate conflict: Calcium + Phosphate/Sulfate
  const calcium = findByTag('CALCIUM');
  const phosphate = findByTag('PHOSPHATE_SULFATE', calcium?.id);
  if (calcium && phosphate) {
    presets.push({
      id: 'preset-precipitate',
      label: 'Kết tủa trắng',
      shortTag: 'Ca + Lân/S',
      description: `${calcium.canonical_name} + ${phosphate.canonical_name} → kết tủa nghẹt béc`,
      tone: 'rose',
      rows: [createRowFromIngredient(calcium, 40), createRowFromIngredient(phosphate, 40)],
    });
  }

  // 3. Leaf burn conflict: Sulfur + Oil/Neem
  const sulfur = findByTag('SULFUR');
  const oil = findByTag('OIL_NEEM', sulfur?.id);
  if (sulfur && oil) {
    presets.push({
      id: 'preset-burn',
      label: 'Cháy lá (Lưu huỳnh + Dầu)',
      shortTag: 'Độc tế bào',
      description: `${sulfur.canonical_name} + ${oil.canonical_name} → cháy lá & rụng hoa`,
      tone: 'rose',
      rows: [createRowFromIngredient(sulfur, 40), createRowFromIngredient(oil, 30)],
    });
  }

  // 4. Biocide conflict: Bio Fungus (Trichoderma) + Chemical Fungicide (Azoxystrobin / Copper)
  const bioFungus = findByTag('BIO_FUNGUS');
  const chemFung = findByTag('CHEM_FUNGICIDE', bioFungus?.id);
  if (bioFungus && chemFung) {
    presets.push({
      id: 'preset-biocide',
      label: 'Diệt nấm đối kháng',
      shortTag: 'Kỵ sinh học',
      description: `${bioFungus.canonical_name} + ${chemFung.canonical_name} → chết bào tử sống`,
      tone: 'rose',
      rows: [createRowFromIngredient(bioFungus, 50), createRowFromIngredient(chemFung, 20)],
    });
  }

  // 5. Caution / Jar-test: Oil/Neem + Dithiocarbamate (Mancozeb) or Copper + Bio Ferment
  const dithio = findByTag('DITHIOCARBAMATE', oil?.id);
  const copper = findByTag('COPPER_ALKALINE');
  const bioFerment = findByTag('BIO_FERMENT', copper?.id);
  if (oil && dithio) {
    presets.push({
      id: 'preset-caution',
      label: 'Cần Jar-Test',
      shortTag: 'Đèn Vàng',
      description: `${oil.canonical_name} + ${dithio.canonical_name} → thử ca nhỏ trước`,
      tone: 'amber',
      rows: [createRowFromIngredient(oil, 25), createRowFromIngredient(dithio, 40)],
    });
  } else if (copper && bioFerment) {
    presets.push({
      id: 'preset-caution',
      label: 'Cần Jar-Test',
      shortTag: 'Đèn Vàng',
      description: `${copper.canonical_name} + ${bioFerment.canonical_name} → tăng pH, phun ngay`,
      tone: 'amber',
      rows: [createRowFromIngredient(copper, 40), createRowFromIngredient(bioFerment, 20)],
    });
  }

  // 6. Prohibited / Banned ingredient
  const banned =
    ingredients.find(
      (i) => i.regulatory_status === 'BANNED' && i.normalized_name.includes('chlorpyrifos')
    ) || ingredients.find((i) => i.regulatory_status === 'BANNED');
  if (banned) {
    presets.push({
      id: 'preset-banned',
      label: 'Thử Thuốc Cấm',
      shortTag: 'Khóa pháp lý',
      description: `${banned.canonical_name} — thuộc danh mục CẤM theo Thông tư hiện hành`,
      tone: 'red',
      rows: [createRowFromIngredient(banned, 20)],
    });
  }

  return presets;
}

/**
 * Suggests a practical 2-tank split when CRITICAL_CONFLICT is detected between reagents.
 */
export function suggestSplitTanks(
  result: TankMixCheckResult | null,
  rows: SimulatorRow[]
): { tankA: string[]; tankB: string[] } | null {
  if (!result || result.overall_severity !== 'CRITICAL_CONFLICT') return null;

  const activeNames = rows
    .map((r) => (r.material_name || r.active_ingredient).trim())
    .filter(Boolean);
  if (activeNames.length < 2) return null;

  const criticalPairs = result.warnings
    .filter((w) => w.severity === 'CRITICAL_CONFLICT' && !w.is_temporal && w.pair.length >= 2)
    .map((w) => [w.pair[0], w.pair[1]] as [string, string]);

  if (criticalPairs.length === 0) return null;

  const tankA: string[] = [];
  const tankB: string[] = [];

  const clashesWith = (name: string, group: string[]) =>
    group.some((other) =>
      criticalPairs.some(
        ([p1, p2]) => (p1 === name && p2 === other) || (p2 === name && p1 === other)
      )
    );

  for (const name of activeNames) {
    if (!clashesWith(name, tankA)) {
      tankA.push(name);
    } else {
      tankB.push(name);
    }
  }

  if (tankA.length === 0 || tankB.length === 0) return null;
  return { tankA, tankB };
}
