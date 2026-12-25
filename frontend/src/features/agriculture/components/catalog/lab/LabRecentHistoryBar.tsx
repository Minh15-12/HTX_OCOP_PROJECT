import React from 'react';
import { History, RotateCcw, Trash2, CheckCircle2, AlertTriangle, Ban } from 'lucide-react';
import type { LabHistoryEntry } from './labHistoryStorage';

interface LabRecentHistoryBarProps {
  entries: LabHistoryEntry[];
  onRestore: (entry: LabHistoryEntry) => void;
  onClear: () => void;
}

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return `${hh}:${mm} (${dd}/${mo})`;
  } catch {
    return '';
  }
}

export const LabRecentHistoryBar: React.FC<LabRecentHistoryBarProps> = ({
  entries,
  onRestore,
  onClear,
}) => {
  if (entries.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs print:hidden">
      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-black text-[11.5px] text-slate-800">
          <History className="w-3.5 h-3.5 text-emerald-700" />
          <span>Lịch sử Thí nghiệm gần đây ({entries.length}/10)</span>
          <span className="font-normal text-[10.5px] text-slate-500">
            • Lưu tạm trên trình duyệt, không ghi sổ Nhật ký VietGAP
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          <span>Xóa lịch sử</span>
        </button>
      </div>

      <div className="p-2.5 flex gap-2 overflow-x-auto custom-form-scrollbar">
        {entries.map((entry) => {
          const isSafe = entry.overallSeverity === 'SAFE';
          const isCaution = entry.overallSeverity === 'CAUTION';
          const isProhibited = entry.overallSeverity === 'PROHIBITED';
          const Icon = isSafe ? CheckCircle2 : isProhibited ? Ban : AlertTriangle;

          const badgeClass = isSafe
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : isCaution
            ? 'bg-amber-50 text-amber-900 border-amber-200'
            : 'bg-rose-50 text-rose-900 border-rose-200';

          const label = isSafe
            ? 'An toàn'
            : isCaution
            ? 'Thận trọng'
            : isProhibited
            ? 'Thuốc cấm'
            : 'Tương kỵ đỏ';

          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => onRestore(entry)}
              className="min-w-[235px] max-w-[270px] shrink-0 text-left p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-emerald-400 transition space-y-1.5 cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-black ${badgeClass}`}>
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">{formatShortTime(entry.testedAt)}</span>
              </div>
              <div className="font-bold text-[11px] text-slate-900 leading-snug break-words whitespace-normal">
                {entry.rows.map((r) => r.material_name || r.active_ingredient).join(' + ')}
              </div>
              <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
                <span className="font-mono">
                  {entry.tankCapacityLiters}L×{entry.tankCount} • PHI {entry.maxPhiDays}d
                </span>
                <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 group-hover:underline">
                  <RotateCcw className="w-2.5 h-2.5" /> Nạp lại
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
