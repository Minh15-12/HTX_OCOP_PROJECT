import React, { useState, useEffect } from 'react';
import { X, Upload, Sparkles, AlertTriangle } from 'lucide-react';
import { ALL_INDICATORS } from '../data/ocopQd148Data';
import { AutoExtractInternalEvidenceTab } from './AutoExtractInternalEvidenceTab';
import { EVIDENCE_TYPE_LABELS, UploadPrefillContext } from './evidences/evidenceTypes';

interface AddEvidenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    indicatorCode: string;
    title: string;
    evidenceType: any;
    file?: File;
    sourceType?: string;
    sourceRef?: string;
    productionUnitId?: string;
    cropSeasonId?: string;
    dateFrom?: string;
    dateTo?: string;
    targetApplicationId?: string | null;
    validFrom?: string;
    validTo?: string;
    semanticTag?: string;
    legalReference?: string;
    metadata?: Record<string, string>;
  }) => Promise<void> | void;
  isSubmitting?: boolean;
  enableTargetSelector?: boolean;
  dossiers?: Array<{ id: string; application_number?: string; dossier_code?: string; product_name?: string; status?: string }>;
  /** Danh sách chỉ tiêu động theo phiên bản tiêu chí của hồ sơ; fallback dữ liệu tĩnh khi không truyền. */
  indicatorOptions?: Array<{ code: string; name?: string; criterionName?: string }>;
  prefill?: UploadPrefillContext | null;
  allowedEvidenceTypes?: string[];
}

export const AddEvidenceModal: React.FC<AddEvidenceModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting = false,
  enableTargetSelector = false,
  dossiers = [],
  indicatorOptions,
  prefill = null,
  allowedEvidenceTypes,
}) => {
  const indicatorList =
    indicatorOptions && indicatorOptions.length > 0 ? indicatorOptions : ALL_INDICATORS;
  const typeOptions =
    allowedEvidenceTypes && allowedEvidenceTypes.length > 0
      ? allowedEvidenceTypes
      : ['CERTIFICATE', 'LAB_REPORT', 'PROCESS_PHOTO', 'LEGAL_DOCUMENT'];

  const [activeTab, setActiveTab] = useState<'UPLOAD' | 'AUTO_EXTRACT'>('UPLOAD');
  const [indicatorCode, setIndicatorCode] = useState(indicatorList[0]?.code || 'TC-A.1.1');
  const [title, setTitle] = useState('');
  const [evidenceType, setEvidenceType] = useState<string>('CERTIFICATE');
  const [targetApplicationId, setTargetApplicationId] = useState<string>('');
  const [validFrom, setValidFrom] = useState<string>('');
  const [validTo, setValidTo] = useState<string>('');
  const [semanticTag, setSemanticTag] = useState<string>('');
  const [legalReference, setLegalReference] = useState<string>('');
  const [extraMetadata, setExtraMetadata] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    setSelectedFile(null);
    setExtraMetadata({});
    if (prefill) {
      setActiveTab(prefill.initialTab || 'UPLOAD');
      setTitle(prefill.title || '');
      setEvidenceType(prefill.evidenceType || 'LEGAL_DOCUMENT');
      setSemanticTag(prefill.semanticTag || '');
      setLegalReference(prefill.legalReference || '');
    } else {
      setActiveTab('UPLOAD');
      setTitle('');
      setEvidenceType('CERTIFICATE');
      setSemanticTag('');
      setLegalReference('');
    }
  }, [isOpen, prefill]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (!title.trim()) {
      setValidationError('Vui lòng nhập tên tài liệu minh chứng.');
      return;
    }
    if (!selectedFile) {
      setValidationError('Vui lòng đính kèm tệp tài liệu minh chứng (PDF, JPG, PNG, DOCX).');
      return;
    }
    if (validFrom && validTo && validTo < validFrom) {
      setValidationError('Ngày hết hiệu lực phải sau hoặc bằng ngày cấp.');
      return;
    }
    const cleanMeta: Record<string, string> = {};
    Object.entries(extraMetadata).forEach(([k, v]) => {
      if (v.trim()) cleanMeta[k] = v.trim();
    });
    onSubmit({
      indicatorCode,
      title: title.trim(),
      evidenceType,
      file: selectedFile,
      sourceType: 'FILE_UPLOAD',
      targetApplicationId: enableTargetSelector ? (targetApplicationId || null) : undefined,
      validFrom: validFrom || undefined,
      validTo: validTo || undefined,
      semanticTag: semanticTag.trim() || undefined,
      legalReference: legalReference.trim() || undefined,
      metadata: Object.keys(cleanMeta).length > 0 ? cleanMeta : undefined,
    });
  };

  const handleAutoExtractSubmit = (data: {
    indicatorCode: string;
    title: string;
    sourceType: string;
    sourceRef: string;
    productionUnitId?: string;
    cropSeasonId?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => {
    onSubmit({
      ...data,
      evidenceType: 'LEGAL_DOCUMENT',
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setSelectedFile(f);
      if (!title) {
        setTitle(f.name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const f = e.dataTransfer.files[0];
      setSelectedFile(f);
      if (!title) {
        setTitle(f.name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <div>
            <h3 className="font-black text-slate-900 text-sm">Thêm minh chứng số hóa OCOP</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Đính kèm minh chứng cho bộ tiêu chí QĐ 148/QĐ-TTg
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-200 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('UPLOAD')}
            className={`flex items-center gap-1.5 py-2 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
              activeTab === 'UPLOAD'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Tải lên tệp thủ công</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('AUTO_EXTRACT')}
            className={`flex items-center gap-1.5 py-2 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
              activeTab === 'AUTO_EXTRACT'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>⚡ Trích xuất từ HTX (Auto Cross-Ref)</span>
          </button>
        </div>

        {/* TAB 1: MANUAL UPLOAD */}
        {activeTab === 'UPLOAD' && (
          <form noValidate onSubmit={handleManualSubmit} className="space-y-3.5 text-xs">
            {validationError && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Chỉ tiêu OCOP liên quan *</label>
                <select
                  value={indicatorList.some((i) => i.code === indicatorCode) ? indicatorCode : indicatorList[0]?.code || ''}
                  onChange={(e) => setIndicatorCode(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                >
                  {indicatorList.map((ind) => (
                    <option key={ind.code} value={ind.code}>
                      {ind.code} - {ind.name || ind.criterionName || ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Loại minh chứng *</label>
                <select
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                >
                  {typeOptions.map((t) => (
                    <option key={t} value={t}>
                      {EVIDENCE_TYPE_LABELS[t] || t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {enableTargetSelector && (
              <div>
                <label className="block text-slate-700 font-bold mb-1">Nơi lưu trữ minh chứng</label>
                <select
                  value={targetApplicationId}
                  onChange={(e) => setTargetApplicationId(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">Kho dùng chung HTX (Tài liệu chung, có thể tái sử dụng)</option>
                  {dossiers
                    .filter((d) => !d.status || ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'NEED_REVISION', 'RETURNED'].includes(d.status))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        Hồ sơ {d.application_number || d.dossier_code || d.id.slice(0, 8)} {d.product_name ? `— ${d.product_name}` : ''}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-bold mb-1">Tên tài liệu minh chứng *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Phiếu kiểm nghiệm ISO 17025 về an toàn thực phẩm..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Ngày cấp / Hiệu lực từ</label>
                <input
                  type="date"
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-bold mb-1">Ngày hết hạn (nếu có)</label>
                <input
                  type="date"
                  value={validTo}
                  onChange={(e) => setValidTo(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Tag ngữ nghĩa (Semantic Tag)
                </label>
                <input
                  type="text"
                  value={semanticTag}
                  onChange={(e) => setSemanticTag(e.target.value)}
                  placeholder="VD: VIETGAP_CERTIFICATE, LAB_TEST_RESULT"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-slate-800"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Văn bản pháp lý căn cứ
                </label>
                <input
                  type="text"
                  value={legalReference}
                  onChange={(e) => setLegalReference(e.target.value)}
                  placeholder="VD: QĐ 1489/QĐ-TTg, TT 71/2024/TT-BTC"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>
            </div>

            {prefill?.extraFieldsSchema && prefill.extraFieldsSchema.length > 0 && (
              <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                <div className="text-[11px] font-extrabold text-emerald-900">
                  Thuộc tính bổ sung theo quy chuẩn đầu mục:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {prefill.extraFieldsSchema.map((field) => (
                    <div key={field.key}>
                      <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                        {field.label} {field.required ? '*' : ''}
                      </label>
                      <input
                        type={field.type === 'number' ? 'number' : 'text'}
                        value={extraMetadata[field.key] || ''}
                        onChange={(e) =>
                          setExtraMetadata((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Tệp đính kèm (Bảo mật mã băm SHA-256) *
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.docx"
                onChange={handleFileChange}
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`p-5 border-2 border-dashed rounded-xl text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : selectedFile
                    ? 'border-emerald-500 bg-emerald-50/30'
                    : 'border-slate-300 hover:border-emerald-500 bg-slate-50'
                }`}
              >
                {selectedFile ? (
                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-emerald-200">
                    <div className="flex items-center gap-2.5 truncate">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs shrink-0">
                        {selectedFile.name.split('.').pop()?.toUpperCase()}
                      </div>
                      <div className="text-left truncate">
                        <p className="font-bold text-slate-800 text-xs truncate">{selectedFile.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {(selectedFile.size / 1024).toFixed(1)} KB &bull; Sẵn sàng tính băm SHA-256
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      Đổi file
                    </button>
                  </div>
                ) : (
                  <>
                    <Upload className="w-7 h-7 text-slate-400 mx-auto mb-1.5" />
                    <p className="font-bold text-slate-700 text-xs">Kéo thả file hoặc nhấp để chọn từ máy tính</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Hỗ trợ PDF, JPG, PNG, DOCX (Tối đa 50MB)</p>
                  </>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer active:scale-98 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isSubmitting ? 'Đang tải lên & mã hóa SHA-256...' : 'Lưu minh chứng'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: AUTO EXTRACT */}
        {activeTab === 'AUTO_EXTRACT' && (
          <AutoExtractInternalEvidenceTab
            onAttachEvidence={handleAutoExtractSubmit}
            onCancel={onClose}
            isSubmitting={isSubmitting}
            indicatorOptions={indicatorOptions}
          />
        )}
      </div>
    </div>
  );
};
