import React from 'react';
import { Star, FileSpreadsheet, Printer, ChevronLeft, Lock, Package } from 'lucide-react';
import type { OcopDossierItem } from '../../../../services/ocopService';

interface OcopScoreCalculationSummary {
  totalScore: number;
  starRating: number;
  starLabel: string;
  completionPercentage: number;
}

interface DossierDetailHeroHeaderProps {
  dossier: OcopDossierItem;
  isReadOnly: boolean;
  calculation: OcopScoreCalculationSummary;
  onBack: () => void;
  onExportExcel: () => void;
  onOpenPrintModal: () => void;
}

export const DossierDetailHeroHeader: React.FC<DossierDetailHeroHeaderProps> = ({
  dossier,
  isReadOnly,
  calculation,
  onBack,
  onExportExcel,
  onOpenPrintModal,
}) => {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
            title="Quay lại danh sách hồ sơ"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="pill-badge pill-amber text-[10px]">{dossier.statusLabel}</span>
              <span className="text-xs font-mono font-bold text-slate-400">{dossier.code}</span>
              {isReadOnly && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                  <Lock className="w-3 h-3 text-slate-400" /> Khóa chỉ đọc
                </span>
              )}
            </div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight mt-0.5">{dossier.productName}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportExcel}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
          </button>
          <button
            type="button"
            onClick={onOpenPrintModal}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-98 transition-all"
          >
            <Printer className="w-4 h-4" /> Xuất Bộ hồ sơ QĐ 148
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4.5">
          <div className="w-32 h-28 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
            {dossier.productImage ? (
              <img
                src={dossier.productImage}
                alt={dossier.productName}
                className="w-full h-full object-cover"
              />
            ) : (
              <Package className="w-10 h-10 text-slate-400" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">{dossier.productName}</h2>
              <span className="pill-badge pill-green text-[10.5px]">
                {dossier.criteriaVersionDetail?.version_code || 'QĐ 148 & 1489'} • Thang 100đ
              </span>
            </div>
            <p>
              <strong>Mã hồ sơ:</strong>{' '}
              <span className="font-mono font-bold text-slate-700">{dossier.code}</span>
            </p>
            <p>
              <strong>Chủ thể HTX:</strong> {dossier.subjectName}
            </p>
            <p>
              <strong>Người đại diện:</strong> {dossier.representative} &bull;{' '}
              <strong>Điện thoại:</strong> {dossier.phone}
            </p>
            <p>
              <strong>Trụ sở HTX:</strong> {dossier.address}
            </p>
            <p className="break-words whitespace-normal">
              <strong>Vùng nguyên liệu OCOP:</strong>{' '}
              <span className="text-emerald-800 font-semibold">
                {dossier.rawMaterialInfo?.location_text ||
                  (dossier as any).productSnapshot?.puc_code ||
                  'Chưa liên kết vùng trồng / mã PUC'}
              </span>
              {dossier.rawMaterialInfo?.area_ha ? (
                <span className="ml-1.5 font-mono text-[11px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200">
                  {dossier.rawMaterialInfo.area_ha}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center p-4 bg-emerald-50/70 rounded-2xl border border-emerald-100 shrink-0 min-w-[180px]">
          <div className="relative w-22 h-22 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle cx="44" cy="44" r="35" stroke="#e2e8f0" strokeWidth="7" fill="transparent" />
              <circle
                cx="44"
                cy="44"
                r="35"
                stroke="#059669"
                strokeWidth="7"
                strokeDasharray={220}
                strokeDashoffset={220 - (220 * Math.min(calculation.totalScore, 100)) / 100}
                strokeLinecap="round"
                fill="transparent"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-black text-emerald-950 font-mono">
                {calculation.totalScore.toFixed(1).replace('.', ',')}
              </span>
              <span className="text-[10px] font-bold text-slate-400">/ 100đ</span>
            </div>
          </div>

          <div className="flex items-center gap-1 mt-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`w-3.5 h-3.5 ${
                  s <= calculation.starRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                }`}
              />
            ))}
          </div>
          <span className="text-xs font-black text-emerald-900 mt-0.5 text-center">{calculation.starLabel}</span>
          <span className="text-[11px] font-bold text-emerald-700 font-mono mt-0.5">
            Tiến độ: {calculation.completionPercentage}% Hoàn thành
          </span>
        </div>
      </div>
    </>
  );
};
