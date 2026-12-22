import React from 'react';
import { Users, Sprout, Warehouse, Coins, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Skeleton } from '@/components/ui/Skeleton';

interface DashboardStatCardsProps {
  activeMembersCount: number;
  totalMembersCount: number;
  pendingMembersCount: number;
  totalPlotArea: number;
  plotsCount: number;
  lowStockCount: number;
  totalReceivablesAmount?: number;
  pendingReceivablesCount?: number;
  canReadMembers?: boolean;
  canReadAgriculture?: boolean;
  canReadInventory?: boolean;
  canReadFinance?: boolean;
  isLoading?: boolean;
}

export const DashboardStatCards: React.FC<DashboardStatCardsProps> = ({
  activeMembersCount,
  totalMembersCount,
  pendingMembersCount,
  totalPlotArea,
  plotsCount,
  lowStockCount,
  totalReceivablesAmount = 0,
  pendingReceivablesCount = 0,
  canReadMembers = true,
  canReadAgriculture = true,
  canReadInventory = true,
  canReadFinance = true,
  isLoading = false,
}) => {
  const navigate = useNavigate();
  const visibleCount = [canReadMembers, canReadAgriculture, canReadInventory, canReadFinance].filter(Boolean).length;

  if (visibleCount === 0) {
    return null;
  }

  const gridCols =
    visibleCount === 1
      ? 'grid-cols-1 sm:grid-cols-1 lg:grid-cols-2'
      : visibleCount === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : visibleCount === 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  const cardBtnClass = 'text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg cursor-pointer';

  return (
    <div className={`grid ${gridCols} gap-3.5`}>
      {/* Card 1: Members */}
      {canReadMembers && (
        <div className="bg-white border border-[#e7e9ec] rounded-xl p-4 shadow-subtle flex items-start gap-3.5 hover:shadow-panel transition-all">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
            <Users className="w-5.5 h-5.5" aria-hidden="true" />
          </div>
          <button type="button" className={cardBtnClass} onClick={() => navigate('/members')}>
            <div className="text-[12px] text-slate-500 font-medium hover:text-emerald-700 transition-colors">
              Xã viên hoạt động
            </div>
            {isLoading ? (
              <div className="space-y-1.5 mt-1">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {activeMembersCount}{' '}
                  <span className="text-sm font-semibold text-slate-400">/ {totalMembersCount}</span>
                </div>
                <div className="text-[11.3px] text-slate-500 mt-0.5 font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  {pendingMembersCount} xã viên chờ duyệt
                </div>
              </>
            )}
          </button>
        </div>
      )}

      {/* Card 2: Zones */}
      {canReadAgriculture && (
        <div className="bg-white border border-[#e7e9ec] rounded-xl p-4 shadow-subtle flex items-start gap-3.5 hover:shadow-panel transition-all">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
            <Sprout className="w-5.5 h-5.5" aria-hidden="true" />
          </div>
          <button type="button" className={cardBtnClass} onClick={() => navigate('/agriculture/plots')}>
            <div className="text-[12px] text-slate-500 font-medium hover:text-blue-700 transition-colors">
              Diện tích vùng trồng
            </div>
            {isLoading ? (
              <div className="space-y-1.5 mt-1">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {totalPlotArea > 0 ? `${totalPlotArea.toFixed(1)} ha` : '0 ha'}
                </div>
                <div className="text-[11.3px] text-emerald-600 font-bold mt-0.5">
                  {plotsCount > 0 ? `${plotsCount} thửa đất / vùng canh tác` : 'Chưa có vùng trồng'}
                </div>
              </>
            )}
          </button>
        </div>
      )}

      {/* Card 3: Low Stock */}
      {canReadInventory && (
        <div className="bg-white border border-[#e7e9ec] rounded-xl p-4 shadow-subtle flex items-start gap-3.5 hover:shadow-panel transition-all">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100">
            <Warehouse className="w-5.5 h-5.5" aria-hidden="true" />
          </div>
          <button type="button" className={cardBtnClass} onClick={() => navigate('/inventory/materials')}>
            <div className="text-[12px] text-slate-500 font-medium hover:text-amber-700 transition-colors">
              Vật tư dưới ngưỡng tồn
            </div>
            {isLoading ? (
              <div className="space-y-1.5 mt-1">
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-black text-slate-900 mt-0.5">{lowStockCount}</div>
                <div className="text-[11.3px] text-amber-700 font-bold mt-0.5 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  {lowStockCount > 0
                    ? `${lowStockCount} mặt hàng cần nhập bổ sung`
                    : 'Tất cả vật tư ở ngưỡng an toàn'}
                </div>
              </>
            )}
          </button>
        </div>
      )}

      {/* Card 4: Receivables/Debt */}
      {canReadFinance && (
        <div className="bg-white border border-[#e7e9ec] rounded-xl p-4 shadow-subtle flex items-start gap-3.5 hover:shadow-panel transition-all">
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-100">
            <Coins className="w-5.5 h-5.5" aria-hidden="true" />
          </div>
          <button type="button" className={cardBtnClass} onClick={() => navigate('/finance?tab=debts')}>
            <div className="text-[12px] text-slate-500 font-medium hover:text-purple-700 transition-colors">
              Công nợ cần thu hồi
            </div>
            {isLoading ? (
              <div className="space-y-1.5 mt-1">
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            ) : (
              <>
                <div className="text-2xl font-black text-slate-900 mt-0.5">
                  {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(totalReceivablesAmount)}
                </div>
                <div className="text-[11.3px] text-purple-700 font-bold mt-0.5">
                  {pendingReceivablesCount > 0 ? `${pendingReceivablesCount} khoản nợ chưa quyết toán` : 'Không có công nợ quá hạn'}
                </div>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
