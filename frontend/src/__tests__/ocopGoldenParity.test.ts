import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculateScoresForGroups, type OcopStarRules } from '../features/ocop/utils/ocopScoring';
import type { CriteriaGroup, CriterionIndicator } from '../features/ocop/data/ocopQd148Data';

interface GoldenVector {
  id: string;
  description: string;
  thresholds: { '3': number; '4': number; '5': number };
  groups: Array<{
    code: string;
    name: string;
    max: number;
    indicators: Array<{
      code: string;
      max: number;
      mandatory: boolean;
      score: number;
      hasEvidence: boolean;
    }>;
  }>;
  expected: {
    totalScore: number;
    groupScores: Record<string, number>;
    starRating: number;
  };
}

function makeIndicator(
  groupCode: string,
  groupName: string,
  code: string,
  maxScore: number,
  isMandatory: boolean
): CriterionIndicator {
  return {
    code,
    criterionCode: `${groupCode}-CRIT`,
    criterionName: code,
    name: code,
    groupCode,
    groupName,
    maxScore,
    isMandatory,
    plainExplanation: {
      term: code,
      explanation: '',
      farmerAdvice: '',
      exampleEvidence: '',
    },
    options: [],
  };
}

/**
 * Suite 2 (Frontend Half) — Differential Golden Oracle Parity + Property-Based Monotonicity.
 *
 * Executes the exact same `shared/testing/ocop_golden_vectors.json` validated by PHPUnit
 * (`OcopGoldenParityTest.php`), plus 200 randomized property-based monotonicity checks
 * and per-indicator upper-bound clamping verification.
 */
describe('OCOP Golden Cross-Engine Parity (TS <-> PHP) & Scoring Invariants', () => {
  const vectorFile = path.resolve(process.cwd(), '../shared/testing/ocop_golden_vectors.json');
  const parsed = JSON.parse(fs.readFileSync(vectorFile, 'utf8')) as { vectors: GoldenVector[] };

  for (const v of parsed.vectors) {
    it(`matches golden vector ${v.id}: ${v.description}`, () => {
      const groups: CriteriaGroup[] = v.groups.map((g) => ({
        code: g.code,
        name: g.name,
        fullName: g.name,
        maxScore: g.max,
        indicators: g.indicators.map((ind) =>
          makeIndicator(g.code, g.name, ind.code, ind.max, ind.mandatory)
        ),
      }));

      const scores: Record<string, number> = {};
      const evidenceMap: Record<string, number> = {};
      for (const g of v.groups) {
        for (const ind of g.indicators) {
          scores[ind.code] = ind.score;
          evidenceMap[ind.code] = ind.hasEvidence ? 1 : 0;
        }
      }

      const rules: OcopStarRules = {
        thresholds: {
          three: v.thresholds['3'],
          four: v.thresholds['4'],
          five: v.thresholds['5'],
        },
        fourStarRequirements: [],
      };

      const result = calculateScoresForGroups(groups, scores, evidenceMap, rules);

      expect(result.totalScore).toBe(v.expected.totalScore);
      expect(result.starRating).toBe(v.expected.starRating);

      for (const [gCode, expectedGroupScore] of Object.entries(v.expected.groupScores)) {
        const found = result.groupSummaries.find((gs) => gs.code === gCode);
        expect(found?.actual).toBe(expectedGroupScore);
      }
    });
  }

  it('clamps each individual indicator strictly to [0, ind.maxScore] before group summation', () => {
    const groups: CriteriaGroup[] = [
      {
        code: 'GA',
        name: 'Phần A',
        fullName: 'Phần A',
        maxScore: 40,
        indicators: [
          makeIndicator('GA', 'Phần A', 'A1', 20, false),
          makeIndicator('GA', 'Phần A', 'A2', 20, false),
        ],
      },
    ];

    // A1=35 exceeds its indicator cap (20) while A2=0 -> group total must be 20.0, NOT 35.0
    const res = calculateScoresForGroups(groups, { A1: 35, A2: -10 }, { A1: 1, A2: 1 });
    expect(res.totalScore).toBe(20);
    expect(res.partAScore).toBe(20);
  });

  it('satisfies monotonicity, bounds, and score clamping across 200 deterministic random profiles', () => {
    let seed = 20261224;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const groups: CriteriaGroup[] = [
      {
        code: 'GA',
        name: 'Phần A',
        fullName: 'Phần A',
        maxScore: 40,
        indicators: [
          makeIndicator('GA', 'Phần A', 'A1', 20, true),
          makeIndicator('GA', 'Phần A', 'A2', 20, false),
        ],
      },
      {
        code: 'GB',
        name: 'Phần B',
        fullName: 'Phần B',
        maxScore: 25,
        indicators: [makeIndicator('GB', 'Phần B', 'B1', 25, false)],
      },
      {
        code: 'GC',
        name: 'Phần C',
        fullName: 'Phần C',
        maxScore: 35,
        indicators: [makeIndicator('GC', 'Phần C', 'C1', 35, false)],
      },
    ];

    const evMap = { A1: 1, A2: 1, B1: 1, C1: 1 };

    for (let i = 0; i < 200; i += 1) {
      const baseScores = {
        A1: Math.round((nextRand() * 25 - 2) * 10) / 10,
        A2: Math.round((nextRand() * 25 - 2) * 10) / 10,
        B1: Math.round((nextRand() * 30 - 2) * 10) / 10,
        C1: Math.round((nextRand() * 40 - 2) * 10) / 10,
      };
      const baseRes = calculateScoresForGroups(groups, baseScores, evMap);

      expect(baseRes.totalScore).toBeGreaterThanOrEqual(0);
      expect(baseRes.totalScore).toBeLessThanOrEqual(100);

      const boostedScores = { ...baseScores, B1: Math.min(25, Math.max(0, baseScores.B1) + 5) };
      const boostedRes = calculateScoresForGroups(groups, boostedScores, evMap);

      expect(boostedRes.totalScore).toBeGreaterThanOrEqual(baseRes.totalScore);
      expect(boostedRes.starRating).toBeGreaterThanOrEqual(baseRes.starRating);
    }
  });
});
