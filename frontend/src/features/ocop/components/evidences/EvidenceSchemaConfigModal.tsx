import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Save, Settings2 } from 'lucide-react';
import { DynamicChecklistSlot } from './evidenceTypes';

interface EvidenceSchemaConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  criteriaVersion: { id: string; version_code: string; name: string } | null;
  initialItems: DynamicChecklistSlot[];
  isSaving: boolean;
  onSave: (versionId: string, items: Partial<DynamicChecklistSlot>[]) => Promise<void>;
}

interface EditableItem {
  code: string;
  stt: number;
  label: string;
  group: string;
  mandatory_level: 'REQUIRED' | 'CONDITIONAL' | 'OPTIONAL';
  legal_basis: string;
  issuing_authority: string;
  max_validity_months: string;
  recommended_evidence_type: string;
  required_semantic_tags_text: string;
  auto_extract_source: string;
}

export const EvidenceSchemaConfigModal: React.FC<EvidenceSchemaConfigModalProps> = ({
  isOpen,
  onClose,
  criteriaVersion,
  initialItems,
  isSaving,
  onSave,
}) => {
  const [rows, setRows] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setRows(
      initialItems.map((it, idx) => ({
        code: it.code,
        stt: it.stt || idx + 1,
        label: it.label,
        group: it.group || 'LEGAL',
        mandatory_level: it.mandatory_level || 'REQUIRED',
        legal_basis: it.legal_basis || '',
        issuing_authority: it.issuing_authority || '',
        max_validity_months: it.max_validity_months ? String(it.max_validity_months) : '',
        recommended_evidence_type: it.recommended_evidence_type || 'LEGAL_DOCUMENT',
        required_semantic_tags_text: (it.required_semantic_tags || []).join(', '),
        auto_extract_source: it.auto_extract_source || '',
      }))
    );
  }, [isOpen, initialItems]);

  if (!isOpen || !criteriaVersion) return null;

  const updateRow = (idx: number, field: keyof EditableItem, value: any) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleAddRow = () => {
    const nextStt = rows.length + 1;
    setRows((prev) => [
      ...prev,
      {
        code: `MC_${String(nextStt).padStart(2, '0')}_NEW_ITEM`,
        stt: nextStt,
        label: '',
        group: 'LEGAL',
        mandatory_level: 'REQUIRED',
        legal_basis: '',
        issuing_authority: '',
        max_validity_months: '',
        recommended_evidence_type: 'LEGAL_DOCUMENT',
        required_semantic_tags_text: '',
        auto_extract_source: '',
      },
    ]);
  };

  const handleRemoveRow = (idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx).map((r, i) => ({ ...r, stt: i + 1 })));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = rows
      .filter((r) => r.code.trim() && r.label.trim())
      .map((r, idx) => ({
        code: r.code.trim().toUpperCase(),
        stt: idx + 1,
        label: r.label.trim(),
        group: r.group,
        mandatory_level: r.mandatory_level,
        legal_basis: r.legal_basis.trim(),
        issuing_authority: r.issuing_authority.trim(),
        max_validity_months: r.max_validity_months ? Number(r.max_validity_months) : null,
        recommended_evidence_type: r.recommended_evidence_type,
        required_semantic_tags: r.required_semantic_tags_text
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        auto_extract_source: r.auto_extract_source || null,
      }));

    if (payload.length === 0) return;
    await onSave(criteriaVersion.id, payload);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Settings2 className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-extrabold">
                Cấu hình Động Danh mục Minh chứng theo Nghị định ({criteriaVersion.version_code})
              </h3>
              <p className="text-[11px] text-slate-300">
                Thêm/sửa/bớt đầu mục, thời hạn hiệu lực và Semantic Tags khi Nghị định hoặc Thông tư thay đổi — không cần sửa mã nguồn.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start"
            >
              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Mã đầu mục *</label>
                <input
                  type="text"
                  value={row.code}
                  onChange={(e) => updateRow(idx, 'code', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-[11px]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Tên đầu mục chuẩn *</label>
                <input
                  type="text"
                  value={row.label}
                  onChange={(e) => updateRow(idx, 'label', e.target.value)}
                  placeholder="VD: Chứng nhận Tín chỉ Carbon / ESG"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-semibold"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Mức độ</label>
                <select
                  value={row.mandatory_level}
                  onChange={(e) => updateRow(idx, 'mandatory_level', e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-semibold"
                >
                  <option value="REQUIRED">Bắt buộc</option>
                  <option value="CONDITIONAL">Theo hạng sao</option>
                  <option value="OPTIONAL">Tùy chọn</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Hạn tối đa (tháng)</label>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={row.max_validity_months}
                  onChange={(e) => updateRow(idx, 'max_validity_months', e.target.value)}
                  placeholder="Không giới hạn"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div className="md:col-span-2 flex justify-end pt-4">
                <button
                  type="button"
                  onClick={() => handleRemoveRow(idx)}
                  disabled={rows.length <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Gỡ
                </button>
              </div>

              <div className="md:col-span-6">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Văn bản pháp lý căn cứ</label>
                <input
                  type="text"
                  value={row.legal_basis}
                  onChange={(e) => updateRow(idx, 'legal_basis', e.target.value)}
                  placeholder="VD: QĐ 1489/QĐ-TTg, TT 71/2024/TT-BTC..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                  Semantic Tags nhận diện (cách nhau bằng dấu phẩy)
                </label>
                <input
                  type="text"
                  value={row.required_semantic_tags_text}
                  onChange={(e) => updateRow(idx, 'required_semantic_tags_text', e.target.value)}
                  placeholder="VD: LAB_TEST_RESULT, CARBON_ESG_CERT"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono text-[11px]"
                />
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddRow}
            className="w-full py-2.5 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-800 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm đầu mục minh chứng mới (Khi Nghị định bổ sung)
          </button>
        </div>

        <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Tổng cộng: <strong className="text-slate-900">{rows.length}</strong> đầu mục quy chuẩn
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Đang lưu cấu trúc...' : 'Lưu cấu trúc Nghị định'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
