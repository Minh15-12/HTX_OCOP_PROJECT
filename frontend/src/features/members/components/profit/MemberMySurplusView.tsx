import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Coins, Loader2, Printer, Building2, Wallet, ShieldCheck } from 'lucide-react';
import { fetchMySurplusAllocationsApi, MySurplusAllocationRecord } from '@/services/memberService';
import { SurplusDistributionItem, SurplusDistributionPlan } from '@/types/memberTypes';
import { SurplusVoucherPrintModal } from './SurplusVoucherPrintModal';

export const MemberMySurplusView: React.FC = () => {
  const [selectedRecord, setSelectedRecord] = useState<MySurplusAllocationRecord | null>(null);

  const { data: records = [], isLoading, isError } = useQuery({
    queryKey: ['mySurplusAllocations'],
    queryFn: fetchMySurplusAllocationsApi,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[360px]">
        <Loader2 className="w-7 h-7 text-emerald-600 animate-spin mr-2" />
        <span className="text-xs font-semibold text-slate-500">Đang tải lịch sử phân phối thặng dư cá nhân...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 font-semibold">
        Không thể tải dữ liệu phân phối thặng dư cá nhân. Vui lòng thử lại sau.
      </div>
    );
  }

  const totalAllocated = records.reduce((s, r) => s + Number(r.total_allocated_amount || 0), 0);
  const totalCash = records.reduce((s, r) => s + (r.reinvest_as_capital ? 0 : Number(r.net_payout_amount || 0)), 0);
  const totalReinvest = records.reduce(
    (s, r) => s + (r.reinvest_as_capital ? Math.max(0, Number(r.total_allocated_amount || 0) - Number(r.debt_deduction || 0)) : 0),
    0
  );
  const totalDebtOffset = records.reduce((s, r) => s + Number(r.debt_deduction || 0), 0);

  const mapRecordToPrintProps = (rec: MySurplusAllocationRecord): { item: SurplusDistributionItem; plan: SurplusDistributionPlan } => {
    const item: SurplusDistributionItem = {
      id: rec.id,
      plan_id: rec.plan_id,
      member_id: rec.member_id,
      member_code: rec.member_code,
      member_name: rec.member_name,
      member_type: rec.member_type === 'ASSOCIATED' || rec.member_type === 'LIEN_KET' ? 'LIEN_KET' : 'CHINH_THUC',
      shares_held: Math.floor((rec.capital_contribution_snapshot || 0) / 100000),
      capital_contributed: rec.capital_contribution_snapshot,
      share_percentage: 0,
      capital_share_amount: rec.capital_share_amount,
      service_usage_snapshot: rec.service_usage_snapshot,
      service_usage_produce_kg: rec.service_usage_produce_kg,
      service_share_amount: rec.service_share_amount,
      total_allocated_amount: rec.total_allocated_amount,
      total_payout_amount: rec.total_allocated_amount,
      debt_deduction: rec.debt_deduction,
      net_payout_amount: rec.net_payout_amount,
      reinvest_as_capital: rec.reinvest_as_capital,
      payout_channel: rec.payout_channel || undefined,
      payout_voucher_number: rec.payout_voucher_number || undefined,
      reinvest_certificate_code: rec.reinvest_certificate_code || undefined,
      payout_method: rec.payout_channel === 'CASH_111' ? 'CASH' : 'BANK_TRANSFER',
      payout_status: rec.plan_status === 'EXECUTED' ? 'DA_NHAN' : 'CHUA_NHAN',
    };

    const plan: SurplusDistributionPlan = {
      id: rec.plan_id,
      fiscal_year: rec.financial_year,
      plan_name: rec.plan_code,
      internal_service_surplus: 0,
      external_service_surplus: 0,
      total_net_profit: 0,
      unallocated_common_fund_rate: 5,
      unallocated_common_fund_amount: 0,
      reserve_fund_rate: 5,
      reserve_fund_amount: 0,
      patronage_rebate_rate: rec.service_usage_weight || 70,
      member_share_rate: 95,
      member_share_amount: 0,
      welfare_fund_rate: 0,
      welfare_fund_amount: 0,
      planned_payout_date: rec.executed_at?.split('T')[0] || '',
      resolution_number: rec.resolution_number || '',
      resolution_date: rec.resolution_date || '',
      notes: '',
      status: (rec.plan_status as any) || 'APPROVED',
    };

    return { item, plan };
  };

  return (
    <div className="space-y-4 pb-12 animate-fade-in font-sans text-[13px] text-slate-700">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
          <span>Xã viên HTX</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-800">Thặng dư &amp; Lợi nhuận của tôi</span>
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
          Lịch sử Phân phối Thặng dư Cá nhân
        </h1>
        <p className="text-xs text-slate-500">
          Minh bạch phần thặng dư được hưởng theo mức độ sử dụng dịch vụ &amp; vốn góp (Điều 85 Luật HTX 17/2023/QH15)
        </p>
      </div>

      {/* Personal Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">Tổng thặng dư được chia</div>
          <div className="text-xl font-black text-slate-900 mt-1">{Math.round(totalAllocated).toLocaleString('vi-VN')} ₫</div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">{records.length} kỳ đã phê duyệt/thực thi</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">Đã nhận tiền mặt / CK</div>
          <div className="text-xl font-black text-emerald-800 mt-1">{Math.round(totalCash).toLocaleString('vi-VN')} ₫</div>
          <div className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1"><Wallet className="w-3 h-3" /> Chi trả trực tiếp</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">Tái đầu tư vào vốn điều lệ</div>
          <div className="text-xl font-black text-blue-800 mt-1">{Math.round(totalReinvest).toLocaleString('vi-VN')} ₫</div>
          <div className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1"><Building2 className="w-3 h-3" /> Bổ sung cổ phần HTX</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">Đã cấn trừ công nợ vật tư</div>
          <div className="text-xl font-black text-amber-800 mt-1">{Math.round(totalDebtOffset).toLocaleString('vi-VN')} ₫</div>
          <div className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Khấu trừ tự động TK 136</div>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center flex flex-col items-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Coins className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-black text-slate-900">Chưa có kỳ phân phối thặng dư nào được phê duyệt</h3>
          <p className="text-xs text-slate-500 max-w-md">
            Khi Hợp tác xã hoàn tất phê duyệt phương án phân phối thặng dư cuối năm, chi tiết khoản thưởng dịch vụ và vốn góp của bạn sẽ hiển thị tự động tại đây.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase text-slate-500 font-bold">
                  <th className="py-3 px-3.5">Niên độ &amp; Mã phương án</th>
                  <th className="py-3 px-3.5 text-right">Doanh số DV (đ)</th>
                  <th className="py-3 px-3.5 text-right">Thưởng dịch vụ</th>
                  <th className="py-3 px-3.5 text-right">Thưởng vốn góp</th>
                  <th className="py-3 px-3.5 text-right">Cấn trừ nợ</th>
                  <th className="py-3 px-3.5 text-right">Thực lĩnh / Tái ĐT</th>
                  <th className="py-3 px-3.5">Hình thức &amp; Trạng thái</th>
                  <th className="py-3 px-3.5 text-center">Biên lai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec) => {
                  const afterDebt = Math.max(0, Number(rec.total_allocated_amount || 0) - Number(rec.debt_deduction || 0));
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3.5">
                        <strong className="text-slate-900 block">Năm {rec.financial_year}</strong>
                        <span className="text-[10.5px] font-mono text-slate-500">{rec.plan_code}</span>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-slate-700">
                        {Math.round(rec.service_usage_snapshot || 0).toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold text-blue-700">
                        +{Math.round(rec.service_share_amount || 0).toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold text-slate-700">
                        +{Math.round(rec.capital_share_amount || 0).toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold text-amber-800">
                        {rec.debt_deduction > 0 ? `-${Math.round(rec.debt_deduction).toLocaleString('vi-VN')} ₫` : '0 ₫'}
                      </td>
                      <td className="py-3 px-3.5 text-right font-black text-emerald-800">
                        {Math.round(afterDebt).toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-800">
                          {rec.reinvest_as_capital
                            ? `Tái đầu tư (${rec.reinvest_certificate_code || 'TK 411'})`
                            : rec.payout_channel === 'BANK_112'
                            ? `Chuyển khoản (${rec.payout_voucher_number || 'TK 112'})`
                            : rec.payout_channel === 'CASH_111'
                            ? `Tiền mặt (${rec.payout_voucher_number || 'TK 111'})`
                            : rec.plan_status === 'EXECUTED'
                            ? 'Đã thực thi'
                            : 'Đã phê duyệt — Chờ chi trả'}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(rec)}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> In / Tải
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedRecord && (() => {
        const { item, plan } = mapRecordToPrintProps(selectedRecord);
        return (
          <SurplusVoucherPrintModal
            isOpen={Boolean(selectedRecord)}
            onClose={() => setSelectedRecord(null)}
            selectedSurplusItem={item}
            surplusPlan={plan}
          />
        );
      })()}
    </div>
  );
};
