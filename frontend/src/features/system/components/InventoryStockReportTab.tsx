import React, { useMemo, useRef, useState } from 'react';
import { Package, AlertTriangle, Warehouse, FileSpreadsheet, Printer, Download, Loader2, ClipboardList } from 'lucide-react';
import { DashboardMetrics } from '@/services/reportApi';
import { Material } from '@/types/inventory';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDate, getVietnamDateString } from '@/utils/formatters';

const money = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} ₫`;

interface InventoryStockReportTabProps {
  metrics: DashboardMetrics | undefined;
  materials: Material[];
  isLoading: boolean;
  onExportExcel: () => void;
  isExportingExcel: boolean;
}

export const InventoryStockReportTab: React.FC<InventoryStockReportTabProps> = ({
  metrics,
  materials,
  isLoading,
  onExportExcel,
  isExportingExcel,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const coopName = activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';
  const reportRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const categories = useMemo(() => {
    const set = new Set<string>();
    materials.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set);
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      const matchCat = categoryFilter === 'ALL' || m.category === categoryFilter;
      const isLow = m.minSafetyStock > 0 && m.stockQty <= m.minSafetyStock;
      return matchCat && (!onlyLowStock || isLow);
    });
  }, [materials, categoryFilter, onlyLowStock]);

  const totalValue = Number(
    metrics?.inventory?.total_inventory_value ??
      metrics?.totalInventoryValue ??
      materials.reduce((s, m) => s + Number(m.stockQty || 0) * Number(m.unitPrice || 0), 0)
  );
  const totalMaterials = Number(metrics?.inventory?.total_materials ?? materials.length);
  const lowStockCount = Number(
    metrics?.inventory?.low_stock_count ??
      materials.filter((m) => m.minSafetyStock > 0 && m.stockQty <= m.minSafetyStock).length
  );
  const totalWarehouses = Number(metrics?.inventory?.total_warehouses ?? 0);
  const pendingIssues = Number(metrics?.inventory?.pending_issues_count ?? 0);
  const pendingReceipts = Number(metrics?.inventory?.pending_receipts_count ?? 0);

  const handleExportPdf = async () => {
    if (!reportRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportPdfFromElement(
        reportRef.current,
        `bao_cao_ton_kho_vat_tu_${getVietnamDateString()}.pdf`,
        { orientation: 'landscape' }
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tổng giá trị tồn kho</span>
            <Package className="w-4 h-4 text-emerald-600" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-32 mt-2" />
          ) : (
            <div className="text-xl font-black text-emerald-700 mt-1 break-words whitespace-normal font-mono">
              {money(totalValue)}
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Tại {totalWarehouses} kho vật tư đang hoạt động
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tổng danh mục vật tư</span>
            <Warehouse className="w-4 h-4 text-blue-600" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="text-2xl font-black text-slate-900 mt-1">
              {totalMaterials} <span className="text-xs font-bold text-slate-500">mã SKU</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Phân bón, thuốc BVTV, hạt giống &amp; nông cụ
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Cảnh báo tồn kho thấp</span>
            <AlertTriangle className={`w-4 h-4 ${lowStockCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className={`text-2xl font-black mt-1 ${lowStockCount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
              {lowStockCount} <span className="text-xs font-bold text-slate-500">mã</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            {lowStockCount > 0 ? 'Cần lập kế hoạch nhập bổ sung' : 'Tồn kho an toàn theo định mức'}
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Phiếu kho chờ duyệt</span>
            <ClipboardList className="w-4 h-4 text-amber-600" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="text-2xl font-black text-amber-700 mt-1">
              {pendingIssues + pendingReceipts} <span className="text-xs font-bold text-slate-500">phiếu</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Xuất chờ duyệt: {pendingIssues} • Nhập chờ duyệt: {pendingReceipts}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Lọc nhóm vật tư"
              className="px-2.5 py-1.5 border border-slate-300 rounded-xl bg-white font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">Tất cả nhóm vật tư</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 rounded-xl bg-slate-50 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyLowStock}
                onChange={(e) => setOnlyLowStock(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Chỉ hiện sắp hết
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportExcel}
              disabled={isExportingExcel}
              className="px-3.5 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isExportingExcel ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 text-emerald-600" />}
              {isExportingExcel ? 'Đang xuất...' : 'Xuất Tồn Kho FEFO (.xlsx)'}
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Tải PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" /> In trực tiếp
            </button>
          </div>
        </div>

        <div ref={reportRef} className="space-y-3 break-words whitespace-normal">
          <div className="hidden print:block border-b border-slate-200 pb-3">
            <h2 className="text-sm font-black uppercase text-slate-900">{coopName}</h2>
            <p className="text-xs text-slate-600">
              BÁO CÁO TỒN KHO VẬT TƯ NÔNG NGHIỆP (FEFO/FIFO) • Ngày trích xuất: {formatDate(getVietnamDateString())}
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Mã SKU</th>
                  <th className="py-2.5 px-3 min-w-[200px]">Tên vật tư</th>
                  <th className="py-2.5 px-3">Nhóm</th>
                  <th className="py-2.5 px-3 text-right">Tồn khả dụng</th>
                  <th className="py-2.5 px-3 text-right">Định mức an toàn</th>
                  <th className="py-2.5 px-3 text-right">Đơn giá tham chiếu</th>
                  <th className="py-2.5 px-3 text-right">Giá trị ước tính</th>
                  <th className="py-2.5 px-3 text-center">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-400">Đang tải dữ liệu tồn kho vật tư...</td>
                  </tr>
                ) : filteredMaterials.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-400">Không có vật tư nào phù hợp bộ lọc.</td>
                  </tr>
                ) : (
                  filteredMaterials.map((m) => {
                    const isLow = m.minSafetyStock > 0 && m.stockQty <= m.minSafetyStock;
                    const estValue = Number(m.stockQty || 0) * Number(m.unitPrice || 0);
                    return (
                      <tr key={m.id} className="hover:bg-slate-50 break-inside-avoid">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">{m.code}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 break-words whitespace-normal">{m.name}</td>
                        <td className="py-2.5 px-3 text-slate-600">{m.category}</td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>
                          {m.stockQty.toLocaleString('vi-VN')} {m.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-500 whitespace-nowrap">
                          {m.minSafetyStock.toLocaleString('vi-VN')} {m.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                          {money(m.unitPrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-800 whitespace-nowrap">
                          {money(estValue)}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span className={`pill-badge text-[10px] ${isLow ? 'pill-rose' : 'pill-green'}`}>
                            {isLow ? 'Sắp hết hàng' : 'Đủ định mức'}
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
    </div>
  );
};
