import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  CheckCircle2,
  Coins,
  RefreshCw,
  Sliders,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Building2,
  Wallet,
  Search,
  Users,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import { SurplusDistributionItem } from '@/types/memberTypes';

const removeVietnameseTones = (str: string): string => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
};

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
  const [mode, setMode] = useState<'ALL_CASH' | 'ALL_REINVEST' | 'CUSTOM'>('ALL_CASH');
  const [selectedReinvestIds, setSelectedReinvestIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CASH' | 'REINVEST'>('ALL');
  const [sortBy, setSortBy] = useState<'AMOUNT_DESC' | 'AMOUNT_ASC' | 'NAME_ASC'>('AMOUNT_DESC');
  const [showPreviewInFixedMode, setShowPreviewInFixedMode] = useState(false);
  const masterCheckboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      // Khởi tạo danh sách xã viên tái đầu tư từ dữ liệu allocations hiện tại
      const initialReinvest = allocations
        .filter((a) => a.reinvest_as_capital)
        .map((a) => a.member_id);
      setSelectedReinvestIds(initialReinvest);
      setSearchQuery('');
      setStatusFilter('ALL');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const totalMembers = allocations.length;
  const totalAmount = allocations.reduce((sum, item) => sum + (item.total_payout_amount || 0), 0);

  // Tính toán số liệu theo Mode
  let cashCount = 0;
  let cashAmount = 0;
  let reinvestCount = 0;
  let reinvestAmount = 0;

  if (mode === 'ALL_CASH') {
    cashCount = totalMembers;
    cashAmount = totalAmount;
    reinvestCount = 0;
    reinvestAmount = 0;
  } else if (mode === 'ALL_REINVEST') {
    cashCount = 0;
    cashAmount = 0;
    reinvestCount = totalMembers;
    reinvestAmount = totalAmount;
  } else {
    // CUSTOM
    allocations.forEach((item) => {
      const isReinvest = selectedReinvestIds.includes(item.member_id);
      const amount = item.total_payout_amount || 0;
      if (isReinvest) {
        reinvestCount++;
        reinvestAmount += amount;
      } else {
        cashCount++;
        cashAmount += amount;
      }
    });
  }

  // Lọc và sắp xếp danh sách phân bổ theo tìm kiếm, trạng thái và tiêu chí sắp xếp
  const filteredAllocations = useMemo(() => {
    let result = [...allocations];

    // 1. Tìm kiếm theo tên hoặc mã xã viên (hỗ trợ tiếng Việt có dấu và không dấu)
    if (searchQuery.trim()) {
      const q = removeVietnameseTones(searchQuery.trim());
      result = result.filter((item) => {
        const nameMatch = removeVietnameseTones(item.member_name || '').includes(q);
        const codeMatch = (item.member_code || '').toLowerCase().includes(q);
        return nameMatch || codeMatch;
      });
    }

    // 2. Lọc theo trạng thái nhận tiền mặt / tái đầu tư
    if (statusFilter === 'CASH') {
      result = result.filter((item) => {
        if (mode === 'ALL_CASH') return true;
        if (mode === 'ALL_REINVEST') return false;
        return !selectedReinvestIds.includes(item.member_id);
      });
    } else if (statusFilter === 'REINVEST') {
      result = result.filter((item) => {
        if (mode === 'ALL_CASH') return false;
        if (mode === 'ALL_REINVEST') return true;
        return selectedReinvestIds.includes(item.member_id);
      });
    }

    // 3. Sắp xếp danh sách
    if (sortBy === 'AMOUNT_DESC') {
      result.sort((a, b) => (b.total_payout_amount || 0) - (a.total_payout_amount || 0));
    } else if (sortBy === 'AMOUNT_ASC') {
      result.sort((a, b) => (a.total_payout_amount || 0) - (b.total_payout_amount || 0));
    } else if (sortBy === 'NAME_ASC') {
      result.sort((a, b) => (a.member_name || '').localeCompare(b.member_name || '', 'vi'));
    }

    return result;
  }, [allocations, searchQuery, statusFilter, sortBy, mode, selectedReinvestIds]);

  // Các id trong danh sách đang lọc
  const filteredIds = useMemo(() => filteredAllocations.map((a) => a.member_id), [filteredAllocations]);
  const allFilteredSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedReinvestIds.includes(id));
  const someFilteredSelected =
    filteredIds.some((id) => selectedReinvestIds.includes(id)) && !allFilteredSelected;

  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  if (!isOpen) return null;

  const handleToggleMember = (memberId: string) => {
    setSelectedReinvestIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleMasterCheckboxToggle = () => {
    if (allFilteredSelected) {
      // Bỏ chọn tất cả những ai đang trong danh sách lọc
      const filteredSet = new Set(filteredIds);
      setSelectedReinvestIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      // Chọn tất cả những ai đang trong danh sách lọc vào tái đầu tư
      setSelectedReinvestIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleSelectFilteredReinvest = () => {
    setSelectedReinvestIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleDeselectFilteredReinvest = () => {
    const filteredSet = new Set(filteredIds);
    setSelectedReinvestIds((prev) => prev.filter((id) => !filteredSet.has(id)));
  };

  const handleSelectAllReinvest = () => {
    setSelectedReinvestIds(allocations.map((a) => a.member_id));
  };

  const handleDeselectAllReinvest = () => {
    setSelectedReinvestIds([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'ALL_CASH') {
      onConfirm({ reinvest_as_capital: false });
    } else if (mode === 'ALL_REINVEST') {
      onConfirm({ reinvest_as_capital: true });
    } else {
      onConfirm({ reinvest_member_ids: selectedReinvestIds });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs animate-fade-in">
      <div className="w-full max-w-3xl overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl flex flex-col max-h-[92vh]">
        {/* Modal Header */}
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
                Thực thi Chi trả & Tái đầu tư Thặng dư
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

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-slate-700">
          {/* Plan Info Card */}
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
              <strong className="text-emerald-700 font-black">
                {totalAmount.toLocaleString('vi-VN')} ₫
              </strong>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Số xã viên hưởng lợi:</span>{' '}
              <strong className="text-slate-900">{totalMembers} thành viên</strong>
            </div>
          </div>

          {/* Mode Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Chọn phương thức thực thi tài chính:
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Option 1: ALL CASH */}
              <button
                type="button"
                onClick={() => setMode('ALL_CASH')}
                className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                  mode === 'ALL_CASH'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={`p-2 rounded-xl ${mode === 'ALL_CASH' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    <Wallet className="w-4 h-4" />
                  </div>
                  {mode === 'ALL_CASH' && (
                    <span className="text-[10.5px] font-extrabold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                      Đang chọn
                    </span>
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900 mb-1">100% Tiền mặt / CK</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Tự động lập loạt Phiếu Chi trong Sổ quỹ cho tất cả {totalMembers} xã viên.
                  </p>
                </div>
              </button>

              {/* Option 2: ALL REINVEST */}
              <button
                type="button"
                onClick={() => setMode('ALL_REINVEST')}
                className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                  mode === 'ALL_REINVEST'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={`p-2 rounded-xl ${mode === 'ALL_REINVEST' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    <Building2 className="w-4 h-4" />
                  </div>
                  {mode === 'ALL_REINVEST' && (
                    <span className="text-[10.5px] font-extrabold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                      Đang chọn
                    </span>
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900 mb-1">100% Tái đầu tư vốn</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Tăng vốn điều lệ HTX, cấp Giấy chứng nhận và nới trần nợ vật tư thêm 50%.
                  </p>
                </div>
              </button>

              {/* Option 3: CUSTOM */}
              <button
                type="button"
                onClick={() => setMode('CUSTOM')}
                className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${
                  mode === 'CUSTOM'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={`p-2 rounded-xl ${mode === 'CUSTOM' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    <Sliders className="w-4 h-4" />
                  </div>
                  {mode === 'CUSTOM' && (
                    <span className="text-[10.5px] font-extrabold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                      Đang chọn
                    </span>
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900 mb-1">Linh hoạt theo xã viên</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Tùy chọn từng xã viên nhận tiền mặt hoặc tái đầu tư thành vốn điều lệ.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Impact Preview Metrics */}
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
                  <p className="text-base font-black text-white">
                    {cashAmount.toLocaleString('vi-VN')} ₫
                  </p>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Sinh {cashCount} Phiếu Chi Sổ Quỹ (TK 111/112)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-300">Tổng vốn tái đầu tư HTX:</p>
                  <p className="text-base font-black text-emerald-300">
                    {reinvestAmount.toLocaleString('vi-VN')} ₫
                  </p>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Sinh {reinvestCount} Chứng nhận Vốn & nới trần nợ
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Custom Mode Table View */}
          {(() => {
            const renderMemberList = (isCustomMode: boolean) => (
              <div className="space-y-2 border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                {/* Header bar: Title, counter & batch actions */}
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      Danh sách phân bổ
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded-full">
                      {filteredAllocations.length === allocations.length
                        ? `${allocations.length} xã viên`
                        : `Hiển thị ${filteredAllocations.length} / ${allocations.length} xã viên`}
                    </span>
                  </div>

                  {isCustomMode && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {filteredAllocations.length < allocations.length ? (
                        <>
                          <button
                            type="button"
                            onClick={handleSelectFilteredReinvest}
                            title="Chuyển các xã viên đang lọc sang Tái đầu tư"
                            className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold px-2 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" /> Đang lọc ({filteredAllocations.length}) → Tái đầu tư
                          </button>
                          <button
                            type="button"
                            onClick={handleDeselectFilteredReinvest}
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
                            onClick={handleSelectAllReinvest}
                            className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" /> Tất cả Tái đầu tư
                          </button>
                          <button
                            type="button"
                            onClick={handleDeselectAllReinvest}
                            className="text-[11px] text-slate-600 hover:text-slate-800 font-bold px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer transition flex items-center gap-1"
                          >
                            <Coins className="w-3 h-3" /> Tất cả Nhận tiền mặt
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Search, Filter & Sort Controls */}
                <div className="px-3 py-2 bg-slate-50/50 border-b border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {/* Search input with live clear */}
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm theo tên, mã xã viên (vd: Giáp, TV015, Oanh)..."
                      className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Filter Tabs by Status */}
                  <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-xl text-[11px] shrink-0">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                        statusFilter === 'ALL'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tất cả ({allocations.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('CASH')}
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
                      onClick={() => setStatusFilter('REINVEST')}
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

                  {/* Sort selector */}
                  <div className="shrink-0">
                    <select
                      value={sortBy}
                      onChange={(e: any) => setSortBy(e.target.value)}
                      className="w-full sm:w-auto text-[11px] font-bold bg-white border border-slate-200 text-slate-700 py-1.5 px-2 rounded-xl focus:outline-hidden focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="AMOUNT_DESC">Số tiền ↓</option>
                      <option value="AMOUNT_ASC">Số tiền ↑</option>
                      <option value="NAME_ASC">Tên A-Z</option>
                    </select>
                  </div>
                </div>

                {/* Table Column Header with Master Checkbox */}
                {filteredAllocations.length > 0 && (
                  <div className="px-3 py-1.5 bg-slate-100/80 border-b border-slate-200/80 flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <div className="flex items-center gap-2.5">
                      {isCustomMode ? (
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          ref={masterCheckboxRef}
                          onChange={handleMasterCheckboxToggle}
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

                {/* Table Body */}
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {filteredAllocations.length > 0 ? (
                    filteredAllocations.map((item) => {
                      const isReinvest = isCustomMode
                        ? selectedReinvestIds.includes(item.member_id)
                        : mode === 'ALL_REINVEST';
                      return (
                        <div
                          key={item.id}
                          onClick={() => isCustomMode && handleToggleMember(item.member_id)}
                          className={`p-3 flex items-center justify-between transition ${
                            isCustomMode ? 'hover:bg-slate-50 cursor-pointer' : ''
                          } ${isReinvest ? 'bg-emerald-50/30' : ''}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isCustomMode ? (
                              <input
                                type="checkbox"
                                checked={isReinvest}
                                onChange={() => handleToggleMember(item.member_id)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                              />
                            ) : (
                              <span className="w-4 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <strong className="text-slate-900 block break-words">{item.member_name}</strong>
                              <span className="text-[11px] font-mono text-slate-400">
                                {item.member_code}
                              </span>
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
                                  handleToggleMember(item.member_id);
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
                        Không có xã viên nào khớp với từ khóa "{searchQuery}" hoặc bộ lọc đang chọn.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('ALL');
                        }}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                      >
                        Đặt lại bộ lọc & tìm kiếm
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );

            return mode === 'CUSTOM' ? (
              renderMemberList(true)
            ) : (
              <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setShowPreviewInFixedMode(!showPreviewInFixedMode)}
                  className="w-full p-3 bg-slate-50/80 hover:bg-slate-100/80 flex items-center justify-between text-xs font-bold text-slate-700 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-500" />
                    <span>Tra cứu danh sách phân bổ ({allocations.length} xã viên)</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                    <span>{showPreviewInFixedMode ? 'Thu gọn' : 'Xem chi tiết & Tìm kiếm'}</span>
                    {showPreviewInFixedMode ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </div>
                </button>
                {showPreviewInFixedMode && renderMemberList(false)}
              </div>
            );
          })()}

          {/* Legal Compliance Notice */}
          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl flex items-start gap-2.5 text-[11px] text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Căn cứ Điều 83-85 Luật Hợp tác xã 2023 & Thông tư 24/2017/TT-BTC:</strong>
              <p className="mt-0.5 text-amber-800">
                Thao tác thực thi này sẽ ghi nhận trực tiếp vào <strong>Sổ quỹ tiền mặt/ngân hàng (TK 111/112)</strong> hoặc <strong>Sổ theo dõi vốn góp xã viên (TK 411)</strong>, đồng thời khóa phương án sang trạng thái <strong>ĐÃ THỰC THI (EXECUTED)</strong>.
              </p>
            </div>
          </div>

          {/* Modal Footer Actions */}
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
