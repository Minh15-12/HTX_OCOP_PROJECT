import React, { useState, useMemo } from 'react';
import {
  Search,
  Printer,
  ArrowUpRight,
  Download,
  CreditCard,
  Recycle,
  CheckCircle2,
  UserCheck,
  Send,
  Trash2,
  XCircle,
  Loader2,
  Sprout,
  Eye,
  X,
} from 'lucide-react';
import { StockIssue } from '../../../types/inventory';
import { Pagination } from '@/components/ui/Pagination';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';
const fmtDate = (iso?: string) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

interface StockIssuesTableProps {
  issues: any[];
  isLoading?: boolean;
  statusFilter?: string;
  onStatusFilterChange?: (val: string) => void;
  highlightId?: string;
  currentUserId?: string;
  busyActionId?: string | null;
  onSubmitIssue?: (id: string) => void;
  onApproveIssue?: (id: string) => void;
  onDeleteIssue?: (id: string) => void;
  onCancelIssue?: (id: string) => void;
  onPrintVoucher?: (issue: StockIssue) => void;
  onReturnPackaging?: (issue: StockIssue) => void;
}

export const StockIssuesTable: React.FC<StockIssuesTableProps> = ({
  issues,
  isLoading = false,
  statusFilter = 'ALL',
  onStatusFilterChange,
  highlightId,
  currentUserId,
  busyActionId,
  onSubmitIssue,
  onApproveIssue,
  onDeleteIssue,
  onCancelIssue,
  onPrintVoucher,
  onReturnPackaging,
}) => {
  const [search, setSearch] = useState('');
  const [localStatus, setLocalStatus] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [detailIssue, setDetailIssue] = useState<any | null>(null);
  const pageSize = 10;

  const activeStatus = onStatusFilterChange ? statusFilter : localStatus;
  const setStatus = onStatusFilterChange || setLocalStatus;

  const filtered = useMemo(() => {
    return issues.filter((iss) => {
      const q = search.toLowerCase().trim();
      const matchText =
        !q ||
        (iss.issueCode && iss.issueCode.toLowerCase().includes(q)) ||
        (iss.memberName && iss.memberName.toLowerCase().includes(q)) ||
        (iss.cropSeasonName && iss.cropSeasonName.toLowerCase().includes(q)) ||
        (iss.note && iss.note.toLowerCase().includes(q));

      const matchStatus = activeStatus === 'ALL' || iss.status === activeStatus;
      const matchType = typeFilter === 'ALL' || iss.issueType === typeFilter;
      return matchText && matchStatus && matchType;
    });
  }, [issues, search, activeStatus, typeFilter]);

  const pagedIssues = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const exportCSV = () => {
    const headers = ['Mã Phiếu Xuất', 'Loại Xuất', 'Mùa Vụ / BOM', 'Xã Viên Nhận', 'Kho Xuất', 'Tổng Giá Trị', 'Ngày Xuất', 'Trạng Thái', 'Ghi Chú'];
    const rows = filtered.map((i) => [
      i.issueCode,
      i.issueType,
      `"${(i.cropSeasonName || 'Xuất lẻ').replace(/"/g, '""')}"`,
      `"${(i.memberName || '').replace(/"/g, '""')}"`,
      `"${(i.warehouseName || '').replace(/"/g, '""')}"`,
      i.totalAmount,
      i.issueDate,
      i.status,
      `"${(i.note || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Danh_sach_xuat_kho_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm mã phiếu xuất, tên xã viên, mùa vụ, ghi chú..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:outline-hidden"
          >
            <option value="ALL">Tất cả loại xuất</option>
            <option value="CREDIT_ADVANCE">Ứng nợ đầu vụ (Credit Advance)</option>
            <option value="SALE_CASH">Bán thu tiền mặt (TK 111)</option>
            <option value="SALE_BANK">Bán chuyển khoản (TK 112)</option>
            <option value="INTERNAL_USE">Tiêu hao nội bộ</option>
          </select>

          <select
            value={activeStatus}
            onChange={(e) => {
              setStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:outline-hidden"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="DRAFT">Bản nháp (DRAFT)</option>
            <option value="SUBMITTED">Chờ duyệt (SUBMITTED)</option>
            <option value="APPROVED">Đã duyệt</option>
            <option value="COMPLETED">Hoàn tất xuất kho</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        </div>

        <button
          onClick={exportCSV}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" /> Xuất CSV
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Mã Phiếu Xuất</th>
                <th className="py-3 px-4">Nghiệp vụ & Mùa vụ</th>
                <th className="py-3 px-4">Xã Viên / Kho</th>
                <th className="py-3 px-4 text-right">Tổng Giá Trị</th>
                <th className="py-3 px-4">Ngày Xuất</th>
                <th className="py-3 px-4 text-center">Vỏ BVTV</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-center">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isLoading ? (
                <tr><td colSpan={8} className="py-12 text-center text-slate-400">Đang tải danh sách phiếu xuất kho...</td></tr>
              ) : pagedIssues.length === 0 ? (
                <tr><td colSpan={8} className="py-12 text-center text-slate-400">Không tìm thấy phiếu xuất kho nào phù hợp</td></tr>
              ) : (
                pagedIssues.map((iss) => {
                  const isBusy = busyActionId === iss.id;
                  const isHighlighted = highlightId && (highlightId === iss.id || highlightId === iss.issueCode);
                  const isSelfCreated = Boolean(currentUserId && iss.createdBy && currentUserId === iss.createdBy);

                  return (
                    <tr
                      key={iss.id}
                      className={`transition-colors ${isHighlighted ? 'bg-amber-50/90 ring-1 ring-inset ring-amber-300' : 'hover:bg-slate-50/80'}`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <ArrowUpRight className="w-3.5 h-3.5 text-amber-600" />
                          <span>{iss.issueCode}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 space-y-1">
                        <div>
                          {iss.issueType === 'CREDIT_ADVANCE' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <CreditCard className="w-3 h-3" /> Ứng nợ đầu vụ
                            </span>
                          ) : iss.issueType === 'SALE_BANK' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                              Chuyển khoản 112
                            </span>
                          ) : iss.issueType === 'SALE_CASH' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Tiền mặt 111
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                              Nội bộ
                            </span>
                          )}
                        </div>
                        {iss.cropSeasonName && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            <Sprout className="w-3 h-3" /> BOM: {iss.cropSeasonName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 break-words whitespace-normal">{iss.memberName}</div>
                        <div className="text-[11px] text-slate-500 break-words whitespace-normal">{iss.warehouseName || 'Kho HTX'}</div>
                        {iss.note && <div className="text-[11px] text-slate-400 break-words whitespace-normal">{iss.note}</div>}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-slate-900 font-mono">{money(iss.totalAmount)}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono">{fmtDate(iss.issueDate)}</td>
                      <td className="py-3 px-4 text-center">
                        {(iss.emptyBottlesExpected || 0) > 0 ? (
                          (iss.emptyBottlesReturned || 0) >= (iss.emptyBottlesExpected || 0) ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" /> {iss.emptyBottlesReturned}/{iss.emptyBottlesExpected} vỏ
                            </span>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <Recycle className="w-3 h-3 text-amber-600" /> {iss.emptyBottlesReturned || 0}/{iss.emptyBottlesExpected}
                              </span>
                              {onReturnPackaging && iss.status === 'APPROVED' && (
                                <button onClick={() => onReturnPackaging(iss)} className="p-1 hover:bg-emerald-50 text-emerald-700 rounded-md cursor-pointer" title="Ghi nhận thu hồi vỏ BVTV">
                                  <Recycle className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3 px-4">
                        {iss.status === 'APPROVED' || iss.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" /> Đã duyệt
                          </span>
                        ) : iss.status === 'SUBMITTED' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                            Chờ duyệt
                          </span>
                        ) : iss.status === 'CANCELLED' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-600">
                            Đã hủy
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                            Bản nháp
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />}
                          <button
                            type="button"
                            onClick={() => setDetailIssue(iss)}
                            className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-md cursor-pointer"
                            title="Xem chi tiết các dòng vật tư"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {iss.status === 'DRAFT' && onSubmitIssue && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onSubmitIssue(iss.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold cursor-pointer"
                              title="Gửi duyệt tới Thủ kho"
                            >
                              <Send className="w-3 h-3" /> Gửi
                            </button>
                          )}
                          {iss.status === 'SUBMITTED' && onApproveIssue && (
                            <button
                              type="button"
                              disabled={isBusy || isSelfCreated}
                              onClick={() => onApproveIssue(iss.id)}
                              title={isSelfCreated ? 'Bất kiêm nhiệm (SoD): Người lập không thể tự duyệt phiếu của mình' : 'Phê duyệt xuất kho'}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Duyệt
                            </button>
                          )}
                          {iss.status === 'DRAFT' && onDeleteIssue && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (window.confirm(`Xóa phiếu xuất nháp [${iss.issueCode}]?`)) onDeleteIssue(iss.id);
                              }}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                              title="Xóa phiếu nháp"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {(iss.status === 'DRAFT' || iss.status === 'SUBMITTED') && onCancelIssue && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (window.confirm(`Hủy phiếu xuất kho [${iss.issueCode}]?`)) onCancelIssue(iss.id);
                              }}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Hủy phiếu"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onPrintVoucher && (
                            <button
                              type="button"
                              onClick={() => onPrintVoucher(iss)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg cursor-pointer"
                              title="In Mẫu 02-VT / Tải PDF, Excel"
                            >
                              <Printer className="w-3.5 h-3.5 text-emerald-700" />
                              <span>02-VT</span>
                            </button>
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
          <div className="p-3 border-t border-slate-200">
            <Pagination currentPage={currentPage} totalItems={filtered.length} pageSize={pageSize} onPageChange={setCurrentPage} />
          </div>
        )}
      </div>

      {/* Issue Detail Modal */}
      {detailIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-black text-slate-900">Chi tiết Phiếu xuất kho {detailIssue.issueCode}</h3>
                <p className="text-xs text-slate-500">{detailIssue.memberName} &bull; {detailIssue.warehouseName}</p>
              </div>
              <button type="button" onClick={() => setDetailIssue(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div><span className="text-slate-500">Trạng thái:</span> <strong className="block text-slate-900">{detailIssue.status}</strong></div>
                <div><span className="text-slate-500">Ngày lập:</span> <strong className="block text-slate-900">{fmtDate(detailIssue.issueDate)}</strong></div>
                <div><span className="text-slate-500">Người lập:</span> <strong className="block text-slate-900">{detailIssue.creatorName || '—'}</strong></div>
                <div><span className="text-slate-500">Người duyệt:</span> <strong className="block text-slate-900">{detailIssue.approverName || 'Chưa duyệt'}</strong></div>
              </div>
              <table className="w-full text-left border border-slate-200 border-collapse">
                <thead className="bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th className="p-2 border-b border-slate-200">Vật tư</th>
                    <th className="p-2 border-b border-slate-200 text-right">Số lượng</th>
                    <th className="p-2 border-b border-slate-200 text-right">Đơn giá</th>
                    <th className="p-2 border-b border-slate-200 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailIssue.lines || []).map((ln: any, idx: number) => (
                    <tr key={ln.id || idx}>
                      <td className="p-2 font-semibold text-slate-900 break-words whitespace-normal">
                        {ln.material_name || ln.material?.name || 'Vật tư'}
                        {ln.batch_code ? <span className="block text-[10px] font-mono text-slate-400">Lô: {ln.batch_code}</span> : null}
                      </td>
                      <td className="p-2 text-right font-mono">{Number(ln.quantity || 0).toLocaleString('vi-VN')} {ln.material_unit || ln.material?.unit || ''}</td>
                      <td className="p-2 text-right font-mono">{money(Number(ln.unit_price || 0))}</td>
                      <td className="p-2 text-right font-mono font-bold">{money(Number(ln.line_amount || 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-right font-black text-sm text-emerald-800">Tổng giá trị: {money(detailIssue.totalAmount)}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
