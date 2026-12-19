import React, { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Upload,
  Eye,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  Download,
  Plus,
  Trash2,
  Table2,
} from 'lucide-react';
import {
  createCatalogVersion,
  importPreviewCatalogVersion,
  publishCatalogVersion,
  type ImportPreviewResult,
} from '@/services/agrochemicalApi';
import { exportToExcel } from '@/utils/exportUtils';
import { useToast } from '@/components/ui/ToastNotification';
import {
  parseIngredientInput,
  parseXlsxBufferToRows,
  SAMPLE_JSON_SNIPPET,
  TEMPLATE_EXCEL_ROWS,
  type IngredientImportRow,
} from './catalogImportParsers';

interface CatalogVersionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const createBlankManualRow = (): IngredientImportRow => ({
  canonical_name: '',
  regulatory_status: 'ALLOWED',
  category: 'CHEMICAL',
  formulation: 'SC',
  default_phi_days: 7,
  safety_notes: '',
});

export const CatalogVersionImportModal: React.FC<CatalogVersionImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [versionCode, setVersionCode] = useState('');
  const [name, setName] = useState('');
  const [legalDocNo, setLegalDocNo] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<'DRAFT' | 'SCHEDULED'>('DRAFT');
  const [inheritCurrent, setInheritCurrent] = useState(true);
  const [confirmZeroBanned, setConfirmZeroBanned] = useState(false);

  const [inputMode, setInputMode] = useState<'MANUAL' | 'FILE'>('MANUAL');
  const [manualRows, setManualRows] = useState<IngredientImportRow[]>([createBlankManualRow()]);
  const [rawInput, setRawInput] = useState('');

  const [previewResult, setPreviewResult] = useState<ImportPreviewResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const collectIngredientsPayload = (): IngredientImportRow[] => {
    if (inputMode === 'MANUAL') {
      return manualRows
        .filter((r) => r.canonical_name.trim() !== '')
        .map((r) => ({
          ...r,
          canonical_name: r.canonical_name.trim(),
          default_phi_days: r.regulatory_status === 'BANNED' ? 999 : Number(r.default_phi_days ?? 0),
        }));
    }
    return rawInput.trim() ? parseIngredientInput(rawInput) : [];
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isXlsx = file.name.toLowerCase().endsWith('.xlsx');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (isXlsx && reader.result instanceof ArrayBuffer) {
          const parsedRows = parseXlsxBufferToRows(reader.result);
          if (parsedRows.length === 0) {
            setParseError('File Excel không có dòng hoạt chất hợp lệ (cột đầu phải là canonical_name).');
            return;
          }
          setRawInput(JSON.stringify(parsedRows, null, 2));
          showToast(`Đã đọc ${parsedRows.length} hoạt chất từ file Excel ${file.name}!`, 'success');
        } else {
          setRawInput(String(reader.result || ''));
        }
        setPreviewResult(null);
        setParseError(null);
      } catch (err: any) {
        setParseError(err?.message || 'Không thể đọc tệp Excel/JSON/CSV đã tải lên.');
      }
    };
    if (isXlsx) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
  };

  const handleDownloadExcelTemplate = () => {
    exportToExcel(TEMPLATE_EXCEL_ROWS, 'Mau_Import_Thong_Tu_BVTV', 'DanhMucBVTV');
    showToast('Đã tải file mẫu Excel (.xlsx) chuẩn nhập Thông tư BVTV!', 'success');
  };

  const handleDownloadCsvTemplate = () => {
    const header = 'canonical_name,regulatory_status,category,resistance_group,formulation,default_phi_days';
    const csv = `${header}\nChlorpyrifos-ethyl,BANNED,CHEMICAL,IRAC 1B,EC,999\nAzoxystrobin,ALLOWED,CHEMICAL,FRAC 11,SC,7`;
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mau_Import_Thong_Tu_BVTV.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải file mẫu CSV chuẩn nhập Thông tư BVTV!', 'success');
  };

  const handleRunPreview = async () => {
    setParseError(null);
    try {
      const ingredients = collectIngredientsPayload();
      if (ingredients.length === 0) {
        setParseError('Vui lòng nhập hoặc tải lên ít nhất 1 hoạt chất để chạy phân tích tác động (Diff Preview).');
        return;
      }
      setIsPreviewing(true);
      const result = await importPreviewCatalogVersion({ ingredients });
      setPreviewResult(result);
    } catch (err: any) {
      setParseError(err?.message || 'Định dạng dữ liệu không hợp lệ hoặc lỗi đối soát.');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleCreateVersion = async (publishImmediately: boolean) => {
    setParseError(null);
    if (!versionCode.trim() || !name.trim() || !effectiveFrom) {
      setParseError('Vui lòng điền đủ Mã phiên bản, Tên phiên bản và Ngày bắt đầu hiệu lực.');
      return;
    }
    try {
      const ingredients = collectIngredientsPayload();
      const bannedCount = ingredients.filter((i) => i.regulatory_status === 'BANNED').length;
      if (!inheritCurrent && bannedCount === 0 && !confirmZeroBanned) {
        setParseError(
          'Bạn đã tắt kế thừa phiên bản hiện hành và danh sách mới có 0 hoạt chất CẤM. Vui lòng bật lại kế thừa hoặc tick xác nhận an toàn bên dưới.'
        );
        return;
      }

      setIsSaving(true);
      const created = await createCatalogVersion({
        version_code: versionCode.trim().toUpperCase(),
        name: name.trim(),
        legal_document_no: legalDocNo.trim() || undefined,
        source_url: sourceUrl.trim() || undefined,
        effective_from: effectiveFrom,
        status,
        schedule_auto_publish: status === 'SCHEDULED',
        inherit_current: inheritCurrent,
        confirm_zero_banned: confirmZeroBanned,
        ingredients: ingredients.length > 0 ? ingredients : undefined,
      });

      if (publishImmediately && created?.id) {
        await publishCatalogVersion(created.id);
        showToast(`Đã tạo & ban hành phiên bản danh mục ${created.version_code}!`, 'success');
      } else if (status === 'SCHEDULED') {
        showToast(`Đã tạo & hẹn lịch tự kích hoạt phiên bản ${created.version_code} vào ngày ${effectiveFrom}!`, 'success');
      } else {
        showToast(`Đã lưu bản nháp phiên bản ${created.version_code}!`, 'success');
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setParseError(err?.message || 'Không thể lưu phiên bản danh mục thuốc BVTV.');
    } finally {
      setIsSaving(false);
    }
  };

  const previewBaseCode = previewResult?.base_version?.version_code || previewResult?.current_version_code || 'hiện hành';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm text-xs">
      <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-slate-900">
              Tạo / Cập Nhật Phiên Bản Thông Tư Danh Mục Thuốc BVTV Mới
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Hỗ trợ nhập từng dòng trực quan hoặc import Excel/CSV/JSON, chạy Diff Preview &amp; kiểm tra vật tư kho bị ảnh hưởng trước khi ban hành.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {/* Bước 1: Thông tin pháp lý */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mã phiên bản (*)</label>
              <input
                type="text"
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value.toUpperCase())}
                placeholder="VD: TT99-2027-BNNMT"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Số văn bản pháp lý</label>
              <input
                type="text"
                value={legalDocNo}
                onChange={(e) => setLegalDocNo(e.target.value)}
                placeholder="VD: Thông tư 99/2027/TT-BNNMT"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Tên gọi phiên bản (*)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Danh mục thuốc BVTV được phép và cấm sử dụng đợt 1/2027"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày bắt đầu hiệu lực (*)</label>
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Trạng thái khởi tạo</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'SCHEDULED')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold bg-white"
              >
                <option value="DRAFT">Bản nháp (DRAFT — tiếp tục biên tập)</option>
                <option value="SCHEDULED">Hẹn lịch hiệu lực (SCHEDULED — tự kích hoạt 00:01)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Đường dẫn công báo / nguồn chính thức</label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://vbpl.vn/..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={inheritCurrent}
                onChange={(e) => {
                  setInheritCurrent(e.target.checked);
                  if (e.target.checked) setConfirmZeroBanned(false);
                }}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-500"
              />
              <span className="font-semibold text-emerald-950">
                Kế thừa toàn bộ danh mục hoạt chất (gồm các hoạt chất CẤM) từ phiên bản đang lưu hành trước khi áp dụng danh sách thay đổi (Khuyến nghị)
              </span>
            </label>

            {!inheritCurrent && (
              <label className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 cursor-pointer text-rose-900">
                <input
                  type="checkbox"
                  checked={confirmZeroBanned}
                  onChange={(e) => setConfirmZeroBanned(e.target.checked)}
                  className="mt-0.5 rounded border-rose-400 text-rose-700"
                />
                <span className="font-semibold">
                  Xác nhận tạo danh mục độc lập (không kế thừa bản cũ). Nếu không nạp đủ danh mục cấm mới, hệ thống có thể thiếu hoạt chất cấm hiện hành.
                </span>
              </label>
            )}
          </div>

          {/* Bước 2: Chuyển đổi giữa Nhập dòng trực quan vs Import tệp */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('MANUAL');
                    setPreviewResult(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    inputMode === 'MANUAL' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Nhập trực quan từng dòng</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('FILE');
                    setPreviewResult(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    inputMode === 'FILE' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Import Excel / CSV / JSON</span>
                </button>
              </div>

              {inputMode === 'FILE' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadExcelTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Mẫu .xlsx</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Mẫu .csv</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawInput(SAMPLE_JSON_SNIPPET);
                      setPreviewResult(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Nạp JSON mẫu
                  </button>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Tải .xlsx / .csv / .json</span>
                    <input type="file" accept=".xlsx,.json,.csv,.txt" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              )}
            </div>

            {inputMode === 'MANUAL' ? (
              <div className="space-y-2">
                {manualRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                  >
                    <div className="sm:col-span-4">
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Hoạt chất #{idx + 1}</label>
                      <input
                        type="text"
                        value={row.canonical_name}
                        onChange={(e) => {
                          setManualRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, canonical_name: e.target.value } : r))
                          );
                          setPreviewResult(null);
                        }}
                        placeholder="VD: Mancozeb, Flonicamid..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Pháp quy</label>
                      <select
                        value={row.regulatory_status}
                        onChange={(e) => {
                          setManualRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, regulatory_status: e.target.value as any } : r))
                          );
                          setPreviewResult(null);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold"
                      >
                        <option value="ALLOWED">ALLOWED</option>
                        <option value="RESTRICTED">RESTRICTED</option>
                        <option value="BANNED">BANNED</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Nhóm</label>
                      <select
                        value={row.category || 'CHEMICAL'}
                        onChange={(e) =>
                          setManualRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, category: e.target.value as any } : r))
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-semibold"
                      >
                        <option value="CHEMICAL">CHEMICAL</option>
                        <option value="BIO">BIO</option>
                        <option value="MINERAL">MINERAL</option>
                        <option value="FERTILIZER">FERTILIZER</option>
                        <option value="ADJUVANT">ADJUVANT</option>
                      </select>
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">PHI</label>
                      <input
                        type="number"
                        min={0}
                        max={999}
                        disabled={row.regulatory_status === 'BANNED'}
                        value={row.regulatory_status === 'BANNED' ? 999 : row.default_phi_days ?? 0}
                        onChange={(e) =>
                          setManualRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, default_phi_days: Number(e.target.value) || 0 } : r))
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono font-bold disabled:bg-slate-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-0.5">Ghi chú</label>
                      <input
                        type="text"
                        value={row.safety_notes || ''}
                        onChange={(e) =>
                          setManualRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, safety_notes: e.target.value } : r))
                          )
                        }
                        placeholder="Ghi chú..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      {manualRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setManualRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Xóa dòng"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setManualRows((prev) => [...prev, createBlankManualRow()])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm dòng hoạt chất thay đổi</span>
                </button>
              </div>
            ) : (
              <textarea
                rows={6}
                value={rawInput}
                onChange={(e) => {
                  setRawInput(e.target.value);
                  setPreviewResult(null);
                }}
                placeholder="canonical_name,regulatory_status,category,resistance_group,formulation,default_phi_days&#10;Emamectin benzoate,ALLOWED,CHEMICAL,IRAC 6,EC,7"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px]"
              />
            )}
          </div>

          {parseError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="break-words whitespace-normal">{parseError}</span>
            </div>
          )}

          {previewResult && (
            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-300 space-y-2.5">
              <h4 className="font-black text-amber-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Kết quả Diff Preview (So với bản {previewBaseCode})</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-white border border-slate-200">
                  <span className="block text-[10.5px] text-slate-500">Hoạt chất mới</span>
                  <strong className="text-sm font-black text-emerald-700">+{previewResult.new_additions_count ?? 0}</strong>
                </div>
                <div className="p-2 rounded-xl bg-white border border-slate-200">
                  <span className="block text-[10.5px] text-slate-500">Cập nhật thông số</span>
                  <strong className="text-sm font-black text-blue-700">{previewResult.updated_count ?? 0}</strong>
                </div>
                <div className="p-2 rounded-xl bg-white border border-rose-200">
                  <span className="block text-[10.5px] text-rose-700">Mới đưa vào BANNED</span>
                  <strong className="text-sm font-black text-rose-700">
                    {previewResult.newly_banned_from_allowed_count ?? 0}
                  </strong>
                </div>
                <div className="p-2 rounded-xl bg-white border border-amber-300">
                  <span className="block text-[10.5px] text-amber-800">Vật tư kho bị ảnh hưởng</span>
                  <strong className="text-sm font-black text-amber-900">{previewResult.affected_materials_count ?? 0}</strong>
                </div>
              </div>
              {previewResult.affected_materials && previewResult.affected_materials.length > 0 && (
                <div className="p-2.5 rounded-xl bg-white border border-amber-200 space-y-1">
                  <span className="font-bold text-rose-800 block">
                    Vật tư trong kho sẽ bị đình chỉ xuất kho (REGULATORY_RESTRICTED) nếu ban hành:
                  </span>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                    {previewResult.affected_materials.map((m) => (
                      <li key={m.id}>
                        <code>{m.sku}</code> — {m.name}
                        {m.matched_banned_ingredient ? ` (chứa ${m.matched_banned_ingredient})` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isPreviewing}
            onClick={handleRunPreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold cursor-pointer disabled:opacity-50"
          >
            {isPreviewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            <span>Chạy Diff Preview trước khi lưu</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleCreateVersion(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Đang lưu...' : status === 'SCHEDULED' ? 'Lưu & Hẹn Lịch' : 'Lưu Bản Nháp'}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleCreateVersion(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Tạo &amp; Ban hành ngay</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
