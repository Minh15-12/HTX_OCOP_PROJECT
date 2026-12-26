import React, { useState } from 'react';
import { Bug, CheckSquare, Wrench, Maximize2 } from 'lucide-react';
import {
  COMMON_PEST_TARGET_CHIPS,
  SPRAY_EQUIPMENT_OPTIONS,
} from '../../constants/agrochemicalTaxonomy';

interface FieldSprayPestTargetBarProps {
  pestTarget: string;
  onChangePestTarget: (val: string) => void;
}

export const FieldSprayPestTargetBar: React.FC<FieldSprayPestTargetBarProps> = ({
  pestTarget,
  onChangePestTarget,
}) => {
  const [showCustomInput, setShowCustomInput] = useState(
    Boolean(pestTarget && !COMMON_PEST_TARGET_CHIPS.some((c) => pestTarget.includes(c)))
  );

  const selectedParts = pestTarget
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const toggleChip = (chip: string) => {
    const exists = selectedParts.includes(chip);
    const next = exists ? selectedParts.filter((p) => p !== chip) : [...selectedParts, chip];
    onChangePestTarget(next.join(', '));
  };

  return (
    <div id="field-pest-section" className="p-3 rounded-xl bg-white/95 border border-rose-200/90 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-bold text-rose-950 flex items-center gap-1.5 text-[11.5px]">
          <Bug className="w-4 h-4 text-rose-700 shrink-0" />
          <span>
            Phun trị sâu / bệnh gì? (Bắt buộc theo VietGAP) <span className="text-rose-600">*</span>
          </span>
        </label>
        <button
          type="button"
          onClick={() => setShowCustomInput((v) => !v)}
          className="text-[10.5px] font-bold text-indigo-700 hover:underline cursor-pointer"
        >
          {showCustomInput ? 'Ẩn ô gõ tay' : '+ Gõ tên sâu bệnh khác'}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {COMMON_PEST_TARGET_CHIPS.map((chip) => {
          const active = selectedParts.includes(chip);
          return (
            <button
              key={chip}
              type="button"
              onClick={() => toggleChip(chip)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                active
                  ? 'bg-rose-700 text-white border-rose-700 shadow-2xs'
                  : 'bg-rose-50/70 text-rose-900 border-rose-200 hover:bg-rose-100'
              }`}
            >
              {active ? '✓ ' : ''}
              {chip}
            </button>
          );
        })}
      </div>

      {(showCustomInput || pestTarget.trim() !== '') && (
        <input
          type="text"
          value={pestTarget}
          onChange={(e) => onChangePestTarget(e.target.value)}
          placeholder="VD: Bọ trĩ mật độ cao ở đọt non, chớm phấn trắng..."
          className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
        />
      )}
    </div>
  );
};

interface FieldSprayVietgapDefaultsBarProps {
  applicationEquipment: string;
  onChangeApplicationEquipment: (val: string) => void;
  plotAreaM2?: number;
  treatedAreaM2?: string;
  onChangeTreatedAreaM2?: (val: string) => void;
  ppeWeatherConfirmed: boolean;
  onChangePpeWeatherConfirmed: (val: boolean) => void;
}

export const FieldSprayVietgapDefaultsBar: React.FC<FieldSprayVietgapDefaultsBarProps> = ({
  applicationEquipment,
  onChangeApplicationEquipment,
  plotAreaM2,
  treatedAreaM2,
  onChangeTreatedAreaM2,
  ppeWeatherConfirmed,
  onChangePpeWeatherConfirmed,
}) => {
  const [isPartialArea, setIsPartialArea] = useState(Boolean(treatedAreaM2));
  const roundedPlotArea = plotAreaM2 && plotAreaM2 > 0 ? Math.round(plotAreaM2) : null;

  return (
    <div className="p-3 rounded-xl bg-white/95 border border-rose-200/80 space-y-2.5 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Thiết bị phun (1 chạm, mặc định thông minh) */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
            <Wrench className="w-3.5 h-3.5 text-slate-500" />
            <span>Thiết bị / Cách phun (mặc định nhớ lần trước)</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {SPRAY_EQUIPMENT_OPTIONS.map((opt) => {
              const active = applicationEquipment === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeApplicationEquipment(opt.value)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Diện tích thực phun */}
        {onChangeTreatedAreaM2 && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
              <Maximize2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Phạm vi xử lý trên thửa</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsPartialArea(false);
                  onChangeTreatedAreaM2('');
                }}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                  !isPartialArea
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Toàn thửa{roundedPlotArea ? ` (${roundedPlotArea.toLocaleString('vi-VN')} m²)` : ''}
              </button>
              <button
                type="button"
                onClick={() => setIsPartialArea(true)}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                  isPartialArea
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Phun cục bộ (1 phần)
              </button>
              {isPartialArea && (
                <input
                  type="number"
                  min={1}
                  max={roundedPlotArea || undefined}
                  value={treatedAreaM2 || ''}
                  onChange={(e) => onChangeTreatedAreaM2(e.target.value)}
                  placeholder="Số m²..."
                  className="w-24 rounded-lg border border-amber-300 px-2 py-1 text-[11px] font-mono font-bold text-slate-800 bg-white"
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Xác nhận bảo hộ PPE & điều kiện thời tiết chuẩn VietGAP */}
      <label className="flex items-start gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={ppeWeatherConfirmed}
          onChange={(e) => onChangePpeWeatherConfirmed(e.target.checked)}
          className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
        />
        <span className="leading-snug break-words whitespace-normal">
          <strong className="text-slate-900 inline-flex items-center gap-1">
            <CheckSquare className="w-3 h-3 text-emerald-700" />
            Xác nhận an toàn VietGAP:
          </strong>{' '}
          Người phun đã mang đủ bảo hộ lao động (PPE), phun lúc râm mát / không gió lớn &amp; rửa bình đúng nơi quy định.
        </span>
      </label>
    </div>
  );
};
