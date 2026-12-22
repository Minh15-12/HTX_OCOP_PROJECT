import React from 'react';
import { Wallet, ShieldCheck, Percent, TrendingUp, CheckCircle2, Calendar } from 'lucide-react';

interface ProfitKpiCardsProps {
  totalNetProfit: number;
  unallocatedCommonFundAmount: number;
  patronageAmount: number;
  distributedProfitAmount: number;
  distributedProfitPct: number;
  selectedPlanId: string;
  setSelectedPlanId: (id: string) => void;
  apiPlans: any[];
}

export const getSurplusPlanStatusLabel = (status?: string): string => {
  switch (status) {
    case 'EXECUTED':
    case 'DISTRIBUTED':
      return 'Đã thực thi';
    case 'APPROVED':
      return 'Đã phê duyệt';
    case 'SUBMITTED':
    case 'PENDING_APPROVAL':
      return 'Chờ duyệt';
    case 'REJECTED':
      return 'Bị từ chối';
    case 'CANCELLED':
      return 'Đã hủy';
    default:
      return 'Bản nháp';
  }
};

export const ProfitKpiCards: React.FC<ProfitKpiCardsProps> = ({
  totalNetProfit,
  unallocatedCommonFundAmount,
  patronageAmount,
  distributedProfitAmount,
  distributedProfitPct,
  selectedPlanId,
  setSelectedPlanId,
  apiPlans,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {/* Card 1: Tổng Thặng dư Niên độ */}
      <div className="bg-white border border-[#e7e9ec] p-4 rounded-2xl shadow-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Tổng Thặng dư Niên độ</span>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Wallet className="w-4 h-4" />
          </div>
        </div>
        <div className="text-xl font-black text-slate-900">{Math.round(totalNetProfit).toLocaleString('vi-VN')} ₫</div>
        <div className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" /> Khả dụng chia: {Math.round(Math.max(0, totalNetProfit - unallocatedCommonFundAmount)).toLocaleString('vi-VN')} ₫
        </div>
      </div>

      {/* Card 2: Tổng Quỹ giữ lại */}
      <div className="bg-white border border-[#e7e9ec] p-4 rounded-2xl shadow-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Trích lập các Quỹ HTX</span>
          <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
            <Percent className="w-4 h-4" />
          </div>
        </div>
        <div className="text-xl font-black text-purple-900">{Math.round(unallocatedCommonFundAmount).toLocaleString('vi-VN')} ₫</div>
        <div className="text-[11px] text-slate-500 font-semibold">Quỹ chung không chia ≥ 5% (Điều 84)</div>
      </div>

      {/* Card 3: Chia thưởng dịch vụ */}
      <div className="bg-white border border-[#e7e9ec] p-4 rounded-2xl shadow-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Chia thưởng dịch vụ (≥51%)</span>
          <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>
        <div className="text-xl font-black text-blue-900">{Math.round(patronageAmount).toLocaleString('vi-VN')} ₫</div>
        <div className="text-[11px] text-blue-600 font-semibold">Patronage Rebate theo doanh số</div>
      </div>

      {/* Card 4: Đã chi trả / tái đầu tư thực tế */}
      <div className="bg-white border border-[#e7e9ec] p-4 rounded-2xl shadow-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Đã thực thi phân phối</span>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div className="text-xl font-black text-emerald-800">{Math.round(distributedProfitAmount).toLocaleString('vi-VN')} ₫</div>
        <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1 overflow-hidden">
          <div
            className="bg-emerald-600 h-1.5 rounded-full transition-all"
            style={{ width: `${Math.min(100, Math.max(0, distributedProfitPct))}%` }}
          />
        </div>
      </div>

      {/* Card 5: Niên độ kế toán */}
      <div className="bg-white border border-[#e7e9ec] p-4 rounded-2xl shadow-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Niên độ kế toán</span>
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Calendar className="w-4 h-4" />
          </div>
        </div>
        <select
          value={selectedPlanId || (apiPlans[0]?.id ?? '')}
          onChange={(e) => setSelectedPlanId(e.target.value)}
          className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-xs font-bold text-slate-800 outline-none cursor-pointer focus:ring-2 focus:ring-emerald-500"
        >
          {apiPlans.map((p) => (
            <option key={p.id} value={p.id}>
              Năm {p.financial_year} — {p.plan_code} ({getSurplusPlanStatusLabel(p.status)})
            </option>
          ))}
        </select>
        {apiPlans.length > 1 && (
          <div className="flex items-center gap-1 mt-1.5 overflow-x-auto pt-0.5">
            {apiPlans.map((p) => {
              const isSelected = (selectedPlanId || apiPlans[0]?.id) === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlanId(p.id)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                  title={`${p.plan_code} (Niên độ ${p.financial_year} — ${getSurplusPlanStatusLabel(p.status)})`}
                >
                  Năm {p.financial_year} {p.status === 'EXECUTED' ? '✓' : p.status === 'CANCELLED' ? '✕' : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
