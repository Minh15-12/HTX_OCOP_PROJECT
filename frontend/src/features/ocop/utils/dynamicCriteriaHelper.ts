import {
  CriteriaGroup,
  CriterionIndicator,
  OCOP_QD148_CRITERIA_DATA,
  calculateOcopScores,
} from '../data/ocopQd148Data';

const STATIC_INDICATOR_MAP: Record<string, CriterionIndicator> = {};
OCOP_QD148_CRITERIA_DATA.forEach((group) => {
  group.indicators.forEach((ind) => {
    STATIC_INDICATOR_MAP[ind.code] = ind;
  });
});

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

        const defaultOptions = [
          {
            score: maxScore,
            label: `Đạt mức tối đa (${maxScore.toFixed(1)}đ)`,
            description: String(ind.evidence_requirement || ind.description || 'Đáp ứng đầy đủ yêu cầu chỉ tiêu.'),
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
          groupCode: (groupCode as 'GA' | 'GB' | 'GC') || 'GA',
          groupName,
          name: String(ind.name || template?.name || code),
          maxScore,
          isMandatory,
          mandatoryReason: template?.mandatoryReason,
          plainExplanation: template?.plainExplanation || {
            term: String(ind.name || code),
            explanation: String(ind.description || ind.evidence_requirement || 'Đánh giá theo bộ tiêu chí OCOP hiện hành.'),
            farmerAdvice: 'Chuẩn bị đầy đủ tài liệu minh chứng còn hiệu lực để đạt điểm tối đa.',
            exampleEvidence: String(ind.evidence_requirement || 'Hồ sơ/tài liệu chứng minh hợp lệ'),
          },
          options: template && template.maxScore === maxScore ? template.options : defaultOptions,
          smartSuggestion: template?.smartSuggestion || {
            suggestedScore: maxScore,
            reason: 'Đề xuất theo cấu hình chỉ tiêu phiên bản hiện hành',
            dataSource: 'Cấu hình bộ tiêu chí',
            evidenceTitle: String(ind.evidence_requirement || 'Tài liệu minh chứng hợp lệ'),
          },
        });
      });
    });

    const computedMax = indicators.reduce((sum, i) => sum + i.maxScore, 0);

    return {
      code: (groupCode as 'GA' | 'GB' | 'GC') || 'GA',
      name: groupName.split(':')[0] || groupCode,
      fullName: groupName,
      maxScore: computedMax,
      indicators,
    };
  });
}

export function calculateDynamicOcopScores(
  groups: CriteriaGroup[],
  scores: Record<string, number>,
  evidenceCountMap: Record<string, number>
) {
  const base = calculateOcopScores(scores, evidenceCountMap);

  const groupSummaries = groups.map((g) => {
    const actual = g.indicators.reduce((sum, ind) => sum + Number(scores[ind.code] ?? 0), 0);
    return {
      code: g.code,
      name: g.name,
      fullName: g.fullName,
      actual: Math.round(actual * 10) / 10,
      max: Math.round(g.maxScore * 10) / 10,
    };
  });

  const partAScore = groupSummaries[0]?.actual ?? base.partAScore;
  const partBScore = groupSummaries[1]?.actual ?? base.partBScore;
  const partCScore = groupSummaries[2]?.actual ?? base.partCScore;
  const partAMax = groupSummaries[0]?.max ?? 40;
  const partBMax = groupSummaries[1]?.max ?? 25;
  const partCMax = groupSummaries[2]?.max ?? 35;

  const totalScore =
    Math.round(groupSummaries.reduce((sum, g) => sum + g.actual, 0) * 10) / 10;

  return {
    ...base,
    partAScore,
    partBScore,
    partCScore,
    partAMax,
    partBMax,
    partCMax,
    groupSummaries,
    totalScore,
  };
}
