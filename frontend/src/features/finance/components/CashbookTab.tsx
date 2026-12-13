import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Printer,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  FileSpreadsheet,
  Lock,
  CheckCircle2,
  Clock,
  RotateCcw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  CashTransaction,
  CashTransactionsQuery,
  PeriodSummary,
  AccountingPeriodRecord,
} from '@/services/financeApi';
import { Pagination } from '@/components/ui/Pagination';
import { downloadServerReportXlsx } from '@/utils/exportUtils';
import { getVietnamDateString } from '@/utils/formatters';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashbookTabProps {
  cashList: CashTransaction[];
  meta: { page: number; per_page: number; total: number; last_page: number };
  periodSummary: PeriodSummary | null;
  periods: AccountingPeriodRecord[];
  filters: CashTransactionsQuery;
  onFiltersChange: (next: CashTransactionsQuery) => void;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  onOpenModal: () => void;
  onPrintVoucher: (item: CashTransaction) => void;
  selectedId?: string;
  onSelectRow?: (item: CashTransaction) => void;
  onApprove?: (id: string) => void;
  onPost?: (id: string) => void;
  onReverse?: (id: string, reason: string) => void;
  isProcessingId?: string | null;
  canManageFinance?: boolean;
  canApproveFinance?: boolean;
}

export const CashbookTab: React.FC<CashbookTabProps> = ({
  cashList,
  meta,
  periodSummary,
  periods,
  filters,
  onFiltersChange,
  isLoading = false,
  error,
  onRetry,
  onOpenModal,
  onPrintVoucher,
  selectedId,
  onSelectRow,
  onApprove,
  onPost,
  onReverse,
  isProcessingId,
  canManageFinance = true,
  canApproveFinance = true,
}) => {
  const [reverseTarget, setReverseTarget] = useState<CashTransaction | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const itemsWithBalance = useMemo(() => {
    const canComputeClientRunningBalance =
      meta.page <= 1 &&
      meta.last_page <= 1 &&
      !filters.search &&
      !filters.transaction_type &&
      !filters.status &&
      !filters.fund_channel;

    if (!canComputeClientRunningBalance) {
      return cashList.map((c) => ({
        ...c,
        runningBalance: null as number | null,
      }));
    }

    const opening = periodSummary?.opening_balance ?? 0;
    const postedChrono = cashList
      .filter((c) => c.status === 'POSTED' && !c.reversalOfId)
      .slice()
      .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));

    let running = opening;
    const runningMap: Record<string, number> = {};
    postedChrono.forEach((c) => {
      running += c.transactionType === 'INCOME' ? c.amount : -c.amount;
      runningMap[c.id] = running;
    });

    return cashList.map((c) => ({
      ...c,
      runningBalance:
        c.status === 'POSTED' && !c.reversalOfId
          ? (runningMap[c.id] ?? null)
          : null,
    }));
  }, [
    cashList,
    periodSummary?.opening_balance,
    meta.page,
    meta.last_page,
    filters.search,
    filters.transaction_type,
    filters.status,
    filters.fund_channel,
  ]);

  const setFilterToday = () => {
    const today = getVietnamDateString();
    onFiltersChange({
      ...filters,
      page: 1,
      year: '',
      quarter: '',
      month: '',
      accounting_period_id: '',
      date_from: today,
      date_to: today,
    });
  };

  const setFilterThisMonth = () => {
    const d = new Date();
    onFiltersChange({
      ...filters,
      page: 1,
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      quarter: '',
      accounting_period_id: '',
      date_from: '',
      date_to: '',
    });
  };

  const setFilterThisQuarter = () => {
    const d = new Date();
    const q = Math.floor(d.getMonth() / 3) + 1;
    onFiltersChange({
      ...filters,
      page: 1,
      year: d.getFullYear(),
      quarter: q,
      month: '',
      accounting_period_id: '',
      date_from: '',
      date_to: '',
    });
  };

  const clearTimeFilters = () => {
    onFiltersChange({
      ...filters,
      page: 1,
      year: '',
      quarter: '',
      month: '',
      accounting_period_id: '',
      date_from: '',
      date_to: '',
    });
  };

  const exportCSVFallback = () => {
    const headers = [
      'Số phiếu',
      'Loại phiếu',
      'Trạng thái',
      'Kênh quỹ',
      'Ngày chứng từ',
      'Hạng mục',
      'Số tiền (VNĐ)',
      'Đối tác',
      'Hình thức',
      'Mô tả',
    ];
    const rows = itemsWithBalance.map((c) => [
      c.voucherNumber,
      c.transactionType === 'INCOME' ? 'Thu tiền' : 'Chi tiền',
      c.status === 'POSTED'
        ? 'Đã ghi sổ'
        : c.status === 'APPROVED'
        ? 'Đã duyệt'
        : c.status === 'REVERSED'
        ? 'Đã đảo bút toán'
        : 'Nháp',
      c.fundChannel === 'BANK_112' ? 'Ngân hàng (TK 112)' : 'Tiền mặt (TK 111)',
      c.transactionDate,
      `"${c.category.replace(/"/g, '""')}"`,
      c.amount,
      `"${c.personName.replace(/"/g, '""')}"`,
      c.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt',
      `"${(c.description || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `So_quy_thu_chi_${getVietnamDateString()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const cleanParams: Record<string, any> = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (k !== 'page' && k !== 'per_page' && v !== undefined && v !== null && v !== '') {
          cleanParams[k] = v;
        }
      });
      await downloadServerReportXlsx(
        '/reports/export/cash-book',
        `so_quy_tien_mat_${getVietnamDateString()}.xlsx`,
        cleanParams
      );
    } catch {
      exportCSVFallback();
    } finally {
      setIsExporting(false);
    }
  };

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.transaction_type ||
      filters.status ||
      filters.fund_channel ||
      filters.year ||
      filters.quarter ||
      filters.month ||
      filters.accounting_period_id ||
      filters.date_from ||
      filters.date_to
  );

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden space-y-0">
      {/* Period Balance Carryover Summary Strip */}
      {periodSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 bg-emerald-50/50 border-b border-emerald-100">
          <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Tồn Đầu Kỳ {periodSummary.date_from ? `(Trước ${periodSummary.date_from})` : ''}
            </span>
            <p className="text-sm font-black font-mono text-slate-800 mt-0.5">
              {money(periodSummary.opening_balance)}
            </p>
          </div>
          <div className="bg-white px-3.5 py-2.5 rounded-xl border border-emerald-200">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">
              Tổng Thu Trong Kỳ (Đã ghi sổ)
            </span>
            <p className="text-sm font-black font-mono text-emerald-700 mt-0.5">
              +{money(periodSummary.period_income)}
            </p>
          </div>
          <div className="bg-white px-3.5 py-2.5 rounded-xl border border-rose-200">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-rose-700">
              Tổng Chi Trong Kỳ (Đã ghi sổ)
            </span>
            <p className="text-sm font-black font-mono text-rose-700 mt-0.5">
              -{money(periodSummary.period_expense)}
            </p>
          </div>
          <div className="bg-white px-3.5 py-2.5 rounded-xl border border-blue-200">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-blue-700">
              Tồn Cuối Kỳ (Đầu + Thu - Chi)
            </span>
            <p className="text-sm font-black font-mono text-blue-800 mt-0.5">
              {money(periodSummary.closing_balance)}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5 font-mono">
              111: {money(periodSummary.cash_111_closing)} • 112: {money(periodSummary.bank_112_closing)}
            </p>
          </div>
        </div>
      )}

      {/* Controls Bar */}
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search || ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, page: 1, search: e.target.value })
              }
              placeholder="Tìm theo số phiếu, đối tác, diễn giải..."
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={filters.transaction_type || ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                transaction_type: e.target.value as any,
              })
            }
            className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="">Tất cả Thu / Chi</option>
            <option value="INCOME">Phiếu Thu (Vào quỹ)</option>
            <option value="EXPENSE">Phiếu Chi (Ra quỹ)</option>
          </select>

          <select
            value={filters.fund_channel || ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                fund_channel: e.target.value as any,
              })
            }
            className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="">Mọi kênh quỹ (111 &amp; 112)</option>
            <option value="CASH_111">Tiền mặt (TK 111)</option>
            <option value="BANK_112">Ngân hàng (TK 112)</option>
          </select>

          <select
            value={filters.status || ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                status: e.target.value as any,
              })
            }
            className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="">Mọi trạng thái</option>
            <option value="DRAFT">Nháp (Chờ duyệt)</option>
            <option value="APPROVED">Đã duyệt (Chờ ghi sổ)</option>
            <option value="POSTED">Đã ghi sổ vào quỹ</option>
            <option value="REVERSED">Đã đảo bút toán</option>
          </select>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            )}
            Xuất Sổ quỹ (.xlsx)
          </button>

          {canManageFinance && (
            <button
              type="button"
              onClick={onOpenModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Lập phiếu Thu / Chi
            </button>
          )}
        </div>

        {/* Historical Year / Quarter / Month / Period / Custom Date Row */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-200/60 text-xs text-slate-600">
          <span className="font-bold text-[11px] uppercase tracking-wider text-slate-400 mr-1">
            Kỳ lịch sử:
          </span>
          <button
            type="button"
            onClick={clearTimeFilters}
            className={`px-2 py-0.5 rounded-lg font-bold text-[11px] cursor-pointer ${
              !filters.year && !filters.date_from && !filters.date_to && !filters.accounting_period_id
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Toàn thời gian
          </button>
          <button
            type="button"
            onClick={setFilterToday}
            className="px-2 py-0.5 rounded-lg font-bold text-[11px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={setFilterThisMonth}
            className="px-2 py-0.5 rounded-lg font-bold text-[11px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Tháng này
          </button>
          <button
            type="button"
            onClick={setFilterThisQuarter}
            className="px-2 py-0.5 rounded-lg font-bold text-[11px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Quý này
          </button>

          <select
            value={filters.year || ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                year: e.target.value ? Number(e.target.value) : '',
                accounting_period_id: '',
                date_from: '',
                date_to: '',
              })
            }
            className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-700 cursor-pointer"
          >
            <option value="">Chọn Năm</option>
            <option value={2026}>Năm 2026</option>
            <option value={2025}>Năm 2025</option>
            <option value={2024}>Năm 2024</option>
            <option value={2023}>Năm 2023</option>
          </select>

          <select
            value={filters.quarter || ''}
            disabled={!filters.year}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                quarter: e.target.value ? Number(e.target.value) : '',
                month: '',
                accounting_period_id: '',
                date_from: '',
                date_to: '',
              })
            }
            className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-700 cursor-pointer disabled:opacity-40"
          >
            <option value="">Quý (Cả năm)</option>
            <option value={1}>Quý 1</option>
            <option value={2}>Quý 2</option>
            <option value={3}>Quý 3</option>
            <option value={4}>Quý 4</option>
          </select>

          <select
            value={filters.month || ''}
            disabled={!filters.year}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                month: e.target.value ? Number(e.target.value) : '',
                quarter: '',
                accounting_period_id: '',
                date_from: '',
                date_to: '',
              })
            }
            className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-700 cursor-pointer disabled:opacity-40"
          >
            <option value="">Tháng</option>
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>

          {periods.length > 0 && (
            <select
              value={filters.accounting_period_id || ''}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  page: 1,
                  accounting_period_id: e.target.value,
                  year: '',
                  quarter: '',
                  month: '',
                  date_from: '',
                  date_to: '',
                })
              }
              className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] font-bold text-emerald-800 cursor-pointer"
            >
              <option value="">Theo Kỳ Kế Toán...</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.period_code} ({p.start_date} → {p.end_date}) {p.status === 'CLOSED' ? '🔒' : ''}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[11px] text-slate-400">Từ:</span>
            <input
              type="date"
              value={filters.date_from || ''}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  page: 1,
                  year: '',
                  quarter: '',
                  month: '',
                  accounting_period_id: '',
                  date_from: e.target.value,
                })
              }
              className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
            />
            <span className="text-[11px] text-slate-400">Đến:</span>
            <input
              type="date"
              value={filters.date_to || ''}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  page: 1,
                  year: '',
                  quarter: '',
                  month: '',
                  accounting_period_id: '',
                  date_to: e.target.value,
                })
              }
              className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
            />
          </div>
        </div>
      </div>

      {Boolean(error) && (
        <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải sổ quỹ tiền mặt từ máy chủ.</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-700 cursor-pointer"
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
            <span>Đang tải chứng từ sổ quỹ...</span>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4">Số chứng từ</th>
                <th className="py-3 px-4">Loại phiếu</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4">Hạng mục</th>
                <th className="py-3 px-4 text-right">Số tiền phát sinh</th>
                <th className="py-3 px-4 text-right">Tồn quỹ lũy kế</th>
                <th className="py-3 px-4">Ngày chứng từ</th>
                <th className="py-3 px-4">Đối tác / Người nộp-nhận</th>
                <th className="py-3 px-4">Kênh quỹ</th>
                <th className="py-3 px-4">Diễn giải</th>
                <th className="py-3 px-4 text-center">Thao tác &amp; In</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {itemsWithBalance.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Wallet className="w-8 h-8 text-slate-300" />
                      {hasActiveFilters ? (
                        <>
                          <p className="font-bold text-slate-700">Không tìm thấy chứng từ phù hợp</p>
                          <button
                            type="button"
                            onClick={() =>
                              onFiltersChange({
                                page: 1,
                                per_page: 20,
                                transaction_type: '',
                                status: '',
                                fund_channel: '',
                                year: '',
                                quarter: '',
                                month: '',
                                accounting_period_id: '',
                                date_from: '',
                                date_to: '',
                                search: '',
                              })
                            }
                            className="mt-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                          >
                            Đặt lại tất cả bộ lọc
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-slate-600">Chưa có chứng từ thu / chi nào</p>
                          <p className="text-[11.5px] text-slate-400">
                            Bấm "Lập phiếu Thu / Chi" để ghi sổ chứng từ kế toán đầu tiên.
                          </p>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                itemsWithBalance.map((item) => {
                  const isIncome = item.transactionType === 'INCOME';
                  const isSelected = selectedId === item.id;
                  const isPosted = item.status === 'POSTED';
                  const isApproved = item.status === 'APPROVED';
                  const isReversed = item.status === 'REVERSED';
                  const isReversalEntry = Boolean(item.reversalOfId);
                  const isBusy = isProcessingId === item.id;

                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectRow?.(item)}
                      className={`transition-colors cursor-pointer ${
                        isReversed || isReversalEntry
                          ? 'bg-slate-50/70 opacity-75'
                          : isSelected
                          ? 'bg-emerald-50/80 font-medium'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                        <span className={isReversed ? 'line-through text-slate-400' : ''}>
                          {item.voucherNumber}
                        </span>
                        {isReversalEntry && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9.5px] font-bold">
                            Đảo
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                            isIncome
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {isIncome ? (
                            <>
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" /> Thu tiền
                            </>
                          ) : (
                            <>
                              <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" /> Chi tiền
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {isReversed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                            <RotateCcw className="w-3 h-3" /> Đã đảo bút toán
                          </span>
                        ) : isPosted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                            <Lock className="w-3 h-3" /> Đã ghi sổ
                          </span>
                        ) : isApproved ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-blue-50 text-blue-800 border border-blue-200 whitespace-nowrap">
                            <CheckCircle2 className="w-3 h-3" /> Đã duyệt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                            <Clock className="w-3 h-3" /> Nháp
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 break-words whitespace-normal">
                        {item.category}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-black text-xs whitespace-nowrap ${
                          isReversed ? 'line-through text-slate-400' : isIncome ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {money(item.amount)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold text-xs whitespace-nowrap ${
                          item.runningBalance === null
                            ? 'text-slate-400 italic font-sans font-normal'
                            : item.runningBalance >= 0
                            ? 'text-slate-900'
                            : 'text-rose-700'
                        }`}
                      >
                        {item.runningBalance === null
                          ? isReversed
                            ? 'Đã đảo'
                            : isReversalEntry
                            ? 'Bút toán đảo'
                            : isPosted
                            ? '—'
                            : 'Chưa ghi sổ'
                          : money(item.runningBalance)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {item.transactionDate}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800 break-words whitespace-normal">
                        {item.personName}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                          {item.fundChannel === 'BANK_112' ? 'TK 112 (NH)' : 'TK 111 (Tiền mặt)'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 break-words whitespace-normal min-w-[160px]">
                        {item.description || '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {item.status === 'DRAFT' && canApproveFinance && onApprove && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                onApprove(item.id);
                              }}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Duyệt
                            </button>
                          )}
                          {item.status === 'APPROVED' && canManageFinance && onPost && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                onPost(item.id);
                              }}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Ghi sổ
                            </button>
                          )}
                          {item.status === 'POSTED' && !isReversalEntry && canManageFinance && onReverse && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                setReverseTarget(item);
                                setReverseReason('');
                              }}
                              className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Đảo
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPrintVoucher(item);
                            }}
                            title="Xem & xuất phiếu thu/chi (In / PDF / Excel)"
                            className="p-1.5 hover:bg-emerald-50 text-emerald-700 rounded-lg cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Server-side Pagination Footer */}
      {meta.total > meta.per_page && (
        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-medium">
            Trang <strong>{meta.page}</strong> / <strong>{meta.last_page}</strong> • Tổng số{' '}
            <strong>{meta.total}</strong> chứng từ
          </div>
          <Pagination
            currentPage={meta.page}
            totalItems={meta.total}
            pageSize={meta.per_page}
            onPageChange={(nextPage) => onFiltersChange({ ...filters, page: nextPage })}
          />
        </div>
      )}

      {/* Reversal Confirmation Modal */}
      {reverseTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setReverseTarget(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-3 text-xs">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" />
              Lập Bút Toán Đảo Chứng Từ [{reverseTarget.voucherNumber}]
            </h3>
            <p className="text-slate-600">
              Theo nguyên tắc kế toán bất biến, phiếu đã ghi sổ ({money(reverseTarget.amount)}) sẽ chuyển sang trạng thái{' '}
              <strong>Đã đảo bút toán</strong> và sinh một chứng từ đảo chiều đối ứng.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Lý do lập bút toán đảo * (tối thiểu 5 ký tự)
              </label>
              <textarea
                rows={3}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="VD: Nhập sai số tiền thực chi vận chuyển..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={reverseReason.trim().length < 5 || isProcessingId === reverseTarget.id}
                onClick={() => {
                  onReverse?.(reverseTarget.id, reverseReason.trim());
                  setReverseTarget(null);
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                Xác nhận lập bút toán đảo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
