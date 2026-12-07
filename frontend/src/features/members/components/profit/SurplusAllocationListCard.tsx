import React, { useEffect, useRef } from 'react';
import { Coins, RefreshCw, Search, Users, X } from 'lucide-react';
import { SurplusDistributionItem } from '@/types/memberTypes';

interface SurplusAllocationListCardProps {
  isCustomMode: boolean;
  mode: 'ALL_CASH' | 'ALL_REINVEST' | 'CUSTOM';
  allocationsCount: number;
  filteredAllocations: SurplusDistributionItem[];
  selectedReinvestIds: string[];
  allFilteredSelected: boolean;
  someFilteredSelected: boolean;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  statusFilter: 'ALL' | 'CASH' | 'REINVEST';
  onStatusFilterChange: (val: 'ALL' | 'CASH' | 'REINVEST') => void;
  sortBy: 'AMOUNT_DESC' | 'AMOUNT_ASC' | 'NAME_ASC';
  onSortByChange: (val: 'AMOUNT_DESC' | 'AMOUNT_ASC' | 'NAME_ASC') => void;
  cashCount: number;
  reinvestCount: number;
  onToggleMember: (memberId: string) => void;
  onMasterCheckboxToggle: () => void;
  onSelectFilteredReinvest: () => void;
  onDeselectFilteredReinvest: () => void;
  onSelectAllReinvest: () => void;
  onDeselectAllReinvest: () => void;
}

export const SurplusAllocationListCard: React.FC<SurplusAllocationListCardProps> = ({
  isCustomMode,
  mode,
  allocationsCount,
  filteredAllocations,
  selectedReinvestIds,
  allFilteredSelected,
  someFilteredSelected,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  sortBy,
  onSortByChange,
  cashCount,
  reinvestCount,
  onToggleMember,
  onMasterCheckboxToggle,
  onSelectFilteredReinvest,
  onDeselectFilteredReinvest,
  onSelectAllReinvest,
  onDeselectAllReinvest,
}) => {
  const masterCheckboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  return (
    <div className="space-y-2 border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
      <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            Danh sách phân bổ
          </span>
          <span className="text-[11px] font-semibold text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded-full">
            {filteredAllocations.length === allocationsCount
              ? `${allocationsCount} xã viên`
              : `Hiển thị ${filteredAllocations.length} / ${allocationsCount} xã viên`}
          </span>
        </div>

        {isCustomMode && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {filteredAllocations.length < allocationsCount ? (
              <>
                <button
                  type="button"
                  onClick={onSelectFilteredReinvest}
                  title="Chuyển các xã viên đang lọc sang Tái đầu tư"
                  className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold px-2 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Đang lọc ({filteredAllocations.length}) → Tái đầu tư
                </button>
                <button
                  type="button"
                  onClick={onDeselectFilteredReinvest}
                  title="Chuyển các xã viên đang lọc sang Nhận tiền mặt"
                  className="text-[11px] text-amber-700 hover:text-amber-800 font-bold px-2 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                >
                  <Coins className="w-3 h-3" /> Đang lọc ({filteredAllocations.length}) → Tiền mặt
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSelectAllReinvest}
                  className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Tất cả Tái đầu tư
                </button>
                <button
                  type="button"
                  onClick={onDeselectAllReinvest}
                  className="text-[11px] text-slate-600 hover:text-slate-800 font-bold px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                >
                  <Coins className="w-3 h-3" /> Tất cả Nhận tiền mặt
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="px-3 py-2 bg-slate-50/50 border-b border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo tên, mã xã viên (vd: Giáp, TV015, Oanh)..."
            className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-xl text-[11px] shrink-0">
          <button
            type="button"
            onClick={() => onStatusFilterChange('ALL')}
            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
              statusFilter === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả ({allocationsCount})
          </button>
          <button
            type="button"
            onClick={() => onStatusFilterChange('CASH')}
            className={`px-2 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
              statusFilter === 'CASH'
                ? 'bg-white text-amber-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Coins className="w-3 h-3 text-amber-600" />
            Tiền mặt ({cashCount})
          </button>
          <button
            type="button"
            onClick={() => onStatusFilterChange('REINVEST')}
            className={`px-2 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
              statusFilter === 'REINVEST'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <RefreshCw className="w-3 h-3 text-emerald-600" />
            Tái đầu tư ({reinvestCount})
          </button>
        </div>

        <div className="shrink-0">
          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as 'AMOUNT_DESC' | 'AMOUNT_ASC' | 'NAME_ASC')}
            className="w-full sm:w-auto text-[11px] font-bold bg-white border border-slate-200 text-slate-700 py-1.5 px-2 rounded-xl focus:outline-hidden focus:border-emerald-500 cursor-pointer"
          >
            <option value="AMOUNT_DESC">Số tiền ↓</option>
            <option value="AMOUNT_ASC">Số tiền ↑</option>
            <option value="NAME_ASC">Tên A-Z</option>
          </select>
        </div>
      </div>

      {filteredAllocations.length > 0 && (
        <div className="px-3 py-1.5 bg-slate-100/80 border-b border-slate-200/80 flex items-center justify-between text-[11px] font-bold text-slate-500">
          <div className="flex items-center gap-2.5">
            {isCustomMode ? (
              <input
                type="checkbox"
                checked={allFilteredSelected}
                ref={masterCheckboxRef}
                onChange={onMasterCheckboxToggle}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                title="Chọn / Bỏ chọn tất cả xã viên đang lọc"
              />
            ) : (
              <span className="w-4" />
            )}
            <span>Xã viên / Mã thành viên</span>
          </div>
          <div className="flex items-center gap-4 text-right">
            <span>Thặng dư phân bổ</span>
            <span className="w-24 text-center">Hình thức nhận</span>
          </div>
        </div>
      )}

      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
        {filteredAllocations.length > 0 ? (
          filteredAllocations.map((item) => {
            const isReinvest = isCustomMode ? selectedReinvestIds.includes(item.member_id) : mode === 'ALL_REINVEST';
            return (
              <div
                key={item.id}
                onClick={() => isCustomMode && onToggleMember(item.member_id)}
                className={`p-3 flex items-center justify-between transition ${
                  isCustomMode ? 'hover:bg-slate-50 cursor-pointer' : ''
                } ${isReinvest ? 'bg-emerald-50/30' : ''}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isCustomMode ? (
                    <input
                      type="checkbox"
                      checked={isReinvest}
                      onChange={() => onToggleMember(item.member_id)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                    />
                  ) : (
                    <span className="w-4 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <strong className="text-slate-900 block break-words">{item.member_name}</strong>
                    <span className="text-[11px] font-mono text-slate-400">{item.member_code}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="text-slate-900 font-bold block">
                      {(item.total_payout_amount || 0).toLocaleString('vi-VN')} ₫
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Dịch vụ: {(item.service_share_amount || 0).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>

                  {isCustomMode ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMember(item.member_id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer ${
                        isReinvest
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {isReinvest ? (
                        <>
                          <RefreshCw className="w-3 h-3 text-emerald-600" /> Tái đầu tư
                        </>
                      ) : (
                        <>
                          <Coins className="w-3 h-3 text-amber-600" /> Nhận tiền mặt
                        </>
                      )}
                    </button>
                  ) : (
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 ${
                        isReinvest
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {isReinvest ? (
                        <>
                          <RefreshCw className="w-3 h-3 text-emerald-600" /> Tái đầu tư
                        </>
                      ) : (
                        <>
                          <Coins className="w-3 h-3 text-amber-600" /> Nhận tiền mặt
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-8 px-4 text-center space-y-2">
            <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-700">Không tìm thấy xã viên nào</p>
            <p className="text-[11px] text-slate-500">
              Không có xã viên nào khớp với từ khóa &quot;{searchQuery}&quot; hoặc bộ lọc đang chọn.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onStatusFilterChange('ALL');
              }}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
            >
              Đặt lại bộ lọc &amp; tìm kiếm
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
