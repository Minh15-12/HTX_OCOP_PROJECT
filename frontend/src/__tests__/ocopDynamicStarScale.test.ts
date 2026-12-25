import { describe, expect, it } from 'vitest';
import {
  buildStarRulesFromVersion,
  calculateDynamicOcopScores,
} from '../features/ocop/utils/dynamicCriteriaHelper';
import type { CriteriaGroup } from '../features/ocop/data/ocopQd148Data';

function makeSimpleGroups(): CriteriaGroup[] {
  return [
    {
      code: 'GA',
      name: 'Nhóm tổng hợp',
      fullName: 'Nhóm tổng hợp',
      maxScore: 100,
      indicators: [
        {
          code: 'IND-1',
          criterionCode: 'C1',
          criterionName: 'Tiêu chí 1',
          name: 'Chỉ tiêu 1',
          groupCode: 'GA',
          groupName: 'Nhóm tổng hợp',
          maxScore: 100,
          isMandatory: true,
          plainExplanation: {
            term: 'IND-1',
            explanation: '',
            farmerAdvice: '',
            exampleEvidence: '',
          },
          options: [],
        },
      ],
    },
  ];
}

describe('OCOP Dynamic 1..N Star Scale Engine (1-3 stars, 1-5 stars, 1-6 stars)', () => {
  it('supports a 1-3 star policy scale without leaking into 4 or 5 stars', () => {
    const groups = makeSimpleGroups();
    const rules = buildStarRulesFromVersion({
      star_thresholds: { '1': 20, '2': 50, '3': 80 },
    });

    const high = calculateDynamicOcopScores(groups, { 'IND-1': 95 }, { 'IND-1': 1 }, rules);
    expect(high.starRating).toBe(3);
    expect(high.maxStarLevel).toBe(3);
    expect(high.starLabel).toContain('3 SAO');

    const mid = calculateDynamicOcopScores(groups, { 'IND-1': 65 }, { 'IND-1': 1 }, rules);
    expect(mid.starRating).toBe(2);

    const low = calculateDynamicOcopScores(groups, { 'IND-1': 15 }, { 'IND-1': 1 }, rules);
    expect(low.starRating).toBe(0);
  });

  it('supports an expanded 1-6 star policy scale', () => {
    const groups = makeSimpleGroups();
    const rules = buildStarRulesFromVersion({
      star_thresholds: { '2': 30, '3': 50, '4': 70, '5': 85, '6': 95 },
    });

    const top = calculateDynamicOcopScores(groups, { 'IND-1': 96 }, { 'IND-1': 1 }, rules);
    expect(top.starRating).toBe(6);
    expect(top.maxStarLevel).toBe(6);
    expect(top.starLabel).toContain('6 SAO');

    const five = calculateDynamicOcopScores(groups, { 'IND-1': 88 }, { 'IND-1': 1 }, rules);
    expect(five.starRating).toBe(5);
  });
});
