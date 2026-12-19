import React, { useState, useMemo, useRef } from 'react';
import {
  Search,
  ClipboardCheck,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  Ban,
  Eye,
  Printer,
  FileDown,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { StockCount } from '../../../types/inventory';
import { Pagination } from '@/components/ui/Pagination';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';

const fmtDate = (iso?: string) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

interface StockCountsTableProps {
  counts: StockCount[];
  isLoading?: boolean;
  currentUserId?: string;
  busyActionId?: string | null;
  onOpenCreateModal?: () => void;
  onCompleteCount?: (id: string) => void;
  onApproveCount?: (id: string) => void;
  onDeleteCount?: (id: string) => void;
  onCancelCount?: (id: string) => void;
}

export const StockCountsTable: React.FC<StockCountsTableProps> = ({
  counts,
  isLoading = false,
  currentUserId,
  busyActionId,
  onOpenCreateModal,
  onCompleteCount,
  onApproveCount,
  onDeleteCount,
  onCancelCount,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'COMPLETED' | 'APPROVED' | 'CANCELLED'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCount, setSelectedCount] = useState<StockCount | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const pageSize = 10;

  const filtered = useMemo(() => {
    return counts.filter((c) => {
      const q = search.toLowerCase().trim();
      const matchText =
        !q ||
        c.countCode.toLowerCase().includes(q) ||
        (c.warehouseName && c.warehouseName.toLowerCase().includes(q)) ||
        (c.note && c.note.toLowerCase().includes(q));

      const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
      return matchText && matchStatus;
    });
  }, [counts, search, statusFilter]);

  const pagedCounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const handleExportDetailExcel = (count: StockCount) => {
    const lines = count.lines || [];
    const rows = lines.map((l: any, idx: number) => ({
      'STT': idx + 1,
      'Mã Đợt Kiểm Kê': count.countCode,
      'Kho': count.warehouseName || 'Toàn hệ thống kho',
      'Tên Vật Tư': l.material?.name || l.material_name || l.material_id,
      'ĐVT': l.material?.unit || l.unit || '',
      'Tồn Sổ Sách': Number(l.expected_quantity ?? 0),
      'Thực Tế Đếm': Number(l.actual_quantity ?? 0),
      'Chênh Lệch': Number(l.difference ?? 0),
      'Lý Do Lệch': l.reason || '',
    }));
    exportToExcel(rows, `Bien_ban_kiem_ke_${count.countCode}`, 'Kiem_ke_kho');
  };

  const handleExportDetailPdf = async (count: StockCount) => {
    if (!printRef.current) return;
    await exportPdfFromElement(printRef.current, `Bien_ban_kiem_ke_${count.countCode}.pdf`, {
      orientation: 'portrait',
    });
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm mã đợt kiểm kê, kho, ghi chú..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setCurrentPage(1);
            }}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:outline-hidden"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="DRAFT">Bản nháp (đang khóa xuất/nhập)</option>
            <option value="COMPLETED">Đã hoàn thành kiểm kê (chờ duyệt)</option>
            <option value="APPROVED">Đã phê duyệt điều chỉnh</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-500 font-medium">
            Tổng số: <strong className="text-slate-800">{filtered.length}</strong> đợt kiểm kê
          </div>
          {onOpenCreateModal && (
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-lg shadow-xs cursor-pointer active:scale-98 transition-all"
            >
              <Plus className="w-3.5 h-3.5" /> Tạo đợt kiểm kê
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Mã Đợt Kiểm Kê</th>
                <th className="py-3 px-4 min-w-[140px]">Kho Thực Hiện</th>
                <th className="py-3 px-4">Ngày Kiểm Kê</th>
                <th className="py-3 px-4 text-center">Số Mặt Hàng Đếm</th>
                <th className="py-3 px-4 text-center">Lệch Tồn Kho</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 min-w-[160px]">Ghi Chú</th>
                <th className="py-3 px-4 text-center">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Đang nạp dữ liệu kiểm kê kho...
                  </td>
                </tr>
              ) : pagedCounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Chưa có đợt kiểm kê nào được ghi nhận
                  </td>
                </tr>
              ) : (
                pagedCounts.map((c) => {
                  const isBusy = busyActionId === c.id;
                  const isSelfCreated = Boolean(currentUserId && c.createdBy && currentUserId === c.createdBy);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <ClipboardCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{c.countCode}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 break-words whitespace-normal">
                        {c.warehouseName || 'Toàn hệ thống kho'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{fmtDate(c.countDate)}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900">{c.totalItems}</td>
                      <td className="py-3 px-4 text-center">
                        {c.discrepancyCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <AlertCircle className="w-3 h-3 text-amber-600" />
                            Lệch {c.discrepancyCount} mục
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Khớp 100%
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {c.status === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            Đã phê duyệt
                          </span>
                        ) : c.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800">
                            Chờ duyệt điều chỉnh
                          </span>
                        ) : c.status === 'CANCELLED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700">
                            Đã hủy
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                            Bản nháp
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 break-words whitespace-normal">{c.note || '—'}</td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedCount(c)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-bold cursor-pointer"
                            title="Xem chi tiết & In biên bản kiểm kê"
                          >
                            <Eye className="w-3 h-3" /> Chi tiết
                          </button>

                          {c.status === 'DRAFT' && onCompleteCount && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onCompleteCount(c.id)}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? 'Đang xử lý...' : 'Hoàn tất đếm'}
                            </button>
                          )}

                          {c.status === 'COMPLETED' && onApproveCount && (
                            <button
                              type="button"
                              disabled={isBusy || isSelfCreated}
                              onClick={() => onApproveCount(c.id)}
                              title={isSelfCreated ? 'Bất kiêm nhiệm (SoD): Người lập phiếu kiểm kê không thể tự phê duyệt chốt sổ' : 'Phê duyệt chốt sổ kiểm kê'}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isBusy ? 'Đang duyệt...' : 'Duyệt tồn kho'}
                            </button>
                          )}

                          {c.status === 'DRAFT' && onDeleteCount && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (window.confirm(`Xóa bản nháp kiểm kê ${c.countCode}?`)) {
                                  onDeleteCount(c.id);
                                }
                              }}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer disabled:opacity-50"
                              title="Xóa bản nháp"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {(c.status === 'DRAFT' || c.status === 'COMPLETED') && onCancelCount && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (window.confirm(`Hủy đợt kiểm kê ${c.countCode}? Thao tác này sẽ mở khóa lại giao dịch xuất/nhập kho.`)) {
                                  onCancelCount(c.id);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              title="Hủy đợt kiểm kê"
                            >
                              <Ban className="w-3 h-3" /> Hủy
                            </button>
                          )}

                          {c.status === 'APPROVED' && (
                            <span className="text-[11px] text-emerald-700 font-bold">Đã chốt sổ</span>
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
            <Pagination
              currentPage={currentPage}
              totalItems={filtered.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* Modal Chi tiết Biên bản Kiểm kê (R-SYS-011 / R-SYS-012) */}
      {selectedCount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 text-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedCount(null);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-slate-50 border-b border-slate-200 print:hidden">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Biên bản kiểm kê vật tư — {selectedCount.countCode}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Đầy đủ phương thức xuất chứng từ: In trực tiếp / Tải PDF / Xuất Excel
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> In trực tiếp
                </button>
                <button
                  type="button"
                  onClick={() => handleExportDetailPdf(selectedCount)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" /> Tải PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleExportDetailExcel(selectedCount)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Tải Excel
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCount(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6" ref={printRef}>
              <div className="space-y-4">
                <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                  <div>
                    <div className="font-bold uppercase text-slate-800 break-words whitespace-normal">
                      {activeCooperative?.legal_name || activeCooperative?.short_name || 'HỢP TÁC XÃ'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Kho kiểm kê: {selectedCount.warehouseName || 'Toàn hệ thống kho'}
                    </div>
                  </div>
                  <div className="text-right text-[11px] text-slate-500">
                    <div className="font-bold">Biên bản kiểm kê (Thông tư 71/2024/TT-BTC)</div>
                    <div>Ngày kiểm kê: {fmtDate(selectedCount.countDate)}</div>
                  </div>
                </div>

                <div className="text-center">
                  <h4 className="text-base font-black uppercase text-slate-900">
                    BIÊN BẢN KIỂM KÊ VẬT TƯ, CÔNG CỤ DỤNG CỤ
                  </h4>
                  <p className="text-[11px] text-slate-500 font-mono">Mã chứng từ: {selectedCount.countCode}</p>
                </div>

                {selectedCount.note && (
                  <div className="text-xs text-slate-700 break-words whitespace-normal">
                    <strong>Ghi chú:</strong> {selectedCount.note}
                  </div>
                )}

                <table className="w-full text-left border border-slate-300 border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-800 font-bold">
                    <tr>
                      <th className="py-2 px-3 border border-slate-300 text-center w-10">STT</th>
                      <th className="py-2 px-3 border border-slate-300 min-w-[180px]">Tên vật tư</th>
                      <th className="py-2 px-3 border border-slate-300 text-center w-16">ĐVT</th>
                      <th className="py-2 px-3 border border-slate-300 text-right">Tồn sổ sách</th>
                      <th className="py-2 px-3 border border-slate-300 text-right">Thực tế đếm</th>
                      <th className="py-2 px-3 border border-slate-300 text-right">Chênh lệch</th>
                      <th className="py-2 px-3 border border-slate-300 min-w-[140px]">Lý do lệch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedCount.lines || []).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-400">
                          Không có chi tiết dòng kiểm kê.
                        </td>
                      </tr>
                    ) : (
                      (selectedCount.lines || []).map((l: any, idx: number) => {
                        const diff = Number(l.difference ?? 0);
                        return (
                          <tr key={l.id || idx} className="break-inside-avoid">
                            <td className="py-2 px-3 border border-slate-300 text-center font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 border border-slate-300 font-semibold break-words whitespace-normal">
                              {l.material?.name || l.material_name || l.material_id}
                            </td>
                            <td className="py-2 px-3 border border-slate-300 text-center">
                              {l.material?.unit || l.unit || '—'}
                            </td>
                            <td className="py-2 px-3 border border-slate-300 text-right font-mono">
                              {Number(l.expected_quantity ?? 0).toLocaleString('vi-VN')}
                            </td>
                            <td className="py-2 px-3 border border-slate-300 text-right font-mono font-bold">
                              {Number(l.actual_quantity ?? 0).toLocaleString('vi-VN')}
                            </td>
                            <td
                              className={`py-2 px-3 border border-slate-300 text-right font-mono font-bold ${
                                diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-rose-600' : 'text-slate-500'
                              }`}
                            >
                              {diff > 0 ? `+${diff.toLocaleString('vi-VN')}` : diff.toLocaleString('vi-VN')}
                            </td>
                            <td className="py-2 px-3 border border-slate-300 break-words whitespace-normal">
                              {l.reason || '—'}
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
        </div>
      )}
    </div>
  );
};
