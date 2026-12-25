import type {
  AgrochemicalIngredient,
  CompatibilitySeverity,
  CompatibilityWarning,
  FarmingLogItem,
  TankMixCheckResult,
  TankMixRule,
  WalesStep,
} from '@/types/agriculture';

/**
 * Emergency static list used ONLY if IndexedDB catalog cache has not been hydrated yet offline.
 */
const EMERGENCY_BANNED_TERMS = [
  'chlorpyrifos', 'fipronil', 'carbofuran', 'carbaryl', 'paraquat', '2,4-d',
  'glyphosate', 'endosulfan', 'monocrotophos', 'methamidophos', 'methyl parathion',
  'dichlorvos', 'atrazine', 'carbendazim', 'benomyl', 'thiophanate-methyl',
];

function inferFormulation(name?: string): string {
  if (!name) return '';
  const m = name.match(/\b(WP|WG|WDG|SC|SL|EC|EW|OD|DC|SP|ME|FS|DF)\b/i);
  return m ? m[1].toUpperCase() : '';
}

function matchCachedIngredient(
  item: FarmingLogItem,
  ingredients: AgrochemicalIngredient[]
): AgrochemicalIngredient | undefined {
  const queries = [item.active_ingredient, item.material_name]
    .filter((q): q is string => typeof q === 'string' && q.trim() !== '')
    .map((q) => q.toLowerCase().trim());

  if (queries.length === 0) return undefined;

  for (const q of queries) {
    const exact = ingredients.find(
      (ing) => ing.normalized_name === q || ing.canonical_name.toLowerCase() === q
    );
    if (exact) return exact;
  }

  for (const q of queries) {
    const aliasMatch = ingredients.find((ing) => {
      const terms = [ing.normalized_name, ing.canonical_name.toLowerCase(), ...(ing.aliases || [])];
      return terms.some((t) => {
        const needle = String(t).toLowerCase().trim();
        return needle !== '' && (q.includes(needle) || needle.includes(q));
      });
    });
    if (aliasMatch) return aliasMatch;
  }

  return undefined;
}

function buildWalesOrder(
  resolved: Array<{
    material_name: string;
    active_ingredient: string;
    formulation: string;
    compatibility_tags: string[];
  }>
): WalesStep[] {
  return resolved
    .map((it) => {
      const f = it.formulation.toUpperCase();
      const tags = it.compatibility_tags;
      if (['WP', 'WG', 'WDG', 'DF', 'SP'].includes(f)) {
        return { rank: 1, code: 'W' as const, label: 'Bột thấm nước / Cốm (WP, WG, SP)', material_name: it.material_name, active_ingredient: it.active_ingredient, formulation: f || 'N/A' };
      }
      if (['SC', 'FS', 'SE', 'OD'].includes(f) || tags.includes('BIO_FUNGUS') || tags.includes('BIO_BACTERIA')) {
        return { rank: 2, code: 'A' as const, label: 'Huyền phù / Sinh học (SC, OD, Bio)', material_name: it.material_name, active_ingredient: it.active_ingredient, formulation: f || 'N/A' };
      }
      if (['SL', 'AS', 'SG'].includes(f) || tags.includes('CALCIUM') || tags.includes('PHOSPHATE_SULFATE')) {
        return { rank: 3, code: 'L' as const, label: 'Dung dịch tan / Phân bón lá (SL)', material_name: it.material_name, active_ingredient: it.active_ingredient, formulation: f || 'N/A' };
      }
      if (['EC', 'EW', 'ME', 'DC'].includes(f) || tags.includes('OIL_NEEM')) {
        return { rank: 4, code: 'E' as const, label: 'Nhũ dầu / Dầu khoáng (EC, DC, Oil)', material_name: it.material_name, active_ingredient: it.active_ingredient, formulation: f || 'N/A' };
      }
      return { rank: 5, code: 'S' as const, label: 'Chất bám dính / Khác', material_name: it.material_name, active_ingredient: it.active_ingredient, formulation: f || 'N/A' };
    })
    .sort((a, b) => a.rank - b.rank);
}

const SEVERITY_RANK: Record<CompatibilitySeverity, number> = {
  SAFE: 0,
  CAUTION: 1,
  CRITICAL_CONFLICT: 2,
  PROHIBITED: 3,
};

export function evaluateTankMixOffline(
  items: FarmingLogItem[],
  ingredients: AgrochemicalIngredient[],
  rules: TankMixRule[]
): TankMixCheckResult {
  const warnings: CompatibilityWarning[] = [];
  const resolvedItems: TankMixCheckResult['resolved_items'] = [];

  items.forEach((item, idx) => {
    const ing = matchCachedIngredient(item, ingredients);
    const activeText = ing?.canonical_name || item.active_ingredient || '';
    const matName = item.material_name || activeText || 'Vật tư';
    const combinedLower = `${activeText} ${matName}`.toLowerCase();

    let isBanned = ing?.regulatory_status === 'BANNED';
    if (!isBanned && ingredients.length === 0) {
      isBanned = EMERGENCY_BANNED_TERMS.some((term) => combinedLower.includes(term));
    }

    if (isBanned) {
      warnings.push({
        rule_code: 'OFFLINE_BANNED_INGREDIENT',
        severity: 'PROHIBITED',
        pair: [matName],
        reason: `Hoạt chất '${activeText || matName}' thuộc danh mục CẤM SỬ DỤNG.`,
        recommendation: 'Ngưng sử dụng và xóa khỏi bình pha.',
        source_reference: 'Kho tri thức nông dược Offline',
      });
    }

    resolvedItems.push({
      index: idx,
      material_id: item.material_id || null,
      ingredient_id: ing?.id || null,
      material_name: matName,
      active_ingredient: activeText || 'Chưa xác định',
      resistance_group: ing?.resistance_group || item.resistance_group || null,
      formulation: (ing?.formulation || inferFormulation(matName) || null) as string | null,
      compatibility_tags: ing?.compatibility_tags || [],
      server_phi_days: Math.max(Number(item.phi_days || 0), Number(ing?.default_phi_days || 0)),
      is_unknown_material: !item.material_id && !ing,
    });
  });

  for (let i = 0; i < resolvedItems.length; i++) {
    for (let j = i + 1; j < resolvedItems.length; j++) {
      const a = resolvedItems[i];
      const b = resolvedItems[j];

      if (a.active_ingredient !== 'Chưa xác định' && a.active_ingredient.toLowerCase() === b.active_ingredient.toLowerCase()) {
        warnings.push({
          rule_code: 'OFFLINE_DUPLICATE_INGREDIENT',
          severity: 'CAUTION',
          pair: [a.material_name, b.material_name],
          reason: `Hai sản phẩm chứa cùng hoạt chất '${a.active_ingredient}', dễ gây quá liều & vượt MRL.`,
          recommendation: 'Chỉ dùng 1 sản phẩm đại diện cho mỗi hoạt chất.',
        });
      } else {
        const resA = String(a.resistance_group || '').trim().toUpperCase();
        const resB = String(b.resistance_group || '').trim().toUpperCase();
        if (
          resA !== '' &&
          resA === resB &&
          /^(IRAC|FRAC)\s+[A-Z0-9]+/i.test(resA) &&
          !/^(IRAC|FRAC)\s+UN/i.test(resA)
        ) {
          warnings.push({
            rule_code: 'SYS_DUPLICATE_RESISTANCE_GROUP',
            severity: 'CAUTION',
            pair: [a.material_name, b.material_name],
            reason: `Hai thuốc cùng thuộc nhóm kháng thuốc ${resA}. Pha chung dễ làm tăng tốc độ kháng thuốc.`,
            recommendation: `Chỉ giữ 1 thuốc đại diện cho nhóm ${resA} và luân phiên nhóm khác ở lần phun sau.`,
            source_reference: 'Nguyên tắc quản lý tính kháng IRAC / FRAC (Offline)',
          });
        }
      }

      for (const rule of rules) {
        if (!rule.is_active || rule.match_type === 'TEMPORAL_WINDOW') continue;
        const left = rule.left_key.toUpperCase();
        const right = rule.right_key.toUpperCase();

        let matched = false;
        if (rule.match_type === 'TAG_PAIR') {
          matched =
            (a.compatibility_tags.includes(left) && b.compatibility_tags.includes(right)) ||
            (a.compatibility_tags.includes(right) && b.compatibility_tags.includes(left));
        } else if (rule.match_type === 'FORMULATION_PAIR') {
          const fa = (a.formulation || '').toUpperCase();
          const fb = (b.formulation || '').toUpperCase();
          matched = (fa === left && fb === right) || (fa === right && fb === left);
        } else if (rule.match_type === 'INGREDIENT_PAIR') {
          const ia = (a.active_ingredient || '').toUpperCase();
          const ib = (b.active_ingredient || '').toUpperCase();
          matched = (ia === left && ib === right) || (ia === right && ib === left);
        }

        if (matched) {
          warnings.push({
            rule_code: rule.rule_code,
            severity: rule.severity,
            pair: [a.material_name, b.material_name],
            reason: rule.reason,
            recommendation: rule.recommendation || undefined,
            source_reference: rule.source_reference || 'Kho tri thức HTX (Offline)',
          });
        }
      }
    }
  }

  let overall: CompatibilitySeverity = 'SAFE';
  for (const w of warnings) {
    if (SEVERITY_RANK[w.severity] > SEVERITY_RANK[overall]) {
      overall = w.severity;
    }
  }

  return {
    overall_severity: overall,
    max_phi_days: resolvedItems.reduce((m, it) => Math.max(m, it.server_phi_days), 0),
    requires_kcs_lab: overall === 'CRITICAL_CONFLICT' || resolvedItems.some((r) => r.is_unknown_material),
    has_unknown_material: resolvedItems.some((r) => r.is_unknown_material),
    requires_jar_test: resolvedItems.length >= 2 && (overall === 'CAUTION' || overall === 'CRITICAL_CONFLICT'),
    warnings: warnings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]),
    wales_order: buildWalesOrder(
      resolvedItems.map((r) => ({
        material_name: r.material_name,
        active_ingredient: r.active_ingredient,
        formulation: r.formulation || '',
        compatibility_tags: r.compatibility_tags,
      }))
    ),
    resolved_items: resolvedItems,
  };
}
