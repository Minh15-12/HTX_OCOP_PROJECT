import React from 'react';
import { Sparkles, CheckCircle2, X } from 'lucide-react';
import type { UploadedEvidence } from './wizardTypes';

interface ExtractionSourceItem {
  id: string;
  title: string;
  criterionCode: string;
  category: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  badge: string;
}

interface WizardExtractModalProps {
  isOpen: boolean;
  onClose: () => void;
  extractionSources: ExtractionSourceItem[];
  evidences: UploadedEvidence[];
  onExtract: (typeId?: string) => void;
}

export const WizardExtractModal: React.FC<WizardExtractModalProps> = ({
  isOpen,
  onClose,
  extractionSources,
  evidences,
  onExtract,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl border border-slate-200 animate-slide-in-up">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div>
              <h4 className="font-black text-sm text-slate-900">
                Trích xuất tự động minh chứng từ Cơ sở dữ liệu HTX
              </h4>
              <p className="text-[11px] text-slate-500">
                Dữ liệu được số hóa chuẩn hóa theo QĐ 148, TCVN 11892-1:2017 và Luật HTX 17/2023.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {extractionSources.map((src) => {
            const IconComponent = src.icon;
            const isAlreadyAdded = evidences.some(
              (e) => e.criterionCode === src.criterionCode && e.extractedType === src.id
            );

            return (
              <div
                key={src.id}
                className={`p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                  isAlreadyAdded
                    ? 'bg-slate-50 border-slate-200 opacity-70'
                    : 'bg-emerald-50/40 border-emerald-200 hover:border-emerald-400 hover:shadow-xs'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-black px-1.5 py-0.5 bg-emerald-800 text-white rounded">
                        {src.criterionCode}
                      </span>
                      <span className="font-black text-xs text-slate-900">{src.title}</span>
                      <span className="text-[9.5px] font-bold px-1.5 py-0.5 bg-white text-emerald-800 rounded border border-emerald-300">
                        {src.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{src.description}</p>
                  </div>
                </div>

                <div className="shrink-0 pt-1">
                  {isAlreadyAdded ? (
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Đã có
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onExtract(src.id)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                    >
                      Trích xuất
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-3 border-t">
          <span className="text-[11px] text-slate-500 italic">
            * Tự động sinh mã băm SHA-256 đảm bảo tính bất biến và toàn vẹn pháp lý.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => onExtract()}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Trích xuất toàn bộ (4 trong 1)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
