import React, { useState } from 'react';
import { unzipSync, strFromU8 } from 'fflate';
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
} from 'lucide-react';
import type { AgrochemicalIngredient } from '@/types/agriculture';
import {
  createCatalogVersion,
  importPreviewCatalogVersion,
  publishCatalogVersion,
} from '@/services/agrochemicalApi';
import { exportToExcel } from '@/utils/exportUtils';
import { useToast } from '@/components/ui/ToastNotification';

interface CatalogVersionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type IngredientImportRow = Partial<AgrochemicalIngredient> & {
  canonical_name: string;
  regulatory_status: 'ALLOWED' | 'BANNED' | 'RESTRICTED';
};

const SAMPLE_JSON_SNIPPET = JSON.stringify(
  [
    {
      canonical_name: 'Chlorpyrifos-ethyl',
      regulatory_status: 'BANNED',
      category: 'CHEMICAL',
      default_phi_days: 0,
      safety_notes: 'Hoạt chất cấm sử dụng tại Việt Nam',
    },
    {
      canonical_name: 'Azoxystrobin',
      regulatory_status: 'ALLOWED',
      category: 'CHEMICAL',
      resistance_group: 'FRAC 11',
      formulation: 'SC',
      compatibility_tags: ['FUNGICIDE', 'STROBILURIN'],
      default_phi_days: 7,
      recommended_dose_min: 0.4,
      recommended_dose_max: 0.6,
      dose_unit: 'L/ha',
    },
  ],
  null,
  2
);

function parseXlsxBufferToRows(buffer: ArrayBuffer): IngredientImportRow[] {
  const files = unzipSync(new Uint8Array(buffer));
  const parser = new DOMParser();

  // Read sharedStrings if present
  const sharedStrings: string[] = [];
  if (files['xl/sharedStrings.xml']) {
    const ssXml = parser.parseFromString(strFromU8(files['xl/sharedStrings.xml']), 'application/xml');
    const siNodes = Array.from(ssXml.getElementsByTagName('si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      sharedStrings.push(tNodes.map((n) => n.textContent || '').join(''));
    }
  }

  const sheetKey = Object.keys(files).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
  if (!sheetKey) {
    throw new Error('Không tìm thấy trang tính hợp lệ trong tệp Excel (.xlsx).');
  }

  const sheetXml = parser.parseFromString(strFromU8(files[sheetKey]), 'application/xml');
  const rowNodes = Array.from(sheetXml.getElementsByTagName('row'));
  const table: string[][] = [];

  const colRefToIdx = (ref: string): number => {
    const letters = ref.replace(/[0-9]/g, '').toUpperCase();
    let idx = 0;
    for (let i = 0; i < letters.length; i += 1) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
  };

  for (const rNode of rowNodes) {
    const cells = Array.from(rNode.getElementsByTagName('c'));
    const rowVals: string[] = [];
    for (const c of cells) {
      const ref = c.getAttribute('r') || '';
      const colIdx = ref ? colRefToIdx(ref) : rowVals.length;
      const type = c.getAttribute('t');
      let val = '';
      if (type === 's') {
        const vNode = c.getElementsByTagName('v')[0];
        const ssIdx = Number(vNode?.textContent ?? -1);
        val = ssIdx >= 0 ? (sharedStrings[ssIdx] ?? '') : '';
      } else if (type === 'inlineStr') {
        const tNode = c.getElementsByTagName('t')[0];
        val = tNode?.textContent ?? '';
      } else {
        const vNode = c.getElementsByTagName('v')[0];
        val = vNode?.textContent ?? '';
      }
      rowVals[colIdx] = val.trim();
    }
    if (rowVals.some((v) => v && v.trim() !== '')) {
      table.push(rowVals);
    }
  }

  if (table.length === 0) return [];
  const headerIdx = table.findIndex((r) =>
    r.some((c) => c && (c.toLowerCase().includes('canonical') || c.toLowerCase().includes('hoạt chất')))
  );
  const dataRows = headerIdx >= 0 ? table.slice(headerIdx + 1) : table;

  const result: IngredientImportRow[] = [];
  for (const cols of dataRows) {
    const name = (cols[0] || '').trim();
    if (!name) continue;
    const statusRaw = (cols[1] || 'ALLOWED').trim().toUpperCase();
    const catRaw = (cols[2] || 'CHEMICAL').trim().toUpperCase();
    result.push({
      canonical_name: name,
      regulatory_status: (['ALLOWED', 'BANNED', 'RESTRICTED'].includes(statusRaw)
        ? statusRaw
        : 'ALLOWED') as 'ALLOWED' | 'BANNED' | 'RESTRICTED',
      category: (['CHEMICAL', 'BIO', 'MINERAL', 'FERTILIZER', 'ADJUVANT'].includes(catRaw)
        ? catRaw
        : 'CHEMICAL') as any,
      resistance_group: cols[3]?.trim() || undefined,
      formulation: cols[4]?.trim().toUpperCase() || undefined,
      default_phi_days: Number(cols[5] ?? 0) || 0,
      recommended_dose_min: cols[6] ? Number(cols[6]) : undefined,
      recommended_dose_max: cols[7] ? Number(cols[7]) : undefined,
      dose_unit: cols[8]?.trim() || undefined,
      compatibility_tags: cols[9]
        ? cols[9].split(/[;,]/).map((t) => t.trim().toUpperCase()).filter(Boolean)
        : undefined,
      safety_notes: cols[10]?.trim() || undefined,
    });
  }
  return result;
}

const TEMPLATE_EXCEL_ROWS = [
  {
    canonical_name: 'Chlorpyrifos-ethyl',
    regulatory_status: 'BANNED',
    category: 'CHEMICAL',
    resistance_group: 'IRAC 1B',
    formulation: 'EC',
    default_phi_days: 0,
    recommended_dose_min: '',
    recommended_dose_max: '',
    dose_unit: '',
    compatibility_tags: 'CHEM_INSECTICIDE',
    safety_notes: 'Hoạt chất cấm sử dụng tại Việt Nam theo Thông tư mới',
  },
  {
    canonical_name: 'Azoxystrobin',
    regulatory_status: 'ALLOWED',
    category: 'CHEMICAL',
    resistance_group: 'FRAC 11',
    formulation: 'SC',
    default_phi_days: 7,
    recommended_dose_min: 300,
    recommended_dose_max: 400,
    dose_unit: 'ml/ha',
    compatibility_tags: 'CHEM_FUNGICIDE;BROAD_FUNGICIDE',
    safety_notes: 'Phòng trừ thán thư, phấn trắng trên ớt chuông nhà màng',
  },
];

function parseIngredientInput(rawText: string): IngredientImportRow[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .filter((row) => row && typeof row.canonical_name === 'string' && row.canonical_name.trim())
      .map((row) => ({
        canonical_name: String(row.canonical_name).trim(),
        regulatory_status: (['ALLOWED', 'BANNED', 'RESTRICTED'].includes(String(row.regulatory_status).toUpperCase())
          ? String(row.regulatory_status).toUpperCase()
          : 'ALLOWED') as 'ALLOWED' | 'BANNED' | 'RESTRICTED',
        category: row.category || 'CHEMICAL',
        resistance_group: row.resistance_group || undefined,
        formulation: row.formulation || undefined,
        compatibility_tags: Array.isArray(row.compatibility_tags) ? row.compatibility_tags : undefined,
        default_phi_days: Number(row.default_phi_days ?? 0),
        recommended_dose_min: row.recommended_dose_min != null ? Number(row.recommended_dose_min) : undefined,
        recommended_dose_max: row.recommended_dose_max != null ? Number(row.recommended_dose_max) : undefined,
        dose_unit: row.dose_unit || undefined,
        safety_notes: row.safety_notes || undefined,
      }));
  }

  // Parse CSV: canonical_name,regulatory_status,category,resistance_group,formulation,default_phi_days
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: IngredientImportRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (i === 0 && cols[0].toLowerCase().includes('canonical')) {
      continue;
    }
    if (!cols[0]) continue;
    const statusRaw = (cols[1] || 'ALLOWED').toUpperCase();
    rows.push({
      canonical_name: cols[0],
      regulatory_status: (['ALLOWED', 'BANNED', 'RESTRICTED'].includes(statusRaw)
        ? statusRaw
        : 'ALLOWED') as 'ALLOWED' | 'BANNED' | 'RESTRICTED',
      category: ((cols[2] || 'CHEMICAL').toUpperCase() as any),
      resistance_group: cols[3] || undefined,
      formulation: cols[4] || undefined,
      default_phi_days: Number(cols[5] ?? 0) || 0,
    });
  }
  return rows;
}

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
  const [rawInput, setRawInput] = useState('');

  const [previewResult, setPreviewResult] = useState<{
    base_version: { id: string; version_code: string; legal_document_no?: string | null } | null;
    newly_banned_from_allowed_count: number;
    newly_banned: Array<{ canonical_name: string; affected_materials_count: number }>;
    affected_materials_count: number;
    affected_materials: Array<{ id: string; sku: string; name: string }>;
    new_additions_count: number;
    updated_count: number;
  } | null>(null);

  const [parseError, setParseError] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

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
    const csv = `${header}\nChlorpyrifos-ethyl,BANNED,CHEMICAL,IRAC 1B,EC,0\nAzoxystrobin,ALLOWED,CHEMICAL,FRAC 11,SC,7`;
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
      const ingredients = parseIngredientInput(rawInput);
      if (ingredients.length === 0) {
        setParseError('Vui lòng nhập hoặc tải lên ít nhất 1 hoạt chất (JSON hoặc CSV).');
        return;
      }
      setIsPreviewing(true);
      const result = await importPreviewCatalogVersion({ ingredients });
      setPreviewResult(result);
    } catch (err: any) {
      setParseError(err?.message || 'Định dạng JSON/CSV không hợp lệ hoặc lỗi đối soát.');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleCreateVersion = async (publishImmediately: boolean) => {
    setParseError(null);
    if (!versionCode.trim() || !name.trim() || !effectiveFrom) {
      setParseError('Vui lòng điền đủ Mã phiên bản, Tên phiên bản và Ngày hiệu lực.');
      return;
    }
    try {
      const ingredients = rawInput.trim() ? parseIngredientInput(rawInput) : undefined;
      setIsSaving(true);
      const created = await createCatalogVersion({
        version_code: versionCode.trim().toUpperCase(),
        name: name.trim(),
        legal_document_no: legalDocNo.trim() || undefined,
        source_url: sourceUrl.trim() || undefined,
        effective_from: effectiveFrom,
        status,
        inherit_current: inheritCurrent,
        ingredients,
      });

      if (publishImmediately && created?.id) {
        await publishCatalogVersion(created.id);
        showToast(`Đã tạo & ban hành phiên bản danh mục ${created.version_code}!`, 'success');
      } else {
        showToast(`Đã tạo bản nháp/lên lịch danh mục ${created.version_code}!`, 'success');
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setParseError(err?.message || 'Không thể lưu phiên bản danh mục thuốc BVTV.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm text-xs">
      <div className="w-full max-w-3xl max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-slate-900">
              Cập Nhật Phiên Bản Thông Tư / Danh Mục Thuốc BVTV Mới
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Xem trước tác động (Diff Preview) các hoạt chất bị cấm mới và vật tư tồn kho bị ảnh hưởng trước khi ban hành.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mã phiên bản (*)</label>
              <input
                type="text"
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value.toUpperCase())}
                placeholder="VD: TT75-2026-V2"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Số văn bản pháp lý</label>
              <input
                type="text"
                value={legalDocNo}
                onChange={(e) => setLegalDocNo(e.target.value)}
                placeholder="VD: Thông tư 75/2025/TT-BNNMT"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Tên gọi phiên bản (*)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Danh mục thuốc BVTV được phép và cấm sử dụng đợt 1/2026"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày bắt đầu hiệu lực (*)</label>
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Trạng thái khởi tạo</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'SCHEDULED')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
              >
                <option value="DRAFT">Bản nháp (DRAFT)</option>
                <option value="SCHEDULED">Hẹn lịch hiệu lực (SCHEDULED)</option>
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

          <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={inheritCurrent}
              onChange={(e) => setInheritCurrent(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-500"
            />
            <span className="font-semibold text-slate-700">
              Kế thừa toàn bộ hoạt chất &amp; ngưỡng PHI từ phiên bản đang lưu hành trước khi áp dụng danh sách thay đổi
            </span>
          </label>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Danh sách hoạt chất cập nhật (Excel .xlsx, CSV hoặc JSON)</span>
              </label>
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
                  <input
                    type="file"
                    accept=".xlsx,.json,.csv,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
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
          </div>

          {parseError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {previewResult && (
            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-300 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-black text-amber-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Kết quả Diff Preview (So với bản {previewResult.base_version?.version_code || 'hiện hành'})</span>
                </h4>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-white border border-slate-200">
                  <span className="block text-[10.5px] text-slate-500">Hoạt chất mới</span>
                  <strong className="text-sm font-black text-emerald-700">+{previewResult.new_additions_count}</strong>
                </div>
                <div className="p-2 rounded-xl bg-white border border-slate-200">
                  <span className="block text-[10.5px] text-slate-500">Cập nhật thông số</span>
                  <strong className="text-sm font-black text-blue-700">{previewResult.updated_count}</strong>
                </div>
                <div className="p-2 rounded-xl bg-white border border-rose-200">
                  <span className="block text-[10.5px] text-rose-700">Mới đưa vào BANNED</span>
                  <strong className="text-sm font-black text-rose-700">{previewResult.newly_banned_from_allowed_count}</strong>
                </div>
                <div className="p-2 rounded-xl bg-white border border-amber-300">
                  <span className="block text-[10.5px] text-amber-800">Vật tư kho bị ảnh hưởng</span>
                  <strong className="text-sm font-black text-amber-900">{previewResult.affected_materials_count}</strong>
                </div>
              </div>
              {previewResult.affected_materials.length > 0 && (
                <div className="p-2.5 rounded-xl bg-white border border-amber-200 space-y-1">
                  <span className="font-bold text-rose-800 block">
                    Vật tư trong kho liên kết với hoạt chất bị chuyển sang BANNED:
                  </span>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                    {previewResult.affected_materials.map((m) => (
                      <li key={m.id}>
                        <code>{m.sku}</code> — {m.name}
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
            disabled={isPreviewing || !rawInput.trim()}
            onClick={handleRunPreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold cursor-pointer disabled:opacity-50"
          >
            {isPreviewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            <span>Chạy Diff Preview trước khi lưu</span>
          </button>

          <div className="flex items-center gap-2">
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
              {isSaving ? 'Đang lưu...' : 'Lưu Nháp / Hẹn Lịch'}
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
