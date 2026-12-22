import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SUGGESTED_SCORES,
  INITIAL_DRAFT_SCORES,
  OCOP_QD148_CRITERIA_DATA,
  calculateOcopScores,
} from '@/features/ocop/data/ocopQd148Data';
import {
  buildCriteriaGroupsFromDossier,
  buildStarRulesFromVersion,
  calculateDynamicOcopScores,
  extractEvidenceRequirementText,
} from '@/features/ocop/utils/dynamicCriteriaHelper';
import { calculateScoresForGroups, safePercent } from '@/features/ocop/utils/ocopScoring';

type IndicatorSpec = { code: string; max: number; mandatory?: boolean; scoringOptions?: unknown };
type GroupSpec = { code: string | null; name: string; indicators: IndicatorSpec[] };

/** Dựng cây `criteria_version` giống response API để thử nhiều cấu trúc khác nhau. */
const apiVersion = (groups: GroupSpec[]) => ({
  groups: groups.map((g, gi) => ({
    code: g.code,
    name: g.name,
    criteria: [
      {
        code: `C${gi + 1}`,
        name: `Tiêu chí ${gi + 1}`,
        indicators: g.indicators.map((i) => ({
          code: i.code,
          name: `Chỉ tiêu ${i.code}`,
          max_score: i.max,
          is_mandatory: Boolean(i.mandatory),
          scoring_options: i.scoringOptions,
        })),
      },
    ],
  })),
});

const evidenceFor = (codes: string[]) => Object.fromEntries(codes.map((c) => [c, 1]));

// Bản nháp thử tỷ lệ 45 / 20 / 35 với mã chỉ tiêu hoàn toàn mới
const V_45_20_35 = apiVersion([
  {
    code: 'GA',
    name: 'Phần A: Sản phẩm',
    indicators: [
      { code: 'N-A.1', max: 15, mandatory: true },
      { code: 'N-A.2', max: 10 },
      { code: 'N-A.3', max: 10 },
      { code: 'N-A.4', max: 10 },
    ],
  },
  { code: 'GB', name: 'Phần B: Tiếp thị', indicators: [{ code: 'N-B.1', max: 10 }, { code: 'N-B.2', max: 10 }] },
  {
    code: 'GC',
    name: 'Phần C: Chất lượng',
    indicators: [{ code: 'N-C.1', max: 15 }, { code: 'N-C.2', max: 10 }, { code: 'N-C.3', max: 10, mandatory: true }],
  },
]);

// Bản nháp thử có 4 nhóm
const V_4_GROUPS = apiVersion([
  { code: 'G1', name: 'Nhóm 1', indicators: [{ code: 'Q-1.1', max: 15 }, { code: 'Q-1.2', max: 15, mandatory: true }] },
  { code: 'G2', name: 'Nhóm 2', indicators: [{ code: 'Q-2.1', max: 20 }] },
  { code: 'G3', name: 'Nhóm 3', indicators: [{ code: 'Q-3.1', max: 25 }] },
  { code: 'G4', name: 'Nhóm 4', indicators: [{ code: 'Q-4.1', max: 15 }, { code: 'Q-4.2', max: 10 }] },
]);

describe('hồ sơ theo QĐ 148 không đổi kết quả sau khi làm động', () => {
  // Kết quả ghi lại từ hàm tính cũ (cứng 40/25/35) trước khi refactor
  const allEv = evidenceFor(Object.keys(DEFAULT_SUGGESTED_SCORES));
  const golden: Record<
    string,
    {
      scores: Record<string, number>;
      ev: Record<string, number>;
      groups: number[];
      total: number;
      star: number;
      label: string;
      completion: number;
      passing: boolean;
      issues: number;
      scored: number;
      evidence: number;
    }
  > = {
    suggested_full_ev: { scores: DEFAULT_SUGGESTED_SCORES, ev: allEv, groups: [40, 23.5, 35], total: 98.5, star: 5, label: '5 SAO OCOP (Tiềm năng Quốc gia)', completion: 100, passing: true, issues: 0, scored: 11, evidence: 11 },
    suggested_no_ev: { scores: DEFAULT_SUGGESTED_SCORES, ev: {}, groups: [40, 23.5, 35], total: 98.5, star: 4, label: '4 SAO OCOP (Hạ từ 5 sao do thiếu điều kiện khống chế)', completion: 50, passing: false, issues: 5, scored: 11, evidence: 0 },
    draft_full_ev: { scores: INITIAL_DRAFT_SCORES, ev: allEv, groups: [34, 17, 29], total: 80, star: 4, label: '4 SAO OCOP (Cấp Tỉnh)', completion: 100, passing: true, issues: 0, scored: 11, evidence: 11 },
    low: { scores: { 'TC-A.1.1': 5, 'TC-A.2.1': 3, 'TC-C.2.1': 5 }, ev: allEv, groups: [8, 0, 5], total: 13, star: 0, label: 'Chưa đạt chuẩn sao OCOP', completion: 64, passing: false, issues: 3, scored: 3, evidence: 11 },
    draft_vietgap5: { scores: { ...INITIAL_DRAFT_SCORES, 'TC-C.2.1': 5 }, ev: allEv, groups: [34, 17, 24], total: 75, star: 3, label: '3 SAO OCOP (Hạ từ 4 sao do chưa đạt VietGAP/điều kiện khống chế)', completion: 100, passing: true, issues: 0, scored: 11, evidence: 11 },
    draft_vietgap10_noev: { scores: INITIAL_DRAFT_SCORES, ev: {}, groups: [34, 17, 29], total: 80, star: 3, label: '3 SAO OCOP (Hạ từ 4 sao do chưa đạt VietGAP/điều kiện khống chế)', completion: 50, passing: false, issues: 5, scored: 11, evidence: 0 },
    over_max: { scores: { ...DEFAULT_SUGGESTED_SCORES, 'TC-A.1.1': 99 }, ev: allEv, groups: [40, 23.5, 35], total: 98.5, star: 5, label: '5 SAO OCOP (Tiềm năng Quốc gia)', completion: 100, passing: true, issues: 0, scored: 11, evidence: 11 },
    empty: { scores: {}, ev: {}, groups: [0, 0, 0], total: 0, star: 0, label: 'Chưa đạt chuẩn sao OCOP', completion: 0, passing: false, issues: 10, scored: 0, evidence: 0 },
  };

  const qd148FromApi = apiVersion(
    OCOP_QD148_CRITERIA_DATA.map((g) => ({
      code: g.code,
      name: `${g.name}: ${g.fullName}`,
      indicators: g.indicators.map((i) => ({ code: i.code, max: i.maxScore, mandatory: i.isMandatory })),
    }))
  );

  Object.entries(golden).forEach(([name, g]) => {
    it(`ca "${name}": bản tĩnh và bản động cho cùng kết quả như hàm cũ`, () => {
      const dynamicGroups = buildCriteriaGroupsFromDossier(qd148FromApi);
      const results = [
        calculateOcopScores(g.scores, g.ev),
        calculateDynamicOcopScores(dynamicGroups, g.scores, g.ev),
      ];

      results.forEach((r) => {
        expect(r.groupSummaries.map((x) => x.actual)).toEqual(g.groups);
        expect(r.totalScore).toBe(g.total);
        expect(r.starRating).toBe(g.star);
        expect(r.starLabel).toBe(g.label);
        expect(r.completionPercentage).toBe(g.completion);
        expect(r.isPassingMandatory).toBe(g.passing);
        expect(r.mandatoryIssues).toHaveLength(g.issues);
        expect(r.scoredCriteriaCount).toBe(g.scored);
        expect(r.validEvidenceCount).toBe(g.evidence);
        expect(r.totalIndicatorsCount).toBe(11);
        expect(r.totalMaxScore).toBe(100);
      });
    });
  });
});

describe('bản nháp 45 / 20 / 35 (mã chỉ tiêu mới)', () => {
  const groups = buildCriteriaGroupsFromDossier(V_45_20_35);
  const allCodes = groups.flatMap((g) => g.indicators.map((i) => i.code));

  it('điểm tối đa từng nhóm lấy từ phiên bản, không phải 40/25/35', () => {
    const r = calculateDynamicOcopScores(groups, {}, {});
    expect(r.groupSummaries.map((g) => g.max)).toEqual([45, 20, 35]);
    expect(r.totalMaxScore).toBe(100);
    expect(r.totalIndicatorsCount).toBe(allCodes.length);
  });

  it('chấm đủ điểm và đủ minh chứng thì đạt 5 sao với tổng 100', () => {
    const full = Object.fromEntries(groups.flatMap((g) => g.indicators.map((i) => [i.code, i.maxScore])));
    const r = calculateDynamicOcopScores(groups, full, evidenceFor(allCodes));
    expect(r.groupSummaries.map((g) => g.actual)).toEqual([45, 20, 35]);
    expect(r.groupSummaries.map((g) => g.percent)).toEqual([100, 100, 100]);
    expect(r.totalScore).toBe(100);
    expect(r.starRating).toBe(5);
    expect(r.completionPercentage).toBe(100);
  });

  it('chấm một phần: điểm từng nhóm, tổng và xếp hạng 4 sao đúng (không có TC-C.2.1 thì không bị hạ)', () => {
    const scores = { 'N-A.1': 15, 'N-A.2': 10, 'N-A.3': 5, 'N-A.4': 0, 'N-B.1': 10, 'N-B.2': 5, 'N-C.1': 15, 'N-C.2': 5, 'N-C.3': 10 };
    const r = calculateDynamicOcopScores(groups, scores, evidenceFor(allCodes));
    expect(r.groupSummaries.map((g) => g.actual)).toEqual([30, 15, 30]);
    expect(r.totalScore).toBe(75);
    expect(r.starRating).toBe(4);
    expect(r.starLabel).toBe('4 SAO OCOP (Cấp Tỉnh)');
  });

  it('thiếu minh chứng chỉ tiêu bắt buộc thì ghi nhận lỗi theo mã mới', () => {
    const r = calculateDynamicOcopScores(groups, { 'N-A.1': 15, 'N-C.3': 10 }, {});
    expect(r.isPassingMandatory).toBe(false);
    expect(r.mandatoryIssues.some((m) => m.includes('N-A.1'))).toBe(true);
    expect(r.mandatoryIssues.some((m) => m.includes('N-C.3'))).toBe(true);
  });

  it('tiến độ hoàn thiện tính theo số chỉ tiêu của phiên bản này, không phải 11', () => {
    const r = calculateDynamicOcopScores(groups, { 'N-A.1': 15 }, {});
    expect(r.totalIndicatorsCount).toBe(9);
    expect(r.scoredCriteriaCount).toBe(1);
    expect(r.completionPercentage).toBe(Math.round((1 / 9) * 50));
  });
});

describe('bản nháp 4 nhóm', () => {
  const groups = buildCriteriaGroupsFromDossier(V_4_GROUPS);

  it('nhóm thứ 4 được tính điểm (không bị bỏ qua như bản cũ chỉ đọc 3 nhóm)', () => {
    const scores = { 'Q-1.1': 15, 'Q-1.2': 15, 'Q-2.1': 20, 'Q-3.1': 25, 'Q-4.1': 15, 'Q-4.2': 10 };
    const r = calculateDynamicOcopScores(groups, scores, evidenceFor(Object.keys(scores)));
    expect(r.groupSummaries).toHaveLength(4);
    expect(r.groupSummaries.map((g) => g.actual)).toEqual([30, 20, 25, 25]);
    expect(r.totalScore).toBe(100);
    expect(r.totalMaxScore).toBe(100);
    expect(r.starRating).toBe(5);
  });

  it('chỉ có điểm ở nhóm 4 vẫn được cộng vào tổng', () => {
    const r = calculateDynamicOcopScores(groups, { 'Q-4.1': 15, 'Q-4.2': 10 }, {});
    expect(r.groupSummaries[3].actual).toBe(25);
    expect(r.totalScore).toBe(25);
  });
});

describe('trường hợp biên', () => {
  it('điểm vượt tối đa chỉ tiêu bị giới hạn, điểm âm hoặc không hợp lệ về 0', () => {
    const groups = buildCriteriaGroupsFromDossier(V_4_GROUPS);
    const r = calculateDynamicOcopScores(groups, { 'Q-1.1': 99, 'Q-1.2': -5, 'Q-2.1': Number.NaN }, {});
    expect(r.groupSummaries[0].actual).toBe(15);
    expect(r.groupSummaries[1].actual).toBe(0);
    expect(r.totalScore).toBe(15);
  });

  it('không có nhóm nào hoặc nhóm rỗng: không chia cho 0, không NaN', () => {
    const empty = calculateScoresForGroups([], {}, {});
    expect(empty.totalScore).toBe(0);
    expect(empty.totalMaxScore).toBe(0);
    expect(empty.completionPercentage).toBe(0);
    expect(empty.groupSummaries).toEqual([]);

    const noIndicators = buildCriteriaGroupsFromDossier(apiVersion([{ code: 'GX', name: 'Nhóm rỗng', indicators: [] }]));
    const r = calculateDynamicOcopScores(noIndicators, {}, {});
    expect(r.groupSummaries[0].max).toBe(0);
    expect(r.groupSummaries[0].percent).toBe(0);
    expect(Number.isNaN(r.totalScore)).toBe(false);
    expect(safePercent(5, 0)).toBe(0);
  });

  it('cộng số lẻ không lệch dấu phẩy động', () => {
    const groups = buildCriteriaGroupsFromDossier(
      apiVersion([{ code: 'G1', name: 'N1', indicators: [{ code: 'F-1', max: 0.1 }, { code: 'F-2', max: 0.2 }] }])
    );
    const r = calculateDynamicOcopScores(groups, { 'F-1': 0.1, 'F-2': 0.2 }, {});
    expect(r.groupSummaries[0].actual).toBe(0.3);
    expect(r.totalScore).toBe(0.3);
  });

  it('điều kiện VietGAP (TC-C.2.1) chỉ áp dụng khi phiên bản có mã này, và không vượt điểm tối đa của chỉ tiêu', () => {
    // Phiên bản có TC-C.2.1 nhưng điểm tối đa chỉ 8: đạt trọn 8 điểm vẫn tính là đạt điều kiện
    const groups = buildCriteriaGroupsFromDossier(
      apiVersion([
        { code: 'G1', name: 'N1', indicators: [{ code: 'Z-1', max: 62 }, { code: 'TC-C.2.1', max: 8 }] },
        { code: 'G2', name: 'N2', indicators: [{ code: 'Z-2', max: 30 }] },
      ])
    );
    const ok = calculateDynamicOcopScores(groups, { 'Z-1': 40, 'TC-C.2.1': 8, 'Z-2': 25 }, {});
    expect(ok.totalScore).toBe(73);
    expect(ok.starRating).toBe(4);

    const lacking = calculateDynamicOcopScores(groups, { 'Z-1': 40, 'TC-C.2.1': 4, 'Z-2': 29 }, {});
    expect(lacking.totalScore).toBe(73);
    expect(lacking.starRating).toBe(3);
  });

  it('mã nhóm từ API là chuỗi bất kỳ; thiếu mã thì tự đặt G1, G2…', () => {
    const groups = buildCriteriaGroupsFromDossier(
      apiVersion([
        { code: 'PHAN-1', name: 'Phần 1', indicators: [{ code: 'M-1', max: 50 }] },
        { code: null, name: 'Phần 2', indicators: [{ code: 'M-2', max: 50 }] },
      ])
    );
    expect(groups.map((g) => g.code)).toEqual(['PHAN-1', 'G2']);
    expect(groups[1].indicators[0].groupCode).toBe('G2');
  });
});

describe('gợi ý và mức điểm của chỉ tiêu', () => {
  it('chỉ tiêu mã mới không có gợi ý tham chiếu tĩnh (không bịa điểm gợi ý)', () => {
    const groups = buildCriteriaGroupsFromDossier(V_45_20_35);
    groups.flatMap((g) => g.indicators).forEach((ind) => {
      expect(ind.smartSuggestion).toBeUndefined();
    });
  });

  it('chỉ tiêu mã chuẩn QĐ 148 vẫn giữ gợi ý tham chiếu như cũ', () => {
    const groups = buildCriteriaGroupsFromDossier(
      apiVersion([{ code: 'GA', name: 'A', indicators: [{ code: 'TC-A.1.1', max: 10 }] }])
    );
    expect(groups[0].indicators[0].smartSuggestion?.suggestedScore).toBe(10);
  });

  it('dùng scoring_options từ API khi hợp lệ, sắp xếp giảm dần', () => {
    const groups = buildCriteriaGroupsFromDossier(
      apiVersion([
        {
          code: 'G1',
          name: 'N1',
          indicators: [
            {
              code: 'O-1',
              max: 10,
              scoringOptions: [
                { score: 2, label: 'Thấp', description: 'd2', farmer_note: 'n2' },
                { score: 10, label: 'Cao', description: 'd10', farmer_note: 'n10' },
                { score: 99, label: 'Vượt tối đa nên bị bỏ' },
              ],
            },
          ],
        },
      ])
    );
    const opts = groups[0].indicators[0].options;
    expect(opts.map((o) => o.score)).toEqual([10, 2]);
    expect(opts[0]).toMatchObject({ label: 'Cao', description: 'd10', farmerNote: 'n10' });
  });

  it('không có hoặc scoring_options không hợp lệ thì dùng mức mặc định 100% / 50% / 0đ', () => {
    [undefined, null, [], [{ score: 'abc' }]].forEach((bad) => {
      const groups = buildCriteriaGroupsFromDossier(
        apiVersion([{ code: 'G1', name: 'N1', indicators: [{ code: 'O-2', max: 10, scoringOptions: bad }] }])
      );
      expect(groups[0].indicators[0].options.map((o) => o.score)).toEqual([10, 5, 0]);
    });
  });
  it('chuyển hóa evidence_requirement dạng object JSON thành mô tả sạch, không hiện [object Object]', () => {
    expect(
      extractEvidenceRequirementText({
        type: 'FARM_PLOT_OR_LAND_USE',
        description: 'Bản đồ số vùng trồng và giấy chứng nhận quyền sử dụng đất',
      })
    ).toBe('Bản đồ số vùng trồng và giấy chứng nhận quyền sử dụng đất');

    const groups = buildCriteriaGroupsFromDossier({
      groups: [
        {
          code: 'GA',
          name: 'Phần A',
          criteria: [
            {
              code: 'TC-A.4',
              name: 'Câu chuyện sản phẩm',
              indicators: [
                {
                  code: 'TC-A.4.1',
                  name: 'Câu chuyện sản phẩm',
                  max_score: 10,
                  mandatory: false,
                  evidence_requirement: {
                    type: 'STORY_DOC',
                    description: 'Văn bản câu chuyện sản phẩm gắn văn hóa Đà Lạt',
                  },
                },
              ],
            },
          ],
        },
      ],
    });

    const optDesc = groups[0].indicators[0].options[0].description;
    expect(optDesc).not.toContain('[object Object]');
    expect(optDesc).toBe('Văn bản câu chuyện sản phẩm gắn văn hóa Đà Lạt');
  });
});

describe('ngưỡng phân sao động & đổi trọng số trên chỉ tiêu cũ', () => {
  it('áp dụng ngưỡng star_thresholds tùy chỉnh từ phiên bản (VD: 40/60/78/93)', () => {
    const customVersion = {
      ...V_4_GROUPS,
      star_thresholds: { '2': 40, '3': 60, '4': 78, '5': 93 },
    };
    const groups = buildCriteriaGroupsFromDossier(customVersion);
    const rules = buildStarRulesFromVersion(customVersion);
    const allCodes = groups.flatMap((g) => g.indicators.map((i) => i.code));

    expect(rules.thresholds).toEqual({ three: 60, four: 78, five: 93 });

    // Tổng 75đ: theo chuẩn cũ >=70 là 4 sao, nhưng theo ngưỡng mới 78đ phải là 3 sao
    const scores75 = { 'Q-1.1': 15, 'Q-1.2': 15, 'Q-2.1': 20, 'Q-3.1': 25, 'Q-4.1': 0, 'Q-4.2': 0 };
    const r75 = calculateDynamicOcopScores(groups, scores75, evidenceFor(allCodes), rules);
    expect(r75.totalScore).toBe(75);
    expect(r75.starRating).toBe(3);

    // Tổng 92đ: dưới ngưỡng 93đ -> 4 sao (không phải 5 sao)
    const scores92 = { 'Q-1.1': 15, 'Q-1.2': 15, 'Q-2.1': 20, 'Q-3.1': 25, 'Q-4.1': 15, 'Q-4.2': 2 };
    const r92 = calculateDynamicOcopScores(groups, scores92, evidenceFor(allCodes), rules);
    expect(r92.totalScore).toBe(92);
    expect(r92.starRating).toBe(4);
  });

  it('bỏ gợi ý tĩnh cũ khi max_score của mã TC-* thay đổi (tránh hiện 15đ trên chỉ tiêu mới 17đ)', () => {
    const groups = buildCriteriaGroupsFromDossier({
      groups: [
        {
          code: 'GA',
          name: 'Phần A',
          criteria: [
            {
              code: 'TC-A.4',
              name: 'Bảo vệ môi trường',
              indicators: [{ code: 'TC-A.4.1', name: 'Hồ sơ BVMT', max_score: 17, mandatory: true }],
            },
          ],
        },
      ],
    });
    expect(groups[0].indicators[0].maxScore).toBe(17);
    expect(groups[0].indicators[0].smartSuggestion).toBeUndefined();
  });
});

describe('không có cây từ API', () => {
  it('quay về bộ QĐ 148 chuẩn để hồ sơ cũ vẫn mở được', () => {
    const groups = buildCriteriaGroupsFromDossier(null);
    expect(groups).toBe(OCOP_QD148_CRITERIA_DATA);
    const r = calculateDynamicOcopScores(groups, INITIAL_DRAFT_SCORES, {});
    expect(r.totalScore).toBe(80);
  });
});
