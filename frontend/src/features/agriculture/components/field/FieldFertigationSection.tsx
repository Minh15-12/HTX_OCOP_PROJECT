import React from 'react';
import { Droplets } from 'lucide-react';

interface FieldFertigationSectionProps {
  ecSolution: string;
  onChangeEcSolution: (v: string) => void;
  ecDrain: string;
  onChangeEcDrain: (v: string) => void;
  phSolution: string;
  onChangePhSolution: (v: string) => void;
  tankCompositionA: string;
  onChangeTankCompositionA: (v: string) => void;
  tankCompositionB: string;
  onChangeTankCompositionB: (v: string) => void;
}

export const FieldFertigationSection: React.FC<FieldFertigationSectionProps> = ({
  ecSolution,
  onChangeEcSolution,
  ecDrain,
  onChangeEcDrain,
  phSolution,
  onChangePhSolution,
  tankCompositionA,
  onChangeTankCompositionA,
  tankCompositionB,
  onChangeTankCompositionB,
}) => {
  return (
    <div className="p-4.5 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-4">
      <div className="flex items-center gap-2 text-teal-900 border-b border-teal-200/60 pb-2.5">
        <Droplets className="w-4 h-4 text-teal-700" />
        <h4 className="text-xs font-black uppercase tracking-wider">
          Chỉ số Dinh dưỡng Tưới nhỏ giọt Nhà kính (Fertigation High-Tech)
        </h4>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">EC Dung dịch tưới (mS/cm)</label>
          <input
            type="number"
            step="0.01"
            value={ecSolution}
            onChange={(e) => onChangeEcSolution(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="2.20"
          />
          <span className="text-[10px] text-teal-700 mt-0.5 block">Chuẩn: 1.8 - 2.5</span>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">EC Nước thoát Drain (mS/cm)</label>
          <input
            type="number"
            step="0.01"
            value={ecDrain}
            onChange={(e) => onChangeEcDrain(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="1.15"
          />
          <span className="text-[10px] text-teal-700 mt-0.5 block">Chuẩn: &lt; 1.5</span>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">Độ pH Dung dịch</label>
          <input
            type="number"
            step="0.01"
            value={phSolution}
            onChange={(e) => onChangePhSolution(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="6.00"
          />
          <span className="text-[10px] text-teal-700 mt-0.5 block">Chuẩn: 5.8 - 6.2</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">Công thức Thùng A (Canxi + Sắt)</label>
          <input
            type="text"
            value={tankCompositionA}
            onChange={(e) => onChangeTankCompositionA(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-teal-900 mb-1">Công thức Thùng B (NPK + Magie + Vi lượng)</label>
          <input
            type="text"
            value={tankCompositionB}
            onChange={(e) => onChangeTankCompositionB(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
          />
        </div>
      </div>
    </div>
  );
};
