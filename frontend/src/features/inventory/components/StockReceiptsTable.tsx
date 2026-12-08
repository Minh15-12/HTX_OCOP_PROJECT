import React, { useMemo, useState } from 'react';
import { StockReceipt } from '../../../types/inventory';
import { Pagination } from '@/components/ui/Pagination';
import {
  Search,
  ArrowDownRight,
  Download,
  History,
  Trash2,
  XCircle,
  Send,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

interface StockReceiptsTableProps {
  history: StockReceipt[];
  isLoading?: boolean;
  statusFilter?: string;
  onStatusFilterChange?: (val: string) => void;
  highlightId?: string;
  currentUserId?: string;
  busyActionId?: string | null;
  onSelectRow?: (receipt: StockReceipt) => void;
  selectedId?: string;
  onSubmitReceipt?: (id: string) => void;
  onApproveReceipt?: (id: string) => void;
  onDeleteReceipt?: (id: string) => void;
  onCancelReceipt?: (id: string) => void;
}

const num = (n: number) => n.toLocaleString('vi-VN');
const fmtDate = (iso: string) => {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
};

export const StockReceiptsTable: React.FC<StockReceiptsTableProps> = ({
  history,
  isLoading = false,
  statusFilter = 'ALL',
  onStatusFilterChange,
  highlightId,
  currentUserId,
  busyActionId,
  onSelectRow,
  selectedId,
  onSubmitReceipt,
  onApproveReceipt,
  onDeleteReceipt,
  onCancelReceipt,
}) => {
  const [search, setSearch] = useState('');
  const [localStatus, setLocalStatus] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const activeStatus = onStatusFilterChange ? statusFilter : localStatus;
  const setStatus = onStatusFilterChange || setLocalStatus;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((r) => {
      if (r.type && r.type !== 'IN') return false;
      const matchStatus = activeStatus === 'ALL' || r.status === activeStatus;
      const matchSearch =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.itemName.toLowerCase().includes(q) ||
        r.note.toLowerCase().includes(q) ||
        r.person.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [history, activeStatus, search]);

  const pagedHistory = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const exportCSV = () => {
    const headers = ['Mã phiếu', 'Tên vật tư', 'Số lượng', 'ĐVT', 'Ngày nhập', 'Trạng thái', 'Người lập', 'Ghi chú'];
    const rows = filtered.map((r) => [
      r.id,
      `"${r.itemName.replace(/"/g, '""')}"`,
      r.qty,
      r.unit,
      r.date,
      r.status || 'DRAFT',
      `"${(r.person || '').replace(/"/g, '""')}"`,
      `"${(r.note || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Danh_sach_phieu_nhap_kho_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden">
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Tìm theo mã phiếu nhập, tên vật tư, diễn giải, người lập..."
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <select
          value={activeStatus}
          onChange={(e) => {
            setStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="DRAFT">Bản nháp (DRAFT)</option>
          <option value="SUBMITTED">Chờ duyệt (SUBMITTED)</option>
          <option value="APPROVED">Đã duyệt nhập tồn</option>
          <option value="CANCELLED">Đã hủy</option>
        </select>

        <button
          type="button"
          onClick={exportCSV}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Xuất CSV
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
              <th className="py-3 px-4">Mã phiếu</th>
              <th className="py-3 px-4">Tên vật tư</th>
              <th className="py-3 px-4 text-right">Số lượng</th>
              <th className="py-3 px-4">Ngày nhập</th>
              <th className="py-3 px-4">Trạng thái</th>
              <th className="py-3 px-4">Diễn giải / NCC</th>
              <th className="py-3 px-4 text-center">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">Đang tải danh sách phiếu nhập kho...</td>
              </tr>
            ) : pagedHistory.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <History className="w-8 h-8 text-slate-300" />
                    <p className="font-bold text-slate-600">Chưa có phiếu nhập kho phù hợp</p>
                  </div>
                </td>
              </tr>
            ) : (
              pagedHistory.map((r: any) => {
                const actionId = r.rawId || r.id;
                const isSelected = selectedId === r.id || highlightId === actionId;
                const isBusy = busyActionId === actionId;
                const isSelfCreated = Boolean(currentUserId && r.createdBy && currentUserId === r.createdBy);
                return (
                  <tr
                    key={actionId}
                    onClick={() => onSelectRow?.(r)}
                    className={`transition-colors cursor-pointer ${isSelected ? 'bg-amber-50/80 ring-1 ring-inset ring-amber-300' : 'hover:bg-slate-50/80'}`}
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">
                      <span className="inline-flex items-center gap-1">
                        <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" />
                        {r.id}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 break-words whitespace-normal">{r.itemName}</td>
                    <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                      +{num(r.qty)} <span className="text-[11px] text-slate-500 font-normal">{r.unit}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{fmtDate(r.date)}</td>
                    <td className="py-3 px-4">
                      {r.status === 'APPROVED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">Đã duyệt</span>
                      ) : r.status === 'SUBMITTED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">Chờ duyệt</span>
                      ) : r.status === 'CANCELLED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-600">Đã hủy</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">Bản nháp</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 break-words whitespace-normal">
                      {r.supplierName ? <span className="font-semibold text-slate-700">{r.supplierName} — </span> : null}
                      {r.note || '—'}
                    </td>
                    <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />}
                        {r.status === 'DRAFT' && onSubmitReceipt && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onSubmitReceipt(actionId)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" /> Gửi duyệt
                          </button>
                        )}
                        {r.status === 'SUBMITTED' && onApproveReceipt && (
                          <button
                            type="button"
                            disabled={isBusy || isSelfCreated}
                            onClick={() => onApproveReceipt(actionId)}
                            title={isSelfCreated ? 'Bất kiêm nhiệm (SoD): Người lập không thể tự duyệt phiếu của mình' : 'Phê duyệt nhập tồn & cộng lô FEFO'}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Duyệt
                          </button>
                        )}
                        {r.status === 'DRAFT' && onDeleteReceipt && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (window.confirm(`Xóa phiếu nhập nháp [${r.id}]?`)) onDeleteReceipt(actionId);
                            }}
                            title="Xóa phiếu nháp"
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(r.status === 'DRAFT' || r.status === 'SUBMITTED') && onCancelReceipt && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (window.confirm(`Hủy phiếu nhập [${r.id}]?`)) onCancelReceipt(actionId);
                            }}
                            title="Hủy phiếu"
                            className="p-1 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {r.status === 'APPROVED' && (
                          <span className="text-[11px] text-emerald-700 font-bold">Đã cộng lô</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > pageSize && (
        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-medium">
            Hiển thị <strong>{(currentPage - 1) * pageSize + 1}</strong>–<strong>{Math.min(currentPage * pageSize, filtered.length)}</strong> trên tổng số <strong>{filtered.length}</strong> phiếu nhập
          </div>
          <Pagination currentPage={currentPage} totalItems={filtered.length} pageSize={pageSize} onPageChange={setCurrentPage} />
        </div>
      )}
    </div>
  );
};
