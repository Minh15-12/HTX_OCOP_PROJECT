import React from 'react';
import { Scale, Sparkles, RefreshCw, CheckCircle2, AlertTriangle, Upload, ImageIcon, Trash2 } from 'lucide-react';
import { QualityGrade, QuickLabResult, KcsEvidenceImage } from '@/types/agriculture';

export interface KcsGradingStepProps {
  quantityKg: string;
  setQuantityKg: (val: string) => void;
  gradeAKg: string;
  setGradeAKg: (val: string) => void;
  gradeBKg: string;
  setGradeBKg: (val: string) => void;
  rejectKg: string;
  setRejectKg: (val: string) => void;
  totalWeight: number;
  valGradeA: number;
  valGradeB: number;
  valReject: number;
  distributedSum: number;
  massDifference: number;
  isMassBalanced: boolean;
  brixLevel: string;
  setBrixLevel: (val: string) => void;
  uniformityRate: string;
  setUniformityRate: (val: string) => void;
  qualityGrade: QualityGrade;
  setQualityGrade: (val: QualityGrade) => void;
  quickLabResult: QuickLabResult;
  handleAutoDistributeStandard: () => void;
  handleBalanceRemainingToGradeB: () => void;
  evidenceImages: KcsEvidenceImage[];
  brixFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleFileUpload: (type: 'TEST_KIT' | 'BRIX_METER', e: React.ChangeEvent<HTMLInputElement>) => void;
  handleRemoveImage: (type: 'TEST_KIT' | 'BRIX_METER') => void;
}

export const KcsGradingStep: React.FC<KcsGradingStepProps> = ({
  quantityKg,
  setQuantityKg,
  gradeAKg,
  setGradeAKg,
  gradeBKg,
  setGradeBKg,
  rejectKg,
  setRejectKg,
  totalWeight,
  valGradeA,
  valGradeB,
  valReject,
  distributedSum,
  massDifference,
  isMassBalanced,
  brixLevel,
  setBrixLevel,
  uniformityRate,
  setUniformityRate,
  qualityGrade,
  setQualityGrade,
  quickLabResult,
  handleAutoDistributeStandard,
  handleBalanceRemainingToGradeB,
  evidenceImages,
  brixFileInputRef,
  handleFileUpload,
  handleRemoveImage,
}) => {
  return (
    <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <Scale className="w-4 h-4 text-emerald-600" />
          Cấp 3 - Grading: Phân Loại Phẩm Cấp Nông Sản
        </h4>

        {/* Quick distribute buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleAutoDistributeStandard}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
            title="Tự động áp dụng tỷ lệ 85% Grade A và 15% Grade B"
          >
            <Sparkles className="w-3 h-3 text-amber-500" />
            <span>Chuẩn 85/15</span>
          </button>
          <button
            type="button"
            onClick={handleBalanceRemainingToGradeB}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
            title="Cân đối toàn bộ phần dư còn lại vào Grade B"
          >
            <RefreshCw className="w-3 h-3 text-emerald-600" />
            <span>Cân đối vào B</span>
          </button>
        </div>
      </div>

      {/* Mass Inputs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Tổng SL (kg) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            placeholder="VD: 1500"
            value={quantityKg}
            onChange={(e) => {
              const total = parseFloat(e.target.value) || 0;
              setQuantityKg(e.target.value);
              if (total > 0 && !gradeAKg && !gradeBKg) {
                setGradeAKg(String(Math.round(total * 0.85)));
                setGradeBKg(String(Math.round(total * 0.15)));
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black text-slate-900 outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-emerald-800 mb-1">
            Grade A (kg)
          </label>
          <input
            type="number"
            value={gradeAKg}
            onChange={(e) => setGradeAKg(e.target.value)}
            className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-2.5 py-1.5 text-xs font-black text-emerald-800 outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-amber-800 mb-1">
            Grade B (kg)
          </label>
          <input
            type="number"
            value={gradeBKg}
            onChange={(e) => setGradeBKg(e.target.value)}
            className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-2.5 py-1.5 text-xs font-black text-amber-800 outline-none focus:border-amber-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-rose-800 mb-1">
            Hàng loại / Dập (kg)
          </label>
          <input
            type="number"
            value={rejectKg}
            onChange={(e) => setRejectKg(e.target.value)}
            className="w-full rounded-xl border border-rose-300 bg-rose-50/40 px-2.5 py-1.5 text-xs font-black text-rose-800 outline-none focus:border-rose-600"
          />
        </div>
      </div>

      {/* REAL-TIME MASS BALANCE INDICATOR BAR */}
      <div
        className={`p-2.5 rounded-xl border flex items-center justify-between text-[11px] transition-all ${
          isMassBalanced
            ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900'
            : totalWeight > 0
            ? 'bg-rose-50 border-rose-300 text-rose-950 font-bold'
            : 'bg-slate-100 border-slate-200 text-slate-500'
        }`}
      >
        <div className="flex items-center gap-1.5">
          {isMassBalanced ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>
            <strong>Cân đối khối lượng:</strong> Tổng A ({valGradeA}) + B ({valGradeB}) + Loại ({valReject}) ={' '}
            <span className="font-mono font-bold">{distributedSum} kg</span> / Tổng cân:{' '}
            <span className="font-mono font-bold">{totalWeight} kg</span>
          </span>
        </div>

        {!isMassBalanced && totalWeight > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-rose-700 font-extrabold">
              {massDifference > 0 ? `Vượt: +${massDifference} kg` : `Thiếu: ${massDifference} kg`}
            </span>
            <button
              type="button"
              onClick={handleBalanceRemainingToGradeB}
              className="underline text-emerald-800 hover:text-emerald-950 cursor-pointer font-extrabold"
            >
              Tự khớp
            </button>
          </div>
        )}
      </div>

      {/* Brix, Uniformity, and Quality Grade */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Độ Brix (Độ ngọt ≥ 7.0°)
          </label>
          <input
            type="number"
            step="0.1"
            value={brixLevel}
            onChange={(e) => {
              setBrixLevel(e.target.value);
              const b = parseFloat(e.target.value) || 0;
              const u = parseFloat(uniformityRate) || 0;
              if (b >= 7.0 && u >= 90.0 && quickLabResult === 'LAB_PASSED') {
                setQualityGrade('GRADE_A');
              } else if (quickLabResult === 'LAB_PASSED') {
                setQualityGrade('GRADE_B');
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black text-slate-900 outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Độ đồng đều quả (≥ 90%)
          </label>
          <input
            type="number"
            step="0.5"
            value={uniformityRate}
            onChange={(e) => {
              setUniformityRate(e.target.value);
              const b = parseFloat(brixLevel) || 0;
              const u = parseFloat(e.target.value) || 0;
              if (b >= 7.0 && u >= 90.0 && quickLabResult === 'LAB_PASSED') {
                setQualityGrade('GRADE_A');
              } else if (quickLabResult === 'LAB_PASSED') {
                setQualityGrade('GRADE_B');
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black text-slate-900 outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Xếp Hạng Phẩm Cấp KCS
          </label>
          <select
            value={qualityGrade}
            onChange={(e) => setQualityGrade(e.target.value as QualityGrade)}
            disabled={quickLabResult === 'LAB_REJECTED'}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-extrabold text-slate-900 outline-none"
          >
            <option value="GRADE_A">GRADE A (Thượng hạng: Brix ≥ 7.0°, Đồng đều ≥ 90%)</option>
            <option value="GRADE_B">GRADE B (Tiêu chuẩn an toàn)</option>
            <option value="REJECT">REJECT (Hàng loại/Không đạt an toàn)</option>
          </select>
        </div>
      </div>

      {/* Evidence Image Upload for Brix Meter */}
      <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            type="file"
            ref={brixFileInputRef as any}
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileUpload('BRIX_METER', e)}
          />
          <button
            type="button"
            onClick={() => brixFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-600" />
            <span>Đính kèm ảnh đo độ Brix khúc xạ</span>
          </button>

          {evidenceImages.find((img) => img.type === 'BRIX_METER') && (
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg text-[11px] text-emerald-800 font-bold">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>Đã tải 1 ảnh khúc xạ kế Brix</span>
              <button
                type="button"
                onClick={() => handleRemoveImage('BRIX_METER')}
                className="text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <span className="text-[10px] text-slate-400 italic">
          *Căn cứ phân loại để lập Bảng kê quyết toán & Cấn trừ nợ (Điều 74 Luật HTX)
        </span>
      </div>
    </div>
  );
};
