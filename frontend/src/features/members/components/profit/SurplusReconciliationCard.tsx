import React from 'react';
import { Calculator, SlidersHorizontal, ShieldCheck } from 'lucide-react';

interface SurplusReconciliationCardProps {
  planData: any;
}

const formatMoney = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const SurplusReconciliationCard: React.FC<SurplusReconciliationCardProps> = ({ planData }) => {
  const ref = planData?.source_result_reference;
  const hasSnapshot = ref && typeof ref === 'object';
  const isManualOverride = Boolean(planData?.is_manual_override);
  const systemComputed = planData?.system_computed_surplus;
  const adjustmentReason = planData?.adjustment_reason;

  if (!hasSnapshot && !isManualOverride && systemComputed === null) {
    return null;
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900">
              Căn cứ & Đối chiếu Hình thành Tổng Thặng dư (Niên độ {planData.financial_year})
            </h3>
            <p className="text-[11px] text-slate-500">
              Lưu vết nguồn số liệu tại thời điểm lập phương án {planData.plan_code}
            </p>
          </div>
        </div>

        {isManualOverride ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
            <SlidersHorizontal className="w-3 h-3" />
            Có điều chỉnh ngoài sổ
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <ShieldCheck className="w-3 h-3" />
            Khớp 100% Sổ cái hệ thống
          </span>
        )}
      </div>

      {hasSnapshot && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
            <span className="text-[10.5px] text-slate-500 block">Thu hoạt động SXKD</span>
            <span className="font-mono font-extrabold text-emerald-700">
              +{formatMoney(Number(ref.operating_income_total || 0))}
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
            <span className="text-[10.5px] text-slate-500 block">Chi hoạt động & Thu mua</span>
            <span className="font-mono font-extrabold text-rose-700">
              -{formatMoney(Number(ref.operating_expense_total || 0))}
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
            <span className="text-[10.5px] text-slate-500 block">Thu/Chi Công nợ</span>
            <span className="font-mono font-extrabold text-blue-700">
              {Number(ref.net_debt_cashflow || 0) >= 0 ? '+' : ''}
              {formatMoney(Number(ref.net_debt_cashflow || 0))}
            </span>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
            <span className="text-[10.5px] text-emerald-800 block">Hệ thống tự tính</span>
            <span className="font-mono font-black text-emerald-900">
              {formatMoney(Number(systemComputed ?? ref.system_computed_surplus ?? 0))}
            </span>
          </div>
        </div>
      )}

      {isManualOverride && adjustmentReason && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
          <span className="font-bold">Lý do điều chỉnh của Kế toán: </span>
          <span>{adjustmentReason}</span>
        </div>
      )}
    </div>
  );
};
