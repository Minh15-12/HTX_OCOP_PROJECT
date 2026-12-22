import { totalScoreOf, type ImportedVersion, type ImportWarning } from '../api/criteriaApi';

/** Dữ liệu đã tính sẵn cho màn hình đối chiếu Split-View. */
export interface ImportViewModel {
  warnings: ImportWarning[];
  /** Số thứ tự dòng trong bảng gốc có cảnh báo (để tô nổi cột bên trái). */
  warnedRows: Set<number>;
  /** Mã nhóm / tiêu chí / chỉ tiêu có cảnh báo (để tô nổi cột bên phải). */
  warnedCodes: Set<string>;
  total: number;
  groupCount: number;
  indicatorCount: number;
  /** Tổng điểm đúng 100 thì mới phát hành được. */
  publishable: boolean;
}

export function buildImportView(version: ImportedVersion | null | undefined): ImportViewModel {
  const warnings = version?.source_reference?.import?.warnings ?? [];
  const groups = version?.groups ?? [];
  const total = totalScoreOf(groups);
  const indicatorCount = groups
    .flatMap((g) => g.criteria ?? [])
    .reduce((sum, c) => sum + (c.indicators?.length ?? 0), 0);

  return {
    warnings,
    warnedRows: new Set(warnings.map((w) => w.row).filter((r): r is number => typeof r === 'number')),
    warnedCodes: new Set(warnings.map((w) => w.code).filter((c): c is string => !!c)),
    total,
    groupCount: groups.length,
    indicatorCount,
    publishable: Math.round(total * 100) === 10000,
  };
}
