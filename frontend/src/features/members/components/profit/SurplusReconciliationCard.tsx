import React, { useRef, useState } from 'react';
import { Calculator, SlidersHorizontal, ShieldCheck, FileText, Upload, Download, Loader2, BookOpen, CheckCircle2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { uploadSurplusResolutionApi, downloadSurplusResolutionApi } from '@/services/memberService';
import { formatDate } from '@/utils/formatters';

interface SurplusReconciliationCardProps {
  planData: any;
  canManageSurplus?: boolean;
  onNotify?: (message: string, type?: 'success' | 'danger') => void;
}

const formatMoney = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const SurplusReconciliationCard: React.FC<SurplusReconciliationCardProps> = ({
  planData,
  canManageSurplus = false,
  onNotify,
}) => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const ref = planData?.source_result_reference;
  const hasSnapshot = ref && typeof ref === 'object';
  const isManualOverride = Boolean(planData?.is_manual_override);
  const systemComputed = planData?.system_computed_surplus;
  const adjustmentReason = planData?.adjustment_reason;
  const isLedgerBasis = planData?.accounting_basis === 'DOUBLE_ENTRY_LEDGER';

  const handleUploadResolution = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !planData?.id) return;
    try {
      setIsUploading(true);
      await uploadSurplusResolutionApi(planData.id, file, planData.resolution_number || undefined, planData.resolution_date || undefined);
      queryClient.invalidateQueries({ queryKey: ['surplusPlanDetail', planData.id] });
      queryClient.invalidateQueries({ queryKey: ['surplusPlans'] });
      onNotify?.('Đã đính kèm tệp Nghị quyết Đại hội thành viên thành công!', 'success');
    } catch (err: any) {
      onNotify?.(err?.response?.data?.message || 'Tải lên tệp Nghị quyết thất bại', 'danger');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadResolution = async () => {
    if (!planData?.id) return;
    try {
      setIsDownloading(true);
      const blob = await downloadSurplusResolutionApi(planData.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.download = planData.resolution_document_name || `nghi_quyet_thang_du_${planData.financial_year}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: any) {
      onNotify?.(err?.response?.data?.message || 'Không thể tải tệp Nghị quyết', 'danger');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            {isLedgerBasis ? <BookOpen className="w-4 h-4" /> : <Calculator className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900">
              Căn cứ Kế toán, Trích lập Quỹ &amp; Nghị quyết ĐHTV (Niên độ {planData.financial_year})
            </h3>
            <p className="text-[11px] text-slate-500">
              Phương án <strong className="font-mono">{planData.plan_code}</strong> • Cơ sở:{' '}
              <strong>{isLedgerBasis ? 'Sổ cái Kế toán kép B02-HTX (TT 71/2024)' : 'Sổ quỹ Thu–Chi (Cash Basis)'}</strong>
              {planData.auto_deduct_overdue_debt ? ' • Có cấn trừ công nợ vật tư (TK 136)' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isManualOverride ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
              <SlidersHorizontal className="w-3 h-3" />
              Có điều chỉnh ngoài sổ
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              <ShieldCheck className="w-3 h-3" />
              Khớp 100% Sổ sách
            </span>
          )}
        </div>
      </div>

      {/* Fund & Source Breakdown Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
          <span className="text-[10px] text-slate-500 block">Quỹ chung không chia ({planData.reserve_fund_rate ?? 5}%)</span>
          <span className="font-mono font-extrabold text-purple-800">
            {formatMoney(Number(planData.unallocated_common_fund_amount || 0))}
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
          <span className="text-[10px] text-slate-500 block">Quỹ ĐTPT ({planData.development_fund_rate ?? 0}%)</span>
          <span className="font-mono font-extrabold text-slate-700">
            {formatMoney(Number(planData.development_fund_amount || 0))}
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
          <span className="text-[10px] text-slate-500 block">Quỹ Phúc lợi ({planData.welfare_fund_rate ?? 0}%)</span>
          <span className="font-mono font-extrabold text-slate-700">
            {formatMoney(Number(planData.welfare_fund_amount || 0))}
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
          <span className="text-[10px] text-slate-500 block">Thu SXKD / Nội bộ</span>
          <span className="font-mono font-extrabold text-emerald-700">
            +{formatMoney(Number(hasSnapshot ? ref.operating_income_total : planData.internal_service_surplus || 0))}
          </span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
          <span className="text-[10px] text-slate-500 block">Chi SXKD / Thuế TNDN</span>
          <span className="font-mono font-extrabold text-rose-700">
            -{formatMoney(Number(hasSnapshot ? ref.operating_expense_total : planData.corporate_tax_amount || 0))}
          </span>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
          <span className="text-[10px] text-emerald-800 block">Hệ thống đối chiếu</span>
          <span className="font-mono font-black text-emerald-900">
            {formatMoney(Number(systemComputed ?? (hasSnapshot ? ref.system_computed_surplus : planData.total_surplus) ?? 0))}
          </span>
        </div>
      </div>

      {/* General Assembly Resolution Governance Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-slate-50/80 border border-slate-200/80 rounded-xl text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
          <div className="min-w-0">
            <span className="font-bold text-slate-800">Nghị quyết Đại hội thành viên: </span>
            {planData.resolution_number ? (
              <span className="font-mono font-bold text-emerald-800">
                Số {planData.resolution_number}
                {planData.resolution_date ? ` (ngày ${formatDate(planData.resolution_date)})` : ''}
              </span>
            ) : (
              <span className="text-slate-400 italic">Chưa cập nhật số Nghị quyết</span>
            )}
            {planData.has_resolution_document && (
              <span className="ml-2 inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" /> {planData.resolution_document_name || 'Đã đính kèm'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {planData.has_resolution_document && (
            <button
              type="button"
              onClick={handleDownloadResolution}
              disabled={isDownloading}
              className="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
              Tải Nghị quyết
            </button>
          )}
          {canManageSurplus && planData.status !== 'CANCELLED' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={handleUploadResolution}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                {planData.has_resolution_document ? 'Cập nhật tệp NQ' : 'Đính kèm Nghị quyết'}
              </button>
            </>
          )}
        </div>
      </div>

      {isManualOverride && adjustmentReason && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
          <span className="font-bold">Lý do điều chỉnh ngoài sổ: </span>
          <span>{adjustmentReason}</span>
        </div>
      )}
    </div>
  );
};
