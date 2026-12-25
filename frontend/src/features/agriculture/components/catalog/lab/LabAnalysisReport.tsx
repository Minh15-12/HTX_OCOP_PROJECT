import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Ban,
  CalendarClock,
  FlaskConical,
  Split,
  Trash2,
  Zap,
  Clock,
  ShieldCheck,
  Microscope,
  Gauge,
  Printer,
  Download,
  FileSpreadsheet,
  Loader2,
  BookMarked,
} from 'lucide-react';
import type { TankMixCheckResult } from '@/types/agriculture';
import { formatVietnamDate } from '../../field/fieldActivityConfig';
import {
  type SimulatorRow,
  getTagVietnameseLabel,
  suggestSplitTanks,
} from './labPresets';

interface LabAnalysisReportProps {
  rows: SimulatorRow[];
  result: TankMixCheckResult | null;
  isChecking: boolean;
  effectiveMaxPhi: number;
  safeHarvestDate: string;
  tankCapacityLiters: number;
  tankCount: number;
  selectedPlotLabel?: string;
  isExportingPdf?: boolean;
  canManageCoop?: boolean;
  onRemoveProhibitedItems: () => void;
  onOpenSaveRecipe?: () => void;
  onPrintGuide: () => void;
  onExportPdfGuide: () => void;
  onExportExcelGuide: () => void;
}

export const LabAnalysisReport: React.FC<LabAnalysisReportProps> = ({
  rows,
  result,
  isChecking,
  effectiveMaxPhi,
  safeHarvestDate,
  tankCapacityLiters,
  tankCount,
  selectedPlotLabel,
  isExportingPdf = false,
  canManageCoop = false,
  onRemoveProhibitedItems,
  onOpenSaveRecipe,
  onPrintGuide,
  onExportPdfGuide,
  onExportExcelGuide,
}) => {
  const severity = result?.overall_severity;
  const formattedSafeDate = formatVietnamDate(safeHarvestDate);
  const splitSuggestion = suggestSplitTanks(result, rows);

  // Idle guide state when no simulation has run yet
  if (!result && !isChecking) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="flex items-center gap-2 font-black text-slate-900 text-xs">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Bảng Kết quả Phân tích Phòng thí nghiệm (Tự động cập nhật khi bạn đổ thuốc vào cốc)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-[11.5px]">
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
            <span className="font-mono text-[10px] font-black text-rose-700">CHỈ TIÊU 01</span>
            <strong className="block text-slate-900">Rà soát Thuốc Cấm</strong>
            <p className="text-slate-600 leading-relaxed">
              Chặn tức thì nếu hoạt chất thuộc Danh mục Cấm theo Thông tư hiện hành tại ngày phun.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
            <span className="font-mono text-[10px] font-black text-amber-700">CHỈ TIÊU 02</span>
            <strong className="block text-slate-900">Phản ứng Hóa lý &amp; Sinh học</strong>
            <p className="text-slate-600 leading-relaxed">
              Phát hiện kết tủa trắng, cháy lá, vón cục, bất hoạt nấm đối kháng &amp; vi sinh Bt.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
            <span className="font-mono text-[10px] font-black text-sky-700">CHỈ TIÊU 03</span>
            <strong className="block text-slate-900">Lịch sử Thửa 21 ngày &amp; Kháng thuốc</strong>
            <p className="text-slate-600 leading-relaxed">
              Kiểm tra cửa sổ bảo vệ thiên địch, cách ly Lưu huỳnh–Dầu 14 ngày &amp; nhóm IRAC/FRAC.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
            <span className="font-mono text-[10px] font-black text-emerald-700">CHỈ TIÊU 04</span>
            <strong className="block text-slate-900">Tính Ngày Hái An Toàn (PHI)</strong>
            <p className="text-slate-600 leading-relaxed">
              Tự lấy thời gian cách ly dài nhất trong bình để khóa an toàn thu hoạch VietGAP.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isChecking && !result) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 animate-pulse">
        <div className="h-5 w-64 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="h-20 bg-slate-100 rounded-xl" />
          <div className="h-20 bg-slate-100 rounded-xl" />
          <div className="h-20 bg-slate-100 rounded-xl" />
          <div className="h-20 bg-slate-100 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!result) return null;

  const doseMetrics = result.dose_metrics || [];

  const verdictStyle =
    severity === 'PROHIBITED'
      ? {
          card: 'bg-rose-50 border-rose-400 text-rose-950',
          pill: 'bg-rose-700 text-white',
          label: 'CẤM SỬ DỤNG',
          icon: Ban,
        }
      : severity === 'CRITICAL_CONFLICT'
      ? {
          card: 'bg-rose-50 border-rose-400 text-rose-950',
          pill: 'bg-rose-600 text-white',
          label: 'TƯƠNG KỴ ĐỎ',
          icon: AlertTriangle,
        }
      : severity === 'CAUTION'
      ? {
          card: 'bg-amber-50 border-amber-400 text-amber-950',
          pill: 'bg-amber-600 text-white',
          label: 'CẦN THẬN TRỌNG',
          icon: AlertTriangle,
        }
      : {
          card: 'bg-emerald-50 border-emerald-400 text-emerald-950',
          pill: 'bg-emerald-700 text-white',
          label: 'AN TOÀN PHA CHUNG',
          icon: CheckCircle2,
        };

  const VerdictIcon = verdictStyle.icon;

  return (
    <div className="space-y-4">
      {/* 4 Live Analytical Telemetry Readouts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* 1. Overall Verdict */}
        <div className={`p-3.5 rounded-2xl border-2 space-y-1.5 ${verdictStyle.card}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-black uppercase tracking-wider opacity-80">
              Kết luận Phòng Lab
            </span>
            <VerdictIcon className="w-4 h-4 shrink-0" />
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded-lg text-xs font-black ${verdictStyle.pill}`}>
              {verdictStyle.label}
            </span>
          </div>
          <div className="text-[11px] font-semibold opacity-90">
            {result.warnings.length === 0
              ? 'Không phát hiện cảnh báo tương kỵ.'
              : `Phát hiện ${result.warnings.length} cảnh báo cần lưu ý.`}
          </div>
        </div>

        {/* 2. PHI Safe Harvest Countdown */}
        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[10.5px] font-black uppercase tracking-wider">
              Cách ly Thu hoạch (PHI)
            </span>
            <CalendarClock className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-black font-mono text-slate-900">
              {severity === 'PROHIBITED' ? 'KHÓA' : `${effectiveMaxPhi} ngày`}
            </span>
            {severity !== 'PROHIBITED' && (
              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                Hái từ {formattedSafeDate}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            Tính theo hoạt chất có thời gian cách ly dài nhất trong cốc.
          </div>
        </div>

        {/* 3. Jar-Test & KCS Lab Gate */}
        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[10.5px] font-black uppercase tracking-wider">
              Yêu cầu Kiểm nghiệm
            </span>
            <Microscope className="w-4 h-4 text-sky-700 shrink-0" />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-black border ${
                result.requires_jar_test
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              Jar-Test: {result.requires_jar_test ? 'BẮT BUỘC' : 'Không cần'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-black border ${
                result.requires_kcs_lab
                  ? 'bg-rose-100 text-rose-900 border-rose-300'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              KCS Lab: {result.requires_kcs_lab ? 'CẦN HẬU KIỂM' : 'Đạt chuẩn'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            {result.has_unknown_material
              ? 'Có thuốc nhập tay ngoài danh mục cần kỹ sư đối chiếu.'
              : 'Mọi hoạt chất đã được nhận diện từ Kho Tri thức.'}
          </div>
        </div>

        {/* 4. Solution Volume & Plot Dose Check */}
        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[10.5px] font-black uppercase tracking-wider">
              Dung dịch &amp; Định mức
            </span>
            <Gauge className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-black font-mono text-slate-900">
              {tankCapacityLiters * tankCount} Lít
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              ({tankCount} bình × {tankCapacityLiters}L)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 break-words whitespace-normal">
            {selectedPlotLabel
              ? `Áp dụng trên: ${selectedPlotLabel}`
              : 'Chưa chọn thửa đất (chỉ kiểm tra hóa lý giữa các thuốc).'}
          </div>
        </div>
      </div>

      {/* Reaction Equation Cards OR Clear Safe Confirmation */}
      {result.warnings.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-black text-xs text-slate-900 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-rose-600" />
              <span>Chi tiết Phản ứng &amp; Cảnh báo Tương tác ({result.warnings.length})</span>
            </h4>
            {severity === 'PROHIBITED' && (
              <button
                type="button"
                onClick={onRemoveProhibitedItems}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black text-[11px] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa thuốc cấm khỏi cốc ngay</span>
              </button>
            )}
          </div>

          <div className="p-3.5 space-y-2.5">
            {result.warnings.map((w, idx) => {
              const isRed = w.severity === 'PROHIBITED' || w.severity === 'CRITICAL_CONFLICT';
              return (
                <div
                  key={`${w.rule_code}-${idx}`}
                  className={`p-3.5 rounded-xl border-l-4 border space-y-2 break-words whitespace-normal ${
                    isRed
                      ? 'bg-rose-50/70 border-rose-200 border-l-rose-600'
                      : 'bg-amber-50/70 border-amber-200 border-l-amber-500'
                  }`}
                >
                  {/* Visual Chemical Reaction Equation Pill */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {w.pair && w.pair.length >= 2 ? (
                        <>
                          <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-black text-slate-900 text-[11.5px]">
                            {w.pair[0]}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-black ${
                              isRed ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                            }`}
                          >
                            {w.is_temporal ? <Clock className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                            <span>{w.is_temporal ? 'XUNG ĐỘT THỜI GIAN' : isRed ? 'KỴ MẠNH' : 'LƯU Ý'}</span>
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-black text-slate-900 text-[11.5px]">
                            {w.pair[1]}
                          </span>
                        </>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 font-black text-rose-900 text-[11.5px]">
                          {w.pair?.[0] || 'Cảnh báo công thức'}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] font-bold text-slate-500 bg-white/80 px-2 py-0.5 rounded border border-slate-200">
                      {w.rule_code}
                    </span>
                  </div>

                  {/* Plain-Vietnamese Explanation */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11.5px]">
                    <div className="p-2.5 rounded-lg bg-white/90 border border-slate-200/80">
                      <span className="text-[10px] font-black uppercase text-rose-700 block mb-0.5">
                        Hiện tượng / Rủi ro xảy ra
                      </span>
                      <p className="text-slate-900 font-semibold leading-relaxed">{w.reason}</p>
                    </div>
                    {w.recommendation && (
                      <div className="p-2.5 rounded-lg bg-white/90 border border-emerald-200/80">
                        <span className="text-[10px] font-black uppercase text-emerald-700 block mb-0.5">
                          Cách xử lý an toàn cho bà con
                        </span>
                        <p className="text-slate-800 font-medium leading-relaxed">{w.recommendation}</p>
                      </div>
                    )}
                  </div>

                  {w.source_reference && (
                    <div className="text-[10.5px] text-slate-500 font-medium">
                      Căn cứ: <strong className="text-slate-700">{w.source_reference}</strong>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Smart 2-Tank Split Visual Recommendation */}
            {splitSuggestion && (
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-300 space-y-2">
                <div className="font-black text-emerald-950 text-xs flex items-center gap-1.5">
                  <Split className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Gợi ý Tách thành 2 Bình phun riêng để xử lý an toàn</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px]">
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                    <span className="font-mono text-[10px] font-black text-emerald-700 block mb-1">
                      BÌNH PHUN #1 (LẦN 1)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {splitSuggestion.tankA.map((name) => (
                        <span
                          key={name}
                          className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-950 font-bold"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-sky-200">
                    <span className="font-mono text-[10px] font-black text-sky-700 block mb-1">
                      BÌNH PHUN #2 (TÁCH RIÊNG / PHUN CÁCH NGÀY)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {splitSuggestion.tankB.map((name) => (
                        <span
                          key={name}
                          className="px-2 py-0.5 rounded-lg bg-sky-100 text-sky-950 font-bold"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-300 flex flex-wrap items-center gap-3 text-emerald-950">
          <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
          <div className="space-y-0.5 flex-1 min-w-0">
            <div className="font-black text-xs">
              Hỗn hợp đạt chuẩn An toàn Phối trộn — Không ghi nhận phản ứng tương kỵ!
            </div>
            <p className="text-[11.5px] text-emerald-900 leading-relaxed">
              Không có hoạt chất thuộc Danh mục Cấm • Không phát hiện kết tủa hóa học, cháy lá hay diệt vi sinh • Hãy đổ nước 1/2 bình và lần lượt cho thuốc theo đúng thứ tự W-A-L-E-S ở buồng thí nghiệm phía trên.
            </p>
          </div>
        </div>
      )}

      {/* Resolved Active Ingredients & Dose/Ha Sanity Spec Table */}
      {result.resolved_items && result.resolved_items.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h4 className="font-black text-xs text-slate-900 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4 text-emerald-700" />
              <span>Hồ sơ Kỹ thuật Hoạt chất trong Cốc thí nghiệm ({result.resolved_items.length})</span>
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-[10.5px] uppercase">
                  <th className="py-2.5 px-3 font-black">Vật tư / Hoạt chất chuẩn</th>
                  <th className="py-2.5 px-3 font-black">Dạng thuốc &amp; Kháng</th>
                  <th className="py-2.5 px-3 font-black">Đặc tính Tương kỵ</th>
                  <th className="py-2.5 px-3 font-black text-center">PHI chuẩn</th>
                  {doseMetrics.length > 0 && <th className="py-2.5 px-3 font-black">Đánh giá Liều/ha</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.resolved_items.map((item, idx) => {
                  const metric = doseMetrics.find(
                    (m) => m.material_name.toLowerCase() === item.material_name.toLowerCase()
                  );
                  const ratio = metric?.max_ratio ?? null;
                  return (
                    <tr key={`${item.material_name}-${idx}`} className="align-top hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 break-words whitespace-normal">
                        <div className="font-black text-slate-900">{item.material_name}</div>
                        {item.active_ingredient && item.active_ingredient !== item.material_name && (
                          <div className="text-[10.5px] text-slate-500">Hoạt chất: {item.active_ingredient}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono font-bold text-[10.5px] text-slate-800">
                            {item.formulation || 'N/A'}
                          </span>
                          {item.resistance_group && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 font-mono font-bold text-[10.5px] text-sky-900">
                              {item.resistance_group}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 break-words whitespace-normal">
                        {item.compatibility_tags && item.compatibility_tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {item.compatibility_tags.map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10.5px] font-semibold"
                              >
                                {getTagVietnameseLabel(tag)}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10.5px]">Chưa gắn nhãn đặc tính</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="font-mono font-black px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                          {item.server_phi_days} ngày
                        </span>
                      </td>
                      {doseMetrics.length > 0 && (
                        <td className="py-2.5 px-3 break-words whitespace-normal">
                          {metric ? (
                            <div className="space-y-1">
                              <div className="font-mono font-bold text-[11px] text-slate-900">
                                {metric.implied_rate_per_ha} {metric.dose_unit}{' '}
                                <span className="text-slate-400 font-normal">
                                  (chuẩn {metric.recommended_min ?? 0}–{metric.recommended_max})
                                </span>
                              </div>
                              {ratio != null && (
                                <div className="flex items-center gap-1.5">
                                  <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden max-w-[110px]">
                                    <div
                                      className={`h-full rounded-full ${
                                        ratio > 1.5
                                          ? 'bg-rose-600'
                                          : ratio > 1.0
                                          ? 'bg-amber-500'
                                          : 'bg-emerald-600'
                                      }`}
                                      style={{ width: `${Math.min(100, Math.round(ratio * 65))}%` }}
                                    />
                                  </div>
                                  <span
                                    className={`text-[10px] font-mono font-black ${
                                      ratio > 1.5
                                        ? 'text-rose-700'
                                        : ratio > 1.0
                                        ? 'text-amber-700'
                                        : 'text-emerald-700'
                                    }`}
                                  >
                                    {ratio}× trần
                                  </span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[10.5px]">Theo nhãn NSX</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Actionable Footer: 3-mode Mixing Guide Export (R-SYS-011 — Phương án A: tách bạch quản trị/kỹ sư & xã viên thực địa) */}
      {severity !== 'PROHIBITED' && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="text-emerald-950 break-words whitespace-normal flex-1 min-w-[240px]">
            <strong className="block text-xs">
              Phiếu Hướng dẫn Pha bình cho Xã viên — PHI {effectiveMaxPhi} ngày (Hái an toàn từ {formattedSafeDate})
            </strong>
            <span className="text-[11px] text-emerald-800">
              In trực tiếp hoặc tải PDF / Excel để gửi cho xã viên mang ra vườn pha theo đúng thứ tự W-A-L-E-S (thí nghiệm không ghi vào sổ Nhật ký).
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canManageCoop && onOpenSaveRecipe && (severity === 'SAFE' || severity === 'CAUTION') && (
              <button
                type="button"
                onClick={onOpenSaveRecipe}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition"
              >
                <BookMarked className="w-3.5 h-3.5 text-emerald-400" />
                <span>Lưu thành Công thức Chuẩn HTX</span>
              </button>
            )}
            <button
              type="button"
              onClick={onPrintGuide}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/70 border border-emerald-300 text-emerald-950 font-bold text-xs cursor-pointer transition"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-700" />
              <span>In Phiếu pha</span>
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={onExportPdfGuide}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50 transition"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{isExportingPdf ? 'Đang tạo PDF...' : 'Tải PDF (.pdf)'}</span>
            </button>
            <button
              type="button"
              onClick={onExportExcelGuide}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/70 border border-emerald-300 text-emerald-950 font-bold text-xs cursor-pointer transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Tải Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
