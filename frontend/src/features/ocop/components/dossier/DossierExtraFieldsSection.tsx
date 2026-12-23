import React, { useEffect, useState } from 'react';
import { FilePlus2, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiClient } from '@/services/apiClient';

export interface CustomFieldSchemaItem {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea';
  required?: boolean;
}

interface DossierExtraFieldsSectionProps {
  dossierId: string;
  schema?: CustomFieldSchemaItem[] | null;
  initialValues?: Record<string, string | number | boolean | null> | null;
  isReadOnly: boolean;
  onSaved?: () => void;
}

export const DossierExtraFieldsSection: React.FC<DossierExtraFieldsSectionProps> = ({
  dossierId,
  schema,
  initialValues,
  isReadOnly,
  onSaved,
}) => {
  const validFields = Array.isArray(schema)
    ? schema.filter((f) => f && typeof f.key === 'string' && f.key.trim() !== '')
    : [];

  const [values, setValues] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    const next: Record<string, string> = {};
    validFields.forEach((f) => {
      const raw = initialValues?.[f.key];
      next[f.key] = raw === null || raw === undefined ? '' : String(raw);
    });
    setValues(next);
  }, [dossierId, initialValues, validFields.length]);

  if (validFields.length === 0) return null;

  const handleSave = async () => {
    setFeedback(null);
    const missing = validFields.filter((f) => f.required && !String(values[f.key] ?? '').trim());
    if (missing.length > 0) {
      setFeedback({
        type: 'error',
        message: `Vui lòng điền đủ trường bắt buộc: ${missing.map((m) => m.label).join(', ')}`,
      });
      return;
    }

    const payload: Record<string, string | number | null> = {};
    validFields.forEach((f) => {
      const raw = String(values[f.key] ?? '').trim();
      if (raw === '') {
        payload[f.key] = null;
      } else if (f.type === 'number') {
        const num = Number(raw);
        payload[f.key] = Number.isFinite(num) ? num : raw;
      } else {
        payload[f.key] = raw;
      }
    });

    setIsSaving(true);
    try {
      await apiClient.patch(`/ocop/applications/${dossierId}`, { extra_fields: payload });
      setFeedback({ type: 'success', message: 'Đã lưu thông tin bổ sung theo bộ tiêu chí.' });
      onSaved?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || err?.response?.data?.message || 'Không thể lưu thông tin bổ sung.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-emerald-600" />
            Thông tin bổ sung theo bộ tiêu chí ({validFields.length} trường)
          </h3>
          <p className="text-[11.5px] text-slate-500 mt-0.5">
            Dữ liệu kê khai này sẽ tự động đổ vào biến <code className="font-mono text-emerald-700">extra.&lt;key&gt;</code> khi kết xuất biểu mẫu DOCX.
          </p>
        </div>
        {!isReadOnly && (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Đang lưu...' : 'Lưu thông tin bổ sung'}
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {validFields.map((field) => {
          const val = values[field.key] ?? '';
          return (
            <div key={field.key} className={field.type === 'textarea' ? 'md:col-span-2' : ''}>
              <label className="block font-bold text-slate-700 mb-1">
                {field.label}
                {field.required && <span className="text-rose-600 ml-0.5">*</span>}
                <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-400">
                  ({field.key})
                </span>
              </label>
              {field.type === 'textarea' ? (
                <textarea
                  rows={3}
                  disabled={isReadOnly}
                  value={val}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-70"
                />
              ) : (
                <input
                  type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                  disabled={isReadOnly}
                  value={val}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-70"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
