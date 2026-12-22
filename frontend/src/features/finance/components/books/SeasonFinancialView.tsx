import React from 'react';
import { Loader2, Sprout } from 'lucide-react';
import { SeasonFinancialSummaryResult } from '@/services/financeApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface SeasonFinancialViewProps {
  data?: SeasonFinancialSummaryResult;
  isLoading: boolean;
}

export const SeasonFinancialView: React.FC<SeasonFinancialViewProps> = ({ data, isLoading }) => {
  if (isLoading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang tổng hợp Báo cáo Tài chính Mùa vụ...</span>
      </div>
    );
  }

  if (!data || data.seasons.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        <Sprout className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        Chưa có dữ liệu mùa vụ nào để lập báo cáo tài chính.
      </div>
    );
  }

  const t = data.totals;
  const singleSeason = data.seasons.length === 1 ? data.seasons[0] : null;

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
          <span className="text-[10.5px] font-bold uppercase text-slate-500">Tổng giá trị thu mua</span>
          <p className="font-mono font-black text-slate-900 mt-0.5">{money(t.gross_produce_value)}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Đã chốt {t.settled_harvests}/{t.total_harvests} đợt cân
          </p>
        </div>
        <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
          <span className="text-[10.5px] font-bold uppercase text-emerald-700">Phí dịch vụ HTX (Nội bộ)</span>
          <p className="font-mono font-black text-emerald-800 mt-0.5">{money(t.service_fee)}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5">Theo quy chế nội bộ HTX</p>
        </div>
        <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
          <span className="text-[10.5px] font-bold uppercase text-amber-800">Đã cấn trừ nợ (TK 136)</span>
          <p className="font-mono font-black text-amber-800 mt-0.5">{money(t.debt_offset)}</p>
          <p className="text-[10px] text-amber-700 mt-0.5">
            Thu hồi công nợ: {t.debt_recovery_rate_pct}%
          </p>
        </div>
        <div className="bg-blue-50/70 p-3 rounded-xl border border-blue-200">
          <span className="text-[10.5px] font-bold uppercase text-blue-700">Thực chi xã viên</span>
          <p className="font-mono font-black text-blue-900 mt-0.5">
            {money(t.net_payout_cash + t.net_payout_bank)}
          </p>
          <p className="text-[10px] font-mono text-slate-600 mt-0.5">
            TM: {money(t.net_payout_cash)} • NH: {money(t.net_payout_bank)}
          </p>
        </div>
        <div className="bg-rose-50/70 p-3 rounded-xl border border-rose-200">
          <span className="text-[10.5px] font-bold uppercase text-rose-700">Công nợ còn tồn</span>
          <p className="font-mono font-black text-rose-800 mt-0.5">{money(t.receivable_outstanding)}</p>
          <p className="text-[10px] font-mono text-slate-600 mt-0.5">
            Phải trả 336: {money(t.payable_outstanding)}
          </p>
        </div>
      </div>

      {/* Multi-Season Summary Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl print:overflow-visible">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
            <tr>
              <th className="py-2.5 px-3 min-w-[200px]">Mùa vụ &amp; Nông sản</th>
              <th className="py-2.5 px-3 text-center whitespace-nowrap">Đợt cân (Chốt/Tổng)</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Sản lượng A/B (kg)</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Giá trị thu mua</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Phí dịch vụ</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Cấn trừ nợ 136</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Thực chi (111/112)</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Dư nợ còn lại</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.seasons.map((s) => (
              <tr key={s.season_id} className="hover:bg-slate-50/70 break-inside-avoid">
                <td className="py-2.5 px-3 break-words whitespace-normal">
                  <div className="font-bold text-slate-900">{s.season_name}</div>
                  <div className="text-[10.5px] text-slate-500">
                    {s.crop} • Trạng thái: <strong>{s.status}</strong>
                    {s.over_quota_held_kg > 0 && (
                      <span className="ml-1.5 text-amber-700 font-bold">
                        (Tạm giữ vượt trần: {s.over_quota_held_kg.toLocaleString('vi-VN')} kg)
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                  <span className={s.unsettled_harvests > 0 ? 'text-amber-700 font-bold' : 'text-emerald-700 font-bold'}>
                    {s.settled_harvests} / {s.total_harvests}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                  {s.total_grade_a_kg.toLocaleString('vi-VN')} / {s.total_grade_b_kg.toLocaleString('vi-VN')}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                  {money(s.gross_produce_value)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                  {money(s.service_fee)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-amber-700 whitespace-nowrap">
                  {money(s.debt_offset)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-800 whitespace-nowrap">
                  {money(s.net_payout_cash + s.net_payout_bank)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                  {money(s.receivable_outstanding)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Per-Member Detail Table when filtering a specific season */}
      {singleSeason && singleSeason.members.length > 0 && (
        <div className="space-y-2 pt-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Chi tiết theo xã viên — {singleSeason.season_name}
          </h4>
          <div className="overflow-x-auto border border-slate-200 rounded-xl print:overflow-visible">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px]">
                <tr>
                  <th className="py-2 px-3">Xã viên</th>
                  <th className="py-2 px-3 text-center">Đã chốt / Chờ chốt</th>
                  <th className="py-2 px-3 text-right">Tổng Kg (A/B)</th>
                  <th className="py-2 px-3 text-right">Đã quyết toán</th>
                  <th className="py-2 px-3 text-right">Cấn trừ nợ</th>
                  <th className="py-2 px-3 text-right">Thực nhận</th>
                  <th className="py-2 px-3 text-right">Dư nợ vật tư hiện tại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {singleSeason.members.map((m) => (
                  <tr key={m.member_id} className="break-inside-avoid">
                    <td className="py-2 px-3 font-bold text-slate-800 break-words whitespace-normal">
                      {m.member_name} ({m.member_code})
                    </td>
                    <td className="py-2 px-3 text-center font-mono whitespace-nowrap">
                      <span className="text-emerald-700 font-bold">{m.settled_harvests}</span> /{' '}
                      <span className={m.unsettled_harvests > 0 ? 'text-amber-700 font-bold' : 'text-slate-400'}>
                        {m.unsettled_harvests}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                      {m.grade_a_kg.toLocaleString('vi-VN')} / {m.grade_b_kg.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                      {money(m.gross_settled_value)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-amber-700 whitespace-nowrap">
                      {money(m.debt_offset)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      {money(m.net_payout)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                      {money(m.receivable_outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
