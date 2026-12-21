import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, ShieldCheck, SlidersHorizontal, FileText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchSurplusPreviewApi, SurplusPlanPayload } from '@/services/memberService';
import { SurplusReconciliationPreviewPanel } from './SurplusReconciliationPreviewPanel';

interface CreateSurplusPlanModalProps {
  isOpen: boolean;
  editingPlan?: any | null;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (formData: SurplusPlanPayload) => void;
  isPending: boolean;
}

const formatMoney = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const CreateSurplusPlanModal: React.FC<CreateSurplusPlanModalProps> = ({
  isOpen,
  editingPlan,
  serverError,
  onClose,
  onSubmit,
  isPending,
}) => {
  const currentYear = new Date().getFullYear();
  const [financialYear, setFinancialYear] = useState<number>(currentYear);
  const [customPlanCode, setCustomPlanCode] = useState<string>(`PADP-${currentYear}-01`);
  const [accountingBasis, setAccountingBasis] = useState<'CASH_FLOW' | 'DOUBLE_ENTRY_LEDGER'>('DOUBLE_ENTRY_LEDGER');
  const [isManualOverride, setIsManualOverride] = useState<boolean>(false);
  const [manualTotalSurplus, setManualTotalSurplus] = useState<number>(0);
  const [adjustmentReason, setAdjustmentReason] = useState<string>('');
  const [reserveFundRate, setReserveFundRate] = useState<number>(5);
  const [developmentFundRate, setDevelopmentFundRate] = useState<number>(0);
  const [welfareFundRate, setWelfareFundRate] = useState<number>(0);
  const [serviceUsageWeight, setServiceUsageWeight] = useState<number>(70);
  const [autoDeductOverdueDebt, setAutoDeductOverdueDebt] = useState<boolean>(false);
  const [resolutionNumber, setResolutionNumber] = useState<string>('');
  const [resolutionDate, setResolutionDate] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (editingPlan) {
        setFinancialYear(Number(editingPlan.financial_year || currentYear));
        setCustomPlanCode(editingPlan.plan_code || `PADP-${editingPlan.financial_year || currentYear}-01`);
        setAccountingBasis(editingPlan.accounting_basis === 'DOUBLE_ENTRY_LEDGER' ? 'DOUBLE_ENTRY_LEDGER' : 'CASH_FLOW');
        setIsManualOverride(Boolean(editingPlan.is_manual_override));
        setManualTotalSurplus(Number(editingPlan.total_surplus || 0));
        setAdjustmentReason(editingPlan.adjustment_reason || '');
        setReserveFundRate(Number(editingPlan.reserve_fund_rate ?? 5));
        setDevelopmentFundRate(Number(editingPlan.development_fund_rate ?? 0));
        setWelfareFundRate(Number(editingPlan.welfare_fund_rate ?? 0));
        setServiceUsageWeight(Number(editingPlan.service_usage_weight ?? 70));
        setAutoDeductOverdueDebt(Boolean(editingPlan.auto_deduct_overdue_debt));
        setResolutionNumber(editingPlan.resolution_number || '');
        setResolutionDate(editingPlan.resolution_date || '');
      } else {
        setFinancialYear(currentYear);
        setCustomPlanCode(`PADP-${currentYear}-${Date.now().toString().slice(-3)}`);
        setAccountingBasis('DOUBLE_ENTRY_LEDGER');
        setIsManualOverride(false);
        setAdjustmentReason('');
        setReserveFundRate(5);
        setDevelopmentFundRate(0);
        setWelfareFundRate(0);
        setServiceUsageWeight(70);
        setAutoDeductOverdueDebt(false);
        setResolutionNumber('');
        setResolutionDate('');
      }
      setValidationError(null);
    }
  }, [isOpen, editingPlan, currentYear]);

  const { data: preview, isLoading: isLoadingPreview, isError: isPreviewError } = useQuery({
    queryKey: ['surplusPreview', financialYear],
    queryFn: () => fetchSurplusPreviewApi(financialYear),
    enabled: isOpen && financialYear >= 2000 && financialYear <= 2100,
  });

  // Auto-fallback to CASH_FLOW if ledger has no entries yet and not editing
  useEffect(() => {
    if (preview && !editingPlan && !preview.ledger_reconciliation?.has_ledger_entries && preview.system_computed_surplus > 0) {
      setAccountingBasis('CASH_FLOW');
    }
  }, [preview, editingPlan]);

  const ledgerSurplusAfterTax = preview?.ledger_reconciliation?.ledger_net_surplus_after_tax ?? 0;
  const cashflowSurplus = preview?.system_computed_surplus ?? 0;
  const systemBasisSurplus = accountingBasis === 'DOUBLE_ENTRY_LEDGER' ? ledgerSurplusAfterTax : cashflowSurplus;

  useEffect(() => {
    if (preview && !isManualOverride) {
      setManualTotalSurplus(systemBasisSurplus);
    }
  }, [preview, isManualOverride, systemBasisSurplus]);

  if (!isOpen) return null;

  const minServiceWeight = preview?.min_service_usage_weight ?? 51;
  const minReserveRate = preview?.min_reserve_fund_rate ?? 5;
  const effectiveTotalSurplus = isManualOverride ? manualTotalSurplus : systemBasisSurplus;

  const clampedReserveRate = Math.min(95, Math.max(minReserveRate, Number(reserveFundRate || minReserveRate)));
  const safeDevRate = Math.min(90, Math.max(0, Number(developmentFundRate || 0)));
  const safeWelfareRate = Math.min(90, Math.max(0, Number(welfareFundRate || 0)));
  const totalFundRates = clampedReserveRate + safeDevRate + safeWelfareRate;

  const reserveFundAmount = Math.round((effectiveTotalSurplus * clampedReserveRate) / 100);
  const devFundAmount = Math.round((effectiveTotalSurplus * safeDevRate) / 100);
  const welfareFundAmount = Math.round((effectiveTotalSurplus * safeWelfareRate) / 100);
  const distributableSurplus = Math.max(0, effectiveTotalSurplus - reserveFundAmount - devFundAmount - welfareFundAmount);

  const capitalWeight = Math.max(0, 100 - serviceUsageWeight);
  const svcPoolAmount = Math.round((distributableSurplus * serviceUsageWeight) / 100);
  const capPoolAmount = Math.max(0, distributableSurplus - svcPoolAmount);

  const ledger421 = preview?.ledger_reconciliation?.undistributed_surplus_421_balance ?? 0;
  const exceeds421 =
    accountingBasis === 'DOUBLE_ENTRY_LEDGER' &&
    Boolean(preview?.ledger_reconciliation?.has_ledger_entries) &&
    effectiveTotalSurplus > ledger421;
  const exceedsCashBalance = preview !== undefined && distributableSurplus > preview.current_cash_balance;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (effectiveTotalSurplus <= 0) {
      setValidationError('Tổng Thặng dư phải lớn hơn 0 đ. Hãy kiểm tra lại chứng từ hoặc bật điều chỉnh ngoài sổ.');
      return;
    }
    if (clampedReserveRate < minReserveRate) {
      setValidationError(`Tỷ lệ trích Quỹ chung không chia phải tối thiểu ${minReserveRate}% theo Luật HTX 2023.`);
      return;
    }
    if (totalFundRates >= 100) {
      setValidationError(`Tổng tỷ lệ trích lập các quỹ (${totalFundRates}%) phải nhỏ hơn 100%.`);
      return;
    }
    if (serviceUsageWeight < minServiceWeight) {
      setValidationError(`Tỷ trọng phân phối theo dịch vụ phải tối thiểu ${minServiceWeight}% theo Điều 85 Luật HTX 2023.`);
      return;
    }
    if (isManualOverride && adjustmentReason.trim().length < 5) {
      setValidationError('Vui lòng nhập Lý do / Căn cứ điều chỉnh (tối thiểu 5 ký tự) để lưu vết kiểm toán.');
      return;
    }

    const ledger = preview?.ledger_reconciliation;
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
      development_fund_rate: Number(safeDevRate),
      welfare_fund_rate: Number(safeWelfareRate),
      internal_service_surplus: ledger ? Math.max(0, ledger.internal_surplus) : undefined,
      external_service_surplus: ledger ? Math.max(0, ledger.external_surplus) : undefined,
      corporate_tax_amount: ledger ? ledger.estimated_corporate_tax : 0,
      accounting_basis: accountingBasis,
      auto_deduct_overdue_debt: autoDeductOverdueDebt,
      resolution_number: resolutionNumber.trim() || undefined,
      resolution_date: resolutionDate || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-5xl max-h-[92vh] overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl animate-fade-in flex flex-col">
        <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-50 to-white px-6 py-4 shrink-0">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">
              Phân hệ Tài chính HTX • Luật HTX 17/2023/QH15 &amp; Thông tư 71/2024/TT-BTC
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-slate-900">
              {editingPlan ? `Chỉnh sửa Phương án ${editingPlan.plan_code}` : 'Khai báo & Đối chiếu Phương án Phân phối Thặng dư'}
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

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6">
              <SurplusReconciliationPreviewPanel
                financialYear={financialYear}
                preview={preview}
                isLoading={isLoadingPreview}
                isError={isPreviewError}
                accountingBasis={accountingBasis}
                onSelectBasis={setAccountingBasis}
              />
            </div>

            <div className="lg:col-span-6 space-y-3">
              {(validationError || serverError) && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{validationError || serverError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mã Đợt / Phương án *</label>
                  <input
                    type="text"
                    value={customPlanCode}
                    onChange={(e) => setCustomPlanCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold bg-slate-50 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Niên độ Kế toán *</label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    value={financialYear}
                    disabled={Boolean(editingPlan)}
                    onChange={(e) => setFinancialYear(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 disabled:bg-slate-100"
                    required
                  />
                </div>
              </div>

              {/* Total Surplus + Override */}
              <div className="p-3 border border-slate-200 rounded-2xl space-y-2 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">Tổng Thặng dư Phân phối (đ) *</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isManualOverride}
                      onChange={(e) => {
                        setIsManualOverride(e.target.checked);
                        if (e.target.checked) setManualTotalSurplus(systemBasisSurplus);
                        else setAdjustmentReason('');
                      }}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-[11px] font-bold text-amber-700 inline-flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3" /> Điều chỉnh ngoài sổ
                    </span>
                  </label>
                </div>
                <input
                  type="number"
                  min={0}
                  value={effectiveTotalSurplus}
                  readOnly={!isManualOverride}
                  onChange={(e) => setManualTotalSurplus(Number(e.target.value))}
                  className={`w-full px-3 py-2 border rounded-xl text-sm font-mono font-extrabold outline-none ${
                    isManualOverride ? 'border-amber-400 bg-white text-slate-900' : 'border-slate-200 bg-slate-100 text-slate-700 cursor-not-allowed'
                  }`}
                  required
                />
                {!isManualOverride ? (
                  <p className="text-[10.5px] text-emerald-700 font-medium flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    Khóa tự động theo {accountingBasis === 'DOUBLE_ENTRY_LEDGER' ? 'Báo cáo KQKD B02-HTX' : 'Sổ quỹ Thu–Chi'} năm {financialYear}.
                  </p>
                ) : (
                  <textarea
                    rows={2}
                    value={adjustmentReason}
                    onChange={(e) => setAdjustmentReason(e.target.value)}
                    placeholder="Bắt buộc nhập lý do điều chỉnh (VD: Trừ khấu hao TSCĐ, biên bản quyết toán ĐHTV...)"
                    className="w-full px-3 py-2 border border-amber-300 bg-white rounded-xl text-xs outline-none"
                    required
                  />
                )}
                {exceeds421 && (
                  <p className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    Lưu ý: Tổng phân phối ({formatMoney(effectiveTotalSurplus)}) vượt số dư TK 421 trên B01-HTX ({formatMoney(ledger421)}).
                  </p>
                )}
              </div>

              {/* Multi-Fund Retention */}
              <div className="p-3 border border-emerald-200 bg-emerald-50/30 rounded-2xl space-y-2">
                <div className="text-xs font-bold text-slate-800">Trích lập các Quỹ HTX trước khi chia xã viên</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="text-[10.5px] font-bold text-purple-800 block mb-0.5">Quỹ chung (≥5%)</label>
                    <input
                      type="number"
                      min={minReserveRate}
                      max={95}
                      step={0.5}
                      value={reserveFundRate}
                      onChange={(e) => setReserveFundRate(Number(e.target.value))}
                      className="w-full px-2 py-1.5 border border-purple-300 rounded-lg font-bold text-purple-900 bg-white"
                    />
                    <span className="text-[10px] text-purple-700 font-mono">{formatMoney(reserveFundAmount)}</span>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-700 block mb-0.5">Quỹ ĐTPT (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      step={0.5}
                      value={developmentFundRate}
                      onChange={(e) => setDevelopmentFundRate(Number(e.target.value))}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg font-bold text-slate-800 bg-white"
                    />
                    <span className="text-[10px] text-slate-500 font-mono">{formatMoney(devFundAmount)}</span>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-700 block mb-0.5">Quỹ Phúc lợi (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      step={0.5}
                      value={welfareFundRate}
                      onChange={(e) => setWelfareFundRate(Number(e.target.value))}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg font-bold text-slate-800 bg-white"
                    />
                    <span className="text-[10px] text-slate-500 font-mono">{formatMoney(welfareFundAmount)}</span>
                  </div>
                </div>
                <div className="bg-white border border-emerald-300 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-900">Thặng dư Khả dụng chia xã viên ({Math.max(0, 100 - totalFundRates)}%):</span>
                  <span className="font-mono font-black text-emerald-800">{formatMoney(distributableSurplus)}</span>
                </div>
                {exceedsCashBalance && (
                  <p className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    Thặng dư chia ({formatMoney(distributableSurplus)}) lớn hơn tổng quỹ tiền mặt + ngân hàng hiện tại ({formatMoney(preview?.current_cash_balance || 0)}). Có thể thực thi bằng Tái đầu tư vốn góp.
                  </p>
                )}
              </div>

              {/* Distribution Weights + Presets */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">Tỷ trọng chia xã viên (Điều 85 Luật HTX 2023):</span>
                  <div className="flex items-center gap-1">
                    {[70, 60, 51].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setServiceUsageWeight(w)}
                        className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                          serviceUsageWeight === w ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {w}/{100 - w}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">Theo Dịch vụ (≥{minServiceWeight}%)</label>
                    <input
                      type="number"
                      min={minServiceWeight}
                      max={100}
                      value={serviceUsageWeight}
                      onChange={(e) => setServiceUsageWeight(Math.min(100, Math.max(minServiceWeight, Number(e.target.value))))}
                      className="w-full px-3 py-1.5 border border-blue-300 rounded-xl text-xs font-bold text-blue-900"
                      required
                    />
                    <span className="text-[10px] text-blue-700 font-mono">{formatMoney(svcPoolAmount)}</span>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-0.5">Theo Vốn góp (tự bù)</label>
                    <input
                      type="number"
                      value={capitalWeight}
                      readOnly
                      className="w-full px-3 py-1.5 border border-slate-200 bg-slate-100 rounded-xl text-xs font-bold text-slate-700"
                    />
                    <span className="text-[10px] text-slate-500 font-mono">{formatMoney(capPoolAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Debt Auto-Deduction & General Assembly Resolution */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 text-xs">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDeductOverdueDebt}
                    onChange={(e) => setAutoDeductOverdueDebt(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">
                      Tự động cấn trừ công nợ vật tư xã viên (TK 136)
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      Khấu trừ dư nợ vật tư đang mở trước khi chi trả tiền mặt/chuyển khoản hoặc tái đầu tư.
                    </span>
                  </div>
                </label>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80">
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-600 mb-0.5 flex items-center gap-1">
                      <FileText className="w-3 h-3" /> Số Nghị quyết ĐHTV
                    </label>
                    <input
                      type="text"
                      value={resolutionNumber}
                      onChange={(e) => setResolutionNumber(e.target.value)}
                      placeholder="VD: 05/NQ-ĐHTV-2026"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-600 block mb-0.5">Ngày ban hành NQ</label>
                    <input
                      type="date"
                      value={resolutionDate}
                      onChange={(e) => setResolutionDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isPending || effectiveTotalSurplus <= 0 || totalFundRates >= 100}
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
