import React, { useState, useMemo } from 'react';
import {
  Search,
  Download,
  Clock,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  Trash2,
  Ban,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { MaterialBatch } from '../../../types/inventory';
import { Pagination } from '@/components/ui/Pagination';
import { exportToExcel, exportToCSV } from '@/utils/exportUtils';

const num = (n: number) => (n || 0).toLocaleString('vi-VN');
const fmtDate = (iso?: string) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

interface MaterialBatchesTableProps {
  batches: MaterialBatch[];
  isLoading?: boolean;
  onDisposeBatch?: (id: string, reason?: string) => void;
  busyActionId?: string | null;
}

export const MaterialBatchesTable: React.FC<MaterialBatchesTableProps> = ({
  batches,
  isLoading = false,
  onDisposeBatch,
  busyActionId,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'NEAR_EXPIRY' | 'EXPIRED' | 'DISPOSED'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [disposeTarget, setDisposeTarget] = useState<MaterialBatch | null>(null);
  const [disposeReason, setDisposeReason] = useState('');
  const pageSize = 10;

  const filtered = useMemo(() => {
    return batches.filter((b) => {
      const q = search.toLowerCase().trim();
      const matchText =
        !q ||
        b.batchCode.toLowerCase().includes(q) ||
        b.materialName.toLowerCase().includes(q) ||
        (b.warehouseName && b.warehouseName.toLowerCase().includes(q));

      const matchStatus = statusFilter === 'ALL' || b.status === statusFilter;
      return matchText && matchStatus;
    });
  }, [batches, search, statusFilter]);

  const pagedBatches = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const buildExportRows = () =>
    filtered.map((b) => ({
      'Mã Lô Vật Tư': b.batchCode,
      'Tên Vật Tư': b.materialName,
      'Kho Lưu Trữ': b.warehouseName || 'Kho HTX',
      'Số Lượng Tồn': b.quantity,
      'ĐVT': b.unit,
      'Ngày Sản Xuất': b.manufactureDate || '',
      'Hạn Sử Dụng': b.expiredAt || '',
      'Số Ngày Còn Lại': b.daysUntilExpiry ?? '',
      'Trạng Thái':
        b.status === 'DISPOSED'
          ? 'Đã xuất hủy'
          : b.status === 'EXPIRED'
          ? 'Hết hạn'
          : b.status === 'NEAR_EXPIRY'
          ? 'Cận date'
          : 'An toàn',
    }));

  const handleExportCSV = () => {
    exportToCSV(buildExportRows(), `Danh_sach_lo_vat_tu_FEFO_${new Date().toISOString().slice(0, 10)}`);
  };

  const handleExportExcel = () => {
    exportToExcel(
      buildExportRows(),
      `Danh_sach_lo_vat_tu_FEFO_${new Date().toISOString().slice(0, 10)}`,
      'Lo_Vat_Tu_FEFO'
    );
  };

  const handleConfirmDispose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposeTarget || !onDisposeBatch) return;
    onDisposeBatch(disposeTarget.id, disposeReason.trim() || 'Xuất hủy lô vật tư hết hạn/hỏng');
    setDisposeTarget(null);
    setDisposeReason('');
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
              placeholder="Tìm mã số lô, tên vật tư, tên kho..."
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
            <option value="ALL">Tất cả trạng thái HSD</option>
            <option value="NEAR_EXPIRY">⚠️ Cận date (≤ 30 ngày)</option>
            <option value="EXPIRED">⛔ Đã hết hạn sử dụng</option>
            <option value="ACTIVE">✅ Còn hạn an toàn</option>
            <option value="DISPOSED">🗑️ Đã xuất hủy</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Mã Số Lô (Batch Code)</th>
                <th className="py-3 px-4 min-w-[180px]">Tên Vật Tư</th>
                <th className="py-3 px-4 min-w-[140px]">Kho Lưu Trữ</th>
                <th className="py-3 px-4 text-right">Số Lượng Tồn</th>
                <th className="py-3 px-4">ĐVT</th>
                <th className="py-3 px-4">Ngày Sản Xuất</th>
                <th className="py-3 px-4">Hạn Sử Dụng (FEFO)</th>
                <th className="py-3 px-4 text-center">Trạng Thái HSD</th>
                {onDisposeBatch && <th className="py-3 px-4 text-center">Thao Tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={onDisposeBatch ? 9 : 8} className="py-12 text-center text-slate-400">
                    Đang nạp danh mục lô vật tư...
                  </td>
                </tr>
              ) : pagedBatches.length === 0 ? (
                <tr>
                  <td colSpan={onDisposeBatch ? 9 : 8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Clock className="w-8 h-8 text-slate-300" />
                      {search || statusFilter !== 'ALL' ? (
                        <>
                          <p className="font-bold text-slate-700">Không tìm thấy lô vật tư phù hợp</p>
                          <p className="text-[11.5px] text-slate-400 max-w-sm">
                            Không có lô nào khớp với từ khóa "{search}" hoặc trạng thái hạn dùng đang lọc.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSearch('');
                              setStatusFilter('ALL');
                              setCurrentPage(1);
                            }}
                            className="mt-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer transition-colors"
                          >
                            Đặt lại bộ lọc tìm kiếm
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-slate-600">Chưa có lô vật tư nào được ghi nhận</p>
                          <p className="text-[11.5px] text-slate-400">
                            Các lô vật tư sẽ được tự động tạo khi duyệt Phiếu Nhập Kho theo nguyên tắc FEFO.
                          </p>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                pagedBatches.map((b) => {
                  const isBusy = busyActionId === b.id;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 break-words">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{b.batchCode}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 break-words whitespace-normal">
                        {b.materialName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 break-words whitespace-normal">
                        <div className="inline-flex items-center gap-1">
                          <WarehouseIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{b.warehouseName || 'Kho HTX'}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-slate-900">{num(b.quantity)}</td>
                      <td className="py-3 px-4 text-slate-500">{b.unit}</td>
                      <td className="py-3 px-4 text-slate-500">{fmtDate(b.manufactureDate)}</td>
                      <td className="py-3 px-4 font-mono font-bold">
                        <div className="flex items-center gap-1 text-slate-800">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{fmtDate(b.expiredAt)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {b.status === 'DISPOSED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            <Ban className="w-3 h-3 text-slate-500" />
                            Đã xuất hủy
                          </span>
                        ) : b.status === 'EXPIRED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            Hết hạn
                          </span>
                        ) : b.status === 'NEAR_EXPIRY' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Còn {b.daysUntilExpiry} ngày
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            An toàn
                          </span>
                        )}
                      </td>
                      {onDisposeBatch && (
                        <td className="py-3 px-4 text-center">
                          {b.status !== 'DISPOSED' && b.quantity > 0 ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setDisposeTarget(b);
                                setDisposeReason(
                                  b.status === 'EXPIRED'
                                    ? `Xuất hủy lô ${b.batchCode} đã hết hạn sử dụng`
                                    : ''
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              title="Xuất hủy lô vật tư hết hạn/hỏng (ghi nhận Nợ 632 / Có 152)"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{isBusy ? 'Đang xử lý...' : 'Xuất hủy'}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      )}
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

      {/* Modal xác nhận xuất hủy lô vật tư */}
      {disposeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 text-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDisposeTarget(null);
          }}
        >
          <form
            onSubmit={handleConfirmDispose}
            className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-black text-slate-900">Xác nhận xuất hủy lô vật tư</h3>
              <p className="text-slate-500 mt-1">
                Lô <strong className="font-mono text-slate-800">{disposeTarget.batchCode}</strong> —{' '}
                <strong>{disposeTarget.materialName}</strong> ({num(disposeTarget.quantity)} {disposeTarget.unit}) sẽ được đưa tồn kho về 0 và ghi bút toán Nợ 632 / Có 152.
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Lý do xuất hủy *</label>
              <input
                type="text"
                required
                value={disposeReason}
                onChange={(e) => setDisposeReason(e.target.value)}
                placeholder="VD: Hết hạn sử dụng / Bao bì ẩm mốc không đạt chất lượng..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDisposeTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer"
              >
                Xác nhận xuất hủy
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
