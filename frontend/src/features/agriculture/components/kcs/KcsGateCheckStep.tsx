import React from 'react';
import { Calendar, UserCheck, CheckCircle2, AlertTriangle, ShieldCheck, ShieldAlert, FileText, ImageIcon, Upload, Trash2 } from 'lucide-react';
import { FarmPlot, HarvestWindowInfo } from '@/types/agriculture';

export interface KcsGateCheckStepProps {
  plots: FarmPlot[];
  plotId: string;
  setPlotId: (val: string) => void;
  selectedPlot?: FarmPlot;
  harvestDate: string;
  setHarvestDate: (val: string) => void;
  assignedMemberName: string;
  assignedMemberCode: string;
  effectiveSafeDate?: string | null;
  isPhiViolated: boolean;
  harvestWindow: HarvestWindowInfo | null;
  weighingSlipCode: string;
  setWeighingSlipCode: (val: string) => void;
  testerName: string;
  setTesterName: (val: string) => void;
  scaleSlipPhotoUrl: string;
  setScaleSlipPhotoUrl: (val: string) => void;
  scaleSlipFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleScaleSlipUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const KcsGateCheckStep: React.FC<KcsGateCheckStepProps> = ({
  plots,
  plotId,
  setPlotId,
  selectedPlot,
  harvestDate,
  setHarvestDate,
  assignedMemberName,
  assignedMemberCode,
  effectiveSafeDate,
  isPhiViolated,
  harvestWindow,
  weighingSlipCode,
  setWeighingSlipCode,
  testerName,
  setTesterName,
  scaleSlipPhotoUrl,
  setScaleSlipPhotoUrl,
  scaleSlipFileInputRef,
  handleScaleSlipUpload,
}) => {
  return (
    <div className="space-y-3">
      {/* Plot Selection & Date */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Chọn Thửa Đất Canh Tác <span className="text-rose-500">*</span>
          </label>
          <select
            value={plotId}
            onChange={(e) => setPlotId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none shadow-2xs break-words"
          >
            {plots.map((p) => {
              const memberInfo = p.assignments?.[0]?.member_name ? ` · Chủ hộ: ${p.assignments[0].member_name}` : '';
              const safeInfo = p.safe_harvest_date ? ` [Cách ly đến ${p.safe_harvest_date}]` : '';
              return (
                <option key={p.id} value={p.id} className="py-1">
                  {p.plot_code} - {p.unit_name || 'Vùng trồng công nghệ cao'}{memberInfo}{safeInfo}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            Ngày Thu Hoạch <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            value={harvestDate}
            onChange={(e) => setHarvestDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none shadow-2xs"
          />
        </div>
      </div>

      {/* PLOT CONTEXT CARD */}
      {selectedPlot && (
        <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          <div>
            <span className="text-slate-400 block font-semibold">Chủ hộ / Xã viên:</span>
            <span className="font-extrabold text-slate-800 flex items-center gap-1 mt-0.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{assignedMemberName}</span>
              {assignedMemberCode && (
                <span className="font-mono text-[10px] text-slate-500 font-normal">({assignedMemberCode})</span>
              )}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block font-semibold">Vùng trồng / Đơn vị:</span>
            <span className="font-bold text-slate-700 block truncate mt-0.5">
              {selectedPlot.unit_name || 'Nhà kính Sweet Palermo'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block font-semibold">Diện tích canh tác:</span>
            <span className="font-mono font-bold text-slate-800 block mt-0.5">
              {selectedPlot.area ? `${selectedPlot.area.toLocaleString()} m²` : '1,500 m²'}
            </span>
          </div>

          <div>
            <span className="text-slate-400 block font-semibold">Trần Quota sinh thái:</span>
            <span className="font-mono font-bold text-emerald-700 block mt-0.5">
              {selectedPlot.max_harvest_quota_kg
                ? `${selectedPlot.max_harvest_quota_kg.toLocaleString()} kg`
                : 'Tối đa 9,000 kg'}
            </span>
          </div>
        </div>
      )}

      {/* HARVEST WINDOW ADVISORY */}
      {harvestWindow && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
            harvestWindow.status === 'READY'
              ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
              : harvestWindow.status === 'IN_QUARANTINE'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : harvestWindow.status === 'TOO_EARLY'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-orange-50 border-orange-300 text-orange-950'
          }`}
        >
          <div className="shrink-0 mt-0.5">
            {harvestWindow.status === 'READY' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            {harvestWindow.status === 'IN_QUARANTINE' && <ShieldAlert className="w-4 h-4 text-rose-600" />}
            {harvestWindow.status === 'TOO_EARLY' && <AlertTriangle className="w-4 h-4 text-amber-600" />}
            {harvestWindow.status === 'OVERDUE' && <AlertTriangle className="w-4 h-4 text-orange-600" />}
          </div>
          <div className="flex-1 space-y-0.5">
            <div className="font-extrabold flex items-center gap-1.5 flex-wrap">
              <span>Cửa Sổ Thu Hoạch Tối Ưu (Advisory):</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-black ${
                  harvestWindow.status === 'READY'
                    ? 'bg-emerald-200/80 text-emerald-900'
                    : harvestWindow.status === 'IN_QUARANTINE'
                    ? 'bg-rose-200 text-rose-900'
                    : harvestWindow.status === 'TOO_EARLY'
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-orange-200 text-orange-900'
                }`}
              >
                {harvestWindow.status === 'READY' && '🟢 Đạt Chuẩn Thu Hoạch'}
                {harvestWindow.status === 'IN_QUARANTINE' && '🛑 Đang Cách Ly PHI'}
                {harvestWindow.status === 'TOO_EARLY' && '🟡 Thu Hoạch Sớm'}
                {harvestWindow.status === 'OVERDUE' && '🟠 Quá Hạn Thu Hoạch'}
              </span>
              {harvestWindow.optimal_start_date && (
                <span className="text-[11px] font-mono font-bold text-slate-700">
                  ({harvestWindow.optimal_start_date} → {harvestWindow.optimal_end_date})
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-700 font-medium">
              {harvestWindow.message}
            </p>
          </div>
        </div>
      )}

      {/* Official Weighing Slip Code & Tester Name */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            Mã Phiếu Cân Thực Tế (Đối soát xã viên)
          </label>
          <input
            type="text"
            placeholder="VD: PC-2026-1108 (để trống sẽ tự sinh)"
            value={weighingSlipCode}
            onChange={(e) => setWeighingSlipCode(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-bold text-slate-900 focus:border-emerald-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-slate-500" />
            Cán Bộ KCS / Kiểm Nghiệm
          </label>
          <input
            type="text"
            value={testerName}
            onChange={(e) => setTesterName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-emerald-500 outline-none"
          />
        </div>
      </div>

      {/* Scale Slip Photo Attachment */}
      <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
            Đính Kèm Ảnh Phiếu Cân Điện Tử / Biên Bản Cân (In nhiệt)
          </label>
          <input
            type="file"
            ref={scaleSlipFileInputRef as any}
            accept="image/*"
            className="hidden"
            onChange={handleScaleSlipUpload}
          />
          <button
            type="button"
            onClick={() => scaleSlipFileInputRef.current?.click()}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-white hover:bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-300 cursor-pointer shadow-2xs"
          >
            <Upload className="w-3 h-3" />
            Tải ảnh phiếu cân
          </button>
        </div>

        {scaleSlipPhotoUrl ? (
          <div className="flex items-center gap-3 p-2 bg-white rounded-lg border border-emerald-200">
            <img
              src={scaleSlipPhotoUrl}
              alt="Phiếu cân thực tế"
              className="h-16 w-20 object-cover rounded-md border border-slate-200"
            />
            <div className="flex-1 text-[11px] space-y-0.5">
              <span className="font-bold text-slate-800 block">Đã đính kèm ảnh phiếu cân</span>
              <span className="text-[10px] text-slate-500 font-mono block break-all">
                {scaleSlipPhotoUrl.startsWith('data:') ? 'Ảnh từ thiết bị / máy ảnh trạm cân' : scaleSlipPhotoUrl}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setScaleSlipPhotoUrl('')}
              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer rounded"
              title="Gỡ ảnh"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Hoặc dán URL ảnh phiếu cân từ hệ thống trạm cân IoT..."
              value={scaleSlipPhotoUrl}
              onChange={(e) => setScaleSlipPhotoUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
            />
          </div>
        )}
      </div>
    </div>
  );
};
