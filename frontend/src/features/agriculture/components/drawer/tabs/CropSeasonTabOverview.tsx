import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CropSeason, fetchSeasonSupplyDemand, SupplyDemandBalance } from '@/services/cropSeasonApi';
import { fetchCrops } from '@/services/cropApi';
import type { CropItem } from '@/types/agriculture';
import { DataFieldRow } from '@/components/common/DataFieldRow';
import { formatDate } from '@/utils/formatters';
import {
  Sprout,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Building2,
  FileCheck,
  Printer,
  Sparkles,
  Info,
} from 'lucide-react';

interface CropSeasonTabOverviewProps {
  season: CropSeason;
  onOpenPrintModal?: () => void;
  onTransitionStatus?: (season: CropSeason, nextStatus: 'ACTIVE' | 'HARVESTING' | 'CANCELLED') => void;
  isTransitioning?: boolean;
}

function buildDynamicStages(totalDays: number, firstHarvestDay: number) {
  const safeTotal = Math.max(10, totalDays);
  const safeHarvest = Math.max(5, Math.min(safeTotal - 1, firstHarvestDay));
  const d1 = Math.max(3, Math.round(safeHarvest * 0.3));
  const d2 = Math.max(d1 + 3, Math.round(safeHarvest * 0.7));

  return [
    {
      stage: 1,
      name: '1. Ươm cây con & Bén rễ',
      range: `Ngày 1 - ${d1}`,
      minDay: 1,
      maxDay: d1,
      desc: 'Gieo hạt, kích thích hệ rễ phát triển, tưới dinh dưỡng nhẹ và phòng trừ lở cổ rễ.',
      badgeCls: 'bg-emerald-100 text-emerald-800',
    },
    {
      stage: 2,
      name: '2. Sinh dưỡng thân lá & Tạo tán',
      range: `Ngày ${d1 + 1} - ${d2}`,
      minDay: d1 + 1,
      maxDay: d2,
      desc: 'Tỉa cành tạo tán, giăng dây đỡ, cân đối đạm & lân hữu cơ/sinh học giúp thân khỏe.',
      badgeCls: 'bg-teal-100 text-teal-800',
    },
    {
      stage: 3,
      name: '3. Ra hoa & Đậu quả lớn',
      range: `Ngày ${d2 + 1} - ${safeHarvest}`,
      minDay: d2 + 1,
      maxDay: safeHarvest,
      desc: 'Bổ sung Canxi-Bo chống nứt trái, tăng Kali nâng độ ngọt, ưu tiên thiên địch IPM.',
      badgeCls: 'bg-amber-100 text-amber-800',
    },
    {
      stage: 4,
      name: '4. Thu hoạch rộ & Kiểm soát PHI',
      range: `Ngày ${safeHarvest + 1} - ${safeTotal}`,
      minDay: safeHarvest + 1,
      maxDay: safeTotal,
      desc: 'Thu hái định kỳ, kiểm soát nghiêm ngặt thời gian cách ly thuốc BVTV (PHI) trước khi cắt.',
      badgeCls: 'bg-blue-100 text-blue-800',
    },
  ];
}

export const CropSeasonTabOverview: React.FC<CropSeasonTabOverviewProps> = ({
  season,
  onOpenPrintModal,
  onTransitionStatus,
  isTransitioning = false,
}) => {
  const startDate = new Date(season.start_date);
  const endDate = new Date(season.expected_end_date);
  const actualEndDate = season.actual_end_date ? new Date(season.actual_end_date) : null;
  const now = new Date();

  const totalDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 3600 * 24)));
  const isPlanned = season.status === 'PLANNED';
  const isCancelled = season.status === 'CANCELLED';
  const isCompleted = season.status === 'COMPLETED';
  const isHarvesting = season.status === 'HARVESTING';
  const hasStartedByDate = !Number.isNaN(startDate.getTime()) && now.getTime() >= startDate.getTime();
  const isPastExpected = !Number.isNaN(endDate.getTime()) && now.getTime() >= endDate.getTime();

  const { data: crops = [] } = useQuery<CropItem[]>({
    queryKey: ['crops'],
    queryFn: () => fetchCrops(),
  });

  const matchedCrop = crops.find(
    (c) =>
      season.crop &&
      (c.name.toLowerCase().includes(season.crop.toLowerCase()) ||
        season.crop.toLowerCase().includes(c.name.toLowerCase()))
  );
  const refFirstHarvest = matchedCrop?.days_to_first_harvest ?? Math.round(totalDays * 0.6);
  const stages = buildDynamicStages(totalDays, refFirstHarvest);

  // Tuổi cây nông học thực tế
  let currentAgeDays: number;
  if (isPlanned) {
    currentAgeDays = 0;
  } else if (actualEndDate && !Number.isNaN(actualEndDate.getTime())) {
    const actualElapsed = Math.ceil((actualEndDate.getTime() - startDate.getTime()) / (1000 * 3600 * 24));
    currentAgeDays = Math.max(1, Math.min(totalDays, actualElapsed));
  } else if (isCompleted || isPastExpected) {
    currentAgeDays = totalDays;
  } else {
    const daysElapsed = Math.max(0, Math.ceil((now.getTime() - startDate.getTime()) / (1000 * 3600 * 24)));
    currentAgeDays = Math.max(1, Math.min(totalDays, daysElapsed));
  }

  // Xác định giai đoạn hiện tại theo khung ngày động
  const foundStageIdx =
    isPlanned || isCancelled
      ? -1
      : stages.findIndex((s) => currentAgeDays >= s.minDay && currentAgeDays <= s.maxDay);
  const currentStageIndex =
    isPlanned || isCancelled ? -1 : foundStageIdx >= 0 ? foundStageIdx : stages.length - 1;

  // Lấy dữ liệu cân đối cung cầu hợp đồng bao tiêu
  const { data: balance } = useQuery<SupplyDemandBalance>({
    queryKey: ['seasonSupplyDemand', season.id],
    queryFn: () => fetchSeasonSupplyDemand(season.id),
    enabled: !!season.id,
  });

  const handlePrintProtocol = () => {
    if (onOpenPrintModal) {
      onOpenPrintModal();
    } else {
      window.print();
    }
  };

  const daysUntilStart = Math.max(0, Math.ceil((startDate.getTime() - now.getTime()) / (1000 * 3600 * 24)));
  const isReadyForHarvestTransition =
    season.status === 'ACTIVE' && (currentStageIndex >= 3 || isPastExpected || (balance?.total_actual_harvested_kg ?? 0) > 0);

  return (
    <div className="space-y-4">
      {/* 0. CẢNH BÁO CHUYỂN TIẾP GIAI ĐOẠN & TRẠNG THÁI MÙA VỤ */}
      {isPlanned && hasStartedByDate && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Cảnh báo chuyển tiếp giai đoạn: Đã đến ngày xuống giống!</p>
              <p className="text-[11.5px] text-amber-800 mt-0.5">
                Mùa vụ dự kiến bắt đầu từ {formatDate(season.start_date)} nhưng vẫn đang ở trạng thái <strong>Chưa bắt đầu (PLANNED)</strong>. Cần kích hoạt sang <strong>Đang diễn ra (ACTIVE)</strong> để ghi nhận tiến độ sinh trưởng.
              </p>
            </div>
          </div>
          {onTransitionStatus && (
            <button
              type="button"
              disabled={isTransitioning}
              onClick={() => onTransitionStatus(season, 'ACTIVE')}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isTransitioning ? 'Đang kích hoạt...' : 'Bắt đầu vụ ngay'}
            </button>
          )}
        </div>
      )}

      {isPlanned && !hasStartedByDate && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <strong>Kế hoạch chờ khởi chạy:</strong> Còn <strong>{daysUntilStart} ngày</strong> nữa đến ngày xuống giống ({formatDate(season.start_date)}). Hãy hoàn tất giao khoán thửa đất và lập dự toán vật tư (BOM) trước khi kích hoạt.
          </div>
        </div>
      )}

      {isReadyForHarvestTransition && (
        <div
          role="alert"
          className="rounded-2xl border border-blue-300 bg-blue-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Cảnh báo chuyển tiếp giai đoạn: Chu kỳ bước vào Thu hoạch rộ &amp; Kiểm soát PHI</p>
              <p className="text-[11.5px] text-blue-800 mt-0.5">
                Cây trồng đã đạt giai đoạn thu hoạch (hoặc đã phát sinh lệnh thu hoạch). Vui lòng rà soát thời gian cách ly thuốc BVTV (PHI) và chuyển mùa vụ sang trạng thái <strong>Đang thu hoạch (HARVESTING)</strong>.
              </p>
            </div>
          </div>
          {onTransitionStatus && (
            <button
              type="button"
              disabled={isTransitioning}
              onClick={() => onTransitionStatus(season, 'HARVESTING')}
              className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isTransitioning ? 'Đang chuyển...' : 'Chuyển sang Thu hoạch'}
            </button>
          )}
        </div>
      )}

      {(season.status === 'ACTIVE' || isHarvesting) && isPastExpected && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 flex items-start gap-2.5 text-xs text-rose-900"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Cảnh báo quá hạn kết thúc dự kiến:</strong> Đã qua ngày dự kiến kết thúc ({formatDate(season.expected_end_date)}). Vui lòng hoàn tất thu hoạch, đối soát vật tư (Mẫu 02-VT) và thực hiện <strong>Đóng &amp; Khóa sổ vụ</strong>.
          </div>
        </div>
      )}

      {(isCompleted || isCancelled) && (
        <div className="rounded-2xl border border-slate-300 bg-slate-100 p-3.5 flex items-start gap-2.5 text-xs text-slate-700">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <div>
            Mùa vụ đang ở trạng thái <strong>{isCompleted ? 'Đã kết thúc (COMPLETED)' : 'Đã hủy (CANCELLED)'}</strong> — Toàn bộ thông tin kế hoạch, phân bổ thửa đất và BOM được khóa chỉ đọc để bảo toàn dữ liệu quyết toán.
          </div>
        </div>
      )}
      {/* 1. THẺ CÂN ĐỐI HỢP ĐỒNG BAO TIÊU (SUPPLY-DEMAND BALANCE) */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white shadow-md relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700/80">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Cân đối Hợp đồng Bao tiêu &amp; Hạn mức PUC OCOP
            </span>
          </div>

          {balance?.anomaly_high_yield ? (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Cảnh báo: Sản lượng vượt 125% mức cam kết (Nghi vấn ngoài vùng)
            </span>
          ) : balance?.is_shortage ? (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Thiếu hụt sản lượng cam kết ({Math.abs(balance.commitment_gap_kg).toLocaleString()} kg)
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Đảm bảo nguồn cung ứng hợp đồng siêu thị
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3.5 text-xs">
          <div>
            <span className="text-[11px] text-slate-400 block mb-0.5">Đối tác &amp; Mã đóng gói PHC</span>
            <div className="font-bold text-white text-sm">
              {balance?.buyer_name || season.buyer_contract_info?.buyer_name || 'Chưa thiết lập hợp đồng'}
            </div>
            <span className="text-[11px] font-mono text-emerald-400 block mt-0.5">
              Mã PHC: {balance?.phc_code || season.buyer_contract_info?.phc_code || '—'}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-slate-400 block mb-0.5">Hợp đồng Siêu thị vs Cam kết Xã viên</span>
            <div className="font-mono text-sm font-bold text-white">
              HĐ: {Number(balance?.buyer_contract_quantity_kg || season.puc_quota_kg || 0).toLocaleString()} kg
            </div>
            <span className="text-[11px] font-mono text-teal-300 block mt-0.5">
              Xã viên ký: {Number(balance?.total_committed_quantity_kg || 0).toLocaleString()} kg ({balance?.commitment_coverage_percent || 0}%)
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
              <span>Tiến độ giao nộp thực tế</span>
              <span className="font-bold font-mono text-emerald-400">
                {balance?.fulfillment_rate_percent || 0}%
              </span>
            </div>
            <div className="w-full bg-slate-700 rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, balance?.fulfillment_rate_percent || 0)}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-slate-300 block mt-1">
              Đã thu: {Number(balance?.total_actual_harvested_kg || 0).toLocaleString()} kg
            </span>
          </div>
        </div>
      </div>

      {/* 2. BỘ ĐẾM 4 GIAI ĐOẠN SINH TRƯỞNG VIETGAP (CROP STAGES TRACKER) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-emerald-700" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Phác đồ Sinh trưởng 4 Giai đoạn VietGAP ({totalDays} Ngày)
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-emerald-50 text-emerald-800 border border-emerald-200">
              {isCompleted
                ? `Tuổi cây khi thu hoạch: ${currentAgeDays}/${totalDays} ngày`
                : isPastExpected
                ? `Tuổi cây: ${currentAgeDays}/${totalDays} ngày (Hết chu kỳ vụ)`
                : `Tuổi cây: ${currentAgeDays}/${totalDays} ngày`}
            </span>
            <button
              type="button"
              onClick={handlePrintProtocol}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer whitespace-nowrap"
              title="In phác đồ kỹ thuật cho xã viên"
            >
              <Printer className="w-3.5 h-3.5" />
              In phác đồ
            </button>
          </div>
        </div>

        {/* 4 Stages Grid (2x2 readable layout, no text truncation) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {stages.map((st, idx) => {
            const isCurrent = !isPlanned && !isCancelled && idx === currentStageIndex && !isCompleted && !isPastExpected;
            const isPassed = !isPlanned && !isCancelled && (isCompleted || isPastExpected || idx < currentStageIndex);

            return (
              <div
                key={st.stage}
                className={`p-3.5 rounded-xl border transition-all ${
                  isCurrent
                    ? 'border-emerald-500 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-500/20'
                    : isPassed
                    ? 'border-slate-200 bg-slate-50 text-slate-700'
                    : 'border-slate-200/60 bg-white text-slate-400 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${st.badgeCls}`}>
                    {st.range}
                  </span>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-700 whitespace-nowrap">
                      <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                      </span>
                      Đang thực hiện
                    </span>
                  )}
                  {isPassed && !isCurrent && (
                    <span className="text-[11px] font-bold text-emerald-700 whitespace-nowrap">✓ Đã qua</span>
                  )}
                </div>

                <div className="font-bold text-xs text-slate-900 mb-1">
                  {st.name}
                </div>
                <p className="text-[11.5px] text-slate-600 leading-relaxed whitespace-normal break-words">
                  {st.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. CARD: THÔNG TIN QUY HOẠCH CHI TIẾT */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
          <span>Thông tin quy hoạch sản xuất</span>
          <span className="text-[11px] font-mono text-slate-400 font-normal">
            Mã vùng: {season.unit_code || season.production_unit_id}
          </span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow label="Tên mùa vụ" value={season.name} highlight />
          <DataFieldRow label="Cây trồng / Giống cây" value={season.crop} highlight />
          <DataFieldRow
            label="Vùng sản xuất liên kết"
            value={season.unit_name || season.production_unit_id}
          />
          <DataFieldRow
            label="Mã vùng cấp phép (PUC)"
            value={season.unit_code || 'Chưa cấp mã PUC'}
            isMono
          />
          <DataFieldRow
            label="Nguồn gốc hạt giống F1"
            value={season.seed_supplier || '—'}
          />
          <DataFieldRow
            label="Hạn mức cấp phép PUC"
            value={season.puc_quota_kg ? `${Number(season.puc_quota_kg).toLocaleString()} kg` : 'Theo năng suất sinh học'}
            isMono
          />
          <DataFieldRow
            label="Trạng thái sổ nhật ký"
            value={
              season.logbook_status === 'FROZEN_ARCHIVED'
                ? 'Đã khóa sổ đóng băng (Merkle SHA-256)'
                : 'Đang mở ghi chép nhật ký VietGAP'
            }
          />
          <DataFieldRow
            label="Trạng thái chu kỳ"
            value={
              season.status === 'ACTIVE'
                ? 'Đang chăm sóc tích cực'
                : season.status === 'HARVESTING'
                ? 'Đang trong giai đoạn thu hoạch rộ 🍇'
                : season.status === 'COMPLETED'
                ? 'Đã hoàn tất vụ mùa'
                : season.status
            }
          />
        </div>
      </div>

      {/* 4. CARD: THỜI GIAN BIỂU */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 pb-3 mb-2 border-b border-slate-100">
          Thời gian biểu &amp; Chu kỳ sinh trưởng
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1">
          <DataFieldRow
            label="Ngày bắt đầu xuống giống"
            value={formatDate(season.start_date)}
            isMono
          />
          <DataFieldRow
            label="Ngày dự kiến kết thúc vụ"
            value={formatDate(season.expected_end_date)}
            isMono
          />
          <DataFieldRow
            label="Thời gian sinh trưởng kế hoạch"
            value={`${totalDays} ngày (~ ${(totalDays / 30).toFixed(1)} tháng)`}
            isMono
            highlight
          />
          <DataFieldRow
            label="Ngày kết thúc thực tế"
            value={season.actual_end_date ? formatDate(season.actual_end_date) : 'Đang diễn ra'}
            isMono
          />
        </div>
      </div>
    </div>
  );
};
