import { describe, expect, it } from 'vitest';
import { buildImportView } from '@/features/ocop/utils/criteriaImportView';
import type { ImportedVersion } from '@/features/ocop/api/criteriaApi';

const indicator = (id: string, code: string, max: number, mandatory = false) => ({
  id,
  code,
  name: `Chỉ tiêu ${code}`,
  max_score: max,
  mandatory,
});

const version = (scores: number[], warnings: ImportedVersion['source_reference'] = null): ImportedVersion => ({
  id: 'v1',
  version_code: 'IMP-1',
  name: 'Bản nhập thử',
  status: 'DRAFT',
  source_reference: warnings,
  groups: scores.map((score, i) => ({
    id: `g${i}`,
    code: String.fromCharCode(65 + i),
    name: `Nhóm ${i + 1}`,
    criteria: [{ id: `c${i}`, code: `TC-${i}`, name: 'Tiêu chí', indicators: [indicator(`i${i}`, `TC-${i}.1`, score)] }],
  })),
});

describe('FE-04: dữ liệu màn hình đối chiếu Split-View', () => {
  it('bốn nhóm tổng 100 thì phát hành được', () => {
    const view = buildImportView(version([25, 25, 25, 25]));
    expect(view.groupCount).toBe(4);
    expect(view.indicatorCount).toBe(4);
    expect(view.total).toBe(100);
    expect(view.publishable).toBe(true);
  });

  it('tổng khác 100 thì chưa phát hành được', () => {
    expect(buildImportView(version([40, 25, 15])).publishable).toBe(false);
    expect(buildImportView(version([45, 20, 36])).publishable).toBe(false);
  });

  it('bộ 45 / 20 / 35 tính đúng tổng 100', () => {
    const view = buildImportView(version([45, 20, 35]));
    expect(view.total).toBe(100);
    expect(view.publishable).toBe(true);
  });

  it('gom dòng và mã có cảnh báo để tô nổi hai bên', () => {
    const view = buildImportView(
      version([100], {
        import: {
          warnings: [
            { row: 3, code: 'TC-0.1', level: 'WARNING', message: 'Điểm lệch' },
            { row: null, code: null, level: 'WARNING', message: 'Tổng khác 100' },
            { row: 5, code: null, level: 'WARNING', message: 'Dòng lạ' },
          ],
        },
      })
    );
    expect(view.warnings).toHaveLength(3);
    expect([...view.warnedRows].sort()).toEqual([3, 5]);
    expect([...view.warnedCodes]).toEqual(['TC-0.1']);
  });

  it('không có dữ liệu thì trả về giá trị rỗng, không báo lỗi', () => {
    const view = buildImportView(null);
    expect(view.groupCount).toBe(0);
    expect(view.total).toBe(0);
    expect(view.publishable).toBe(false);
    expect(view.warnings).toEqual([]);
  });
});
