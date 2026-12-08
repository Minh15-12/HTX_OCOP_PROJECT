import React from 'react';
import * as XLSX from 'xlsx';
import {
  BookOpen,
  Search,
  FileSpreadsheet,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { JournalEntryRecord, JournalQueryParams } from '@/services/financeApi';
import { Pagination } from '@/components/ui/Pagination';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

const SOURCE_LABELS: Record<string, string> = {
  CASH_TRANSACTION: 'Phiếu Thu / Chi Quỹ',
  HARVEST_SETTLEMENT: 'Quyết toán Mùa vụ',
  DEBT_SETTLEMENT: 'Thanh toán Công nợ',
  SURPLUS_DISTRIBUTION: 'Phân phối Thặng dư',
  STOCK_RECEIPT: 'Nhập kho Vật tư',
  STOCK_ISSUE: 'Xuất kho Vật tư',
};

interface GeneralJournalTabProps {
  entries: JournalEntryRecord[];
  meta: { page: number; per_page: number; total: number; last_page: number };
  filters: JournalQueryParams;
  onFiltersChange: (next: JournalQueryParams) => void;
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
}

export const GeneralJournalTab: React.FC<GeneralJournalTabProps> = ({
  entries,
  meta,
  filters,
  onFiltersChange,
  isLoading,
  error,
  onRetry,
}) => {
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows: any[][] = [
      [
        'Số bút toán',
        'Ngày ghi sổ',
        'Loại nghiệp vụ',
        'Diễn giải',
        'Tài khoản (TT 71/2024)',
        'Phát sinh Nợ (VNĐ)',
        'Phát sinh Có (VNĐ)',
        'Phạm vi đối tượng',
        'Trạng thái',
      ],
    ];

    entries.forEach((entry) => {
      entry.lines.forEach((line, idx) => {
        rows.push([
          idx === 0 ? entry.entry_number : '',
          idx === 0 ? entry.posting_date : '',
          idx === 0 ? SOURCE_LABELS[entry.source_type] || entry.source_type : '',
          idx === 0 ? entry.description : '',
          line.account_code,
          line.debit_amount,
          line.credit_amount,
          line.partner_scope === 'INTERNAL_MEMBER' ? 'Xã viên (Nội bộ)' : 'Ngoài HTX',
          entry.status === 'POSTED' ? 'Đã ghi sổ' : entry.status,
        ]);
      });
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 14 },
      { wch: 22 },
      { wch: 36 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'So_Nhat_Ky_Chung');
    XLSX.writeFile(wb, `so_nhat_ky_chung_tt71_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden">
      {/* Filter Controls */}
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search || ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, page: 1, search: e.target.value })
              }
              placeholder="Tìm số bút toán (GL-...), diễn giải hạch toán..."
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={filters.source_type || ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, page: 1, source_type: e.target.value })
            }
            className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="">Tất cả loại nghiệp vụ</option>
            {Object.entries(SOURCE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={filters.year || ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                page: 1,
                year: e.target.value ? Number(e.target.value) : '',
                date_from: '',
                date_to: '',
              })
            }
            className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="">Tất cả các năm</option>
            <option value={2026}>Năm 2026</option>
            <option value={2025}>Năm 2025</option>
            <option value={2024}>Năm 2024</option>
            <option value={2023}>Năm 2023</option>
          </select>

          <input
            type="text"
            value={filters.account_code || ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, page: 1, account_code: e.target.value })
            }
            placeholder="Lọc mã TK (VD: 111, 112, 131, 336)..."
            className="w-48 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-700 outline-none"
          />

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Xuất Nhật Ký (.xlsx)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1 border-t border-slate-200/60">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-bold text-[11px] uppercase tracking-wider text-slate-400">
            Khoảng ngày ghi sổ:
          </span>
          <input
            type="date"
            value={filters.date_from || ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, page: 1, year: '', date_from: e.target.value })
            }
            className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
          />
          <span className="text-[11px] text-slate-400">đến</span>
          <input
            type="date"
            value={filters.date_to || ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, page: 1, year: '', date_to: e.target.value })
            }
            className="px-2 py-0.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
          />
          {(filters.date_from || filters.date_to || filters.year || filters.account_code || filters.source_type || filters.search) && (
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  page: 1,
                  per_page: 20,
                  year: '',
                  date_from: '',
                  date_to: '',
                  source_type: '',
                  account_code: '',
                  search: '',
                })
              }
              className="text-[11px] text-rose-600 font-bold hover:underline ml-1 cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          )}
          <span className="ml-auto text-[11px] font-bold text-slate-500">
            Chuẩn Thông tư 71/2024/TT-BTC • Tổng số {meta.total} bút toán
          </span>
        </div>
      </div>

      {/* Error State */}
      {Boolean(error) && (
        <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải Sổ Nhật Ký Chung. Vui lòng kiểm tra kết nối hoặc quyền truy cập.</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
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
            <span>Đang tải sổ cái kế toán kép TT 71/2024/TT-BTC...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-600">
              Chưa có bút toán kế toán kép nào trong kỳ đang chọn
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Các bút toán Nợ/Có tự động phát sinh khi Ghi sổ Phiếu Thu/Chi, Nhập/Xuất kho hoặc Quyết toán Mùa vụ.
            </p>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4">Số Bút toán</th>
                <th className="py-3 px-4">Ngày Ghi sổ</th>
                <th className="py-3 px-4">Nghiệp vụ gốc</th>
                <th className="py-3 px-4">Diễn giải</th>
                <th className="py-3 px-4">Định khoản Nợ / Có (TT 71/2024)</th>
                <th className="py-3 px-4 text-right">Tổng phát sinh</th>
                <th className="py-3 px-4 text-center">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {entries.map((entry) => {
                const totalDebit = entry.lines.reduce((s, l) => s + Number(l.debit_amount || 0), 0);
                return (
                  <tr key={entry.id} className="hover:bg-slate-50/80 align-top">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {entry.entry_number}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {entry.posting_date}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[10.5px] whitespace-nowrap">
                        {SOURCE_LABELS[entry.source_type] || entry.source_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-xs break-words whitespace-normal text-slate-700">
                      {entry.description || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        {entry.lines.map((line, i) => (
                          <div
                            key={`${entry.id}-l-${i}`}
                            className="flex items-center justify-between gap-3 font-mono text-[11px] bg-slate-50/70 px-2 py-0.5 rounded border border-slate-100"
                          >
                            <span className="font-bold text-slate-800">
                              {line.debit_amount > 0 ? 'Nợ' : 'Có'} TK {line.account_code}
                            </span>
                            <span
                              className={
                                line.debit_amount > 0
                                  ? 'text-emerald-700 font-bold'
                                  : 'text-blue-700 font-bold'
                              }
                            >
                              {money(line.debit_amount > 0 ? line.debit_amount : line.credit_amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                      {money(totalDebit)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                        <CheckCircle2 className="w-3 h-3" /> {entry.status === 'POSTED' ? 'Đã ghi sổ' : entry.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {meta.total > meta.per_page && (
        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-medium">
            Trang <strong>{meta.page}</strong> / <strong>{meta.last_page}</strong> • Tổng số{' '}
            <strong>{meta.total}</strong> bút toán
          </div>
          <Pagination
            currentPage={meta.page}
            totalItems={meta.total}
            pageSize={meta.per_page}
            onPageChange={(nextPage) => onFiltersChange({ ...filters, page: nextPage })}
          />
        </div>
      )}
    </div>
  );
};
