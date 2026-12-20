import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Sparkles,
  Settings2,
  FileWarning,
  Eye,
  BookOpenCheck,
} from 'lucide-react';
import {
  DynamicChecklistSlot,
  EvidenceRecord,
  EvidenceVaultSummaryData,
  UploadPrefillContext,
} from './evidenceTypes';

interface EvidenceChecklistMatrixTabProps {
  summary: EvidenceVaultSummaryData | null;
  allEvidences: EvidenceRecord[];
  dossiers: Array<{ id: string; application_number?: string; dossier_code?: string; product_name?: string; status?: string }>;
  selectedCriteriaVersionId: string;
  onChangeCriteriaVersion: (versionId: string) => void;
  matrixApplicationId: string;
  onChangeMatrixApplication: (appId: string) => void;
  canUpload: boolean;
  canManageSchema: boolean;
  onOpenUploadWithPrefill: (prefill: UploadPrefillContext) => void;
  onSelectEvidenceById: (evidenceId: string) => void;
  onOpenSchemaConfig: () => void;
}

const SLOT_STATUS_STYLE: Record<
  DynamicChecklistSlot['status'],
  { label: string; badgeClass: string; borderClass: string }
> = {
  SATISFIED: {
    label: 'Đủ & Đã duyệt',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    borderClass: 'border-emerald-200 bg-white',
  },
  PENDING_REVIEW: {
    label: 'Đã có — Chờ duyệt',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    borderClass: 'border-sky-200 bg-white',
  },
  EXPIRING_SOON: {
    label: 'Sắp hết hạn (≤30 ngày)',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    borderClass: 'border-amber-200 bg-amber-50/20',
  },
  EXPIRED: {
    label: 'Đã hết hiệu lực',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    borderClass: 'border-rose-200 bg-rose-50/30',
  },
  REJECTED: {
    label: 'Bị từ chối',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    borderClass: 'border-rose-200 bg-rose-50/30',
  },
  MISSING: {
    label: 'Thiếu minh chứng',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    borderClass: 'border-dashed border-rose-300 bg-rose-50/15',
  },
  OPTIONAL_EMPTY: {
    label: 'Không bắt buộc',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    borderClass: 'border-slate-200 bg-slate-50/40',
  },
};

export const EvidenceChecklistMatrixTab: React.FC<EvidenceChecklistMatrixTabProps> = ({
  summary,
  dossiers,
  selectedCriteriaVersionId,
  onChangeCriteriaVersion,
  matrixApplicationId,
  onChangeMatrixApplication,
  canUpload,
  canManageSchema,
  onOpenUploadWithPrefill,
  onSelectEvidenceById,
  onOpenSchemaConfig,
}) => {
  const slots = summary?.checklist_matrix ?? [];
  const versions = summary?.available_criteria_versions ?? [];
  const activeVersion = summary?.criteria_version;

  return (
    <div className="p-5 space-y-5">
      {/* Decree / Criteria Version & Dossier Context Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <BookOpenCheck className="w-4 h-4 text-emerald-600" />
            <span>
              Ma trận Đối chiếu Đầu mục Minh chứng Động ({slots.length} đầu mục)
            </span>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            Cấu trúc đầu mục được nạp động từ phiên bản Nghị định / Bộ tiêu chí trong CSDL. Khi có Quyết định mới thay đổi số lượng hoặc yêu cầu minh chứng, chỉ cần cập nhật cấu trúc phiên bản mà không ảnh hưởng hồ sơ cũ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Chọn phiên bản Nghị định / Bộ tiêu chí"
            value={selectedCriteriaVersionId || activeVersion?.id || ''}
            onChange={(e) => onChangeCriteriaVersion(e.target.value)}
            className="h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.version_code} — {v.name} ({v.checklist_count} mục)
              </option>
            ))}
          </select>

          <select
            aria-label="Chọn phạm vi đối chiếu hồ sơ"
            value={matrixApplicationId}
            onChange={(e) => onChangeMatrixApplication(e.target.value)}
            className="h-9 px-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
          >
            <option value="">Toàn bộ Kho HTX (Kho chung + Tất cả Hồ sơ)</option>
            {dossiers.map((d: any) => (
              <option key={d.id} value={d.id}>
                Hồ sơ: {d.application_number || d.dossier_code || d.id.slice(0, 8)}
                {d.product_name ? ` — ${d.product_name}` : ''}
              </option>
            ))}
          </select>

          {canManageSchema && activeVersion && (
            <button
              type="button"
              onClick={onOpenSchemaConfig}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
            >
              <Settings2 className="w-3.5 h-3.5 text-emerald-400" />
              Cấu hình theo Nghị định
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Checklist Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {slots.map((slot) => {
          const style = SLOT_STATUS_STYLE[slot.status] || SLOT_STATUS_STYLE.MISSING;
          return (
            <div
              key={slot.code}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${style.borderClass}`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-slate-900 text-white font-mono text-xs font-black flex items-center justify-center shrink-0">
                      {String(slot.stt).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-slate-500">
                          {slot.code}
                        </span>
                        {slot.mandatory_level === 'REQUIRED' ? (
                          <span className="px-1.5 py-0.25 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9.5px] font-extrabold">
                            BẮT BUỘC
                          </span>
                        ) : slot.mandatory_level === 'CONDITIONAL' ? (
                          <span className="px-1.5 py-0.25 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9.5px] font-bold">
                            THEO HẠNG SAO
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.25 rounded bg-slate-100 text-slate-600 text-[9.5px] font-bold">
                            TÙY CHỌN
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900 mt-0.5 break-words">
                        {slot.label}
                      </h4>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${style.badgeClass}`}
                  >
                    {style.label}
                  </span>
                </div>

                {/* Legal basis & authority */}
                <div className="text-[11px] text-slate-600 space-y-0.5 pl-9">
                  {slot.legal_basis && (
                    <div className="break-words">
                      <span className="font-semibold text-slate-500">Căn cứ:</span> {slot.legal_basis}
                    </div>
                  )}
                  {slot.issuing_authority && (
                    <div className="break-words">
                      <span className="font-semibold text-slate-500">Cơ quan cấp:</span>{' '}
                      {slot.issuing_authority}
                    </div>
                  )}
                  {slot.max_validity_months && (
                    <div className="text-amber-800 font-semibold">
                      Chu kỳ hiệu lực chuẩn: tối đa {slot.max_validity_months} tháng
                    </div>
                  )}
                </div>

                {/* Regulatory Drift Warnings */}
                {slot.drift_warnings.length > 0 && (
                  <div className="ml-9 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <FileWarning className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      Cảnh báo thay đổi văn bản pháp quy:
                    </div>
                    {slot.drift_warnings.map((w, idx) => (
                      <div key={idx} className="break-words">
                        • <strong>{w.title}</strong>: {w.message}
                      </div>
                    ))}
                  </div>
                )}

                {/* Matched Evidences List */}
                {slot.matched_evidences.length > 0 && (
                  <div className="ml-9 space-y-1.5 pt-1">
                    {slot.matched_evidences.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSelectEvidenceById(ev.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 flex items-center justify-between gap-2 text-xs transition cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {ev.status === 'VERIFIED' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : ev.expiry_status === 'EXPIRED' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          )}
                          <span className="font-semibold text-slate-800 break-words">
                            {ev.title}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 shrink-0">
                          <Eye className="w-3 h-3" /> Xem
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Row */}
              {canUpload && (
                <div className="pl-9 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenUploadWithPrefill({
                        title: slot.label,
                        evidenceType: slot.recommended_evidence_type || 'LEGAL_DOCUMENT',
                        semanticTag: slot.required_semantic_tags?.[0] || slot.code,
                        legalReference: slot.legal_basis || '',
                        extraFieldsSchema: slot.extra_fields_schema || [],
                        initialTab: 'UPLOAD',
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {slot.matched_count > 0 ? 'Bổ sung thêm tệp' : 'Tải lên cho mục này'}
                  </button>

                  {slot.auto_extract_source && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUploadWithPrefill({
                          title: slot.label,
                          evidenceType: slot.recommended_evidence_type || 'LEGAL_DOCUMENT',
                          semanticTag: slot.required_semantic_tags?.[0] || slot.code,
                          legalReference: slot.legal_basis || '',
                          initialTab: 'AUTO_EXTRACT',
                          autoExtractSource: slot.auto_extract_source,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-bold cursor-pointer transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Trích xuất tự động từ HTX
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
