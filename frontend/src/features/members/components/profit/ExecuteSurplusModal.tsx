import React, { useState, useEffect } from 'react';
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
  Landmark,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { SurplusDistributionItem } from '@/types/memberTypes';
import { fetchSurplusPreviewApi } from '@/services/memberService';
import { SurplusAllocationListCard } from './SurplusAllocationListCard';
import { useExecuteSurplusModal } from './useExecuteSurplusModal';

interface ExecuteSurplusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (options: {
    reinvest_as_capital?: boolean;
    reinvest_member_ids?: string[];
    fund_channel: 'CASH_111' | 'BANK_112';
  }) => void;
  isPending: boolean;
  plan: {
    id: string;
    plan_code?: string;
    financial_year?: number;
    total_surplus?: number;
    distributable_surplus?: number;
    auto_deduct_overdue_debt?: boolean;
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
  const [fundChannel, setFundChannel] = useState<'CASH_111' | 'BANK_112'>('CASH_111');

  const { data: preview } = useQuery({
    queryKey: ['surplusPreview', plan.financial_year || new Date().getFullYear()],
    queryFn: () => fetchSurplusPreviewApi(plan.financial_year || new Date().getFullYear()),
    enabled: isOpen,
  });

  const cash111Balance = preview?.cash_balance_breakdown?.cash_111 ?? 0;
  const bank112Balance = preview?.cash_balance_breakdown?.bank_112 ?? 0;

  // Auto-select the channel that has sufficient funds when opening modal
  useEffect(() => {
    if (isOpen && preview?.cash_balance_breakdown) {
      if (cash111Balance < vm.cashAmount && bank112Balance >= vm.cashAmount) {
        setFundChannel('BANK_112');
      } else {
        setFundChannel('CASH_111');
      }
    }
  }, [isOpen, preview?.cash_balance_breakdown, cash111Balance, bank112Balance, vm.cashAmount]);

  if (!isOpen) return null;

  const totalDebtDeduction = allocations.reduce((sum, a) => sum + Number(a.debt_deduction || 0), 0);
  const netCashNeeded = Math.max(0, vm.cashAmount - allocations
    .filter((a) => vm.mode === 'ALL_CASH' || (vm.mode === 'CUSTOM' && !vm.selectedReinvestIds.includes(a.member_id)))
    .reduce((s, a) => s + Number(a.debt_deduction || 0), 0));
  const selectedChannelBalance = fundChannel === 'BANK_112' ? bank112Balance : cash111Balance;
  const insufficientChannelFunds = preview !== undefined && netCashNeeded > 0 && selectedChannelBalance < netCashNeeded;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (vm.mode === 'ALL_CASH') {
      onConfirm({ reinvest_as_capital: false, fund_channel: fundChannel });
    } else if (vm.mode === 'ALL_REINVEST') {
      onConfirm({ reinvest_as_capital: true, fund_channel: fundChannel });
    } else {
      onConfirm({ reinvest_member_ids: vm.selectedReinvestIds, fund_channel: fundChannel });
    }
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
            type="button"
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
              <span className="text-slate-400 font-medium">Tổng thặng dư chia:</span>{' '}
              <strong className="text-emerald-700 font-black">{Math.round(vm.totalAmount).toLocaleString('vi-VN')} ₫</strong>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Số xã viên:</span>{' '}
              <strong className="text-slate-900">{vm.totalMembers} thành viên</strong>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Chọn phương thức phân phối cho xã viên:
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
                  desc: 'Tăng vốn điều lệ HTX, cấp Giấy chứng nhận và cộng thưởng hạn mức tín dụng.',
                  Icon: Building2,
                },
                {
                  key: 'CUSTOM' as const,
                  title: 'Linh hoạt theo xã viên',
                  desc: 'Tùy chọn từng xã viên nhận tiền mặt/CK hoặc tái đầu tư thành vốn điều lệ.',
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

          {/* Fund Channel Selector (CASH_111 vs BANK_112) */}
          {vm.mode !== 'ALL_REINVEST' && (
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Chọn nguồn quỹ chi trả (Thông tư 71/2024/TT-BTC):
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFundChannel('CASH_111')}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                    fundChannel === 'CASH_111'
                      ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${fundChannel === 'CASH_111' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Quỹ tiền mặt (TK 111)</div>
                      <div className="text-[11px] text-slate-500">
                        Số dư hiện có: <strong className="font-mono text-slate-800">{Math.round(cash111Balance).toLocaleString('vi-VN')} ₫</strong>
                      </div>
                    </div>
                  </div>
                  {fundChannel === 'CASH_111' && (
                    <span className="text-[10px] font-extrabold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded-full">Đang chọn</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setFundChannel('BANK_112')}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                    fundChannel === 'BANK_112'
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${fundChannel === 'BANK_112' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Tiền gửi ngân hàng (TK 112)</div>
                      <div className="text-[11px] text-slate-500">
                        Số dư hiện có: <strong className="font-mono text-slate-800">{Math.round(bank112Balance).toLocaleString('vi-VN')} ₫</strong>
                      </div>
                    </div>
                  </div>
                  {fundChannel === 'BANK_112' && (
                    <span className="text-[10px] font-extrabold text-blue-800 bg-blue-200/70 px-2 py-0.5 rounded-full">Đang chọn</span>
                  )}
                </button>
              </div>

              {insufficientChannelFunds && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-[11.5px] text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    Số dư {fundChannel === 'BANK_112' ? 'TK 112 (Ngân hàng)' : 'TK 111 (Tiền mặt)'} hiện tại ({Math.round(selectedChannelBalance).toLocaleString('vi-VN')} ₫) <strong>không đủ</strong> để chi trả {Math.round(netCashNeeded).toLocaleString('vi-VN')} ₫. Hãy đổi sang kênh quỹ còn đủ tiền hoặc chuyển bớt xã viên sang <strong>Tái đầu tư vốn</strong>.
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="p-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl shadow-sm">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 mb-2">
              Dự toán tác động tài chính sau khi thực thi
            </p>
            <div className={`grid grid-cols-1 ${totalDebtDeduction > 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-300">
                    Chi từ {fundChannel === 'BANK_112' ? 'TK 112' : 'TK 111'}:
                  </p>
                  <p className="text-base font-black text-white">{Math.round(netCashNeeded).toLocaleString('vi-VN')} ₫</p>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Sinh {vm.cashCount} Phiếu Chi Sổ Quỹ
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-300">Tái đầu tư vốn (TK 411):</p>
                  <p className="text-base font-black text-emerald-300">{Math.round(vm.reinvestAmount).toLocaleString('vi-VN')} ₫</p>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Sinh {vm.reinvestCount} Chứng nhận Vốn
                  </p>
                </div>
              </div>

              {totalDebtDeduction > 0 && (
                <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                  <div className="w-9 h-9 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-300">Cấn trừ nợ (TK 136):</p>
                    <p className="text-base font-black text-blue-300">{Math.round(totalDebtDeduction).toLocaleString('vi-VN')} ₫</p>
                    <p className="text-[10.5px] text-slate-400 font-medium">Tự động giảm dư nợ xã viên</p>
                  </div>
                </div>
              )}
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
              <strong>Căn cứ Điều 83-85 Luật Hợp tác xã 2023 &amp; Thông tư 71/2024/TT-BTC:</strong>
              <p className="mt-0.5 text-amber-800">
                Thao tác thực thi sẽ hạch toán bút toán kép trên <strong>TK 421 / 414 / 111 / 112 / 411 / 136</strong> và khóa bất biến phương án sang trạng thái <strong>ĐÃ THỰC THI (EXECUTED)</strong>.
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
              disabled={isPending || insufficientChannelFunds}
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
