import React, { useState, useMemo } from 'react';
import { Code, Copy, Check, FileDiff } from 'lucide-react';
import { AuditLogItem } from '@/services/auditApi';
import { formatDiffValue, getFieldLabel } from '../../../utils/auditDictionaries';

interface AuditLogTabDiffProps {
  log: AuditLogItem;
}

export const AuditLogTabDiff: React.FC<AuditLogTabDiffProps> = ({ log }) => {
  const [copiedBefore, setCopiedBefore] = useState(false);
  const [copiedAfter, setCopiedAfter] = useState(false);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  const before = log.beforePayload && typeof log.beforePayload === 'object' ? log.beforePayload : null;
  const after = log.afterPayload && typeof log.afterPayload === 'object' ? log.afterPayload : null;

  const hasBefore = Boolean(before && Object.keys(before).length > 0);
  const hasAfter = Boolean(after && Object.keys(after).length > 0);

  const diffRows = useMemo(() => {
    const keys = Array.from(
      new Set([...(hasBefore ? Object.keys(before) : []), ...(hasAfter ? Object.keys(after) : [])])
    );

    return keys.map((key) => {
      const valBefore = hasBefore ? before[key] : undefined;
      const valAfter = hasAfter ? after[key] : undefined;
      const isAdded = valBefore === undefined && valAfter !== undefined;
      const isRemoved = valBefore !== undefined && valAfter === undefined;
      const isModified =
        !isAdded && !isRemoved && JSON.stringify(valBefore) !== JSON.stringify(valAfter);

      return {
        key,
        label: getFieldLabel(key),
        valBefore,
        valAfter,
        isAdded,
        isRemoved,
        isModified,
        isChanged: isAdded || isRemoved || isModified,
      };
    });
  }, [before, after, hasBefore, hasAfter]);

  const changedCount = diffRows.filter((r) => r.isChanged).length;
  const visibleRows = onlyChanged ? diffRows.filter((r) => r.isChanged) : diffRows;

  const handleCopy = (data: any, isBefore: boolean) => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    if (isBefore) {
      setCopiedBefore(true);
      setTimeout(() => setCopiedBefore(false), 2000);
    } else {
      setCopiedAfter(true);
      setTimeout(() => setCopiedAfter(false), 2000);
    }
  };

  return (
    <div className="space-y-4">
      {/* Context bar + toggles */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileDiff className="w-4 h-4 text-emerald-600" />
            <span className="font-extrabold text-slate-800">
              Đối chiếu biến động dữ liệu (Before / After)
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            {changedCount} thay đổi / {diffRows.length} trường
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyChanged}
              onChange={(e) => setOnlyChanged(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Chỉ hiện các trường có thay đổi ({changedCount})
          </label>
          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
          >
            <Code className="w-3.5 h-3.5 text-slate-500" />
            {showRawJson ? 'Ẩn JSON gốc' : 'Xem JSON gốc'}
          </button>
        </div>
      </div>

      {/* Visual Field Diff Table */}
      {visibleRows.length > 0 ? (
        <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                <th className="py-2.5 px-3 w-1/3">Trường dữ liệu</th>
                <th className="py-2.5 px-3 w-1/3 text-rose-800">Trước thay đổi</th>
                <th className="py-2.5 px-3 w-1/3 text-emerald-800">Sau thay đổi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[11.5px]">
              {visibleRows.map((row) => (
                <tr
                  key={row.key}
                  className={
                    row.isModified
                      ? 'bg-amber-50/50'
                      : row.isAdded
                        ? 'bg-emerald-50/35'
                        : row.isRemoved
                          ? 'bg-rose-50/35'
                          : 'hover:bg-slate-50'
                  }
                >
                  <td className="py-2.5 px-3 align-top">
                    <div className="font-bold text-slate-800 break-words flex items-center gap-1.5 flex-wrap">
                      <span>{row.label}</span>
                      {row.isAdded && (
                        <span className="px-1.5 py-0.25 rounded text-[9.5px] font-extrabold bg-emerald-100 text-emerald-800">
                          MỚI
                        </span>
                      )}
                      {row.isModified && (
                        <span className="px-1.5 py-0.25 rounded text-[9.5px] font-extrabold bg-amber-100 text-amber-900">
                          SỬA
                        </span>
                      )}
                      {row.isRemoved && (
                        <span className="px-1.5 py-0.25 rounded text-[9.5px] font-extrabold bg-rose-100 text-rose-800">
                          XÓA
                        </span>
                      )}
                    </div>
                    {row.label !== row.key && (
                      <div className="font-mono text-[10px] text-slate-400 break-all">
                        {row.key}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 align-top break-words font-mono text-[11px] text-slate-600">
                    {row.valBefore !== undefined ? (
                      <span className={row.isChanged ? 'text-rose-700 line-through' : ''}>
                        {formatDiffValue(row.key, row.valBefore)}
                      </span>
                    ) : (
                      <span className="text-slate-300 italic font-sans">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 align-top break-words font-mono text-[11px] text-slate-900">
                    {row.valAfter !== undefined ? (
                      <span className={row.isChanged ? 'text-emerald-800 font-bold' : ''}>
                        {formatDiffValue(row.key, row.valAfter)}
                      </span>
                    ) : (
                      <span className="text-rose-500 italic font-sans">Đã gỡ bỏ</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-slate-500 text-xs">
          {diffRows.length === 0
            ? 'Sự kiện này không đính kèm payload thay đổi trước/sau (chỉ lưu vết thao tác).'
            : 'Không có trường nào thay đổi giá trị trong bản ghi này.'}
        </div>
      )}

      {/* Collapsible Raw JSON Payloads */}
      {showRawJson && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="border border-slate-200 rounded-2xl bg-slate-900 text-slate-100 p-3.5 space-y-2 overflow-hidden">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <Code className="w-3.5 h-3.5 text-rose-400" />
                Before JSON (Đã lọc nhạy cảm)
              </span>
              {hasBefore && (
                <button
                  type="button"
                  onClick={() => handleCopy(before, true)}
                  className="text-[11px] text-slate-400 hover:text-white transition flex items-center gap-1 cursor-pointer"
                >
                  {copiedBefore ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedBefore ? 'Đã chép' : 'Chép'}
                </button>
              )}
            </div>
            <pre className="text-[11px] font-mono text-slate-300 max-h-56 overflow-y-auto whitespace-pre-wrap break-all">
              {hasBefore ? JSON.stringify(before, null, 2) : '// Không có dữ liệu trước thay đổi'}
            </pre>
          </div>

          <div className="border border-slate-200 rounded-2xl bg-slate-900 text-slate-100 p-3.5 space-y-2 overflow-hidden">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <Code className="w-3.5 h-3.5 text-emerald-400" />
                After JSON (Đã lọc nhạy cảm)
              </span>
              {hasAfter && (
                <button
                  type="button"
                  onClick={() => handleCopy(after, false)}
                  className="text-[11px] text-slate-400 hover:text-white transition flex items-center gap-1 cursor-pointer"
                >
                  {copiedAfter ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedAfter ? 'Đã chép' : 'Chép'}
                </button>
              )}
            </div>
            <pre className="text-[11px] font-mono text-emerald-300 max-h-56 overflow-y-auto whitespace-pre-wrap break-all">
              {hasAfter ? JSON.stringify(after, null, 2) : '// Không có dữ liệu sau thay đổi'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
