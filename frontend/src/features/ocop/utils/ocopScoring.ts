import type {
  CriteriaGroup,
  GroupScoreSummary,
  ScoreCalculationResult,
} from '../data/ocopQd148Data';

/**
 * Quy tắc xếp hạng sao dùng chung cho mọi phiên bản bộ tiêu chí.
 *
 * Các ngưỡng 90 / 70 / 50 là quy định tại QĐ 148/QĐ-TTg và QĐ 1489/QĐ-TTg,
 * phải khớp với `StarThresholds` ở backend (OcopScoreSuggestionService).
 * Khi cần đổi, chỉ sửa tại đây, không viết lại số ở nơi khác.
 */
export interface StarThresholds {
  five: number;
  four: number;
  three: number;
}

export interface StarRequirement {
  /** Mã chỉ tiêu phải đạt điểm tối thiểu. Chỉ áp dụng nếu phiên bản có mã này. */
  code: string;
  minScore: number;
}

export interface OcopStarRules {
  thresholds: StarThresholds;
  /** Điều kiện khống chế để được giữ hạng 4 sao (hiện là chứng nhận VietGAP, TC-C.2.1). */
  fourStarRequirements: StarRequirement[];
}

export const DEFAULT_STAR_RULES: OcopStarRules = {
  thresholds: { five: 90, four: 70, three: 50 },
  fourStarRequirements: [{ code: 'TC-C.2.1', minScore: 10 }],
};

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Tỷ lệ phần trăm, an toàn khi mẫu số bằng 0. */
export function safePercent(actual: number, max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 0;
  return round1((actual / max) * 100);
}

/**
 * Tính điểm theo đúng các nhóm có trong phiên bản tiêu chí (không giới hạn số nhóm,
 * không phụ thuộc mã nhóm hay mã chỉ tiêu cố định).
 */
export function calculateScoresForGroups(
  groups: CriteriaGroup[],
  scores: Record<string, number>,
  evidenceCountMap: Record<string, number> = {},
  rules: OcopStarRules = DEFAULT_STAR_RULES
): ScoreCalculationResult {
  let scoredCount = 0;
  let validEvidenceCount = 0;
  let totalIndicatorsCount = 0;
  const mandatoryIssues: string[] = [];
  const valueByCode: Record<string, number> = {};
  const maxByCode: Record<string, number> = {};

  const groupSummaries: GroupScoreSummary[] = groups.map((group) => {
    let groupActual = 0;
    let indicatorMaxSum = 0;

    group.indicators.forEach((ind) => {
      totalIndicatorsCount += 1;
      indicatorMaxSum += ind.maxScore;

      const raw = scores[ind.code];
      if (raw !== undefined && raw !== null) scoredCount += 1;

      const numeric = Number(raw);
      const val = Number.isFinite(numeric) ? Math.min(Math.max(numeric, 0), ind.maxScore) : 0;
      valueByCode[ind.code] = val;
      maxByCode[ind.code] = ind.maxScore;
      groupActual += val;

      const hasEv = (evidenceCountMap[ind.code] ?? 0) > 0;
      if (hasEv) validEvidenceCount += 1;

      if (ind.isMandatory) {
        if (val === 0) {
          mandatoryIssues.push(`Chỉ tiêu bắt buộc ${ind.code} (${ind.criterionName}) chưa có điểm.`);
        }
        if (!hasEv) {
          mandatoryIssues.push(`Chỉ tiêu bắt buộc ${ind.code} (${ind.criterionName}) chưa có minh chứng hợp lệ.`);
        }
      }
    });

    const declaredMax = Number.isFinite(group.maxScore) && group.maxScore > 0 ? group.maxScore : indicatorMaxSum;
    const max = round1(declaredMax);
    const actual = round1(Math.min(groupActual, declaredMax));

    return {
      code: group.code,
      name: group.name,
      fullName: group.fullName,
      actual,
      max,
      percent: safePercent(actual, max),
    };
  });

  const totalScore = round1(groupSummaries.reduce((sum, g) => sum + g.actual, 0));
  const totalMaxScore = round1(groupSummaries.reduce((sum, g) => sum + g.max, 0));
  const isPassingMandatory = mandatoryIssues.length === 0;

  const { thresholds, fourStarRequirements } = rules;
  const meetsFourStarRequirements = fourStarRequirements.every((req) => {
    if (!(req.code in valueByCode)) return true; // phiên bản không có chỉ tiêu này → không áp dụng
    return valueByCode[req.code] >= Math.min(req.minScore, maxByCode[req.code]);
  });

  let starRating: 3 | 4 | 5 | 0 = 0;
  let starLabel = 'Chưa đạt chuẩn sao OCOP';

  if (totalScore >= thresholds.five) {
    if (isPassingMandatory) {
      starRating = 5;
      starLabel = '5 SAO OCOP (Tiềm năng Quốc gia)';
    } else {
      starRating = 4;
      starLabel = '4 SAO OCOP (Hạ từ 5 sao do thiếu điều kiện khống chế)';
    }
  } else if (totalScore >= thresholds.four) {
    if (isPassingMandatory && meetsFourStarRequirements) {
      starRating = 4;
      starLabel = '4 SAO OCOP (Cấp Tỉnh)';
    } else {
      starRating = 3;
      starLabel = '3 SAO OCOP (Hạ từ 4 sao do chưa đạt VietGAP/điều kiện khống chế)';
    }
  } else if (totalScore >= thresholds.three) {
    starRating = 3;
    starLabel = '3 SAO OCOP (Cấp Tỉnh)';
  }

  // Tiến độ hoàn thiện: 50% theo số chỉ tiêu đã chấm + 50% theo số chỉ tiêu có minh chứng
  let completionPercentage = 0;
  if (totalIndicatorsCount > 0) {
    const scoringRatio = scoredCount / totalIndicatorsCount;
    const evidenceRatio = Math.min(validEvidenceCount / totalIndicatorsCount, 1.0);
    completionPercentage = Math.round(scoringRatio * 50 + evidenceRatio * 50);
  }

  return {
    groupSummaries,
    totalScore,
    totalMaxScore,
    starRating,
    starLabel,
    isPassingMandatory,
    mandatoryIssues,
    completionPercentage,
    scoredCriteriaCount: scoredCount,
    validEvidenceCount,
    totalIndicatorsCount,
    partAScore: groupSummaries[0]?.actual ?? 0,
    partAMax: groupSummaries[0]?.max ?? 0,
    partBScore: groupSummaries[1]?.actual ?? 0,
    partBMax: groupSummaries[1]?.max ?? 0,
    partCScore: groupSummaries[2]?.actual ?? 0,
    partCMax: groupSummaries[2]?.max ?? 0,
  };
}
