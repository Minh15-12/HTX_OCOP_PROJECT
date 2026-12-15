import React from 'react';
import type { ActivityType } from '@/types/agriculture';
import { FIELD_ENTRY_ACTIVITIES } from '../field/fieldActivityConfig';

interface QuickLogActivitySelectorProps {
  activityType: ActivityType;
  onSelectActivity: (type: ActivityType) => void;
}

export const QuickLogActivitySelector: React.FC<QuickLogActivitySelectorProps> = ({
  activityType,
  onSelectActivity,
}) => {
  return (
    <div>
      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
        1. Chọn công việc ngoài đồng (9 việc chuẩn) <span className="text-rose-500">*</span>
      </label>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {FIELD_ENTRY_ACTIVITIES.map((act) => {
          const isSelected = activityType === act.key;

          return (
            <button
              key={act.key}
              type="button"
              onClick={() => onSelectActivity(act.key)}
              className={`min-h-[56px] p-2.5 rounded-2xl border-2 text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                isSelected
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-sm ring-2 ring-emerald-500/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-200 hover:bg-slate-50'
              }`}
            >
              <span className="text-lg leading-none mt-0.5 shrink-0">{act.icon}</span>
              <span className="min-w-0">
                <span className="block text-xs font-extrabold leading-tight break-words">{act.label}</span>
                <span className="block text-[10px] text-slate-500 mt-0.5 leading-snug break-words">{act.shortHint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
