/**
 * Màu hiển thị cho các nhóm tiêu chí theo thứ tự (không phụ thuộc mã nhóm GA/GB/GC).
 * Bộ tiêu chí có thể có số nhóm bất kỳ nên màu được xoay vòng.
 * Mọi class Tailwind phải viết đầy đủ ở đây để không bị loại khi build.
 */
export interface GroupTheme {
  /** Thẻ tóm tắt điểm nhóm */
  card: string;
  title: string;
  value: string;
  track: string;
  bar: string;
  /** Hộp nhỏ ở thanh tiến độ */
  summaryBox: string;
  summaryValue: string;
  /** Nút lọc nhóm */
  filterActive: string;
  filterIdle: string;
}

export const GROUP_THEMES: GroupTheme[] = [
  {
    card: 'bg-emerald-50/70 border-emerald-200',
    title: 'text-emerald-950',
    value: 'text-emerald-800',
    track: 'bg-emerald-200/60',
    bar: 'bg-emerald-700',
    summaryBox: 'bg-emerald-50/60 border-emerald-100',
    summaryValue: 'text-emerald-900',
    filterActive: 'bg-emerald-700 text-white shadow-xs',
    filterIdle: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  },
  {
    card: 'bg-blue-50/70 border-blue-200',
    title: 'text-blue-950',
    value: 'text-blue-800',
    track: 'bg-blue-200/60',
    bar: 'bg-blue-700',
    summaryBox: 'bg-blue-50/60 border-blue-100',
    summaryValue: 'text-blue-900',
    filterActive: 'bg-blue-700 text-white shadow-xs',
    filterIdle: 'bg-blue-50 text-blue-800 hover:bg-blue-100',
  },
  {
    card: 'bg-purple-50/70 border-purple-200',
    title: 'text-purple-950',
    value: 'text-purple-800',
    track: 'bg-purple-200/60',
    bar: 'bg-purple-700',
    summaryBox: 'bg-purple-50/60 border-purple-100',
    summaryValue: 'text-purple-900',
    filterActive: 'bg-purple-700 text-white shadow-xs',
    filterIdle: 'bg-purple-50 text-purple-800 hover:bg-purple-100',
  },
  {
    card: 'bg-amber-50/70 border-amber-200',
    title: 'text-amber-950',
    value: 'text-amber-800',
    track: 'bg-amber-200/60',
    bar: 'bg-amber-600',
    summaryBox: 'bg-amber-50/60 border-amber-100',
    summaryValue: 'text-amber-900',
    filterActive: 'bg-amber-600 text-white shadow-xs',
    filterIdle: 'bg-amber-50 text-amber-800 hover:bg-amber-100',
  },
  {
    card: 'bg-rose-50/70 border-rose-200',
    title: 'text-rose-950',
    value: 'text-rose-800',
    track: 'bg-rose-200/60',
    bar: 'bg-rose-600',
    summaryBox: 'bg-rose-50/60 border-rose-100',
    summaryValue: 'text-rose-900',
    filterActive: 'bg-rose-600 text-white shadow-xs',
    filterIdle: 'bg-rose-50 text-rose-800 hover:bg-rose-100',
  },
  {
    card: 'bg-cyan-50/70 border-cyan-200',
    title: 'text-cyan-950',
    value: 'text-cyan-800',
    track: 'bg-cyan-200/60',
    bar: 'bg-cyan-700',
    summaryBox: 'bg-cyan-50/60 border-cyan-100',
    summaryValue: 'text-cyan-900',
    filterActive: 'bg-cyan-700 text-white shadow-xs',
    filterIdle: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100',
  },
];

export function getGroupTheme(index: number): GroupTheme {
  const n = GROUP_THEMES.length;
  return GROUP_THEMES[((index % n) + n) % n];
}

/** Tên đầy đủ của nhóm, tránh lặp "Phần A: Phần A: ..." khi tên API đã gồm sẵn mã phần. */
export function formatGroupTitle(group: { name: string; fullName: string }): string {
  const name = (group.name || '').trim();
  const fullName = (group.fullName || '').trim();
  if (!fullName || fullName === name) return name;
  if (!name || fullName.startsWith(name)) return fullName;
  return `${name}: ${fullName}`;
}

/** Hiển thị điểm bỏ ".0" thừa: 40 -> "40", 23.5 -> "23.5" */
export function formatPoints(value: number): string {
  return String(Number(value.toFixed(1)));
}
