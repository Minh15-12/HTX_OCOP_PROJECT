import React from 'react';
import { scoreState } from '../../api/criteriaApi';

const TONES = {
  ok: { bar: 'bg-emerald-600', text: 'text-emerald-700' },
  under: { bar: 'bg-amber-500', text: 'text-amber-700' },
  over: { bar: 'bg-rose-600', text: 'text-rose-700' },
};

export const ScoreProgress: React.FC<{ total: number }> = ({ total }) => {
  const state = scoreState(total);
  const tone = TONES[state.tone];
  return (
    <div className="mb-4 space-y-1.5">
      <div className="flex justify-between text-xs font-bold">
        <span className="text-slate-700">Tổng điểm: {total.toFixed(1)} / 100.0đ</span>
        <span className={tone.text}>{state.message}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
        <div className={`h-full ${tone.bar}`} style={{ width: `${Math.min(total, 100)}%` }} />
      </div>
    </div>
  );
};
