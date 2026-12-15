import React from 'react';
import {
  FileSpreadsheet,
  Calendar,
  AlertTriangle,
  Smartphone,
  Loader2,
  BookOpen,
  Droplets,
  ShieldAlert,
  Wheat,
  Scale,
  ListOrdered,
  Printer,
  Columns2,
  CheckCheck,
} from 'lucide-react';
import type { CropSeason } from '@/services/cropSeasonApi';
import type { LogbookTabKey } from '../../pages/FarmingLogsPage';
import type { AnomalyFilter, IcsStatusFilter } from './useFarmingLogsPageData';

interface IcsSummary {
  pendingCount: number;
  greenPending?: number;
  yellowPending?: number;
  redPending?: number;
  rejectedCount?: number;
  backdatedCount: number;
  gpsUnverifiedCount: number;
  duplicatePhotoCount?: number;
  conflictCount?: number;
  anomalyCount: number;
}

interface FarmingLogsHeaderBarProps {
  seasons: CropSeason[];
  selectedSeasonId: string;
  onSelectSeasonId: (id: string) => void;
  onNavigateFieldEntry: () => void;
  onOpenDossierModal: () => void;
  onExportExcel: () => void;
  isExporting: boolean;
  isSeasonReadOnly?: boolean;
  icsSummary: IcsSummary;
  activeTab: LogbookTabKey;
  onSelectTab: (tab: LogbookTabKey) => void;
  totalLogsCount: number;
  onQuickFilterPending: () => void;
  onQuickFilterAnomalies: () => void;
  onQuickFilterTier?: (tier: 'RED' | 'YELLOW' | 'GREEN') => void;
  onQuickFilterRejected?: () => void;
  onOpenSplitView?: () => void;
  onOpenGreenBatch?: () => void;
}

export type { AnomalyFilter, IcsStatusFilter };

export const FarmingLogsHeaderBar: React.FC<FarmingLogsHeaderBarProps> = ({
  seasons,
  selectedSeasonId,
  onSelectSeasonId,
  onNavigateFieldEntry,
  onOpenDossierModal,
  onExportExcel,
  isExporting,
  isSeasonReadOnly = false,
  icsSummary,
  activeTab,
  onSelectTab,
  totalLogsCount,
  onQuickFilterPending,
  onQuickFilterAnomalies,
  onQuickFilterTier,
  onQuickFilterRejected,
  onOpenSplitView,
  onOpenGreenBatch,
}) => {
  return (
    <>
      {/* 1. Header with Title & Action Buttons */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-200">
            <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
            <span>Sổ Nhật Ký Canh Tác Điện Tử Chuẩn VietGAP &amp; OCOP</span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
            Sổ Nhật Ký Mùa Vụ Số (Digital Season Logbook)
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-medium">
            Tuân thủ VietGAP TCVN 11892-1:2017 • Nghị định 38/2026/NĐ-CP • TCVN 12850:2019 • Quản trị cách ly PHI &amp; Merkle Root SHA-256
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-2xl border border-slate-200">
            <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
            <select
              value={selectedSeasonId}
              onChange={(e) => onSelectSeasonId(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.crop})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onNavigateFieldEntry}
            className="min-h-[44px] shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2.5 text-xs font-extrabold text-emerald-800 shadow-2xs transition active:scale-95 cursor-pointer"
            title="Mở giao diện ghi nhật ký nhanh ngoài vườn dành cho xã viên"
          >
            <Smartphone className="w-4 h-4 text-emerald-700" />
            <span>Ghi Nhật Ký Ngoài Đồng</span>
          </button>

          <button
            type="button"
            onClick={onOpenDossierModal}
            className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer"
            title="Mở toàn bộ hồ sơ sổ nhật ký canh tác A4 chuẩn công vụ (TCVN 11892-1:2017) để in hoặc tải PDF/Excel"
          >
            <Printer className="w-4 h-4" />
            <span>Hồ Sơ VietGAP A4</span>
          </button>

          <button
            onClick={onExportExcel}
            disabled={isExporting}
            className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition cursor-pointer disabled:opacity-50"
            title="Xuất dữ liệu VietGAP sang file Excel"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            )}
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {/* Banner Cảnh báo & Phân luồng Hậu kiểm ICS nổi bật ngay đầu trang */}
      {(icsSummary.pendingCount > 0 || icsSummary.anomalyCount > 0 || (icsSummary.rejectedCount ?? 0) > 0) && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 px-4 py-3.5 space-y-2.5 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-amber-950 min-w-0 flex-1">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="break-words whitespace-normal">
                <span className="font-black">Bàn Hậu kiểm Nội bộ ICS (Phễu 3 Luồng): </span>
                {icsSummary.pendingCount > 0 && (
                  <span>
                    Có <strong className="text-amber-900">{icsSummary.pendingCount} nhật ký</strong> thực địa đang chờ thẩm định
                    {icsSummary.anomalyCount > 0 ? ' • ' : '.'}
                  </span>
                )}
                {icsSummary.anomalyCount > 0 && (
                  <span className="text-rose-800 font-semibold">
                    Phát hiện <strong>{icsSummary.anomalyCount} bản ghi bất thường</strong>
                    {(() => {
                      const parts: string[] = [];
                      if (icsSummary.backdatedCount > 0) parts.push(`${icsSummary.backdatedCount} ghi trễ > 48h`);
                      if (icsSummary.gpsUnverifiedCount > 0) parts.push(`${icsSummary.gpsUnverifiedCount} GPS lệch > 50m`);
                      if ((icsSummary.duplicatePhotoCount ?? 0) > 0) parts.push(`${icsSummary.duplicatePhotoCount} ảnh trùng SHA`);
                      if ((icsSummary.conflictCount ?? 0) > 0) parts.push(`${icsSummary.conflictCount} xung đột thuốc Đỏ`);
                      return parts.length > 0 ? ` (${parts.join(', ')}).` : '.';
                    })()}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onOpenSplitView && icsSummary.pendingCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenSplitView}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-[11.5px] inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Mở Soát Nhanh 2 Cột (Đỏ &rarr; Vàng)</span>
                </button>
              )}
              {!isSeasonReadOnly && onOpenGreenBatch && (icsSummary.greenPending ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={onOpenGreenBatch}
                  className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-[11.5px] inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Duyệt Lô Luồng Xanh ({icsSummary.greenPending})</span>
                </button>
              )}
              {icsSummary.pendingCount > 0 && (
                <button
                  type="button"
                  onClick={onQuickFilterPending}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11.5px] transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  Thẩm định {icsSummary.pendingCount} phiếu chờ
                </button>
              )}
              {icsSummary.anomalyCount > 0 && (
                <button
                  type="button"
                  onClick={onQuickFilterAnomalies}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11.5px] transition cursor-pointer shadow-2xs whitespace-nowrap"
                >
                  Lọc {icsSummary.anomalyCount} ca bất thường
                </button>
              )}
            </div>
          </div>

          {/* 4-Pill phân luồng bấm lọc nhanh 1 chạm */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-amber-200/80 text-[11px]">
            <span className="font-bold text-amber-900">Bấm chọn nhanh luồng:</span>
            <button
              type="button"
              onClick={() => (onQuickFilterTier ? onQuickFilterTier('RED') : onQuickFilterPending())}
              className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 border border-rose-300 text-rose-900 font-black transition cursor-pointer"
            >
              🔴 {icsSummary.redPending ?? 0} Luồng Đỏ (Rủi ro cao)
            </button>
            <button
              type="button"
              onClick={() => (onQuickFilterTier ? onQuickFilterTier('YELLOW') : onQuickFilterPending())}
              className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-black transition cursor-pointer"
            >
              🟡 {icsSummary.yellowPending ?? 0} Luồng Vàng (Phun thuốc / Ngoài DM)
            </button>
            <button
              type="button"
              onClick={() => (onQuickFilterTier ? onQuickFilterTier('GREEN') : onQuickFilterPending())}
              className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 font-black transition cursor-pointer"
            >
              🟢 {icsSummary.greenPending ?? 0} Luồng Xanh (Duyệt lô nhanh)
            </button>
            {(icsSummary.rejectedCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={onQuickFilterRejected || onQuickFilterPending}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-rose-300 text-rose-800 font-black transition cursor-pointer"
              >
                ❌ {icsSummary.rejectedCount} Đã trả về nông dân sửa
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Bar 7 Tab Chuẩn VietGAP */}
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-white p-2 rounded-2xl shadow-xs overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => onSelectTab('cover')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'cover'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>I. Bìa Sổ &amp; Đầu Vụ</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('fertigation')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'fertigation'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Droplets className="w-4 h-4" />
          <span>II. Sổ Dinh Dưỡng &amp; Fertigation</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('ipm')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'ipm'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>III. Sổ Dịch Hại &amp; BVTV (IPM)</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('harvests')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'harvests'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Wheat className="w-4 h-4" />
          <span>IV. Sổ Thu Hoạch Rải Vụ</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('reconciliation')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'reconciliation'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>V. Cân Bằng Kho &amp; Khóa Sổ</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('phi')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'phi' ? 'bg-rose-700 text-white shadow-xs' : 'text-rose-700 hover:bg-rose-50'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Bàn Giám Sát PHI</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('all_logs')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            activeTab === 'all_logs'
              ? 'bg-slate-800 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ListOrdered className="w-4 h-4" />
          <span>Hậu kiểm ICS &bull; Tất Cả Nhật Ký ({totalLogsCount})</span>
          {icsSummary.pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white">
              {icsSummary.pendingCount} chờ
            </span>
          )}
        </button>
      </div>
    </>
  );
};
