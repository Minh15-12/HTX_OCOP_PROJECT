import React, { useState, useMemo } from 'react';
import { X, Wheat, Sparkles, Calculator, CheckCircle2, AlertCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { CropSeason } from '@/services/cropSeasonApi';
import { Member } from '@/types/memberTypes';
import { SettleSeasonPayload, ReceivablePayable } from '@/services/financeApi';
import { fetchHarvests } from '@/services/harvestApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface SeasonSettlementModalProps {
  isOpen: boolean;
  seasons: CropSeason[];
  members: Member[];
  debts?: ReceivablePayable[];
  onClose: () => void;
  onSubmit: (payload: SettleSeasonPayload) => void;
  isSubmitting?: boolean;
}

export const SeasonSettlementModal: React.FC<SeasonSettlementModalProps> = ({
  isOpen,
  seasons,
  members,
  debts = [],
  onClose,
  onSubmit,
  isSubmitting = false,
}) => {
  const [formData, setFormData] = useState<SettleSeasonPayload>({
    season_id: seasons[0]?.id || '',
    member_id: members[0]?.id || '',
    grade_a_price: 35000,
    grade_b_price: 25000,
    service_fee_rate: 0.025,
    fund_channel: 'CASH_111',
  });
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setFormData({
        season_id: seasons[0]?.id || '',
        member_id: members[0]?.id || '',
        grade_a_price: 35000,
        grade_b_price: 25000,
        service_fee_rate: 0.025,
        fund_channel: 'CASH_111',
      });
    } else if (isOpen) {
      setFormData((prev) => ({
        ...prev,
        season_id: prev.season_id || seasons[0]?.id || '',
        member_id: prev.member_id || members[0]?.id || '',
      }));
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, seasons, members]);

  // Fetch harvests for this season
  const { data: seasonHarvests = [] } = useQuery({
    queryKey: ['seasonHarvests', formData.season_id],
    queryFn: () => fetchHarvests({ crop_season_id: formData.season_id, per_page: 200 }),
    enabled: isOpen && !!formData.season_id,
  });

  const selectedMember = useMemo(() => {
    return members.find((m) => m.id === formData.member_id);
  }, [members, formData.member_id]);

  // Aggregate member harvests
  const { totalGradeA, totalGradeB, harvestCount } = useMemo(() => {
    if (!seasonHarvests.length || !selectedMember) {
      return { totalGradeA: 0, totalGradeB: 0, harvestCount: 0 };
    }

    // Filter harvests strictly for the selected member (never borrow another member's harvests)
    const filtered = seasonHarvests.filter((h) => {
      const matchMember =
        (selectedMember.id && (h as any).member_id === selectedMember.id) ||
        (h.member_code && h.member_code === selectedMember.member_code) ||
        (h.member_name && h.member_name.includes(selectedMember.full_name)) ||
        (h.plot_name && h.plot_name.includes(selectedMember.full_name));
      return matchMember && !(h as any).quality_information?.is_settled;
    });

    const gradeA = filtered.reduce((s, h) => s + (h.grade_a_kg || 0), 0);
    const gradeB = filtered.reduce((s, h) => s + (h.grade_b_kg || 0), 0);

    return {
      totalGradeA: gradeA,
      totalGradeB: gradeB,
      harvestCount: filtered.length,
    };
  }, [seasonHarvests, selectedMember]);

  // Member current debt
  const memberDebt = useMemo(() => {
    if (!selectedMember) return 0;
    const debtRecords = debts.filter(
      (d) =>
        ((d.counterparty_id && d.counterparty_id === selectedMember.id) ||
          d.debtorName.includes(selectedMember.full_name) ||
          d.debtorName.includes(selectedMember.member_code)) &&
        d.debtType === 'RECEIVABLE' &&
        d.status !== 'SETTLED'
    );
    const debtSum = debtRecords.reduce((s, d) => s + (d.remainingAmount || 0), 0);
    return debtSum > 0 ? debtSum : (selectedMember.current_debt || 0);
  }, [debts, selectedMember]);

  // Live calculations
  const grossProduceValue = useMemo(() => {
    return (
      totalGradeA * (formData.grade_a_price || 0) +
      totalGradeB * (formData.grade_b_price || 0)
    );
  }, [totalGradeA, totalGradeB, formData.grade_a_price, formData.grade_b_price]);

  const serviceFee = useMemo(() => {
    return Math.round(grossProduceValue * (formData.service_fee_rate ?? 0.025));
  }, [grossProduceValue, formData.service_fee_rate]);

  const remainingAfterFee = useMemo(() => {
    return Math.max(0, grossProduceValue - serviceFee);
  }, [grossProduceValue, serviceFee]);

  const debtOffset = useMemo(() => {
    return Math.min(memberDebt, remainingAfterFee);
  }, [memberDebt, remainingAfterFee]);

  const netPayout = useMemo(() => {
    return Math.max(0, remainingAfterFee - debtOffset);
  }, [remainingAfterFee, debtOffset]);

  const remainingDebtAfter = useMemo(() => {
    return Math.max(0, memberDebt - debtOffset);
  }, [memberDebt, debtOffset]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <div className="flex items-center gap-2.5 text-emerald-800">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <Wheat className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Chốt Quyết Toán Mùa Vụ Nông Sản
              </h3>
              <p className="text-xs text-slate-500">
                Khấu trừ nợ vật tư trả chậm từ tiền thu mua nông sản theo Điều 74 Luật HTX 2023
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mùa vụ canh tác *</label>
              <select
                value={formData.season_id}
                onChange={(e) => setFormData({ ...formData, season_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-800 bg-slate-50 focus:bg-white text-xs outline-none"
                required
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.crop}) — {s.status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Xã viên quyết toán *</label>
              <select
                value={formData.member_id}
                onChange={(e) => setFormData({ ...formData, member_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-800 bg-slate-50 focus:bg-white text-xs outline-none"
                required
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Đơn giá Loại A (đ/kg)</label>
              <input
                type="number"
                step="1000"
                value={formData.grade_a_price || ''}
                onChange={(e) => setFormData({ ...formData, grade_a_price: Number(e.target.value) })}
                placeholder="VD: 35000"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-emerald-800 bg-slate-50 focus:bg-white text-xs font-mono outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Đơn giá Loại B (đ/kg)</label>
              <input
                type="number"
                step="1000"
                value={formData.grade_b_price || ''}
                onChange={(e) => setFormData({ ...formData, grade_b_price: Number(e.target.value) })}
                placeholder="VD: 25000"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-emerald-800 bg-slate-50 focus:bg-white text-xs font-mono outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Phí dịch vụ HTX (%)</label>
              <input
                type="number"
                step="0.005"
                min="0"
                max="0.2"
                value={formData.service_fee_rate}
                onChange={(e) => setFormData({ ...formData, service_fee_rate: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-700 bg-slate-50 focus:bg-white text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Kênh thanh toán / hạch toán (TT 71/2024/TT-BTC)
            </label>
            <select
              value={formData.fund_channel || 'CASH_111'}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  fund_channel: e.target.value as 'CASH_111' | 'BANK_112' | 'PAYABLE_336',
                })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-800 bg-slate-50 focus:bg-white text-xs outline-none"
            >
              <option value="CASH_111">Chi tiền mặt tại quỹ HTX (TK 111)</option>
              <option value="BANK_112">Chuyển khoản ngân hàng (TK 112)</option>
              <option value="PAYABLE_336">Ghi nhận phải trả xã viên / Tạm chưa chi tiền (TK 336)</option>
            </select>
          </div>

          {harvestCount === 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Xã viên này chưa có đợt thu hoạch nào chưa quyết toán trong mùa vụ đang chọn.</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Vui lòng chọn đúng xã viên và mùa vụ đã ghi nhận phiếu thu hoạch KCS trước khi chốt quyết toán.
                </p>
              </div>
            </div>
          )}

          {/* LIVE PREVIEW BOX */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5" /> Bảng dự toán quyết toán trực tiếp (Live Preview)
              </span>
              <span className="text-[10.5px] font-mono text-slate-300">
                {harvestCount} đợt thu hoạch KCS
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11.5px] bg-white/5 p-2.5 rounded-xl border border-white/10">
              <div>
                <span className="text-slate-400">Sản lượng Grade A:</span>{' '}
                <strong className="text-emerald-300 font-mono">{totalGradeA.toLocaleString('vi-VN')} kg</strong>
              </div>
              <div>
                <span className="text-slate-400">Sản lượng Grade B:</span>{' '}
                <strong className="text-amber-300 font-mono">{totalGradeB.toLocaleString('vi-VN')} kg</strong>
              </div>
              <div className="col-span-2 pt-1 border-t border-white/10 text-slate-300">
                <span>Dư nợ vật tư đầu vụ hiện tại:</span>{' '}
                <strong className="text-rose-300 font-mono font-bold">{money(memberDebt)}</strong>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between items-center text-slate-300">
                <span>1. Tổng giá trị nông sản quy đổi:</span>
                <span className="font-mono font-bold text-white">+{money(grossProduceValue)}</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>2. Phí dịch vụ HTX ({((formData.service_fee_rate || 0.025) * 100).toFixed(1)}%):</span>
                <span className="font-mono font-bold text-rose-300">-{money(serviceFee)}</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>3. Cấn trừ nợ vật tư (Điều 74 Luật HTX):</span>
                <span className="font-mono font-bold text-amber-300">-{money(debtOffset)}</span>
              </div>
              {remainingDebtAfter > 0 && (
                <div className="flex justify-between items-center text-[10.5px] text-amber-200/90 pl-3">
                  <span>↳ Dư nợ còn lại chuyển sang kỳ kế toán sau:</span>
                  <span className="font-mono">{money(remainingDebtAfter)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-white/15 flex justify-between items-center font-black text-sm">
                <span className="text-emerald-300">4. Số tiền thực trả cho xã viên (Phiếu chi):</span>
                <span className="font-mono text-emerald-400 text-base">+{money(netPayout)}</span>
              </div>
            </div>
          </div>

          <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-emerald-900 text-xs space-y-1">
            <div className="font-extrabold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-600" /> Tự động thực hiện 3 bước nghiệp vụ:
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-[11.5px] opacity-90 pl-1">
              <li>Khóa các đợt thu hoạch của xã viên trong mùa vụ (`is_settled: true`).</li>
              <li>Cấn trừ tự động nợ vật tư trả chậm trong bảng `receivable_payables`.</li>
              <li>Tạo phiếu chi ngân hàng / tiền mặt tương ứng với `net_payout` vào Sổ quỹ HTX.</li>
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting || grossProduceValue <= 0}
              className="px-5 py-2 bg-emerald-700 text-white rounded-xl font-extrabold hover:bg-emerald-800 shadow-xs text-xs transition-all active:scale-98 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              {isSubmitting ? 'Đang quyết toán...' : 'Chốt Quyết Toán Ngay'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
