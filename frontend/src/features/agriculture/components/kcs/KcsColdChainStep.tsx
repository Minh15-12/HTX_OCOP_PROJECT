import React from 'react';
import { ThermometerSnowflake, CheckCircle2, AlertTriangle, ShieldCheck, Clock, Scissors, Layers } from 'lucide-react';

export interface KcsColdChainStepProps {
  harvestRipenessPercent: string;
  setHarvestRipenessPercent: (val: string) => void;
  cuttingToolSterilized: boolean;
  setCuttingToolSterilized: (val: boolean) => void;
  stemLengthCm: string;
  setStemLengthCm: (val: string) => void;
  crateLayerCount: string;
  setCrateLayerCount: (val: string) => void;
  transportDurationHours: string;
  setTransportDurationHours: (val: string) => void;
  coldStorageTempC: string;
  setColdStorageTempC: (val: string) => void;
  coldStorageHumidityPercent: string;
  setColdStorageHumidityPercent: (val: string) => void;
}

export const KcsColdChainStep: React.FC<KcsColdChainStepProps> = ({
  harvestRipenessPercent,
  setHarvestRipenessPercent,
  cuttingToolSterilized,
  setCuttingToolSterilized,
  stemLengthCm,
  setStemLengthCm,
  crateLayerCount,
  setCrateLayerCount,
  transportDurationHours,
  setTransportDurationHours,
  coldStorageTempC,
  setColdStorageTempC,
  coldStorageHumidityPercent,
  setColdStorageHumidityPercent,
}) => {
  const ripeness = parseFloat(harvestRipenessPercent) || 0;
  const stem = parseFloat(stemLengthCm) || 0;
  const layers = parseInt(crateLayerCount) || 0;
  const duration = parseFloat(transportDurationHours) || 0;
  const temp = parseFloat(coldStorageTempC) || 0;
  const humidity = parseFloat(coldStorageHumidityPercent) || 0;

  const isRipenessOk = ripeness >= 85;
  const isStemOk = stem >= 1.0 && stem <= 2.5;
  const isLayersOk = layers <= 2;
  const isDurationOk = duration > 0 && duration <= 2.0;
  const isTempOk = temp >= 10.0 && temp <= 13.0;
  const isHumidityOk = humidity >= 85.0 && humidity <= 95.0;

  const allPassed =
    cuttingToolSterilized &&
    isRipenessOk &&
    isStemOk &&
    isLayersOk &&
    isDurationOk &&
    isTempOk &&
    isHumidityOk;

  return (
    <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <ThermometerSnowflake className="w-4 h-4 text-emerald-600 shrink-0" />
          Quy Chuẩn Thu Hái & Chuỗi Lạnh (Cold Chain VietGAP)
        </h4>
        <span className="text-[11px] text-slate-500 font-semibold">
          Kiểm soát sau thu hoạch & bảo quản kho mát
        </span>
      </div>

      {/* Compliance banner */}
      <div
        className={`p-2.5 rounded-xl border flex items-center justify-between text-[11px] ${
          allPassed
            ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900'
            : 'bg-amber-50 border-amber-300 text-amber-950 font-medium'
        }`}
      >
        <div className="flex items-center gap-2">
          {allPassed ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>
            {allPassed ? (
              <strong>Đạt chuẩn chuỗi lạnh VietGAP:</strong>
            ) : (
              <strong>Cảnh báo thông số:</strong>
            )}{' '}
            {allPassed
              ? 'Toàn bộ tiêu chí hái kéo, thời gian vận chuyển (≤ 2h) và nhiệt độ kho mát (10-12°C) đạt chuẩn.'
              : 'Một số chỉ số chưa tối ưu, vui lòng kiểm tra lại thiết bị kho bảo quản.'}
          </span>
        </div>
      </div>

      {/* Field grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {/* Tool Sterilization */}
        <div className="sm:col-span-2 bg-white p-2.5 rounded-xl border border-slate-200">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={cuttingToolSterilized}
              onChange={(e) => setCuttingToolSterilized(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <div className="text-[11px]">
              <span className="font-bold text-slate-800 flex items-center gap-1">
                <Scissors className="w-3.5 h-3.5 text-emerald-600" />
                Khử trùng kéo/dao thu hái (Cồn 70°)
              </span>
              <span className="text-slate-500 text-[10px] block mt-0.5">
                Ngăn lây nhiễm chéo nấm thán thư và vi khuẩn qua vết cắt cuống quả
              </span>
            </div>
          </label>
        </div>

        {/* Ripeness */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Độ chín quả (%) <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              placeholder="VD: 88"
              value={harvestRipenessPercent}
              onChange={(e) => setHarvestRipenessPercent(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="absolute right-2.5 top-2 text-[10px] font-semibold text-slate-400">≥ 85%</span>
          </div>
          {harvestRipenessPercent && !isRipenessOk && (
            <span className="text-[10px] text-amber-600 font-semibold block mt-0.5">Nên thu hái khi đạt ≥ 85% chín đỏ</span>
          )}
        </div>

        {/* Stem length */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Độ dài cuống (cm)
          </label>
          <div className="relative">
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="VD: 1.5"
              value={stemLengthCm}
              onChange={(e) => setStemLengthCm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="absolute right-2.5 top-2 text-[10px] font-semibold text-slate-400">1.5 - 2 cm</span>
          </div>
        </div>

        {/* Crate layers */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Layers className="w-3 h-3 text-slate-500" />
            Số lớp quả trong sọt
          </label>
          <div className="relative">
            <input
              type="number"
              min="1"
              max="5"
              placeholder="VD: 2"
              value={crateLayerCount}
              onChange={(e) => setCrateLayerCount(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="absolute right-2.5 top-2 text-[10px] font-semibold text-slate-400">Tối đa 2 lớp</span>
          </div>
        </div>

        {/* Transport duration */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Clock className="w-3 h-3 text-slate-500" />
            Vận chuyển về kho (giờ)
          </label>
          <div className="relative">
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="VD: 1.2"
              value={transportDurationHours}
              onChange={(e) => setTransportDurationHours(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="absolute right-2.5 top-2 text-[10px] font-semibold text-slate-400">≤ 2.0h</span>
          </div>
        </div>

        {/* Cold Storage Temp */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Nhiệt độ kho mát (°C)
          </label>
          <div className="relative">
            <input
              type="number"
              step="0.5"
              placeholder="VD: 11.5"
              value={coldStorageTempC}
              onChange={(e) => setColdStorageTempC(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="absolute right-2.5 top-2 text-[10px] font-semibold text-slate-400">10 - 12°C</span>
          </div>
        </div>

        {/* Cold Storage Humidity */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Độ ẩm kho mát (%)
          </label>
          <div className="relative">
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              placeholder="VD: 92"
              value={coldStorageHumidityPercent}
              onChange={(e) => setColdStorageHumidityPercent(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
            />
            <span className="absolute right-2.5 top-2 text-[10px] font-semibold text-slate-400">90 - 95%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
