import React, { useState, useEffect } from 'react';
import { X, RefreshCw, AlertTriangle, FolderPlus, Link2, Save, Upload } from 'lucide-react';
import {
  DynamicIndicatorOption,
  EVIDENCE_TYPE_LABELS,
  EvidenceRecord,
} from './evidenceTypes';

/* 1. EDIT METADATA MODAL (PATCH /ocop/evidences/{id}) */
export const EditEvidenceMetadataModal: React.FC<{
  target: EvidenceRecord | null;
  allowedTypes: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    id: string;
    title: string;
    evidence_type: string;
    semantic_tag?: string | null;
    legal_reference?: string | null;
    valid_from?: string | null;
    valid_to?: string | null;
    metadata?: Record<string, string>;
  }) => Promise<void>;
}> = ({ target, allowedTypes, isSubmitting, onClose, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [evidenceType, setEvidenceType] = useState('LEGAL_DOCUMENT');
  const [semanticTag, setSemanticTag] = useState('');
  const [legalReference, setLegalReference] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [issuingAgency, setIssuingAgency] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setTitle(target.name || '');
    setEvidenceType(target.evidenceType || 'LEGAL_DOCUMENT');
    setSemanticTag(target.semanticTag || '');
    setLegalReference(target.legalReference || '');
    setValidFrom(target.validFrom || '');
    setValidTo(target.validTo || '');
    setDocumentNumber(String(target.metadata?.document_number || ''));
    setIssuingAgency(String(target.metadata?.issuing_agency || ''));
    setErr(null);
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!title.trim()) {
      setErr('Tên tài liệu minh chứng không được để trống.');
      return;
    }
    if (validFrom && validTo && validTo < validFrom) {
      setErr('Ngày hết hạn phải sau hoặc bằng ngày cấp.');
      return;
    }

    const mergedMeta: Record<string, string> = { ...(target.metadata || {}) };
    if (documentNumber.trim()) mergedMeta.document_number = documentNumber.trim();
    else delete mergedMeta.document_number;
    if (issuingAgency.trim()) mergedMeta.issuing_agency = issuingAgency.trim();
    else delete mergedMeta.issuing_agency;

    await onSubmit({
      id: target.id,
      title: title.trim(),
      evidence_type: evidenceType,
      semantic_tag: semanticTag.trim() || null,
      legal_reference: legalReference.trim() || null,
      valid_from: validFrom || null,
      valid_to: validTo || null,
      metadata: mergedMeta,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <h3 className="text-sm font-extrabold">Chỉnh sửa Thuộc tính & Chuẩn hóa Minh chứng</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 max-h-[72vh] overflow-y-auto">
          {err && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {err}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Tên tài liệu minh chứng *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Phân loại minh chứng</label>
              <select
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-slate-800"
              >
                {allowedTypes.map((t) => (
                  <option key={t} value={t}>
                    {EVIDENCE_TYPE_LABELS[t] || t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Tag ngữ nghĩa (Semantic Tag)
              </label>
              <input
                type="text"
                value={semanticTag}
                onChange={(e) => setSemanticTag(e.target.value)}
                placeholder="VD: VIETGAP_CERTIFICATE, LAB_TEST_RESULT"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Văn bản pháp lý căn cứ (Legal Reference)
            </label>
            <input
              type="text"
              value={legalReference}
              onChange={(e) => setLegalReference(e.target.value)}
              placeholder="VD: TT 71/2024/TT-BTC, NĐ 15/2018/NĐ-CP, QĐ 1489/QĐ-TTg"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày cấp / Hiệu lực từ</label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày hết hiệu lực</label>
              <input
                type="date"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Số hiệu văn bản / GCN</label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="VD: VG-LD-2026-019"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Cơ quan / Tổ chức cấp</label>
              <input
                type="text"
                value={issuingAgency}
                onChange={(e) => setIssuingAgency(e.target.value)}
                placeholder="VD: QUATEST 3, Vinacert..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {isSubmitting ? 'Đang lưu...' : 'Lưu cập nhật'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* 2. REPLACE VERSION / RENEWAL MODAL (POST /ocop/evidences/{id}/versions) */
export const ReplaceVersionModal: React.FC<{
  target: EvidenceRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    id: string;
    file: File;
    replacement_reason: string;
    valid_from?: string;
    valid_to?: string;
    legal_reference?: string;
  }) => Promise<void>;
}> = ({ target, isSubmitting, onClose, onSubmit }) => {
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [legalReference, setLegalReference] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setFile(null);
    setReason('');
    setValidFrom(target.validFrom || '');
    setValidTo('');
    setLegalReference(target.legalReference || '');
    setErr(null);
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!file) {
      setErr('Vui lòng chọn tệp phiên bản mới (PDF, JPG, PNG, DOCX).');
      return;
    }
    if (!reason.trim()) {
      setErr('Vui lòng nhập lý do thay thế hoặc gia hạn phiên bản.');
      return;
    }
    if (validFrom && validTo && validTo < validFrom) {
      setErr('Ngày hết hạn mới phải sau hoặc bằng ngày cấp.');
      return;
    }

    await onSubmit({
      id: target.id,
      file,
      replacement_reason: reason.trim(),
      valid_from: validFrom || undefined,
      valid_to: validTo || undefined,
      legal_reference: legalReference.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold">
              Tải lên Phiên bản mới v{(target.versionsCount || 1) + 1}.0 (Không xóa bản cũ)
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] text-slate-500">Tài liệu đang cập nhật:</div>
            <div className="font-bold text-slate-900 mt-0.5 break-words">{target.name}</div>
          </div>

          {err && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {err}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Chọn tệp phiên bản mới *</label>
            <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50 cursor-pointer transition">
              <Upload className="w-4 h-4 text-emerald-600" />
              <span className="font-semibold text-slate-700">
                {file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : 'Nhấn để chọn tệp PDF / JPG / PNG / DOCX'}
              </span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.docx"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Lý do thay thế / gia hạn *</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Gia hạn phiếu kiểm nghiệm ISO 17025 năm 2026 hoặc cập nhật theo TT 71/2024/TT-BTC"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày cấp mới (tùy chọn)</label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày hết hạn mới (tùy chọn)</label>
              <input
                type="date"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Cập nhật căn cứ pháp lý (tùy chọn)</label>
            <input
              type="text"
              value={legalReference}
              onChange={(e) => setLegalReference(e.target.value)}
              placeholder="VD: TT 71/2024/TT-BTC"
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? 'Đang tải phiên bản...' : 'Lưu phiên bản mới'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* 3. REJECT EVIDENCE REASON MODAL */
export const RejectEvidenceModal: React.FC<{
  target: EvidenceRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (evidence: EvidenceRecord, reason: string) => Promise<void>;
}> = ({ target, isSubmitting, onClose, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setReason('');
      setErr(null);
    }
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErr('Bắt buộc nhập lý do từ chối cụ thể để cán bộ khắc phục.');
      return;
    }
    await onConfirm(target, reason.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
      >
        <h3 className="text-sm font-black text-rose-900">Từ chối tài liệu minh chứng</h3>
        <p className="text-slate-600">
          Minh chứng: <strong className="text-slate-900">{target.name}</strong>
        </p>
        {err && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
            {err}
          </div>
        )}
        <div>
          <label className="block font-bold text-slate-700 mb-1">Lý do từ chối cụ thể *</label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="VD: Ảnh chụp mờ không rõ dấu đỏ, phiếu kiểm nghiệm đã quá 12 tháng, thiếu chữ ký đại diện HTX..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-800"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? 'Đang xử lý...' : 'Xác nhận từ chối'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* 4. ATTACH SHARED VAULT EVIDENCE TO DOSSIER MODAL */
export const AttachVaultToDossierModal: React.FC<{
  target: EvidenceRecord | null;
  dossiers: Array<{ id: string; application_number?: string; dossier_code?: string; product_name?: string; status?: string }>;
  indicators: DynamicIndicatorOption[];
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (payload: { evidenceId: string; applicationId: string; indicatorId?: string }) => Promise<void>;
}> = ({ target, dossiers, indicators, isSubmitting, onClose, onConfirm }) => {
  const editableDossiers = dossiers.filter(
    (d) => !d.status || ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION', 'RETURNED'].includes(d.status)
  );
  const [applicationId, setApplicationId] = useState('');
  const [indicatorId, setIndicatorId] = useState('');

  useEffect(() => {
    if (target) {
      setApplicationId(editableDossiers[0]?.id || '');
      setIndicatorId('');
    }
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicationId) return;
    await onConfirm({
      evidenceId: target.id,
      applicationId,
      indicatorId: indicatorId || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <FolderPlus className="w-5 h-5 text-indigo-600" />
          <h3 className="text-sm font-black text-slate-900">Đính kèm từ Kho Dùng chung vào Hồ sơ OCOP</h3>
        </div>
        <p className="text-slate-600">
          Tài liệu nguồn: <strong className="text-slate-900">{target.name}</strong>
        </p>

        {editableDossiers.length === 0 ? (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
            Hiện không có Hồ sơ OCOP nào ở trạng thái Nháp / Tự đánh giá / Cần bổ sung để đính kèm.
          </div>
        ) : (
          <>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chọn Hồ sơ OCOP đích *</label>
              <select
                value={applicationId}
                onChange={(e) => setApplicationId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-slate-800"
              >
                {editableDossiers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.application_number || d.dossier_code || d.id.slice(0, 8)}
                    {d.product_name ? ` — ${d.product_name}` : ''} ({d.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Chỉ tiêu liên kết (để trống để tự động ánh xạ theo Semantic Tag)
              </label>
              <select
                value={indicatorId}
                onChange={(e) => setIndicatorId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">✨ Tự động ánh xạ theo tag #{target.semanticTag || 'mặc định'}</option>
                {indicators.map((ind) => (
                  <option key={ind.id || ind.code} value={ind.code}>
                    {ind.code} — {ind.name || ind.criterion_name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting || editableDossiers.length === 0 || !applicationId}
            className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? 'Đang đính kèm...' : 'Xác nhận đính kèm'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* 5. DYNAMIC LINK INDICATOR MODAL */
export const LinkIndicatorModal: React.FC<{
  target: EvidenceRecord | null;
  indicators: DynamicIndicatorOption[];
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (evidenceId: string, indicatorCode: string) => Promise<void>;
}> = ({ target, indicators, isSubmitting, onClose, onConfirm }) => {
  const [selectedCode, setSelectedCode] = useState('');

  useEffect(() => {
    if (target) {
      setSelectedCode(indicators[0]?.code || '');
    }
  }, [target, indicators]);

  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs text-xs">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-emerald-600" />
          <h3 className="text-sm font-black text-slate-900">Liên kết Minh chứng với Chỉ tiêu OCOP</h3>
        </div>
        <p className="text-slate-600">
          Minh chứng: <strong className="text-slate-900">{target.name}</strong>
        </p>
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Chọn chỉ tiêu từ phiên bản Bộ tiêu chí hiện hành *
          </label>
          <select
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-bold text-slate-800"
          >
            {indicators.map((ind) => (
              <option key={ind.id || ind.code} value={ind.code}>
                {ind.code} — {ind.name || ind.criterion_name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting || !selectedCode}
            onClick={() => onConfirm(target.id, selectedCode)}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? 'Đang liên kết...' : 'Xác nhận liên kết'}
          </button>
        </div>
      </div>
    </div>
  );
};
