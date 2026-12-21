import { describe, expect, it } from 'vitest';
import { scoreState, totalScoreOf } from '@/features/ocop/api/criteriaApi';

const tree = (...scores: (number | string)[]) => [
  { criteria: [{ indicators: scores.map((max_score) => ({ max_score })) }] },
];

describe('tổng điểm bộ tiêu chí', () => {
  it('cộng đúng số lẻ và chuỗi', () => {
    expect(totalScoreOf(tree(0.1, '0.2'))).toBe(0.3);
    expect(totalScoreOf([])).toBe(0);
  });

  it('phân loại đủ, thiếu, thừa', () => {
    expect(scoreState(totalScoreOf(tree('33.33', 33.33, 33.34))).valid).toBe(true);
    expect(scoreState(99.5).message).toBe('Còn thiếu 0.5đ');
    expect(scoreState(101).message).toBe('Thừa 1đ');
  });
});
