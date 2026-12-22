import { DEFAULT_STAR_RULES, type StarThresholds } from './ocopScoring';

/**
 * Nhãn hiển thị ngưỡng sao, sinh ra từ DEFAULT_STAR_RULES (ocopScoring.ts)
 * để không phải viết lại các số 50 / 70 / 90 ở giao diện.
 * Điểm tối đa toàn hồ sơ theo thang 100.
 */
export const OCOP_TOTAL_SCALE = 100;

/** Điểm nguyên liền trước ngưỡng, ví dụ ngưỡng 70 -> 69. */
const justBelow = (n: number): number => n - 1;

/** "3 sao: 50-69đ, 4 sao: 70-89đ, 5 sao: ≥90đ" */
export function starRangeSubtitle(t: StarThresholds = DEFAULT_STAR_RULES.thresholds): string {
  return `3 sao: ${t.three}-${justBelow(t.four)}đ, 4 sao: ${t.four}-${justBelow(t.five)}đ, 5 sao: ≥${t.five}đ`;
}

/** "50 - 89 điểm": khoảng điểm của cấp Tỉnh (3-4 sao). */
export function provinceScoreRange(t: StarThresholds = DEFAULT_STAR_RULES.thresholds): string {
  return `${t.three} - ${justBelow(t.five)} điểm`;
}

/** "90 - 100 điểm": khoảng điểm của cấp Trung ương (5 sao). */
export function centralScoreRange(t: StarThresholds = DEFAULT_STAR_RULES.thresholds): string {
  return `${t.five} - ${OCOP_TOTAL_SCALE} điểm`;
}

/** Nhãn kết quả trên phiếu chấm điểm của Hội đồng, theo tổng điểm. */
export function councilStarVerdict(
  totalScore: number,
  t: StarThresholds = DEFAULT_STAR_RULES.thresholds
): string {
  if (totalScore >= t.five) return 'ĐẠT NGƯỠNG 5 SAO QUỐC GIA';
  if (totalScore >= t.four) return 'ĐẠT CHUẨN 4 SAO OCOP';
  if (totalScore >= t.three) return 'ĐẠT CHUẨN 3 SAO OCOP';
  return 'CHƯA ĐỦ ĐIỂM XẾP HẠNG';
}
