import React, { useState, useMemo } from 'react';
import {
  X,
  Wheat,
  Sparkles,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Users,
  User,
  AlertTriangle,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { CropSeason } from '@/services/cropSeasonApi';
import { Member } from '@/types/memberTypes';
import {
  SettleSeasonPayload,
  BatchSettleSeasonPayload,
  BatchSettleSeasonResult,
  ReceivablePayable,
} from '@/services/financeApi';
import { fetchHarvests } from '@/services/harvestApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface SeasonSettlementModalProps {
  isOpen: boolean;
  seasons: CropSeason[];
  members: Member[];
  debts?: ReceivablePayable[];
  cashBreakdown?: { cash_111: number; bank_112: number; total: number } | null;
  onClose: () => void;
  onSubmit: (payload: SettleSeasonPayload) => void;
  onSubmitBatch?: (payload: BatchSettleSeasonPayload) => Promise<BatchSettleSeasonResult>;
  isSubmitting?: boolean;
  isSubmittingBatch?: boolean;
}

export const SeasonSettlementModal: React.FC<SeasonSettlementModalProps> = ({
  isOpen,
  seasons,
  members,
  debts = [],
  cashBreakdown,
  onClose,
  onSubmit,
  onSubmitBatch,
  isSubmitting = false,
  isSubmittingBatch = false,
}) => {
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [selectedBatchMemberIds, setSelectedBatchMemberIds] = useState<string[]>([]);
  const [batchResult, setBatchResult] = useState<BatchSettleSeasonResult | null>(null);
  const [formData, setFormData] = useState<SettleSeasonPayload>({
    season_id: seasons[0]?.id || '',
    member_id: members[0]?.id || '',
    grade_a_price: 35000,
    grade_b_price: 25000,
    service_fee_rate: 0.025,
    fund_channel: 'BANK_112',
  });
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const defaultSeason =
        seasons.find((s) => s.status === 'ACTIVE')?.id || seasons[0]?.id || '';
      setMode('single');
      setSelectedBatchMemberIds([]);
      setBatchResult(null);
      setFormData({
        season_id: defaultSeason,
        member_id: members[0]?.id || '',
        grade_a_price: 35000,
        grade_b_price: 25000,
        service_fee_rate: 0.025,
        fund_channel: 'BANK_112',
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

  const { data: seasonHarvests = [] } = useQuery({
    queryKey: ['seasonHarvests', formData.season_id],
    queryFn: () => fetchHarvests({ crop_season_id: formData.season_id, per_page: 200 }),
    enabled: isOpen && !!formData.season_id,
  });

  const computeMemberRow = (member: Member) => {
    const filtered = seasonHarvests.filter((h) => {
      const matchMember =
        (member.id && (h as any).member_id === member.id) ||
        (h.member_code && h.member_code === member.member_code) ||
        (h.member_name && h.member_name.includes(member.full_name)) ||
        (h.plot_name && h.plot_name.includes(member.full_name));
      return matchMember && !(h as any).quality_information?.is_settled;
    });

    let totalGradeA = 0;
    let totalGradeB = 0;
    let heldExcessKg = 0;
    filtered.forEach((h: any) => {
      const gA = Number(h.grade_a_kg || 0);
      const gB = Number(h.grade_b_kg || 0);
      let excess = 0;
      if (h.is_over_quota && ['NEEDS_RECONCILIATION', 'REJECTED'].includes(h.quota_audit_status)) {
        excess = Math.max(0, Number(h.quota_excess_kg || 0));
      }
      heldExcessKg += excess;
      const fromB = Math.min(gB, excess);
      const fromA = Math.min(gA, Math.max(0, excess - fromB));
      totalGradeA += Math.max(0, gA - fromA);
      totalGradeB += Math.max(0, gB - fromB);
    });

    const debtRecords = debts.filter(
      (d) =>
        ((d.counterparty_id && d.counterparty_id === member.id) ||
          d.debtorName.includes(member.full_name) ||
          d.debtorName.includes(member.member_code)) &&
        d.debtType === 'RECEIVABLE' &&
        d.status !== 'SETTLED'
    );
    const debtSum = debtRecords.reduce((s, d) => s + (d.remainingAmount || 0), 0);
    const memberDebt = debtSum > 0 ? debtSum : (member.current_debt || 0);

    const gross =
      totalGradeA * (formData.grade_a_price || 0) +
      totalGradeB * (formData.grade_b_price || 0);
    const fee = Math.round(gross * (formData.service_fee_rate ?? 0.025));
    const afterFee = Math.max(0, gross - fee);
    const debtOffset = Math.min(memberDebt, afterFee);
    const netPayout = Math.max(0, afterFee - debtOffset);
    const remainingDebtAfter = Math.max(0, memberDebt - debtOffset);

    return {
      member,
      harvestCount: filtered.length,
      totalGradeA,
      totalGradeB,
      heldExcessKg,
      memberDebt,
      gross,
      fee,
      debtOffset,
      netPayout,
      remainingDebtAfter,
    };
  };

  const batchCandidates = useMemo(() => {
    return members
      .map((m) => computeMemberRow(m))
      .filter((r) => r.harvestCount > 0);
  }, [members, seasonHarvests, debts, formData.grade_a_price, formData.grade_b_price, formData.service_fee_rate]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === formData.member_id),
    [members, formData.member_id]
  );

  const singleCalc = useMemo(() => {
    if (!selectedMember) {
      return {
        harvestCount: 0,
        totalGradeA: 0,
        totalGradeB: 0,
        heldExcessKg: 0,
        memberDebt: 0,
        gross: 0,
        fee: 0,
        debtOffset: 0,
        netPayout: 0,
        remainingDebtAfter: 0,
      };
    }
    return computeMemberRow(selectedMember);
  }, [selectedMember, seasonHarvests, debts, formData.grade_a_price, formData.grade_b_price, formData.service_fee_rate]);

  const batchSelectedRows = useMemo(
    () => batchCandidates.filter((r) => selectedBatchMemberIds.includes(r.member.id)),
    [batchCandidates, selectedBatchMemberIds]
  );

  const batchTotals = useMemo(() => {
    return batchSelectedRows.reduce(
      (acc, r) => ({
        gross: acc.gross + r.gross,
        fee: acc.fee + r.fee,
        debtOffset: acc.debtOffset + r.debtOffset,
        netPayout: acc.netPayout + r.netPayout,
      }),
      { gross: 0, fee: 0, debtOffset: 0, netPayout: 0 }
    );
  }, [batchSelectedRows]);

  const activeRequiredPayout = mode === 'single' ? singleCalc.netPayout : batchTotals.netPayout;
  const availableFundBalance =
    formData.fund_channel === 'PAYABLE_336' || !cashBreakdown
      ? null
      : formData.fund_channel === 'BANK_112'
      ? cashBreakdown.bank_112
      : cashBreakdown.cash_111;
  const fundInsufficient =
    availableFundBalance !== null && activeRequiredPayout > availableFundBalance;

  if (!isOpen) return null;

  const toggleBatchMember = (id: string) => {
    setSelectedBatchMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'single') {
      onSubmit(formData);
      return;
    }
    if (onSubmitBatch && selectedBatchMemberIds.length > 0) {
      const res = await onSubmitBatch({
        season_id: formData.season_id,
        member_ids: selectedBatchMemberIds,
        grade_a_price: formData.grade_a_price,
        grade_b_price: formData.grade_b_price,
        service_fee_rate: formData.service_fee_rate,
        fund_channel: formData.fund_channel,
      });
      setBatchResult(res);
      setSelectedBatchMemberIds([]);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">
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
                Cấn trừ nợ vật tư trả chậm &amp; phí dịch vụ theo Quy chế nội bộ HTX (Hạch toán TT 71/2024/TT-BTC)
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

        {/* Mode Switcher */}
        {onSubmitBatch && (
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setBatchResult(null);
              }}
              className={`flex-1 py-1.5 px-3 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                mode === 'single' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Quyết toán đơn lẻ (1 xã viên)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('batch');
                setBatchResult(null);
              }}
              className={`flex-1 py-1.5 px-3 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                mode === 'batch' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Quyết toán hàng loạt ({batchCandidates.length} xã viên chờ chốt)
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className={`grid grid-cols-1 ${mode === 'single' ? 'sm:grid-cols-2' : ''} gap-3`}>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mùa vụ canh tác *</label>
              <select
                value={formData.season_id}
                onChange={(e) => {
                  setFormData({ ...formData, season_id: e.target.value });
                  setSelectedBatchMemberIds([]);
                  setBatchResult(null);
                }}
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

            {mode === 'single' && (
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
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Đơn giá Loại A (đ/kg)</label>
              <input
                type="number"
                step="1000"
                value={formData.grade_a_price || ''}
                onChange={(e) => setFormData({ ...formData, grade_a_price: Number(e.target.value) })}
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
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-emerald-800 bg-slate-50 focus:bg-white text-xs font-mono outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Phí dịch vụ HTX (hệ số)</label>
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
              value={formData.fund_channel || 'BANK_112'}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  fund_channel: e.target.value as 'CASH_111' | 'BANK_112' | 'PAYABLE_336',
                })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-800 bg-slate-50 focus:bg-white text-xs outline-none"
            >
              <option value="BANK_112">Chuyển khoản ngân hàng (TK 112)</option>
              <option value="CASH_111">Chi tiền mặt tại quỹ HTX (TK 111)</option>
              <option value="PAYABLE_336">Ghi nhận phải trả xã viên / Tạm chưa chi tiền (TK 336)</option>
            </select>
            {availableFundBalance !== null && (
              <p className="text-[10.5px] font-mono text-slate-500 mt-1">
                Số dư khả dụng {formData.fund_channel === 'BANK_112' ? 'TK 112' : 'TK 111'}:{' '}
                <strong className="text-slate-800">{money(availableFundBalance)}</strong>
              </p>
            )}
          </div>

          {fundInsufficient && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-2 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong>Số dư quỹ không đủ chi trả!</strong> Tổng thực chi ({money(activeRequiredPayout)}) vượt số dư
                hiện có ({money(availableFundBalance || 0)}). Hãy chuyển sang kênh{' '}
                <strong>Phải trả xã viên (TK 336)</strong> hoặc <strong>Ngân hàng (TK 112)</strong>.
              </div>
            </div>
          )}

          {mode === 'single' ? (
            <>
              {singleCalc.harvestCount === 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Xã viên này chưa có đợt thu hoạch chờ quyết toán trong mùa vụ đang chọn.</p>
                  </div>
                </div>
              )}

              {singleCalc.heldExcessKg > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Tạm giữ {singleCalc.heldExcessKg.toLocaleString('vi-VN')} kg vượt trần sinh thái:</strong>{' '}
                    Phần vượt trần chờ Ban Kiểm Soát đối soát; dự toán dưới đây chỉ tính phần sản lượng hợp lệ.
                  </div>
                </div>
              )}

              {/* LIVE PREVIEW BOX */}
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5" /> Bảng dự toán quyết toán trực tiếp
                  </span>
                  <span className="text-[10.5px] font-mono text-slate-300">
                    {singleCalc.harvestCount} đợt thu hoạch KCS
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11.5px] bg-white/5 p-2.5 rounded-xl border border-white/10">
                  <div>
                    <span className="text-slate-400">Sản lượng Loại A hợp lệ:</span>{' '}
                    <strong className="text-emerald-300 font-mono">
                      {singleCalc.totalGradeA.toLocaleString('vi-VN')} kg
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Sản lượng Loại B hợp lệ:</span>{' '}
                    <strong className="text-amber-300 font-mono">
                      {singleCalc.totalGradeB.toLocaleString('vi-VN')} kg
                    </strong>
                  </div>
                  <div className="col-span-2 pt-1 border-t border-white/10 text-slate-300">
                    <span>Dư nợ vật tư đầu vụ hiện tại (TK 136):</span>{' '}
                    <strong className="text-rose-300 font-mono font-bold">{money(singleCalc.memberDebt)}</strong>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-center text-slate-300">
                    <span>1. Tổng giá trị nông sản quy đổi (Nợ TK 156):</span>
                    <span className="font-mono font-bold text-white">+{money(singleCalc.gross)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>2. Phí dịch vụ HTX ({((formData.service_fee_rate || 0.025) * 100).toFixed(1)}% • Quy chế HTX):</span>
                    <span className="font-mono font-bold text-rose-300">-{money(singleCalc.fee)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>3. Cấn trừ nợ vật tư trả chậm (Quy chế HTX • Có TK 136):</span>
                    <span className="font-mono font-bold text-amber-300">-{money(singleCalc.debtOffset)}</span>
                  </div>
                  {singleCalc.remainingDebtAfter > 0 && (
                    <div className="flex justify-between items-center text-[10.5px] text-amber-200/90 pl-3">
                      <span>↳ Dư nợ còn lại kết chuyển kỳ sau (TK 136):</span>
                      <span className="font-mono">{money(singleCalc.remainingDebtAfter)}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-white/15 flex justify-between items-center font-black text-sm">
                    <span className="text-emerald-300">4. Số tiền thực trả cho xã viên:</span>
                    <span className="font-mono text-emerald-400 text-base">+{money(singleCalc.netPayout)}</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {batchCandidates.length === 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center text-amber-900 font-bold">
                  Mùa vụ này hiện không còn xã viên nào có đợt thu hoạch chờ quyết toán.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">
                      Chọn xã viên cần quyết toán ({selectedBatchMemberIds.length}/{batchCandidates.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBatchMemberIds(
                          selectedBatchMemberIds.length === batchCandidates.length
                            ? []
                            : batchCandidates.map((c) => c.member.id)
                        )
                      }
                      className="text-emerald-700 font-bold hover:underline cursor-pointer"
                    >
                      {selectedBatchMemberIds.length === batchCandidates.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-56 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-[11.5px]">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                        <tr className="text-slate-600 font-bold">
                          <th className="py-2 px-2.5 w-8"></th>
                          <th className="py-2 px-2.5">Xã viên</th>
                          <th className="py-2 px-2.5 text-right">Kg (A/B)</th>
                          <th className="py-2 px-2.5 text-right">Giá trị thô</th>
                          <th className="py-2 px-2.5 text-right">Trừ nợ 136</th>
                          <th className="py-2 px-2.5 text-right">Thực chi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {batchCandidates.map((row) => {
                          const checked = selectedBatchMemberIds.includes(row.member.id);
                          return (
                            <tr
                              key={row.member.id}
                              onClick={() => toggleBatchMember(row.member.id)}
                              className={`cursor-pointer ${checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}`}
                            >
                              <td className="py-2 px-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleBatchMember(row.member.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="rounded border-slate-300 text-emerald-600"
                                />
                              </td>
                              <td className="py-2 px-2.5 font-bold text-slate-800 break-words whitespace-normal">
                                {row.member.full_name} ({row.member.member_code})
                                {row.heldExcessKg > 0 && (
                                  <span className="block text-[10px] font-normal text-amber-700">
                                    Tạm giữ {row.heldExcessKg} kg vượt trần
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono">
                                {row.totalGradeA}/{row.totalGradeB}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono">{money(row.gross)}</td>
                              <td className="py-2 px-2.5 text-right font-mono text-amber-700">
                                -{money(row.debtOffset)}
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono font-black text-emerald-700">
                                {money(row.netPayout)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {batchSelectedRows.length > 0 && (
                    <div className="bg-slate-900 text-white rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-400 block">Tổng thu mua</span>
                        <strong className="font-mono">{money(batchTotals.gross)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Phí dịch vụ</span>
                        <strong className="font-mono text-rose-300">-{money(batchTotals.fee)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Tổng cấn trừ nợ</span>
                        <strong className="font-mono text-amber-300">-{money(batchTotals.debtOffset)}</strong>
                      </div>
                      <div>
                        <span className="text-emerald-300 block">Tổng thực chi</span>
                        <strong className="font-mono text-emerald-400 text-xs">{money(batchTotals.netPayout)}</strong>
                      </div>
                    </div>
                  )}
                </>
              )}

              {batchResult && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Kết quả lô quyết toán: {batchResult.totals.succeeded_count} thành công /{' '}
                    {batchResult.totals.failed_count} thất bại
                  </div>
                  {batchResult.failed.length > 0 && (
                    <ul className="list-disc list-inside text-rose-700 text-[11px]">
                      {batchResult.failed.map((f) => (
                        <li key={f.member_id}>
                          <strong>{f.member_name}</strong>: {f.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-emerald-900 text-xs space-y-1">
            <div className="font-extrabold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-600" /> Tự động hạch toán kép chuẩn TT 71/2024/TT-BTC:
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90 pl-1">
              <li>Khóa các đợt thu hoạch đã chốt và cấn trừ công nợ vật tư (Có TK 136).</li>
              <li>Ghi nhận phí dịch vụ hỗ trợ tiêu thụ HTX (Có TK 511 nội bộ).</li>
              <li>Lập phiếu chi Sổ quỹ (Có TK 111 / 112) hoặc ghi nhận phải trả xã viên (Có TK 336).</li>
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 text-xs cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={
                mode === 'single'
                  ? isSubmitting || singleCalc.harvestCount === 0 || fundInsufficient
                  : isSubmittingBatch || selectedBatchMemberIds.length === 0 || fundInsufficient
              }
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {mode === 'single'
                ? isSubmitting
                  ? 'Đang quyết toán...'
                  : 'Xác nhận Chốt Quyết Toán'
                : isSubmittingBatch
                ? 'Đang chốt hàng loạt...'
                : `Chốt Quyết Toán ${selectedBatchMemberIds.length} Xã Viên`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
