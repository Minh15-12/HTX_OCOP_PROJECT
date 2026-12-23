import React, { useMemo, useState, useRef } from 'react';
import { Printer, Download, Loader2, DollarSign, Receipt, Calendar, RotateCcw } from 'lucide-react';
import { DashboardMetrics } from '@/services/reportApi';
import { CashTransaction, PeriodSummary } from '@/services/financeApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { getVietnamDateString } from '@/utils/formatters';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

const STATUS_LABELS: Record<string, string> = {
  POSTED: 'Đã ghi sổ',
  APPROVED: 'Đã duyệt',
  DRAFT: 'Nháp (Chờ duyệt)',
  REVERSED: 'Đã đảo bút toán',
};

interface CashReportFilters {
  year?: number | '';
  quarter?: number | '';
  month?: number | '';
  date_from?: string;
  date_to?: string;
}

interface FinanceCashbookReportTabProps {
  metrics?: DashboardMetrics;
  cashTransactions: CashTransaction[];
  periodSummary?: PeriodSummary | null;
  filters?: CashReportFilters;
  onFiltersChange?: (next: CashReportFilters) => void;
  isLoading: boolean;
  onExportExcel: () => void;
  isExportingExcel: boolean;
  onExportDebts: () => void;
  isExportingDebts: boolean;
}

export const FinanceCashbookReportTab: React.FC<FinanceCashbookReportTabProps> = ({
  metrics,
  cashTransactions,
  periodSummary,
  filters,
  onFiltersChange,
  isLoading,
  onExportExcel,
  isExportingExcel,
  onExportDebts,
  isExportingDebts,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const reportRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [fundChannelFilter, setFundChannelFilter] = useState<'ALL' | 'CASH_111' | 'BANK_112'>('ALL');

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => currentYear + 1 - i);
  }, []);

  const filteredTransactions = useMemo(() => {
    if (fundChannelFilter === 'ALL') return cashTransactions;
    return cashTransactions.filter((tx) => tx.fundChannel === fundChannelFilter);
  }, [cashTransactions, fundChannelFilter]);

  const postedTransactions = cashTransactions.filter(
    (c) => c.status === 'POSTED' && !c.reversalOfId
  );

  const totalIncome =
    periodSummary?.period_income ??
    postedTransactions
      .filter((c) => c.transactionType === 'INCOME')
      .reduce((s, c) => s + Number(c.amount || 0), 0);

  const totalExpense =
    periodSummary?.period_expense ??
    postedTransactions
      .filter((c) => c.transactionType === 'EXPENSE')
      .reduce((s, c) => s + Number(c.amount || 0), 0);

  const totalReceivables = Number(metrics?.finance?.total_receivables ?? metrics?.totalReceivables ?? 0);
  const netBalance = periodSummary?.closing_balance ?? totalIncome - totalExpense;

  const handlePrint = () => {
    window.print();
  };

  const handleExportPdf = async () => {
    if (!reportRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        reportRef.current,
        `bao_cao_so_quy_${getVietnamDateString()}`,
        { orientation: 'landscape' }
      );
    } catch (err) {
      console.error('Lỗi xuất PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white p-12 rounded-b-2xl border border-slate-200 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang tổng hợp sổ quỹ &amp; dòng tiền...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Export Toolbar & Period Filters */}
      <div className="bg-white p-3.5 rounded-b-2xl border border-slate-200 shadow-2xs space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Báo cáo Sổ quỹ Tiền mặt &amp; Dòng tiền (TT 71/2024/TT-BTC)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportDebts}
              disabled={isExportingDebts}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              {isExportingDebts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Receipt className="w-3.5 h-3.5" />}
              Xuất Sổ Công Nợ (.xlsx)
            </button>
            <button
              type="button"
              onClick={onExportExcel}
              disabled={isExportingExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              {isExportingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-emerald-600" />}
              Xuất Sổ Quỹ (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Tải PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              <Printer className="w-4 h-4" /> In trực tiếp
            </button>
          </div>
        </div>

        {onFiltersChange && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-bold text-[11px] uppercase text-slate-400">Kỳ báo cáo:</span>
            <select
              value={filters?.year || ''}
              aria-label="Chọn năm báo cáo"
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  year: e.target.value ? Number(e.target.value) : '',
                  quarter: e.target.value ? filters?.quarter : '',
                  month: e.target.value ? filters?.month : '',
                  date_from: '',
                  date_to: '',
                })
              }
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value="">Tất cả năm</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
            <select
              value={filters?.quarter || ''}
              aria-label="Chọn quý báo cáo"
              disabled={!filters?.year}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  quarter: e.target.value ? Number(e.target.value) : '',
                  month: '',
                  date_from: '',
                  date_to: '',
                })
              }
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-40"
            >
              <option value="">Cả năm</option>
              <option value={1}>Quý 1</option>
              <option value={2}>Quý 2</option>
              <option value={3}>Quý 3</option>
              <option value={4}>Quý 4</option>
            </select>
            <select
              value={filters?.month || ''}
              aria-label="Chọn tháng báo cáo"
              disabled={!filters?.year}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  quarter: '',
                  month: e.target.value ? Number(e.target.value) : '',
                  date_from: '',
                  date_to: '',
                })
              }
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-40"
            >
              <option value="">Tất cả tháng</option>
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </select>
            <select
              value={fundChannelFilter}
              aria-label="Lọc kênh quỹ"
              onChange={(e) => setFundChannelFilter(e.target.value as 'ALL' | 'CASH_111' | 'BANK_112')}
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">Tất cả kênh quỹ</option>
              <option value="CASH_111">TK 111 (Tiền mặt)</option>
              <option value="BANK_112">TK 112 (Ngân hàng)</option>
            </select>
            <input
              type="date"
              value={filters?.date_from || ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, year: '', quarter: '', month: '', date_from: e.target.value })
              }
              className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs text-slate-700"
            />
            <span>–</span>
            <input
              type="date"
              value={filters?.date_to || ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, year: '', quarter: '', month: '', date_to: e.target.value })
              }
              className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs text-slate-700"
            />
            {(filters?.year || filters?.month || filters?.date_from || filters?.date_to || fundChannelFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setFundChannelFilter('ALL');
                  onFiltersChange({ year: '', quarter: '', month: '', date_from: '', date_to: '' });
                }}
                className="text-[11px] font-bold text-rose-600 hover:underline ml-1 cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* Printable Report Body */}
      <div
        ref={reportRef}
        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5 break-words whitespace-normal print:border-none print:p-0"
      >
        <div className="flex flex-wrap justify-between items-start gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-sm font-black uppercase text-slate-900">
              {activeCooperative?.legal_name || activeCooperative?.short_name || 'HỢP TÁC XÃ'}
            </h2>
            <p className="text-[11px] text-slate-500">
              MST: {activeCooperative?.tax_code || '—'} • ĐC: {activeCooperative?.address || '—'}
            </p>
          </div>
          <div className="text-right text-xs">
            <span className="font-bold text-slate-800">Mẫu S07-HTX / TT 71/2024/TT-BTC</span>
            <p className="text-[11px] text-slate-500">
              Ngày in: {new Date().toLocaleDateString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="text-center space-y-1">
          <h3 className="text-base font-black text-slate-900 uppercase">
            BÁO CÁO TỔNG HỢP SỔ QUỸ TIỀN MẶT &amp; NGÂN HÀNG
          </h3>
          <p className="text-xs text-slate-500">
            {periodSummary?.date_from || periodSummary?.date_to
              ? `Kỳ báo cáo: ${periodSummary?.date_from || '...'} đến ${periodSummary?.date_to || '...'}`
              : 'Toàn bộ niên độ dữ liệu hiện có'}
          </p>
        </div>

        {/* Summary Cards */}
        {fundChannelFilter !== 'ALL' && (
          <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-[11.5px] text-blue-800 font-medium">
            Bảng chi tiết đang lọc theo <strong>{fundChannelFilter === 'BANK_112' ? 'TK 112 (Ngân hàng)' : 'TK 111 (Tiền mặt)'}</strong> ({filteredTransactions.length}/{cashTransactions.length} chứng từ). Các thẻ tổng hợp bên dưới phản ánh toàn bộ kỳ báo cáo.
          </div>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10.5px] font-bold uppercase text-slate-500">Tồn đầu kỳ</span>
            <p className="font-mono font-black text-slate-900 text-sm mt-0.5">
              {money(periodSummary?.opening_balance ?? 0)}
            </p>
          </div>
          <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200">
            <span className="text-[10.5px] font-bold uppercase text-emerald-700">Tổng Thu trong kỳ</span>
            <p className="font-mono font-black text-emerald-700 text-sm mt-0.5">
              +{money(totalIncome)}
            </p>
          </div>
          <div className="p-3 bg-rose-50/70 rounded-xl border border-rose-200">
            <span className="text-[10.5px] font-bold uppercase text-rose-700">Tổng Chi trong kỳ</span>
            <p className="font-mono font-black text-rose-700 text-sm mt-0.5">
              -{money(totalExpense)}
            </p>
          </div>
          <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200">
            <span className="text-[10.5px] font-bold uppercase text-blue-700">Tồn cuối kỳ</span>
            <p className="font-mono font-black text-blue-800 text-sm mt-0.5">{money(netBalance)}</p>
          </div>
          <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200">
            <span className="text-[10.5px] font-bold uppercase text-amber-800">Nợ phải thu hiện hành</span>
            <p className="font-mono font-black text-amber-800 text-sm mt-0.5">
              {money(totalReceivables)}
            </p>
          </div>
        </div>

        {/* Full Transaction Table (NO silent 15-row truncation) */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Ngày</th>
                <th className="py-2.5 px-3">Số phiếu</th>
                <th className="py-2.5 px-3">Kênh quỹ</th>
                <th className="py-2.5 px-3">Loại</th>
                <th className="py-2.5 px-3">Hạng mục &amp; Diễn giải</th>
                <th className="py-2.5 px-3 text-right">Số tiền (VNĐ)</th>
                <th className="py-2.5 px-3 text-center">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Không có chứng từ thu/chi nào phù hợp bộ lọc đã chọn.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isIncome = tx.transactionType === 'INCOME';
                  const isReversed = tx.status === 'REVERSED' || Boolean(tx.reversalOfId);
                  return (
                    <tr
                      key={tx.id}
                      className={`break-inside-avoid ${isReversed ? 'opacity-65 bg-slate-50/80' : ''}`}
                    >
                      <td className="py-2 px-3 font-mono whitespace-nowrap">{tx.transactionDate}</td>
                      <td className="py-2 px-3 font-mono font-bold whitespace-nowrap">
                        {tx.voucherNumber}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {tx.fundChannel === 'BANK_112' ? 'TK 112 (NH)' : 'TK 111 (TM)'}
                      </td>
                      <td className="py-2 px-3 font-bold whitespace-nowrap">
                        <span className={isIncome ? 'text-emerald-700' : 'text-rose-700'}>
                          {isIncome ? 'Phiếu Thu' : 'Phiếu Chi'}
                        </span>
                      </td>
                      <td className="py-2 px-3 break-words whitespace-normal min-w-[200px]">
                        <div className="font-bold text-slate-800">{tx.category}</div>
                        <div className="text-[11px] text-slate-500">
                          {tx.personName} {tx.description ? `— ${tx.description}` : ''}
                        </div>
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${
                          tx.status === 'REVERSED'
                            ? 'line-through text-slate-400'
                            : isIncome
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {money(tx.amount)}
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold ${
                            tx.status === 'POSTED'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : tx.status === 'REVERSED'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : tx.status === 'APPROVED'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {tx.status === 'REVERSED' && <RotateCcw className="w-3 h-3" />}
                          {STATUS_LABELS[tx.status] || tx.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
