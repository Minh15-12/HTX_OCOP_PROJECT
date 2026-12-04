import React, { useState, useMemo } from 'react';
import {
  Search, Plus, ArrowDownLeft, ArrowUpRight, Printer, Wallet, FileSpreadsheet, CheckCircle2, Lock, Clock,
} from 'lucide-react';
import { CashTransaction } from '@/services/financeApi';
import { Pagination } from '@/components/ui/Pagination';
import { downloadServerReportXlsx } from '@/utils/exportUtils';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashbookTabProps {
  cashList: CashTransaction[];
  onOpenModal: () => void;
  onPrintVoucher: (voucher: CashTransaction) => void;
  onSelectRow?: (transaction: CashTransaction) => void;
  selectedId?: string;
  onApprove?: (id: string) => void;
  onPost?: (id: string) => void;
  onReverse?: (id: string, reason: string) => void;
  isBusy?: boolean;
}

export const CashbookTab: React.FC<CashbookTabProps> = ({
  cashList,
  onOpenModal,
  onPrintVoucher,
  onSelectRow,
  selectedId,
  onApprove,
  onPost,
  onReverse,
  isBusy = false,
}) => {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  const [filterMethod, setFilterMethod] = useState<'ALL' | 'CASH' | 'BANK_TRANSFER'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'DRAFT' | 'APPROVED' | 'POSTED'>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Chỉ tính số dư lũy kế cho các chứng từ ĐÃ GHI SỔ (POSTED) theo Thông tư 24/2017 & 71/2024
  const itemsWithBalance = useMemo(() => {
    const sorted = [...cashList].sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));
    let currentBalance = 0;
    const balanceMap = new Map<string, number | null>();

    sorted.forEach((item) => {
      if (item.status === 'POSTED') {
        if (item.transactionType === 'INCOME') {
          currentBalance += item.amount || 0;
        } else {
          currentBalance -= item.amount || 0;
        }
        balanceMap.set(item.id, currentBalance);
      } else {
        balanceMap.set(item.id, null);
      }
    });

    return cashList.map((item) => ({
      ...item,
      runningBalance: balanceMap.get(item.id) ?? null,
    }));
  }, [cashList]);

  const filtered = useMemo(() => {
    return itemsWithBalance.filter((item) => {
      const q = search.toLowerCase().trim();
      const matchText =
        !q ||
        item.voucherNumber.toLowerCase().includes(q) ||
        item.personName.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q);

      const matchType = filterType === 'ALL' || item.transactionType === filterType;
      const matchMethod = filterMethod === 'ALL' || item.paymentMethod === filterMethod;
      const matchStatus = filterStatus === 'ALL' || item.status === filterStatus;
      const matchDate =
        (!startDate || item.transactionDate >= startDate) &&
        (!endDate || item.transactionDate <= endDate);

      return matchText && matchType && matchMethod && matchStatus && matchDate;
    });
  }, [itemsWithBalance, search, filterType, filterMethod, filterStatus, startDate, endDate]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const pagedList = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const setFilterToday = () => {
    const today = new Date().toISOString().slice(0, 10);
    setStartDate(today);
    setEndDate(today);
    setCurrentPage(1);
  };

  const setFilterThisMonth = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    setStartDate(firstDay);
    setEndDate(today);
    setCurrentPage(1);
  };

  const setFilterThisQuarter = () => {
    const now = new Date();
    const currentQuarter = Math.floor(now.getMonth() / 3);
    const firstMonth = currentQuarter * 3;
    const lastMonth = firstMonth + 2;
    const start = new Date(now.getFullYear(), firstMonth, 1).toISOString().slice(0, 10);
    const end = new Date(now.getFullYear(), lastMonth + 1, 0).toISOString().slice(0, 10);
    setStartDate(start);
    setEndDate(end);
    setCurrentPage(1);
  };

  const setFilterYear = (year: number) => {
    setStartDate(`${year}-01-01`);
    setEndDate(`${year}-12-31`);
    setCurrentPage(1);
  };

  const clearDateFilter = () => {
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
  };

  const exportCSV = () => {
    const headers = ['Số phiếu', 'Loại phiếu', 'Trạng thái', 'Ngày chứng từ', 'Hạng mục', 'Số tiền (VNĐ)', 'Tồn quỹ lũy kế (VNĐ)', 'Đối tác', 'Hình thức', 'Mô tả'];
    const rows = filtered.map((c) => [
      c.voucherNumber,
      c.transactionType === 'INCOME' ? 'Thu tiền' : 'Chi tiền',
      c.status === 'POSTED' ? 'Đã ghi sổ' : c.status === 'APPROVED' ? 'Đã duyệt' : 'Nháp',
      c.transactionDate,
      `"${c.category.replace(/"/g, '""')}"`,
      c.amount,
      c.runningBalance ?? 0,
      `"${c.personName.replace(/"/g, '""')}"`,
      c.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt',
      `"${(c.description || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `So_quy_thu_chi_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Chỉ tổng hợp các phiếu đã ghi sổ (POSTED) khớp 100% với số dư DB
  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    cashList.forEach((item) => {
      if (item.status !== 'POSTED') return;
      if (item.transactionType === 'INCOME') {
        income += item.amount || 0;
        incomeCount++;
      } else {
        expense += item.amount || 0;
        expenseCount++;
      }
    });
    return {
      income,
      expense,
      balance: income - expense,
      incomeCount,
      expenseCount,
    };
  }, [cashList]);

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden space-y-0">
      {/* Controls Bar */}
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm theo số phiếu, tên đối tác, diễn giải..."
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value as any);
              setCurrentPage(1);
            }}
            className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Tất cả loại phiếu ({cashList.length})</option>
            <option value="INCOME">Phiếu Thu (Tiền vào quỹ)</option>
            <option value="EXPENSE">Phiếu Chi (Tiền ra khỏi quỹ)</option>
          </select>

          <select
            value={filterMethod}
            onChange={(e) => {
              setFilterMethod(e.target.value as any);
              setCurrentPage(1);
            }}
            className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Mọi hình thức TT</option>
            <option value="CASH">Tiền mặt</option>
            <option value="BANK_TRANSFER">Chuyển khoản</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value as any);
              setCurrentPage(1);
            }}
            className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="DRAFT">Chờ duyệt (Nháp)</option>
            <option value="APPROVED">Đã duyệt (Chờ ghi sổ)</option>
            <option value="POSTED">Đã ghi sổ vào quỹ</option>
          </select>

          <button
            type="button"
            onClick={async () => {
              try {
                await downloadServerReportXlsx(
                  '/reports/export/cash-book',
                  `so_quy_tien_mat_${new Date().toISOString().slice(0, 10)}.xlsx`
                );
              } catch {
                exportCSV();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Xuất Sổ quỹ (.xlsx)
          </button>

          <button
            type="button"
            onClick={onOpenModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all active:scale-98 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Lập phiếu Thu / Chi
          </button>
        </div>

        {/* Date Range Sub-controls with Quick Past Years Filter */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/60 text-xs text-slate-600">
          <span className="font-bold text-[11px] uppercase tracking-wider text-slate-400 mr-1">Thời gian:</span>
          <button
            type="button"
            onClick={clearDateFilter}
            className={`px-2 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
              !startDate && !endDate ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Toàn thời gian
          </button>
          <button
            type="button"
            onClick={setFilterToday}
            className={`px-2 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
              startDate && startDate === endDate ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={setFilterThisMonth}
            className={`px-2 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
              startDate && !startDate.endsWith('-01-01') && startDate !== endDate ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Tháng này
          </button>
          <button
            type="button"
            onClick={setFilterThisQuarter}
            className={`px-2 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer bg-white border border-slate-200 text-slate-700 hover:bg-slate-100`}
          >
            Quý này
          </button>

          <span className="h-3.5 w-px bg-slate-300 mx-1 hidden sm:inline-block" />

          {/* Quick Past Years Buttons */}
          <span className="font-bold text-[11px] uppercase tracking-wider text-slate-400 mr-0.5 hidden sm:inline-block">Niên độ:</span>
          <button
            type="button"
            onClick={() => setFilterYear(2026)}
            className={`px-2.5 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
              startDate === '2026-01-01' && endDate === '2026-12-31'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Năm 2026
          </button>
          <button
            type="button"
            onClick={() => setFilterYear(2025)}
            className={`px-2.5 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
              startDate === '2025-01-01' && endDate === '2025-12-31'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Năm 2025 (Quá khứ)
          </button>
          <button
            type="button"
            onClick={() => setFilterYear(2024)}
            className={`px-2.5 py-0.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
              startDate === '2024-01-01' && endDate === '2024-12-31'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Năm 2024 (Quá khứ)
          </button>

          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[11px] text-slate-400">Từ:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
            />
            <span className="text-[11px] text-slate-400">Đến:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={clearDateFilter}
                className="text-[11px] text-rose-600 font-bold hover:underline ml-1 cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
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
              <th className="py-3 px-4">Hình thức</th>
              <th className="py-3 px-4">Nội dung / Diễn giải</th>
              <th className="py-3 px-4 text-center">Thao tác &amp; In</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
            {pagedList.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Wallet className="w-8 h-8 text-slate-300" />
                      {search || filterType !== 'ALL' || filterStatus !== 'ALL' ? (
                        <>
                          <p className="font-bold text-slate-700">Không tìm thấy chứng từ phù hợp</p>
                          <p className="text-[11.5px] text-slate-400 max-w-sm">
                            Không có giao dịch nào khớp với từ khóa "{search}" hoặc bộ lọc đang chọn.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSearch('');
                              setFilterType('ALL');
                              setFilterStatus('ALL');
                              setCurrentPage(1);
                            }}
                            className="mt-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer transition-colors"
                          >
                            Đặt lại bộ lọc tìm kiếm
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
              pagedList.map((item) => {
                const isIncome = item.transactionType === 'INCOME';
                const isSelected = selectedId === item.id;
                const isPosted = item.status === 'POSTED';
                const isApproved = item.status === 'APPROVED';
                return (
                  <tr
                    key={item.id}
                    onClick={() => onSelectRow?.(item)}
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/80 font-medium' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">
                      {item.voucherNumber}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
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
                      {isPosted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                          <Lock className="w-3 h-3" /> Đã ghi sổ
                        </span>
                      ) : isApproved ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-blue-50 text-blue-800 border border-blue-200 whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3" /> Đã duyệt (Chờ ghi sổ)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                          <Clock className="w-3 h-3" /> Nháp (Chờ duyệt)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{item.category}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-black text-xs ${
                        isIncome ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {isIncome ? '+' : '-'}{money(item.amount)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold text-xs ${
                        item.runningBalance === null
                          ? 'text-slate-400 italic font-sans font-normal'
                          : item.runningBalance >= 0
                          ? 'text-slate-900'
                          : 'text-rose-700'
                      }`}
                    >
                      {item.runningBalance === null ? 'Chưa ghi sổ' : money(item.runningBalance)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{item.transactionDate}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{item.personName}</td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                        {item.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 break-words">
                      {item.description || '—'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {item.status === 'DRAFT' && onApprove && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              onApprove(item.id);
                            }}
                            title="Bước 1: Phê duyệt phiếu thu/chi"
                            className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            Duyệt
                          </button>
                        )}
                        {item.status === 'APPROVED' && onPost && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              onPost(item.id);
                            }}
                            title="Bước 2: Ghi sổ quỹ để cộng/trừ tiền thật vào tồn quỹ"
                            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            Ghi sổ
                          </button>
                        )}
                        {item.status === 'POSTED' && onReverse && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              const reason = window.prompt('Nhập lý do lập bút toán đảo (tối thiểu 5 ký tự):');
                              if (reason && reason.trim().length >= 5) {
                                onReverse(item.id, reason.trim());
                              }
                            }}
                            title="Lập bút toán đảo cho phiếu đã ghi sổ (không sửa/xóa bản gốc)"
                            className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
                          title="Xem & in phiếu thu/chi theo Thông tư 24/2017/TT-BTC & TT 71/2024/TT-BTC"
                          className="p-1.5 hover:bg-emerald-50 text-emerald-700 rounded-lg transition-colors cursor-pointer"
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
      </div>

      {/* Pagination Footer */}
      {filtered.length > pageSize && (
        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-medium">
            Hiển thị <strong>{(currentPage - 1) * pageSize + 1}</strong>–
            <strong>{Math.min(currentPage * pageSize, filtered.length)}</strong> trên tổng số{' '}
            <strong>{filtered.length}</strong> chứng từ
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </div>
  );
};
