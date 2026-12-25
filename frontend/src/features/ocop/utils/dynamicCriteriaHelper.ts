import {
  CriteriaGroup,
  CriterionIndicator,
  OCOP_QD148_CRITERIA_DATA,
  ScoreCalculationResult,
  ScoringOption,
} from '../data/ocopQd148Data';
import { calculateScoresForGroups, DEFAULT_STAR_RULES, OcopStarRules } from './ocopScoring';

const STATIC_INDICATOR_MAP: Record<string, CriterionIndicator> = {};
OCOP_QD148_CRITERIA_DATA.forEach((group) => {
  group.indicators.forEach((ind) => {
    STATIC_INDICATOR_MAP[ind.code] = ind;
  });
});

/**
 * Chuẩn hóa trường `evidence_requirement` (có thể là chuỗi hoặc object JSON từ PostgreSQL) thành chuỗi dễ đọc.
 */
export function extractEvidenceRequirementText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) {
    return raw.map(extractEvidenceRequirementText).filter(Boolean).join('; ');
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidate = obj.description ?? obj.summary ?? obj.text ?? obj.label ?? obj.name;
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return candidate.trim();
    }
    if (Array.isArray(obj.required)) {
      return obj.required.map(extractEvidenceRequirementText).filter(Boolean).join('; ');
    }
    return '';
  }
  return String(raw).trim();
}

/**
 * Đọc `scoring_options` do API trả về cho một chỉ tiêu (mức điểm chi tiết do quản trị viên cấu hình).
 * Trả về null nếu chỉ tiêu không có cấu hình hợp lệ để dùng mức điểm mặc định.
 */
function parseApiScoringOptions(raw: any, maxScore: number): ScoringOption[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const options: ScoringOption[] = [];
  raw.forEach((item: any) => {
    const score = Number(item?.score);
    if (!Number.isFinite(score) || score < 0 || score > maxScore) return;
    options.push({
      score,
      label: String(item?.label || `${score.toFixed(1)}đ`),
      description: String(item?.description || ''),
      farmerNote: String(item?.farmer_note ?? item?.farmerNote ?? ''),
    });
  });

  if (options.length === 0) return null;
  return options.sort((a, b) => b.score - a.score);
}

/**
 * Builds CriteriaGroup[] from the dossier's API `criteria_version` tree.
 * Falls back to static OCOP_QD148_CRITERIA_DATA only when the API tree is absent.
 */
export function buildCriteriaGroupsFromDossier(criteriaVersionDetail: any): CriteriaGroup[] {
  const apiGroups = criteriaVersionDetail?.groups;
  if (!Array.isArray(apiGroups) || apiGroups.length === 0) {
    return OCOP_QD148_CRITERIA_DATA;
  }

  return apiGroups.map((g: any, gIdx: number) => {
    const groupCode = String(g.code || `G${gIdx + 1}`);
    const groupName = String(g.name || `Nhóm ${groupCode}`);
    const indicators: CriterionIndicator[] = [];

    (g.criteria || []).forEach((c: any) => {
      const criterionCode = String(c.code || '');
      const criterionName = String(c.name || criterionCode);

      (c.indicators || []).forEach((ind: any) => {
        const code = String(ind.code || '');
        const maxScore = Number(ind.max_score ?? 0);
        const isMandatory = Boolean(ind.is_mandatory ?? ind.mandatory);
        const template = STATIC_INDICATOR_MAP[code];

        const evidenceText = extractEvidenceRequirementText(ind.evidence_requirement);
        const descriptionText = typeof ind.description === 'string' ? ind.description.trim() : '';

        const defaultOptions = [
          {
            score: maxScore,
            label: `Đạt mức tối đa (${maxScore.toFixed(1)}đ)`,
            description: evidenceText || descriptionText || 'Đáp ứng đầy đủ yêu cầu chỉ tiêu.',
            farmerNote: 'Chọn mức này khi đã có đầy đủ minh chứng hợp lệ.',
          },
          {
            score: Number((maxScore * 0.5).toFixed(1)),
            label: `Đạt mức cơ bản (${(maxScore * 0.5).toFixed(1)}đ)`,
            description: 'Đáp ứng một phần yêu cầu tiêu chí.',
            farmerNote: 'Chọn mức này nếu đang hoàn thiện hồ sơ.',
          },
          {
            score: 0,
            label: 'Chưa đạt (0.0đ)',
            description: 'Chưa đáp ứng yêu cầu hoặc chưa có minh chứng.',
            farmerNote: 'Cần bổ sung minh chứng trước khi nộp.',
          },
        ];

        indicators.push({
          code,
          criterionCode,
          criterionName,
          groupCode,
          groupName,
          name: String(ind.name || template?.name || code),
          maxScore,
          isMandatory,
          mandatoryReason: template?.mandatoryReason,
          metricKey:
            (typeof ind.metric_key === 'string' && ind.metric_key.trim() !== ''
              ? ind.metric_key.trim()
              : typeof ind.evidence_requirement?.type === 'string'
              ? ind.evidence_requirement.type.trim()
              : undefined),
          requiredEvidenceTags: Array.isArray(ind.required_evidence_tags)
            ? ind.required_evidence_tags.map(String)
            : undefined,
          plainExplanation: template?.plainExplanation || {
            term: String(ind.name || code),
            explanation: descriptionText || evidenceText || 'Đánh giá theo bộ tiêu chí OCOP hiện hành.',
            farmerAdvice: 'Chuẩn bị đầy đủ tài liệu minh chứng còn hiệu lực để đạt điểm tối đa.',
            exampleEvidence: evidenceText || 'Hồ sơ/tài liệu chứng minh hợp lệ',
          },
          options:
            parseApiScoringOptions(ind.scoring_options, maxScore) ??
            (template && template.maxScore === maxScore ? template.options : defaultOptions),
          // Chỉ giữ gợi ý tĩnh khi maxScore không đổi; khi phiên bản điều chỉnh trọng số hoặc thêm mã mới,
          // gợi ý đến từ API (liveSuggestion) để tránh hiển thị điểm cũ (VD: 15đ trên chỉ tiêu mới 17đ)
          smartSuggestion:
            template && template.maxScore === maxScore ? template.smartSuggestion : undefined,
        });
      });
    });

    const computedMax = indicators.reduce((sum, i) => sum + i.maxScore, 0);

    return {
      code: groupCode,
      name: groupName.split(':')[0] || groupCode,
      fullName: groupName,
      maxScore: computedMax,
      indicators,
    };
  });
}

/**
 * Xây dựng bộ quy tắc phân sao (OcopStarRules) từ cấu hình động của phiên bản bộ tiêu chí
 * (`star_thresholds` & `mandatory_conditions`), chỉ fallback về QĐ 148/1489 khi phiên bản chưa cấu hình.
 */
export function buildStarRulesFromVersion(criteriaVersionDetail: any): OcopStarRules {
  const rawThresholds = criteriaVersionDetail?.star_thresholds;
  const dynamicThresholds: Record<number, number> = {};

  if (rawThresholds && typeof rawThresholds === 'object' && !Array.isArray(rawThresholds)) {
    for (const [k, v] of Object.entries(rawThresholds)) {
      const star = Number(k);
      const score = Number(v);
      if (Number.isInteger(star) && star >= 1 && star <= 10 && Number.isFinite(score) && score >= 0) {
        dynamicThresholds[star] = score;
      }
    }
  }

  const parsedFive = Number(rawThresholds?.['5'] ?? rawThresholds?.[5]);
  const parsedFour = Number(rawThresholds?.['4'] ?? rawThresholds?.[4]);
  const parsedThree = Number(rawThresholds?.['3'] ?? rawThresholds?.[3]);

  const thresholds = {
    five: Number.isFinite(parsedFive) && parsedFive > 0 ? parsedFive : DEFAULT_STAR_RULES.thresholds.five,
    four: Number.isFinite(parsedFour) && parsedFour > 0 ? parsedFour : DEFAULT_STAR_RULES.thresholds.four,
    three: Number.isFinite(parsedThree) && parsedThree > 0 ? parsedThree : DEFAULT_STAR_RULES.thresholds.three,
  };

  const hasCustomDynamic = Object.keys(dynamicThresholds).length > 0;
  const apiConditions = criteriaVersionDetail?.mandatory_conditions;
  if (Array.isArray(apiConditions) && apiConditions.length > 0) {
    const fourStarRequirements = apiConditions
      .filter((c: any) => {
        const cfg = c?.configuration || {};
        const target = String(cfg.target_star || '').toUpperCase();
        return target === '4_STAR' || target === '4';
      })
      .map((c: any) => {
        const cfg = c?.configuration || {};
        const code = String(cfg.required_indicator || cfg.indicator_code || '').trim();
        const minScore = Number(cfg.min_score ?? 0);
        return code ? { code, minScore: Number.isFinite(minScore) ? minScore : 0 } : null;
      })
      .filter(Boolean) as Array<{ code: string; minScore: number }>;

    if (fourStarRequirements.length > 0) {
      return {
        thresholds,
        ...(hasCustomDynamic ? { dynamicThresholds } : {}),
        fourStarRequirements,
      };
    }
  }

  return {
    thresholds,
    ...(hasCustomDynamic ? { dynamicThresholds } : {}),
    fourStarRequirements: DEFAULT_STAR_RULES.fourStarRequirements,
  };
}

/**
 * Tính điểm theo các nhóm thực tế của phiên bản tiêu chí gắn với hồ sơ.
 * Không giới hạn số nhóm, không phụ thuộc mã nhóm / mã chỉ tiêu cố định.
 */
export function calculateDynamicOcopScores(
  groups: CriteriaGroup[],
  scores: Record<string, number>,
  evidenceCountMap: Record<string, number>,
  rules: OcopStarRules = DEFAULT_STAR_RULES
): ScoreCalculationResult {
  return calculateScoresForGroups(groups, scores, evidenceCountMap, rules);
}
