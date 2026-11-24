import React from 'react';
import { FlaskConical, Upload, ImageIcon, Trash2 } from 'lucide-react';
import { QuickLabResult, QualityGrade, KcsEvidenceImage } from '@/types/agriculture';

export interface KcsQuickLabStepProps {
  quickLabResult: QuickLabResult;
  setQuickLabResult: (val: QuickLabResult) => void;
  setQualityGrade: (val: QualityGrade) => void;
  labKitCode: string;
  setLabKitCode: (val: string) => void;
  residuePpm: string;
  setResiduePpm: (val: string) => void;
  evidenceImages: KcsEvidenceImage[];
  kitFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleFileUpload: (type: 'TEST_KIT' | 'BRIX_METER', e: React.ChangeEvent<HTMLInputElement>) => void;
  handleRemoveImage: (type: 'TEST_KIT' | 'BRIX_METER') => void;
}

export const KcsQuickLabStep: React.FC<KcsQuickLabStepProps> = ({
  quickLabResult,
  setQuickLabResult,
  setQualityGrade,
  labKitCode,
  setLabKitCode,
  residuePpm,
  setResiduePpm,
  evidenceImages,
  kitFileInputRef,
  handleFileUpload,
  handleRemoveImage,
}) => {
  return (
    <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <FlaskConical className="w-4 h-4 text-emerald-600" />
          Cấp 2 - Quick Lab: Kiểm Nghiệm Dư Lượng Nhanh
        </h4>
        <span className="text-[11px] text-slate-400 font-semibold">
          Test nhanh hoạt chất thuốc BVTV nhóm TT 75
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Kết quả test kit <span className="text-rose-500">*</span>
          </label>
          <select
            value={quickLabResult}
            onChange={(e) => {
              const res = e.target.value as QuickLabResult;
              setQuickLabResult(res);
              if (res === 'LAB_REJECTED') {
                setQualityGrade('REJECT');
              }
            }}
            className={`w-full rounded-xl border px-2.5 py-1.5 text-xs font-extrabold outline-none ${
              quickLabResult === 'LAB_PASSED'
                ? 'border-emerald-300 bg-emerald-50/50 text-emerald-900'
                : 'border-rose-400 bg-rose-50 text-rose-900'
            }`}
          >
            <option value="LAB_PASSED">ÂM TÍNH (Pass - Đạt chuẩn an toàn)</option>
            <option value="LAB_REJECTED">DƯƠNG TÍNH (Reject - Có chất cấm/vượt ngưỡng)</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Mã Kit Test Nhanh
          </label>
          <input
            type="text"
            value={labKitCode}
            onChange={(e) => setLabKitCode(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800 outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Chỉ số dư lượng (ppm)
          </label>
          <input
            type="number"
            step="0.001"
            value={residuePpm}
            onChange={(e) => setResiduePpm(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-extrabold text-slate-900 outline-none"
          />
        </div>
      </div>

      {/* Evidence Image Upload for Quick Lab */}
      <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            type="file"
            ref={kitFileInputRef as any}
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileUpload('TEST_KIT', e)}
          />
          <button
            type="button"
            onClick={() => kitFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-600" />
            <span>Đính kèm ảnh que test kit</span>
          </button>

          {evidenceImages.find((img) => img.type === 'TEST_KIT') && (
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg text-[11px] text-emerald-800 font-bold">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>Đã tải 1 ảnh que test</span>
              <button
                type="button"
                onClick={() => handleRemoveImage('TEST_KIT')}
                className="text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <span className="text-[10px] text-slate-400 italic">
          *Minh chứng lưu trữ an toàn trên MinIO S3 phục vụ chấm OCOP
        </span>
      </div>
    </div>
  );
};
