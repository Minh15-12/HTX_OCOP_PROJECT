import React from 'react';
import {
  ShieldCheck,
  CheckCircle,
  Check,
  Clock,
  ThermometerSnowflake,
  Scissors,
} from 'lucide-react';
import type { PublicTraceabilityData } from '@/types/agriculture';

interface TraceQualityAndColdChainProps {
  trace: PublicTraceabilityData;
}

export const TraceQualityAndColdChain: React.FC<TraceQualityAndColdChainProps> = ({ trace }) => {
  const gateCheck = trace.kcs_inspection?.gate_check;
  const quickLab = String(trace.kcs_inspection?.quick_lab || '');
  const isRejected =
    gateCheck === 'FAILED' ||
    quickLab === 'LAB_REJECTED' ||
    trace.kcs_inspection?.overall_status === 'REJECTED' ||
    Boolean(trace.is_recalled);
  const isPassed =
    !isRejected &&
    gateCheck === 'PASSED' &&
    Boolean(quickLab && quickLab !== 'PENDING');

  const kcsBadgeClass = isRejected
    ? 'bg-rose-100 text-rose-800 border-rose-300'
    : isPassed
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : 'bg-amber-100 text-amber-800 border-amber-300';
  const kcsBadgeLabel = isRejected
    ? 'CHƯA ĐẠT CHUẨN'
    : isPassed
      ? 'ĐẠT CHUẨN XUẤT XƯỞNG'
      : 'CHỜ / ĐANG KIỂM TRA';

  return (
    <>
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Kết Quả Kiểm Soát Chất Lượng KCS 3 Cấp
          </h2>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${kcsBadgeClass}`}>
            {kcsBadgeLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            className={`p-3.5 rounded-2xl border space-y-1 ${
              gateCheck === 'FAILED'
                ? 'border-rose-200 bg-rose-50/60'
                : gateCheck === 'PASSED'
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-amber-200 bg-amber-50/50'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase block ${
                gateCheck === 'FAILED'
                  ? 'text-rose-800'
                  : gateCheck === 'PASSED'
                    ? 'text-emerald-800'
                    : 'text-amber-800'
              }`}
            >
              Cấp 1: Gate Check PHI
            </span>
            <div
              className={`text-sm font-extrabold flex items-center gap-1 ${
                gateCheck === 'FAILED'
                  ? 'text-rose-950'
                  : gateCheck === 'PASSED'
                    ? 'text-emerald-950'
                    : 'text-amber-950'
              }`}
            >
              {gateCheck === 'PASSED' && <Check className="w-4 h-4 text-emerald-600" />}
              {gateCheck === 'FAILED'
                ? 'CHƯA ĐẠT'
                : gateCheck === 'PASSED'
                  ? 'ĐẠT AN TOÀN 100%'
                  : 'CHƯA GHI NHẬN'}
            </div>
            <p className="text-[11px] text-slate-600">
              {trace.kcs_inspection.days_since_last_spray != null ? (
                <>
                  Đã cách ly <strong>{trace.kcs_inspection.days_since_last_spray} ngày</strong> sau lần phun cuối (
                  {trace.kcs_inspection.last_active_ingredient || 'N/A'}).
                </>
              ) : (
                'Không ghi nhận sử dụng thuốc BVTV có thời gian cách ly gần ngày thu hoạch.'
              )}
            </p>
          </div>

          <div
            className={`p-3.5 rounded-2xl border space-y-1 ${
              quickLab === 'LAB_REJECTED'
                ? 'border-rose-200 bg-rose-50/60'
                : quickLab && quickLab !== 'PENDING'
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-amber-200 bg-amber-50/50'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase block ${
                quickLab === 'LAB_REJECTED'
                  ? 'text-rose-800'
                  : quickLab && quickLab !== 'PENDING'
                    ? 'text-emerald-800'
                    : 'text-amber-800'
              }`}
            >
              Cấp 2: Quick Lab Test
            </span>
            <div
              className={`text-sm font-extrabold flex items-center gap-1 ${
                quickLab === 'LAB_REJECTED'
                  ? 'text-rose-950'
                  : quickLab && quickLab !== 'PENDING'
                    ? 'text-emerald-950'
                    : 'text-amber-950'
              }`}
            >
              {quickLab && quickLab !== 'LAB_REJECTED' && quickLab !== 'PENDING' && (
                <Check className="w-4 h-4 text-emerald-600" />
              )}
              {quickLab === 'LAB_REJECTED'
                ? 'DƯƠNG TÍNH (Reject)'
                : quickLab && quickLab !== 'PENDING'
                  ? 'ÂM TÍNH (Pass)'
                  : 'CHƯA GHI NHẬN'}
            </div>
            <p className="text-[11px] text-slate-600">
              Kit {trace.kcs_inspection.lab_kit_code || '—'}: Dư lượng {trace.kcs_inspection.residue_ppm ?? '—'} ppm.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-1">
            <span className="text-[11px] font-bold text-emerald-800 uppercase block">Cấp 3: Grading Phân Hạng</span>
            <div className="text-sm font-extrabold text-emerald-950 flex items-center gap-1">
              <Check className="w-4 h-4 text-emerald-600" /> {trace.product.grade || 'CHƯA PHÂN HẠNG'}
            </div>
            <p className="text-[11px] text-slate-600">
              Độ ngọt {trace.kcs_inspection.brix_level ?? '—'}° Brix • Độ đồng đều{' '}
              {trace.kcs_inspection.uniformity_rate ?? '—'}% • Phiếu cân:{' '}
              <strong>{trace.product.weighing_slip_code || '—'}</strong>.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <ThermometerSnowflake className="w-5 h-5 text-teal-600" />
            Quy Chuẩn Thu Hái &amp; Bảo Quản Chuỗi Lạnh (VietGAP)
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-teal-100 text-teal-800 border border-teal-300">
            {trace.cold_chain?.cold_storage_temp_c != null
              ? `${trace.cold_chain.cold_storage_temp_c}°C`
              : 'CHUỖI LẠNH'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
            <span className="text-[10.5px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Scissors className="w-3.5 h-3.5 text-emerald-600" />
              Khử trùng &amp; Cuống
            </span>
            <p className="font-extrabold text-slate-900 text-sm">
              {trace.cold_chain?.stem_length_cm != null ? `Cuống ${trace.cold_chain.stem_length_cm} cm` : 'Chưa ghi nhận'}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold">
              {trace.cold_chain?.cutting_tool_sterilized === true
                ? '✓ Dụng cụ tiệt trùng'
                : trace.cold_chain?.cutting_tool_sterilized === false
                  ? 'Thủ công tiêu chuẩn'
                  : '—'}
            </p>
          </div>

          <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
            <span className="text-[10.5px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
              Độ chín thu hái
            </span>
            <p className="font-extrabold text-slate-900 text-sm">
              {trace.cold_chain?.harvest_ripeness_percent != null
                ? `${trace.cold_chain.harvest_ripeness_percent}% Chín đỏ`
                : 'Chưa ghi nhận'}
            </p>
            <p className="text-[11px] text-slate-500 font-medium">Theo phiếu KCS tại vườn</p>
          </div>

          <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
            <span className="text-[10.5px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              Vận chuyển về kho
            </span>
            <p className="font-extrabold text-slate-900 text-sm">
              {trace.cold_chain?.transport_duration_hours != null
                ? `${trace.cold_chain.transport_duration_hours} giờ`
                : 'Chưa ghi nhận'}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold">Thời gian sau cắt hái</p>
          </div>

          <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
            <span className="text-[10.5px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <ThermometerSnowflake className="w-3.5 h-3.5 text-teal-600" />
              Kho bảo quản mát
            </span>
            <p className="font-extrabold text-slate-900 text-sm">
              {trace.cold_chain?.cold_storage_temp_c != null ? `${trace.cold_chain.cold_storage_temp_c}°C` : '—'} •{' '}
              {trace.cold_chain?.cold_storage_humidity_percent != null
                ? `${trace.cold_chain.cold_storage_humidity_percent}%`
                : '—'}
            </p>
            <p className="text-[11px] text-teal-800 font-semibold">Điều kiện kho lạnh</p>
          </div>
        </div>
      </div>
    </>
  );
};
