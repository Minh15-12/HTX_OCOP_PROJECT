import { describe, expect, it } from 'vitest';
import { CRITERIA_TREES_BY_CATEGORY } from '@/features/ocop/data/criteriaCatalogData';
import { OCOP_QD148_CRITERIA_DATA } from '@/features/ocop/data/ocopQd148Data';
import {
  extractVersionList,
  pickDefaultVersionId,
  selectIssuableVersions,
} from '@/features/ocop/utils/criteriaVersionSelection';
import {
  centralScoreRange,
  councilStarVerdict,
  provinceScoreRange,
  starRangeSubtitle,
} from '@/features/ocop/utils/starRuleLabels';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('FE-03: chỉ cho chọn phiên bản đang phát hành', () => {
  const list = [
    { id: 'draft', status: 'DRAFT', version_code: 'QD148-DRAFT', effective_from: '2026-01-01' },
    { id: 'old', status: 'PUBLISHED', version_code: 'QD148', effective_from: '2023-02-24' },
    { id: 'new', status: 'PUBLISHED', version_code: 'QD1489', effective_from: '2025-07-06' },
    { id: 'arch', status: 'ARCHIVED', version_code: 'QD-OLD' },
    { id: 'ret', status: 'RETIRED', version_code: 'QD-RET' },
    { id: 'act', status: 'ACTIVE', version_code: 'QD-ACT', effective_from: '2024-01-01' },
  ];

  it('loại DRAFT, ARCHIVED, RETIRED và xếp bản hiệu lực mới nhất lên đầu', () => {
    const result = selectIssuableVersions(list);
    expect(result.map((v) => v.id)).toEqual(['new', 'act', 'old']);
    expect(result.some((v) => ['draft', 'arch', 'ret'].includes(v.id))).toBe(false);
  });

  it('không có bản nào phát hành thì trả về danh sách rỗng', () => {
    expect(selectIssuableVersions([list[0], list[3]])).toEqual([]);
    expect(selectIssuableVersions([])).toEqual([]);
  });

  it('đọc được các dạng response của API', () => {
    expect(extractVersionList({ data: { data: [{ id: 'a' }] } })).toHaveLength(1);
    expect(extractVersionList({ data: [{ id: 'a' }, { id: 'b' }] })).toHaveLength(2);
    expect(extractVersionList([{ id: 'a' }])).toHaveLength(1);
    expect(extractVersionList(null)).toEqual([]);
    expect(extractVersionList({})).toEqual([]);
  });

  it('giữ lựa chọn còn hợp lệ, nếu không lấy bản đầu tiên', () => {
    const issuable = selectIssuableVersions(list);
    expect(pickDefaultVersionId(issuable, 'old')).toBe('old');
    expect(pickDefaultVersionId(issuable, 'draft')).toBe('new');
    expect(pickDefaultVersionId(issuable)).toBe('new');
    expect(pickDefaultVersionId([], 'x')).toBe('');
  });
});

describe('FE-06: nhãn ngưỡng sao lấy từ cấu hình', () => {
  it('cho ra đúng nội dung từng được viết cứng', () => {
    expect(starRangeSubtitle()).toBe('3 sao: 50-69đ, 4 sao: 70-89đ, 5 sao: ≥90đ');
    expect(provinceScoreRange()).toBe('50 - 89 điểm');
    expect(centralScoreRange()).toBe('90 - 100 điểm');
  });

  it('đổi theo ngưỡng truyền vào', () => {
    const t = { five: 85, four: 65, three: 45 };
    expect(starRangeSubtitle(t)).toBe('3 sao: 45-64đ, 4 sao: 65-84đ, 5 sao: ≥85đ');
    expect(provinceScoreRange(t)).toBe('45 - 84 điểm');
  });

  it('nhãn Hội đồng đúng tại các mốc 50 / 70 / 90', () => {
    expect(councilStarVerdict(90)).toBe('ĐẠT NGƯỠNG 5 SAO QUỐC GIA');
    expect(councilStarVerdict(89.9)).toBe('ĐẠT CHUẨN 4 SAO OCOP');
    expect(councilStarVerdict(70)).toBe('ĐẠT CHUẨN 4 SAO OCOP');
    expect(councilStarVerdict(50)).toBe('ĐẠT CHUẨN 3 SAO OCOP');
    expect(councilStarVerdict(49.9)).toBe('CHƯA ĐỦ ĐIỂM XẾP HẠNG');
  });
});

describe('FE-06: cây tham chiếu khớp thang 40 / 25 / 35 của QĐ 148', () => {
  it('bộ QĐ 148 chuẩn có tổng 100 (phiếu chấm Hội đồng dùng số này)', () => {
    const all = OCOP_QD148_CRITERIA_DATA.flatMap((g) => g.indicators);
    expect(sum(all.map((i) => i.maxScore))).toBe(100);
  });

  const standardGroupMax = OCOP_QD148_CRITERIA_DATA.map((g) => g.maxScore);

  Object.entries(CRITERIA_TREES_BY_CATEGORY).forEach(([category, groups]) => {
    it(`${category}: trần điểm từng nhóm khớp bộ chuẩn và nhãn "Tối đa" đúng`, () => {
      const groupSums = groups.map((g) =>
        sum(g.criteria.flatMap((c) => c.indicators.map((i) => i.max_score)))
      );
      expect(groupSums).toEqual(standardGroupMax);
      expect(sum(groupSums)).toBe(100);

      groups.forEach((g, gi) => {
        g.criteria.forEach((c) => {
          expect(c.max_score).toBe(sum(c.indicators.map((i) => i.max_score)));
        });
        const label = g.name.match(/Tối đa (\d+(?:\.\d+)?) điểm/);
        if (label) expect(Number(label[1])).toBe(groupSums[gi]);
      });
    });
  });
});
