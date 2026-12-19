import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Lock, Plus, ShieldAlert } from 'lucide-react';
import type { TankMixRule } from '@/types/agriculture';
import {
  COMPATIBILITY_TAG_OPTIONS,
  FORMULATION_OPTIONS,
} from '../../constants/agrochemicalTaxonomy';

interface TankMixMatrixGridProps {
  rules: TankMixRule[];
  canManageRules: boolean;
  onQuickCreatePair: (
    matchType: 'TAG_PAIR' | 'FORMULATION_PAIR',
    leftKey: string,
    rightKey: string
  ) => void;
}

type MatrixAxisMode = 'TAG' | 'FORMULATION';

export const TankMixMatrixGrid: React.FC<TankMixMatrixGridProps> = ({
  rules,
  canManageRules,
  onQuickCreatePair,
}) => {
  const [axisMode, setAxisMode] = useState<MatrixAxisMode>('TAG');
  const [selectedPair, setSelectedPair] = useState<{ left: string; right: string } | null>(null);

  const tagLabelMap = useMemo(
    () => new Map(COMPATIBILITY_TAG_OPTIONS.map((t) => [t.code.toUpperCase(), t.label])),
    []
  );
  const formLabelMap = useMemo(
    () => new Map(FORMULATION_OPTIONS.map((f) => [f.code.toUpperCase(), f.label])),
    []
  );

  const activeRules = useMemo(() => rules.filter((r) => r.is_active), [rules]);

  const { keys, pairLookup } = useMemo(() => {
    const keySet = new Set<string>();
    const map = new Map<string, TankMixRule[]>();

    const relevant = activeRules.filter((r) =>
      axisMode === 'TAG'
        ? r.match_type === 'TAG_PAIR' || r.match_type === 'TEMPORAL_WINDOW'
        : r.match_type === 'FORMULATION_PAIR'
    );

    for (const r of relevant) {
      const l = (r.left_key || '').toUpperCase();
      const ri = (r.right_key || '').toUpperCase();
      if (!l || !ri) continue;
      keySet.add(l);
      keySet.add(ri);

      const pairA = `${l}__${ri}`;
      const pairB = `${ri}__${l}`;
      map.set(pairA, [...(map.get(pairA) || []), r]);
      if (pairA !== pairB) {
        map.set(pairB, [...(map.get(pairB) || []), r]);
      }
    }

    return {
      keys: Array.from(keySet).sort(),
      pairLookup: map,
    };
  }, [activeRules, axisMode]);

  const getLabel = (code: string) => {
    if (axisMode === 'TAG') {
      return tagLabelMap.get(code) || code;
    }
    return formLabelMap.get(code) || code;
  };

  const selectedRules = useMemo(() => {
    if (!selectedPair) return [];
    return pairLookup.get(`${selectedPair.left}__${selectedPair.right}`) || [];
  }, [selectedPair, pairLookup]);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 print:hidden">
        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setAxisMode('TAG');
              setSelectedPair(null);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              axisMode === 'TAG' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Ma trận Nhóm Đặc Tính &amp; Cách ly Thời gian
          </button>
          <button
            type="button"
            onClick={() => {
              setAxisMode('FORMULATION');
              setSelectedPair(null);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              axisMode === 'FORMULATION' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Ma trận Dạng Thuốc (EC / WP / SC…)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-rose-800">
            <span className="w-3 h-3 rounded bg-rose-500 inline-block" /> Xung đột nghiêm trọng
          </span>
          <span className="inline-flex items-center gap-1 text-amber-800">
            <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> Thận trọng / Jar-Test
          </span>
          <span className="inline-flex items-center gap-1 text-indigo-800">
            <Clock className="w-3 h-3" /> Cách ly theo ngày
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-700">
            <CheckCircle2 className="w-3 h-3" /> Chưa ghi nhận xung đột
          </span>
        </div>
      </div>

      {keys.length === 0 ? (
        <div className="p-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-2xl">
          Chưa có quy tắc đang bật nào thuộc nhóm {axisMode === 'TAG' ? 'Thẻ đặc tính / Thời gian' : 'Dạng thuốc'} để dựng lưới ma trận.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
          <table className="w-full border-collapse text-[11px]">
            <thead className="bg-slate-100 [display:table-header-group]">
              <tr>
                <th className="p-2.5 border border-slate-200 text-left font-black text-slate-800 min-w-[160px] sticky left-0 bg-slate-100 z-10">
                  {axisMode === 'TAG' ? 'Nhóm đặc tính ↔ Nhóm' : 'Dạng thuốc ↔ Dạng'}
                </th>
                {keys.map((colKey) => (
                  <th
                    key={colKey}
                    className="p-2 border border-slate-200 text-center font-black text-slate-800 min-w-[105px] whitespace-normal break-words"
                  >
                    <div className="font-mono text-[10px] text-emerald-800">{colKey}</div>
                    <div className="text-[10px] font-semibold text-slate-600">{getLabel(colKey)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((rowKey) => (
                <tr key={rowKey} className="print:break-inside-avoid">
                  <th className="p-2.5 border border-slate-200 text-left bg-slate-50 sticky left-0 z-10 whitespace-normal break-words">
                    <div className="font-mono text-[10.5px] font-black text-slate-900">{rowKey}</div>
                    <div className="text-[10px] font-semibold text-slate-500">{getLabel(rowKey)}</div>
                  </th>
                  {keys.map((colKey) => {
                    if (rowKey === colKey) {
                      return (
                        <td
                          key={colKey}
                          className="p-2 border border-slate-200 bg-slate-100/70 text-center text-slate-400 font-bold"
                        >
                          —
                        </td>
                      );
                    }

                    const matched = pairLookup.get(`${rowKey}__${colKey}`) || [];
                    const hasCritical = matched.some((r) => r.severity === 'CRITICAL_CONFLICT');
                    const hasCaution = !hasCritical && matched.some((r) => r.severity === 'CAUTION');
                    const temporalRule = matched.find((r) => r.match_type === 'TEMPORAL_WINDOW' && r.window_days);
                    const isSelected =
                      selectedPair &&
                      ((selectedPair.left === rowKey && selectedPair.right === colKey) ||
                        (selectedPair.left === colKey && selectedPair.right === rowKey));

                    return (
                      <td
                        key={colKey}
                        onClick={() => setSelectedPair({ left: rowKey, right: colKey })}
                        className={`p-1.5 border border-slate-200 text-center cursor-pointer transition ${
                          isSelected ? 'ring-2 ring-inset ring-slate-900' : ''
                        } ${
                          hasCritical
                            ? 'bg-rose-100 hover:bg-rose-200 text-rose-900'
                            : hasCaution
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                            : 'bg-white hover:bg-emerald-50/70 text-emerald-700'
                        }`}
                      >
                        {hasCritical ? (
                          <div className="inline-flex flex-col items-center gap-0.5 font-black">
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-700" />
                            <span>{temporalRule ? `≥${temporalRule.window_days}d` : 'CẤM PHA'}</span>
                          </div>
                        ) : hasCaution ? (
                          <div className="inline-flex flex-col items-center gap-0.5 font-black">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                            <span>{temporalRule ? `≥${temporalRule.window_days}d` : 'THẬN TRỌNG'}</span>
                          </div>
                        ) : (
                          <span className="text-emerald-500 font-bold">●</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bảng xem chi tiết ô Ma trận vừa bấm */}
      {selectedPair && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-300 space-y-2.5 print:break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-slate-900">
              Chi tiết cặp đối chiếu:{' '}
              <span className="font-mono text-emerald-800">{selectedPair.left}</span> ↔{' '}
              <span className="font-mono text-emerald-800">{selectedPair.right}</span>
            </div>
            {selectedRules.length === 0 && canManageRules && (
              <button
                type="button"
                onClick={() =>
                  onQuickCreatePair(
                    axisMode === 'TAG' ? 'TAG_PAIR' : 'FORMULATION_PAIR',
                    selectedPair.left,
                    selectedPair.right
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer print:hidden"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm quy tắc HTX cho cặp này</span>
              </button>
            )}
          </div>

          {selectedRules.length === 0 ? (
            <p className="text-emerald-800 font-semibold">
              Hiện chưa có quy tắc xung đột nào được kích hoạt giữa <strong>{getLabel(selectedPair.left)}</strong> và{' '}
              <strong>{getLabel(selectedPair.right)}</strong>. Vẫn khuyến cáo thực hiện Jar-Test nhỏ trước khi pha thực tế.
            </p>
          ) : (
            <div className="space-y-2">
              {selectedRules.map((rule) => (
                <div
                  key={rule.id}
                  className={`p-3 rounded-xl border space-y-1 ${
                    rule.severity === 'CRITICAL_CONFLICT'
                      ? 'bg-rose-50 border-rose-300'
                      : 'bg-amber-50 border-amber-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="font-mono px-2 py-0.5 rounded bg-white border border-slate-200">
                      {rule.rule_code}
                    </span>
                    <span>{rule.severity}</span>
                    {rule.window_days ? (
                      <span className="text-indigo-800">• Cách ly ≥ {rule.window_days} ngày</span>
                    ) : null}
                    {rule.is_system_locked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-white text-[10px]">
                        <Lock className="w-2.5 h-2.5" /> Khóa chuẩn Hệ thống
                      </span>
                    )}
                  </div>
                  <p className="text-slate-800 break-words whitespace-normal">{rule.reason}</p>
                  {rule.recommendation && (
                    <p className="text-emerald-900 font-semibold break-words whitespace-normal">
                      Khuyến nghị: {rule.recommendation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
