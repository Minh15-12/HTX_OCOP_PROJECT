import React from 'react';
import { CheckCircle2, Circle, AlertCircle } from 'lucide-react';

export interface ChecklistStepItem {
  id: string;
  label: string;
  description?: string;
  completed: boolean;
  warning?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

interface BusinessCompletionChecklistProps {
  title: string;
  subtitle?: string;
  steps: ChecklistStepItem[];
  className?: string;
}

export const BusinessCompletionChecklist: React.FC<BusinessCompletionChecklistProps> = ({
  title,
  subtitle,
  steps,
  className = '',
}) => {
  const completedCount = steps.filter((s) => s.completed).length;
  const totalCount = steps.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const isAllDone = totalCount > 0 && completedCount === totalCount;

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">{title}</h4>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
            isAllDone
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-900'
          }`}
        >
          {completedCount}/{totalCount} bước ({percent}%)
        </span>
      </div>

      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${isAllDone ? 'bg-emerald-600' : 'bg-amber-500'}`}
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
              step.completed
                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                : step.warning
                ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {step.completed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : step.warning ? (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="font-bold leading-snug">{step.label}</p>
                {step.description && (
                  <p className="text-[10.5px] opacity-80 mt-0.5 leading-snug">{step.description}</p>
                )}
              </div>
            </div>
            {!step.completed && step.actionLabel && step.onAction && (
              <button
                type="button"
                onClick={step.onAction}
                className="shrink-0 px-2 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[10.5px] font-bold text-slate-800 cursor-pointer"
              >
                {step.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
