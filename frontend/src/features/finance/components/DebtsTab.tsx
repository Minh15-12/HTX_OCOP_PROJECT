import React, { useState, useMemo } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  Receipt,
  Download,
  Loader2,
  Wheat,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { ReceivablePayable, ReceivablePayablesQuery } from '@/services/financeApi';
import { CropSeason } from '@/services/cropSeasonApi';
import { Pagination } from '@/components/ui/Pagination';
import { DebtDrawer } from './drawer/DebtDrawer';
import { DebtAgingSummaryCard } from './DebtAgingSummaryCard';
import { downloadServerReportXlsx } from '@/utils/exportUtils';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface DebtsTabProps {
  debts: ReceivablePayable[];
  seasons?: CropSeason[];
  agingSummary?: any;
  loadingAging?: boolean;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  debtFilters?: ReceivablePayablesQuery;
  onDebtFiltersChange?: (next: ReceivablePayablesQuery) => void;
  canManageFinance?: boolean;
  onSettleDebt: (debt: ReceivablePayable) => void;
}

export const DebtsTab: React.FC<DebtsTabProps> = ({
  debts,
  seasons = [],
  agingSummary,
  loadingAging = false,
  isLoading = false,
  error,
  onRetry,
  debtFilters,
  onDebtFiltersChange,
  canManageFinance = true,
  onSettleDebt,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'RECEIVABLE' | 'PAYABLE'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [seasonFilter, setSeasonFilter] = useState<string>(debtFilters?.crop_season_id || 'ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedDebt, setSelectedDebt] = useState<ReceivablePayable | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const pageSize = 15;

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      await downloadServerReportXlsx(
        '/reports/export/receivables-payables',
        `so_theo_doi_cong_no_${new Date().toISOString().slice(0, 10)}.xlsx`,
        {
          debt_type: typeFilter !== 'ALL' ? typeFilter : undefined,
          status: statusFilter !== 'ALL' && statusFilter !== 'OPEN_ALL' ? statusFilter : undefined,
          crop_season_id: seasonFilter !== 'ALL' ? seasonFilter : undefined,
        }
      );
    } catch (err) {
      console.error('Lỗi export công nợ:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const quickScopeCounts = useMemo(() => {
    return {
      all: debts.length,
      receivable: debts.filter((d) => d.debtType === 'RECEIVABLE').length,
      payable: debts.filter((d) => d.debtType === 'PAYABLE').length,
      pending: debts.filter((d) => d.status !== 'SETTLED' && d.remainingAmount > 0).length,
    };
  }, [debts]);

  const filtered = useMemo(() => {
    return debts.filter((item) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.debtorName.toLowerCase().includes(q) ||
        (item.debtCode || '').toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.crop_season_name || '').toLowerCase().includes(q);
      const matchType = typeFilter === 'ALL' || item.debtType === typeFilter;
      const matchSeason = seasonFilter === 'ALL' || item.crop_season_id === seasonFilter;
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'OPEN_ALL'
          ? item.status !== 'SETTLED' && item.remainingAmount > 0
          : item.status === statusFilter);
      return matchSearch && matchType && matchStatus && matchSeason;
    });
  }, [debts, search, typeFilter, statusFilter, seasonFilter]);

  const pagedList = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage]);

  return (
    <div className="space-y-4">
      <DebtAgingSummaryCard summary={agingSummary} isLoading={loadingAging} />

      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden space-y-0">
        {/* Scope Pill Filter Bar */}
        <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-200/60 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTypeFilter('ALL');
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                typeFilter === 'ALL' && statusFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({quickScopeCounts.all})
            </button>
            <button
              type="button"
              onClick={() => {
                setTypeFilter('RECEIVABLE');
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                typeFilter === 'RECEIVABLE' && statusFilter === 'ALL'
                  ? 'bg-white text-amber-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Phải thu xã viên ({quickScopeCounts.receivable})
            </button>
            <button
              type="button"
              onClick={() => {
                setTypeFilter('PAYABLE');
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                typeFilter === 'PAYABLE' && statusFilter === 'ALL'
                  ? 'bg-white text-blue-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Phải trả đối tác ({quickScopeCounts.payable})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('OPEN_ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'OPEN_ALL'
                  ? 'bg-white text-rose-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Còn nợ cần thu/chi ({quickScopeCounts.pending})
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-xl font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{isExporting ? 'Đang xuất...' : 'Xuất Sổ Công Nợ (Excel)'}</span>
          </button>
        </div>

        {/* Search & Server Historical Filter Controls Bar */}
        <div className="p-3.5 border-b border-slate-200 bg-white space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm theo tên đối tượng, mã công nợ..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={seasonFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSeasonFilter(val);
                  setCurrentPage(1);
                  onDebtFiltersChange?.({
                    ...debtFilters,
                    crop_season_id: val === 'ALL' ? '' : val,
                  });
                }}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">Vụ mùa: Tất cả</option>
                {seasons.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.season_name || s.name}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">Loại: Tất cả</option>
                <option value="RECEIVABLE">Phải thu (Xã viên / KH)</option>
                <option value="PAYABLE">Phải trả (NCC / Xã viên)</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL">Trạng thái: Tất cả</option>
                <option value="OPEN">Chưa thanh toán</option>
                <option value="PARTIALLY_SETTLED">Thanh toán một phần</option>
                <option value="SETTLED">Đã tất toán (Lịch sử)</option>
              </select>
            </div>
          </div>

          {onDebtFiltersChange && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[11px] font-bold uppercase text-slate-400">Niên độ công nợ:</span>
              <select
                value={debtFilters?.year || ''}
                onChange={(e) =>
                  onDebtFiltersChange({
                    ...debtFilters,
                    year: e.target.value ? Number(e.target.value) : '',
                    date_from: '',
                    date_to: '',
                    as_of_date: '',
                  })
                }
                className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                <option value="">Tất cả năm</option>
                <option value={2026}>Năm 2026</option>
                <option value={2025}>Năm 2025</option>
                <option value={2024}>Năm 2024</option>
                <option value={2023}>Năm 2023</option>
              </select>
              <span className="text-[11px] text-slate-400 ml-1">Từ:</span>
              <input
                type="date"
                value={debtFilters?.date_from || ''}
                onChange={(e) =>
                  onDebtFiltersChange({
                    ...debtFilters,
                    year: '',
                    as_of_date: '',
                    date_from: e.target.value,
                  })
                }
                className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
              />
              <span className="text-[11px] text-slate-400">Đến:</span>
              <input
                type="date"
                value={debtFilters?.date_to || ''}
                onChange={(e) =>
                  onDebtFiltersChange({
                    ...debtFilters,
                    year: '',
                    as_of_date: '',
                    date_to: e.target.value,
                  })
                }
                className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
              />

              <span className="h-4 w-px bg-slate-200 mx-1 hidden sm:inline-block" />

              <span className="text-[11px] font-bold uppercase text-blue-700">Chốt tại ngày (As-of):</span>
              <input
                type="date"
                value={debtFilters?.as_of_date || ''}
                onChange={(e) =>
                  onDebtFiltersChange({
                    ...debtFilters,
                    year: '',
                    date_from: '',
                    date_to: '',
                    as_of_date: e.target.value,
                  })
                }
                className="px-2 py-0.5 bg-blue-50/60 border border-blue-300 rounded-lg text-xs font-bold text-blue-900 outline-none"
              />
              {(['2025-12-31', '2024-12-31'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    onDebtFiltersChange({
                      ...debtFilters,
                      year: '',
                      date_from: '',
                      date_to: '',
                      as_of_date: preset,
                    })
                  }
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold cursor-pointer border ${
                    debtFilters?.as_of_date === preset
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-blue-800 border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  {preset.split('-').reverse().join('/')}
                </button>
              ))}
              {debtFilters?.as_of_date && (
                <button
                  type="button"
                  onClick={() => onDebtFiltersChange({ ...debtFilters, as_of_date: '' })}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Về hiện tại
                </button>
              )}
            </div>
          )}
        </div>

        {Boolean(error) && (
          <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Không thể tải sổ công nợ từ máy chủ.</span>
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
              <span>Đang tải sổ công nợ...</span>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-4">Mã hồ sơ nợ</th>
                  <th className="py-3 px-4">Phân loại nợ</th>
                  <th className="py-3 px-4">Đối tượng / Xã viên</th>
                  <th className="py-3 px-4 text-right">Gốc ban đầu</th>
                  <th className="py-3 px-4 text-right">Đã thanh toán</th>
                  <th className="py-3 px-4 text-right">Dư nợ còn lại</th>
                  <th className="py-3 px-4">Hạn chót</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Nghiệp vụ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {pagedList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="font-bold text-slate-600">Không có khoản công nợ nào phù hợp</p>
                    </td>
                  </tr>
                ) : (
                  pagedList.map((item) => {
                    const isReceivable = item.debtType === 'RECEIVABLE';
                    const isPaid = item.status === 'SETTLED' || item.remainingAmount <= 0;
                    const paidAmount = Math.max(0, (item.totalAmount || 0) - (item.remainingAmount || 0));
                    const isSelected = selectedDebt?.id === item.id;

                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedDebt(item)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-emerald-50/80 font-medium' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {item.debtCode || item.id.slice(0, 8)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                              isReceivable ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'
                            }`}
                          >
                            {isReceivable ? 'Phải thu xã viên' : 'Phải trả đối tác'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 break-words whitespace-normal">{item.debtorName}</div>
                          {item.crop_season_name && (
                            <div className="mt-0.5">
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                <Wheat className="w-3 h-3 text-emerald-600" />
                                {item.crop_season_name}
                              </span>
                            </div>
                          )}
                          {item.description && (
                            <div className="text-[11px] text-slate-400 break-words whitespace-normal mt-0.5">
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-600 whitespace-nowrap">
                          {money(item.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 font-bold whitespace-nowrap">
                          {money(paidAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-rose-700 text-xs whitespace-nowrap">
                          {money(item.remainingAmount)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {item.dueDate || '—'}
                        </td>
                        <td className="py-3 px-4">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Đã tất toán
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-[11px] bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5" /> Còn nợ
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {!isPaid && item.remainingAmount > 0 && canManageFinance && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSettleDebt(item);
                              }}
                              className={`px-2.5 py-1 border rounded-lg font-bold text-[11px] cursor-pointer transition-colors shadow-2xs whitespace-nowrap ${
                                isReceivable
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-300'
                              }`}
                            >
                              {isReceivable ? 'Thu nợ' : 'Trả nợ NCC'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {filtered.length > pageSize && (
          <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="text-xs text-slate-500 font-medium">
              Hiển thị <strong>{(currentPage - 1) * pageSize + 1}</strong>–
              <strong>{Math.min(currentPage * pageSize, filtered.length)}</strong> trên tổng số{' '}
              <strong>{filtered.length}</strong> khoản nợ
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={filtered.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </div>
        )}

        <DebtDrawer
          debt={selectedDebt}
          isOpen={!!selectedDebt}
          onClose={() => setSelectedDebt(null)}
          onSettle={(d) => {
            setSelectedDebt(null);
            if (canManageFinance) onSettleDebt(d);
          }}
        />
      </div>
    </div>
  );
};
