import React from 'react';
import { CheckCheck, Columns2, LayoutList, ShieldAlert, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { IcsRiskTier } from '@/types/agriculture';

interface IcsRiskLaneBarProps {
  riskTierFilter: 'ALL' | IcsRiskTier;
  onSelectTier: (tier: 'ALL' | IcsRiskTier) => void;
  counts: {
    allPending: number;
    greenPending: number;
    yellowPending: number;
    redPending: number;
  };
  splitViewEnabled: boolean;
  onToggleSplitView: () => void;
  onOpenBatchVerify: () => void;
  isSeasonReadOnly: boolean;
}

export const IcsRiskLaneBar: React.FC<IcsRiskLaneBarProps> = ({
  riskTierFilter,
  onSelectTier,
  counts,
  splitViewEnabled,
  onToggleSplitView,
  onOpenBatchVerify,
  isSeasonReadOnly,
}) => {
  return (
    <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-subtle space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
            Phễu Phân Luồng Hậu Kiểm ICS (Triage 3 Luồng)
          </h3>
          <p className="text-[11px] text-slate-500">
            Thuật toán chỉ sàng lọc &amp; xếp thứ tự ưu tiên để giảm tải — mọi quyết định Phê chuẩn / Từ chối đều do Kỹ sư trực tiếp kiểm duyệt.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isSeasonReadOnly && (
            <button
              type="button"
              disabled={counts.greenPending === 0}
              onClick={onOpenBatchVerify}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Duyệt nhanh Luồng Xanh ({counts.greenPending})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSplitView}
            className={`px-3.5 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              splitViewEnabled
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
            }`}
          >
            {splitViewEnabled ? <LayoutList className="w-4 h-4" /> : <Columns2 className="w-4 h-4" />}
            <span>{splitViewEnabled ? 'Xem dạng Bảng' : 'Chế độ Soát Nhanh 2 Cột'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => onSelectTier('ALL')}
          className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
            riskTierFilter === 'ALL'
              ? 'border-slate-800 bg-slate-50 text-slate-900 shadow-xs'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
          }`}
        >
          <div className="text-[10.5px] font-bold uppercase text-slate-500">Tất cả Luồng chờ duyệt</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{counts.allPending}</div>
          <div className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
            Hiển thị toàn bộ phiếu chờ (chọn trạng thái bên dưới nếu cần xem Đã duyệt/Từ chối)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTier('RED')}
          className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
            riskTierFilter === 'RED'
              ? 'border-rose-600 bg-rose-50 text-rose-950 shadow-xs'
              : 'border-rose-200 bg-rose-50/40 hover:bg-rose-50 text-rose-900'
          }`}
        >
          <div className="text-[10.5px] font-bold uppercase text-rose-700 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" /> Luồng Đỏ (Ưu tiên khẩn)
          </div>
          <div className="text-lg font-black text-rose-800 mt-0.5">{counts.redPending}</div>
          <div className="text-[10.5px] text-rose-700 mt-0.5 leading-snug">
            Trùng ảnh SHA / Lệch GPS &gt;50m / Xung đột thuốc &rarr; Soát kỹ &amp; Từ chối
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTier('YELLOW')}
          className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
            riskTierFilter === 'YELLOW'
              ? 'border-amber-500 bg-amber-50 text-amber-950 shadow-xs'
              : 'border-amber-200 bg-amber-50/40 hover:bg-amber-50 text-amber-900'
          }`}
        >
          <div className="text-[10.5px] font-bold uppercase text-amber-700 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Luồng Vàng (Cần rà soát)
          </div>
          <div className="text-lg font-black text-amber-800 mt-0.5">{counts.yellowPending}</div>
          <div className="text-[10.5px] text-amber-800 mt-0.5 leading-snug">
            Phun BVTV / Thuốc mua ngoài danh mục &rarr; Đối chiếu 2 cột &amp; Chuẩn hóa
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTier('GREEN')}
          className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
            riskTierFilter === 'GREEN'
              ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
              : 'border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="text-[10.5px] font-bold uppercase text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Luồng Xanh (Chuẩn duyệt lô)
          </div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">{counts.greenPending}</div>
          <div className="text-[10.5px] text-emerald-700 mt-0.5 leading-snug">
            Ít rủi ro cơ bản (đủ GPS &amp; ảnh) &rarr; Mở xem kiểm mẫu trực tiếp rồi duyệt theo lô
          </div>
        </button>
      </div>
    </div>
  );
};
