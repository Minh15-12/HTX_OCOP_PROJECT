import React, { useState, useEffect } from 'react';
import {
  X,
  Calculator,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchSurplusPreviewApi, SurplusCategoryBreakdown, SurplusPlanPayload } from '@/services/memberService';

interface CreateSurplusPlanModalProps {
  isOpen: boolean;
  editingPlan?: any | null;
  onClose: () => void;
  onSubmit: (formData: SurplusPlanPayload) => void;
  isPending: boolean;
}

const formatMoney = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const CreateSurplusPlanModal: React.FC<CreateSurplusPlanModalProps> = ({
  isOpen,
  editingPlan,
  onClose,
  onSubmit,
  isPending,
}) => {
  const currentYear = new Date().getFullYear();
  const [financialYear, setFinancialYear] = useState<number>(currentYear);
  const [customPlanCode, setCustomPlanCode] = useState<string>(`PADP-${currentYear}-01`);
  const [isManualOverride, setIsManualOverride] = useState<boolean>(false);
  const [manualTotalSurplus, setManualTotalSurplus] = useState<number>(0);
  const [adjustmentReason, setAdjustmentReason] = useState<string>('');
  const [reserveFundRate, setReserveFundRate] = useState<number>(5);
  const [serviceUsageWeight, setServiceUsageWeight] = useState<number>(70);
  const [expandedGroup, setExpandedGroup] = useState<'income' | 'expense' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (editingPlan) {
        setFinancialYear(Number(editingPlan.financial_year || currentYear));
        setCustomPlanCode(editingPlan.plan_code || `PADP-${editingPlan.financial_year || currentYear}-01`);
        setIsManualOverride(Boolean(editingPlan.is_manual_override));
        setManualTotalSurplus(Number(editingPlan.total_surplus || 0));
        setAdjustmentReason(editingPlan.adjustment_reason || '');
        setReserveFundRate(Number(editingPlan.reserve_fund_rate ?? 5));
        setServiceUsageWeight(Number(editingPlan.service_usage_weight ?? 70));
      } else {
        setFinancialYear(currentYear);
        setCustomPlanCode(`PADP-${currentYear}-${Date.now().toString().slice(-3)}`);
        setIsManualOverride(false);
        setAdjustmentReason('');
        setReserveFundRate(5);
        setServiceUsageWeight(70);
      }
      setExpandedGroup(null);
      setValidationError(null);
    }
  }, [isOpen, editingPlan, currentYear]);

  const { data: preview, isLoading: isLoadingPreview, isError: isPreviewError } = useQuery({
    queryKey: ['surplusPreview', financialYear],
    queryFn: () => fetchSurplusPreviewApi(financialYear),
    enabled: isOpen && financialYear >= 2000 && financialYear <= 2100,
  });

  useEffect(() => {
    if (preview && !isManualOverride) {
      setManualTotalSurplus(preview.system_computed_surplus);
    }
  }, [preview, isManualOverride]);

  if (!isOpen) return null;

  const systemComputedSurplus = preview?.system_computed_surplus ?? 0;
  const minServiceWeight = preview?.min_service_usage_weight ?? 51;
  const minReserveRate = preview?.min_reserve_fund_rate ?? 5;
  const effectiveTotalSurplus = isManualOverride ? manualTotalSurplus : systemComputedSurplus;
  const clampedReserveRate = Math.min(99, Math.max(minReserveRate, Number(reserveFundRate || minReserveRate)));
  const reserveFundAmount = Math.round((effectiveTotalSurplus * clampedReserveRate) / 100);
  const distributableSurplus = Math.max(0, effectiveTotalSurplus - reserveFundAmount);
  const capitalWeight = Math.max(0, 100 - serviceUsageWeight);

  const svcPoolAmount = Math.round((distributableSurplus * serviceUsageWeight) / 100);
  const capPoolAmount = Math.max(0, distributableSurplus - svcPoolAmount);

  const overrideDelta = effectiveTotalSurplus - systemComputedSurplus;
  const exceedsCashBalance =
    preview !== undefined && distributableSurplus > preview.current_cash_balance;

  const handleToggleOverride = (checked: boolean) => {
    setIsManualOverride(checked);
    setValidationError(null);
    if (checked) {
      setManualTotalSurplus(systemComputedSurplus);
    } else {
      setAdjustmentReason('');
    }
  };

  const handleApplyOperatingOnly = () => {
    if (!preview) return;
    setIsManualOverride(true);
    setManualTotalSurplus(Math.max(0, preview.net_operating_surplus));
    if (!adjustmentReason.trim()) {
      setAdjustmentReason('Chỉ tính theo Thu - Chi hoạt động SXKD trực tiếp (loại trừ dòng tiền công nợ kỳ trước)');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (effectiveTotalSurplus <= 0) {
      setValidationError('Tổng Thặng dư phải lớn hơn 0 đ. Nếu sổ quỹ năm này chưa có lãi, vui lòng kiểm tra lại chứng từ hoặc bật công tắc điều chỉnh.');
      return;
    }

    if (clampedReserveRate < minReserveRate) {
      setValidationError(`Tỷ lệ trích Quỹ chung không chia phải tối thiểu ${minReserveRate}% theo Luật HTX 2023.`);
      return;
    }

    if (serviceUsageWeight < minServiceWeight) {
      setValidationError(`Tỷ trọng phân phối theo mức độ sử dụng dịch vụ phải tối thiểu ${minServiceWeight}% theo Luật HTX 2023 Điều 85.`);
      return;
    }

    if (isManualOverride && adjustmentReason.trim().length < 5) {
      setValidationError('Vui lòng nhập Lý do / Căn cứ điều chỉnh (tối thiểu 5 ký tự) để lưu vết kiểm toán.');
      return;
    }

    onSubmit({
      financial_year: Number(financialYear),
      total_surplus: Number(effectiveTotalSurplus),
      distributable_surplus: Number(distributableSurplus),
      capital_weight: Number(capitalWeight),
      service_usage_weight: Number(serviceUsageWeight),
      custom_plan_code: customPlanCode.trim(),
      is_manual_override: isManualOverride,
      adjustment_reason: isManualOverride ? adjustmentReason.trim() : undefined,
      reserve_fund_rate: Number(clampedReserveRate),
    });
  };

  const renderBreakdownList = (items: SurplusCategoryBreakdown[], isIncome: boolean) => {
    if (!items || items.length === 0) {
      return <p className="text-[11px] text-slate-400 italic py-1">Chưa có chứng từ đã ghi sổ trong năm {financialYear}.</p>;
    }
    return (
      <div className="space-y-1.5 mt-2">
        {items.map((g) => (
          <div key={g.category} className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-[11px]">
            <div className="flex items-center justify-between font-bold text-slate-700">
              <span>{g.label} ({g.count} phiếu)</span>
              <span className={isIncome ? 'text-emerald-700' : 'text-rose-700'}>
                {isIncome ? '+' : '-'}{formatMoney(g.total)}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 truncate">
              Chứng từ: {g.vouchers.map((v) => v.voucher_number).join(', ')}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl animate-fade-in flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white px-6 py-4 shrink-0">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">
              Phân hệ Tài chính HTX • Đối chiếu Sổ cái tự động
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-slate-900">
              {editingPlan ? `Chỉnh sửa Phương án ${editingPlan.plan_code}` : 'Khai báo & Đối chiếu Đợt Phân chia Thặng dư Mới'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-400 shadow-xs hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT COLUMN: AUTO RECONCILIATION */}
            <div className="lg:col-span-6 space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                    <Calculator className="w-4 h-4 text-emerald-600" />
                    <span>Bảng đối chiếu nguồn hình thành năm {financialYear}</span>
                  </div>
                  {isLoadingPreview && <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />}
                </div>

                {isPreviewError ? (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                    Không thể tải dữ liệu đối chiếu từ Sổ quỹ. Vui lòng thử lại hoặc bật công tắc điều chỉnh thủ công.
                  </div>
                ) : preview ? (
                  <div className="space-y-2 text-xs">
                    {/* Operating Income */}
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                      <button
                        type="button"
                        onClick={() => setExpandedGroup(expandedGroup === 'income' ? null : 'income')}
                        className="w-full flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="font-bold text-slate-700">(+) Thu hoạt động SXKD & Dịch vụ</span>
                        <span className="flex items-center gap-1 font-mono font-extrabold text-emerald-700">
                          +{formatMoney(preview.operating_income_total)}
                          {expandedGroup === 'income' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                      {expandedGroup === 'income' && renderBreakdownList(preview.operating_income_breakdown, true)}
                    </div>

                    {/* Operating Expense */}
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                      <button
                        type="button"
                        onClick={() => setExpandedGroup(expandedGroup === 'expense' ? null : 'expense')}
                        className="w-full flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="font-bold text-slate-700">(-) Chi phí SXKD & Quyết toán thu mua</span>
                        <span className="flex items-center gap-1 font-mono font-extrabold text-rose-700">
                          -{formatMoney(preview.operating_expense_total)}
                          {expandedGroup === 'expense' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                      {expandedGroup === 'expense' && renderBreakdownList(preview.operating_expense_breakdown, false)}
                    </div>

                    {/* Debt Settlement Cashflow */}
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-700 block">(+/-) Thu/Chi thanh toán công nợ</span>
                        <span className="text-[10px] text-slate-400">
                          Thu nợ: {formatMoney(preview.debt_collection_total)} • Trả nợ: {formatMoney(preview.debt_payment_total)}
                        </span>
                      </div>
                      <span className={`font-mono font-extrabold ${preview.net_debt_cashflow >= 0 ? 'text-blue-700' : 'text-amber-700'}`}>
                        {preview.net_debt_cashflow >= 0 ? '+' : ''}{formatMoney(preview.net_debt_cashflow)}
                      </span>
                    </div>

                    {/* Computed Total */}
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                      <span className="font-extrabold text-emerald-900">(=) Tổng Thặng dư hệ thống tính</span>
                      <span className="font-mono text-sm font-black text-emerald-800">
                        {formatMoney(preview.system_computed_surplus)}
                      </span>
                    </div>

                    {/* Exclusions & Controls */}
                    <div className="p-2.5 bg-slate-100/80 rounded-xl space-y-1 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1.5 font-bold text-slate-700">
                        <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>Thông tin đối soát & loại trừ tự động:</span>
                      </div>
                      <div className="flex justify-between">
                        <span>• Tiền góp vốn đã loại trừ (GOP_VON):</span>
                        <span className="font-mono font-semibold">{formatMoney(preview.excluded_capital_total)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>• Chi thặng dư kỳ trước đã loại trừ:</span>
                        <span className="font-mono font-semibold">{formatMoney(preview.excluded_surplus_payout_total)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>• Tồn quỹ tiền mặt thực tế hiện tại:</span>
                        <span className="font-mono font-bold text-slate-900">{formatMoney(preview.current_cash_balance)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>• Công nợ phải thu năm {financialYear} chưa thu:</span>
                        <span className="font-mono font-semibold text-amber-700">{formatMoney(preview.open_receivables_year)}</span>
                      </div>
                    </div>

                    {preview.unposted_count > 0 && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          Hiện còn <strong>{preview.unposted_count} phiếu thu/chi</strong> năm {financialYear} ở trạng thái Nháp/Chờ ghi sổ (chưa cộng vào thặng dư).
                        </span>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {/* RIGHT COLUMN: FORM & OVERRIDE SWITCH */}
            <div className="lg:col-span-6 space-y-3.5">
              {validationError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mã Đợt / Phương án *
                  </label>
                  <input
                    type="text"
                    value={customPlanCode}
                    onChange={(e) => setCustomPlanCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold bg-slate-50 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Niên độ Kế toán *
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={financialYear}
                    onChange={(e) => setFinancialYear(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Total Surplus + Manual Override Switch */}
              <div className="p-3.5 border border-slate-200 rounded-2xl space-y-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">Tổng Thặng dư Niên độ (đ) *</label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isManualOverride}
                      onChange={(e) => handleToggleOverride(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-[11px] font-bold text-amber-700 inline-flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3" />
                      Điều chỉnh ngoài sổ
                    </span>
                  </label>
                </div>

                <input
                  type="number"
                  min={0}
                  value={effectiveTotalSurplus}
                  readOnly={!isManualOverride}
                  onChange={(e) => setManualTotalSurplus(Number(e.target.value))}
                  className={`w-full px-3.5 py-2 border rounded-xl text-sm font-mono font-extrabold outline-none ${
                    isManualOverride
                      ? 'border-amber-400 bg-white text-slate-900 focus:ring-2 focus:ring-amber-200'
                      : 'border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed'
                  }`}
                  required
                />

                {!isManualOverride ? (
                  <p className="text-[10.5px] text-emerald-700 font-medium flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    Đang khóa tự động theo số đối chiếu từ Sổ cái tài chính năm {financialYear}.
                  </p>
                ) : (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        Chênh lệch so với số tự tính:{' '}
                        <strong className={overrideDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {overrideDelta >= 0 ? '+' : ''}{formatMoney(overrideDelta)}
                        </strong>
                      </span>
                      {preview && preview.net_debt_cashflow !== 0 && (
                        <button
                          type="button"
                          onClick={handleApplyOperatingOnly}
                          className="text-[10.5px] font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          Chỉ lấy Thu-Chi SXKD
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={2}
                      value={adjustmentReason}
                      onChange={(e) => setAdjustmentReason(e.target.value)}
                      placeholder="Bắt buộc nhập lý do / số biên bản quyết toán (VD: Trừ khấu hao TSCĐ, thuế TNDN ngoài sổ...)"
                      className="w-full px-3 py-2 border border-amber-300 bg-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-amber-200"
                      required
                    />
                  </div>
                )}
              </div>

              {/* Reserve Fund Rate & Distributable Surplus */}
              <div className="p-3.5 border border-emerald-200 bg-emerald-50/30 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    Trích Quỹ chung không chia (Tối thiểu 5%) *
                  </label>
                  <div className="flex items-center gap-1">
                    {[5, 10, 15].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setReserveFundRate(r)}
                        className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold cursor-pointer transition ${
                          clampedReserveRate === r
                            ? 'bg-purple-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {r}%
                      </button>
                    ))}
                    <input
                      type="number"
                      min={minReserveRate}
                      max={99}
                      step={0.5}
                      value={reserveFundRate}
                      onChange={(e) => setReserveFundRate(Number(e.target.value))}
                      className="w-16 px-2 py-0.5 border border-purple-300 rounded-lg text-xs font-bold text-purple-900 bg-white text-center"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white border border-purple-200 rounded-xl p-2.5">
                    <span className="text-[10.5px] text-slate-500 block">Giữ lại Quỹ không chia ({clampedReserveRate}%)</span>
                    <span className="font-mono font-extrabold text-purple-800">{formatMoney(reserveFundAmount)}</span>
                  </div>
                  <div className="bg-white border border-emerald-300 rounded-xl p-2.5">
                    <span className="text-[10.5px] text-slate-500 block">Thặng dư Khả dụng chia ({100 - clampedReserveRate}%)</span>
                    <span className="font-mono font-extrabold text-emerald-800">{formatMoney(distributableSurplus)}</span>
                  </div>
                </div>

                {exceedsCashBalance && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Thặng dư khả dụng ({formatMoney(distributableSurplus)}) đang vượt tồn quỹ tiền mặt hiện tại ({formatMoney(preview?.current_cash_balance || 0)}). Khi thực thi nên chọn <strong>Tái đầu tư thành Vốn góp</strong> hoặc thu hồi công nợ trước.
                    </span>
                  </div>
                )}
              </div>

              {/* Distribution Weights */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tỷ trọng Dịch vụ nội bộ (%) *
                  </label>
                  <input
                    type="number"
                    min={minServiceWeight}
                    max={100}
                    value={serviceUsageWeight}
                    onChange={(e) => setServiceUsageWeight(Math.min(100, Math.max(minServiceWeight, Number(e.target.value))))}
                    className="w-full px-3 py-2 border border-blue-300 rounded-xl text-xs font-bold text-blue-900 outline-none"
                    required
                  />
                  <span className="text-[10px] text-blue-700 font-bold block mt-0.5">
                    ≥ {minServiceWeight}% Luật HTX 2023 • {formatMoney(svcPoolAmount)}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tỷ trọng Vốn góp (%) *
                  </label>
                  <input
                    type="number"
                    value={capitalWeight}
                    readOnly
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded-xl text-xs font-bold text-slate-700 cursor-not-allowed outline-none"
                  />
                  <span className="text-[10px] text-slate-500 font-semibold block mt-0.5">
                    Tự động bù 100% • {formatMoney(capPoolAmount)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isPending || effectiveTotalSurplus <= 0}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isPending ? 'Đang lưu...' : editingPlan ? 'Lưu cập nhật & Tính lại' : 'Tạo đợt phân chia'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
