import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Keyboard,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import type { IcsPolicyConfig, IcsRiskTier } from '@/types/agriculture';
import type { IcsStatusFilter } from '../useFarmingLogsPageData';

interface IcsUnifiedCommandStripProps {
  totalActiveCount: number;
  verifiedCount: number;
  pendingCount: number;
  redPending: number;
  yellowPending: number;
  greenPending: number;
  rejectedCount: number;
  icsStatusFilter: IcsStatusFilter;
  riskTierFilter: 'ALL' | IcsRiskTier;
  onSelectQuickPill: (status: IcsStatusFilter, tier: 'ALL' | IcsRiskTier) => void;
  policy?: IcsPolicyConfig | null;
  onOpenPolicyDrawer: () => void;
  canEditPolicy: boolean;
}

export const IcsUnifiedCommandStrip: React.FC<IcsUnifiedCommandStripProps> = ({
  totalActiveCount,
  verifiedCount,
  pendingCount,
  redPending,
  yellowPending,
  greenPending,
  rejectedCount,
  icsStatusFilter,
  riskTierFilter,
  onSelectQuickPill,
  policy,
  onOpenPolicyDrawer,
  canEditPolicy,
}) => {
  const progressPct = totalActiveCount > 0 ? Math.round((verifiedCount / totalActiveCount) * 100) : 100;

  const isPendingAllActive = icsStatusFilter === 'SUBMITTED' && riskTierFilter === 'ALL';
  const isRedActive = icsStatusFilter === 'SUBMITTED' && riskTierFilter === 'RED';
  const isYellowActive = icsStatusFilter === 'SUBMITTED' && riskTierFilter === 'YELLOW';
  const isGreenActive = icsStatusFilter === 'SUBMITTED' && riskTierFilter === 'GREEN';
  const isRejectedActive = icsStatusFilter === 'REJECTED' && riskTierFilter === 'ALL';
  const isAllActive = icsStatusFilter === 'ALL' && riskTierFilter === 'ALL';

  const gpsTol = policy?.gps_tolerance_meters ?? 50;
  const gpsRed = policy?.gps_red_escalation_meters ?? 150;
  const graceH = policy?.backdate_grace_hours ?? 48;
  const redH = policy?.backdate_red_escalation_hours ?? 144;

  return (
    <div className="sticky top-2 z-20 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md p-3.5 shadow-sm space-y-3">
      {/* Row 1: Tiến độ & Nút cấu hình ngưỡng động */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-[240px] flex-1">
          <div className="space-y-1 flex-1 max-w-md">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-black text-slate-900">
                Bàn Hậu Kiểm ICS (Kiểm duyệt từng phiếu 100%)
              </span>
              <span className="font-mono font-black text-emerald-700">
                {verifiedCount}/{totalActiveCount} đã duyệt ({progressPct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200/80">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[10.5px] text-slate-600 font-semibold">
            <Keyboard className="w-3.5 h-3.5 text-slate-500" />
            <span>
              <strong>↑/↓</strong> chọn • <strong>A</strong> duyệt &amp; tiếp • <strong>R</strong> từ chối •{' '}
              <strong>Z</strong> zoom ảnh
            </span>
          </span>

          <button
            type="button"
            onClick={onOpenPolicyDrawer}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-400 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            title={
              canEditPolicy
                ? 'Chỉnh sửa ngưỡng phân luồng Xanh / Vàng / Đỏ của HTX'
                : 'Xem ngưỡng phân luồng đang áp dụng tại HTX'
            }
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              Ngưỡng: GPS ≤{gpsTol}/{gpsRed}m • Hạn ≤{graceH}/{redH}h
            </span>
          </button>
        </div>
      </div>

      {/* Row 2: Bộ lọc 1 chạm phân luồng gợi ý */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
        <button
          type="button"
          onClick={() => onSelectQuickPill('SUBMITTED', 'ALL')}
          className={`px-3 py-1.5 rounded-xl border inline-flex items-center gap-1.5 transition cursor-pointer ${
            isPendingAllActive
              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Cần duyệt ({pendingCount})</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectQuickPill('SUBMITTED', 'RED')}
          className={`px-3 py-1.5 rounded-xl border inline-flex items-center gap-1.5 transition cursor-pointer ${
            isRedActive
              ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
              : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Luồng Đỏ ({redPending})</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectQuickPill('SUBMITTED', 'YELLOW')}
          className={`px-3 py-1.5 rounded-xl border inline-flex items-center gap-1.5 transition cursor-pointer ${
            isYellowActive
              ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs'
              : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-200'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Luồng Vàng ({yellowPending})</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectQuickPill('SUBMITTED', 'GREEN')}
          className={`px-3 py-1.5 rounded-xl border inline-flex items-center gap-1.5 transition cursor-pointer ${
            isGreenActive
              ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Luồng Xanh ({greenPending})</span>
        </button>

        {rejectedCount > 0 && (
          <button
            type="button"
            onClick={() => onSelectQuickPill('REJECTED', 'ALL')}
            className={`px-3 py-1.5 rounded-xl border inline-flex items-center gap-1.5 transition cursor-pointer ${
              isRejectedActive
                ? 'bg-rose-800 text-white border-rose-900 shadow-xs'
                : 'bg-white hover:bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Đã trả về ({rejectedCount})</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectQuickPill('ALL', 'ALL')}
          className={`px-3 py-1.5 rounded-xl border transition cursor-pointer ${
            isAllActive
              ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs'
              : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
          }`}
        >
          Tất cả ({totalActiveCount})
        </button>
      </div>
    </div>
  );
};
