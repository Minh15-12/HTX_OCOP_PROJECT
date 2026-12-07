import React from 'react';
import {
  X,
  CheckCircle2,
  Coins,
  RefreshCw,
  Sliders,
  AlertTriangle,
  Building2,
  Wallet,
  Users,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { SurplusDistributionItem } from '@/types/memberTypes';
import { SurplusAllocationListCard } from './SurplusAllocationListCard';
import { useExecuteSurplusModal } from './useExecuteSurplusModal';

interface ExecuteSurplusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (options: { reinvest_as_capital?: boolean; reinvest_member_ids?: string[] }) => void;
  isPending: boolean;
  plan: {
    id: string;
    plan_code?: string;
    financial_year?: number;
    total_surplus?: number;
    distributable_surplus?: number;
  };
  allocations: SurplusDistributionItem[];
}

export const ExecuteSurplusModal: React.FC<ExecuteSurplusModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isPending,
  plan,
  allocations,
}) => {
  const vm = useExecuteSurplusModal(isOpen, allocations);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (vm.mode === 'ALL_CASH') onConfirm({ reinvest_as_capital: false });
    else if (vm.mode === 'ALL_REINVEST') onConfirm({ reinvest_as_capital: true });
    else onConfirm({ reinvest_member_ids: vm.selectedReinvestIds });
  };

  const renderAllocationCard = (isCustomMode: boolean) => (
    <SurplusAllocationListCard
      isCustomMode={isCustomMode}
      mode={vm.mode}
      allocationsCount={allocations.length}
      filteredAllocations={vm.filteredAllocations}
      selectedReinvestIds={vm.selectedReinvestIds}
      allFilteredSelected={vm.allFilteredSelected}
      someFilteredSelected={vm.someFilteredSelected}
      searchQuery={vm.searchQuery}
      onSearchChange={vm.setSearchQuery}
      statusFilter={vm.statusFilter}
      onStatusFilterChange={vm.setStatusFilter}
      sortBy={vm.sortBy}
      onSortByChange={vm.setSortBy}
      cashCount={vm.cashCount}
      reinvestCount={vm.reinvestCount}
      onToggleMember={vm.handleToggleMember}
      onMasterCheckboxToggle={vm.handleMasterCheckboxToggle}
      onSelectFilteredReinvest={() =>
        vm.setSelectedReinvestIds((prev) => Array.from(new Set([...prev, ...vm.filteredIds])))
      }
      onDeselectFilteredReinvest={() => {
        const filteredSet = new Set(vm.filteredIds);
        vm.setSelectedReinvestIds((prev) => prev.filter((id) => !filteredSet.has(id)));
      }}
      onSelectAllReinvest={() => vm.setSelectedReinvestIds(allocations.map((a) => a.member_id))}
      onDeselectAllReinvest={() => vm.setSelectedReinvestIds([])}
    />
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-3xl overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-50 via-teal-50/40 to-white px-6 py-4.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-emerald-700">
                Thực thi Tài chính Niên độ • Luật HTX 2023
              </p>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Thực thi Chi trả &amp; Tái đầu tư Thặng dư
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isPending}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-400 shadow-xs hover:text-slate-700 cursor-pointer transition disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-slate-700">
          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-slate-400 font-medium">Mã phương án:</span>{' '}
              <strong className="text-slate-900 font-mono">{plan.plan_code || plan.id}</strong>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Niên độ kế toán:</span>{' '}
              <strong className="text-slate-900">{plan.financial_year || 2025}</strong>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Tổng thặng dư phân chia:</span>{' '}
              <strong className="text-emerald-700 font-black">{vm.totalAmount.toLocaleString('vi-VN')} ₫</strong>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Số xã viên hưởng lợi:</span>{' '}
              <strong className="text-slate-900">{vm.totalMembers} thành viên</strong>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Chọn phương thức thực thi tài chính:
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  key: 'ALL_CASH' as const,
                  title: '100% Tiền mặt / CK',
                  desc: `Tự động lập loạt Phiếu Chi trong Sổ quỹ cho tất cả ${vm.totalMembers} xã viên.`,
                  Icon: Wallet,
                },
                {
                  key: 'ALL_REINVEST' as const,
                  title: '100% Tái đầu tư vốn',
                  desc: 'Tăng vốn điều lệ HTX, cấp Giấy chứng nhận và nới trần nợ vật tư thêm 50%.',
                  Icon: Building2,
                },
                {
                  key: 'CUSTOM' as const,
                  title: 'Linh hoạt theo xã viên',
                  desc: 'Tùy chọn từng xã viên nhận tiền mặt hoặc tái đầu tư thành vốn điều lệ.',
                  Icon: Sliders,
                },
              ].map(({ key, title, desc, Icon }) => {
                const isSelected = vm.mode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => vm.setMode(key)}
                    className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`p-2 rounded-xl ${isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      {isSelected && (
                        <span className="text-[10.5px] font-extrabold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                          Đang chọn
                        </span>
                      )}
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-900 mb-1">{title}</h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl shadow-sm">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 mb-2">
              Dự toán tác động tài chính sau khi thực thi
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-300">Tổng tiền mặt chi trả quỹ:</p>
                  <p className="text-base font-black text-white">{vm.cashAmount.toLocaleString('vi-VN')} ₫</p>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Sinh {vm.cashCount} Phiếu Chi Sổ Quỹ (TK 111/112)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-300">Tổng vốn tái đầu tư HTX:</p>
                  <p className="text-base font-black text-emerald-300">{vm.reinvestAmount.toLocaleString('vi-VN')} ₫</p>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Sinh {vm.reinvestCount} Chứng nhận Vốn &amp; nới trần nợ
                  </p>
                </div>
              </div>
            </div>
          </div>

          {vm.mode === 'CUSTOM' ? (
            renderAllocationCard(true)
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => vm.setShowPreviewInFixedMode(!vm.showPreviewInFixedMode)}
                className="w-full p-3 bg-slate-50/80 hover:bg-slate-100/80 flex items-center justify-between text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>Tra cứu danh sách phân bổ ({allocations.length} xã viên)</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                  <span>{vm.showPreviewInFixedMode ? 'Thu gọn' : 'Xem chi tiết & Tìm kiếm'}</span>
                  {vm.showPreviewInFixedMode ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </button>
              {vm.showPreviewInFixedMode && renderAllocationCard(false)}
            </div>
          )}

          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl flex items-start gap-2.5 text-[11px] text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Căn cứ Điều 83-85 Luật Hợp tác xã 2023 &amp; Thông tư 24/2017/TT-BTC:</strong>
              <p className="mt-0.5 text-amber-800">
                Thao tác thực thi này sẽ ghi nhận trực tiếp vào <strong>Sổ quỹ tiền mặt/ngân hàng (TK 111/112)</strong> hoặc <strong>Sổ theo dõi vốn góp xã viên (TK 411)</strong>, đồng thời khóa phương án sang trạng thái <strong>ĐÃ THỰC THI (EXECUTED)</strong>.
              </p>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-100 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Đang thực thi chu kỳ tài chính...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Xác nhận thực thi phương án</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
