import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileCheck2, MinusCircle, Save } from 'lucide-react';

export interface ChecklistItem {
  code: string;
  label: string;
  group: 'A' | 'B';
  status: 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE';
  linked_evidence_id?: string | null;
  updated_at?: string | null;
}

interface DossierChecklistTabProps {
  items: ChecklistItem[];
  targetStar: number;
  isLocked: boolean;
  onSaveChecklist: (
    updates: Record<string, { status: 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE'; linked_evidence_id?: string | null }>
  ) => Promise<void>;
}

export const DossierChecklistTab: React.FC<DossierChecklistTabProps> = ({
  items,
  targetStar,
  isLocked,
  onSaveChecklist,
}) => {
  const [draftStatuses, setDraftStatuses] = useState<Record<string, 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE'>>(() => {
    const map: Record<string, 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE'> = {};
    items.forEach((it) => {
      map[it.code] = it.status;
    });
    return map;
  });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const map: Record<string, 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE'> = {};
    items.forEach((it) => {
      map[it.code] = it.status;
    });
    setDraftStatuses(map);
  }, [items]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const payload: Record<string, { status: 'PENDING' | 'COMPLETED' | 'NOT_APPLICABLE' }> = {};
      Object.entries(draftStatuses).forEach(([code, status]) => {
        payload[code] = { status };
      });
      await onSaveChecklist(payload);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-emerald-600" />
            Danh mục {items.length} thành phần hồ sơ (Biểu 02 &amp; Biểu 03 UBND Xã)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Nhóm A: Bắt buộc pháp lý (Hard-Block khi nộp) • Nhóm B: Phụ thuộc hạng sao ({targetStar}★)
          </p>
        </div>
        {!isLocked && (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Đang lưu...' : 'Lưu tiến độ Checklist'}</span>
          </button>
        )}
      </div>

      <div className="divide-y divide-slate-100">
        {items.map((item, idx) => {
          const current = draftStatuses[item.code] || item.status;
          const canMarkNA = item.group === 'B' && targetStar <= 3;

          return (
            <div key={item.code} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-400 w-5 shrink-0">{idx + 1}.</span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-800 break-words">{item.label}</span>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        item.group === 'A' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.group === 'A' ? 'Nhóm A (Bắt buộc)' : 'Nhóm B (Điều kiện)'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setDraftStatuses((prev) => ({ ...prev, [item.code]: 'PENDING' }))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    current === 'PENDING'
                      ? 'bg-slate-800 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Clock className="w-3 h-3" /> Chưa xong
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setDraftStatuses((prev) => ({ ...prev, [item.code]: 'COMPLETED' }))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    current === 'COMPLETED'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" /> Đã đủ
                </button>
                {canMarkNA && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => setDraftStatuses((prev) => ({ ...prev, [item.code]: 'NOT_APPLICABLE' }))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                      current === 'NOT_APPLICABLE'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-amber-50'
                    }`}
                  >
                    <MinusCircle className="w-3 h-3" /> N/A (3★)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
