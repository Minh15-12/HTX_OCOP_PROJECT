import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { 
  Search, 
  Download, 
  QrCode, 
  ExternalLink, 
  Boxes, 
  PackageCheck, 
  Truck, 
  AlertCircle, 
  Copy, 
  Check, 
  X, 
  Printer,
  FileSpreadsheet,
  ShieldAlert,
  Split,
  Loader2,
  AlertTriangle,
  Plus,
  Trash2
} from 'lucide-react';
import type { Gs1LotItem, LotLifecycleStatus } from '@/types/agriculture';
import { Pagination } from '@/components/ui/Pagination';
import { useToast } from '@/components/ui/ToastNotification';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { QrCodeSvg } from './QrCodeSvg';
import { recallLot, splitLot } from '@/services/lotApi';

interface LotsInventoryTabProps {
  lots: Gs1LotItem[];
  isLoading: boolean;
  onUpdateStatus: (id: string, newStatus: LotLifecycleStatus) => void;
}

const statusBadgeConfig: Record<LotLifecycleStatus, { label: string; className: string }> = {
  AVAILABLE: { label: 'Sẵn sàng xuất', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  PACKED: { label: 'Đã đóng gói', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  DISTRIBUTED: { label: 'Đã phân phối', className: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  EXPIRED: { label: 'Hết hạn sử dụng', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  REJECTED: { label: 'Loại thải', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  RECALLED: { label: '⚠️ ĐANG THU HỒI', className: 'bg-rose-100 text-rose-800 border-rose-300 font-black animate-pulse' },
  TRANSFORMED: { label: 'Đã chia tách/gom', className: 'bg-purple-50 text-purple-700 border-purple-200' },
};

export const LotsInventoryTab: React.FC<LotsInventoryTabProps> = ({
  lots,
  isLoading,
  onUpdateStatus,
}) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedLot, setCopiedLot] = useState<string | null>(null);
  const [selectedLotForQr, setSelectedLotForQr] = useState<Gs1LotItem | null>(null);
  const qrCardRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const pageSize = 10;

  // Recall Modal State
  const [lotToRecall, setLotToRecall] = useState<Gs1LotItem | null>(null);
  const [recallReason, setRecallReason] = useState('');
  const [isRecalling, setIsRecalling] = useState(false);

  // Split Modal State
  const [lotToSplit, setLotToSplit] = useState<Gs1LotItem | null>(null);
  const [splitItems, setSplitItems] = useState<Array<{ quantity: string; packaging_type: string }>>([
    { quantity: '', packaging_type: 'Khay 500g màng thở OCOP' },
    { quantity: '', packaging_type: 'Thùng carton 5kg xuất khẩu' },
  ]);
  const [splitTareLoss, setSplitTareLoss] = useState('0');
  const [isSplitting, setIsSplitting] = useState(false);

  const handleRecallSubmit = async () => {
    if (!lotToRecall || !recallReason.trim()) {
      showToast('Vui lòng nhập lý do thu hồi sản phẩm', 'error');
      return;
    }
    try {
      setIsRecalling(true);
      await recallLot(lotToRecall.id, recallReason.trim());
      showToast(`ĐÃ KÍCH HOẠT LỆNH THU HỒI KHẨN CẤP LÔ [${lotToRecall.lot_code}]`, 'success');
      setLotToRecall(null);
      setRecallReason('');
      queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
      queryClient.invalidateQueries({ queryKey: ['harvests'] });
    } catch (err: any) {
      showToast(err.message || 'Kích hoạt thu hồi thất bại', 'error');
    } finally {
      setIsRecalling(false);
    }
  };

  const handleSplitSubmit = async () => {
    if (!lotToSplit) return;
    const items = splitItems
      .filter((it) => Number(it.quantity) > 0)
      .map((it) => ({
        quantity: Number(it.quantity),
        packaging_type: it.packaging_type,
      }));

    if (items.length === 0) {
      showToast('Vui lòng nhập sản lượng cho ít nhất 1 quy cách đóng gói', 'error');
      return;
    }

    const tare = Number(splitTareLoss) || 0;
    const sumAllocated = items.reduce((s, it) => s + it.quantity, 0) + tare;
    const parentQty = lotToSplit.remaining_quantity ?? lotToSplit.quantity;

    if (Math.abs(sumAllocated - parentQty) > 0.05) {
      showToast(
        `Cân bằng khối lượng không khớp: Tổng phân bổ (${sumAllocated} kg) khác khối lượng lô (${parentQty} kg)`,
        'error'
      );
      return;
    }

    try {
      setIsSplitting(true);
      await splitLot(lotToSplit.id, {
        split_items: items,
        tare_loss_kg: tare,
      });
      showToast(`Đã chia tách lô [${lotToSplit.lot_code}] thành ${items.length} lô đóng gói thành phẩm!`, 'success');
      setLotToSplit(null);
      queryClient.invalidateQueries({ queryKey: ['gs1-lots'] });
    } catch (err: any) {
      showToast(err.message || 'Chia tách lô thất bại', 'error');
    } finally {
      setIsSplitting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedLotForQr) {
        setSelectedLotForQr(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLotForQr]);

  // Filter
  const filteredLots = useMemo(() => {
    return lots.filter((lot) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        lot.lot_code.toLowerCase().includes(q) ||
        (lot.plot_code && lot.plot_code.toLowerCase().includes(q)) ||
        (lot.season_name && lot.season_name.toLowerCase().includes(q)) ||
        (lot.crop_name && lot.crop_name.toLowerCase().includes(q));

      const matchStatus = statusFilter === 'ALL' || lot.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [lots, search, statusFilter]);

  // KPIs
  const stats = useMemo(() => {
    const totalLots = lots.length;
    const availableKg = lots
      .filter((l) => l.status === 'AVAILABLE')
      .reduce((sum, l) => sum + (l.remaining_quantity ?? l.quantity), 0);
    const packedKg = lots
      .filter((l) => l.status === 'PACKED')
      .reduce((sum, l) => sum + (l.remaining_quantity ?? l.quantity), 0);
    const distributedKg = lots
      .filter((l) => l.status === 'DISTRIBUTED')
      .reduce((sum, l) => sum + l.quantity, 0);

    return { totalLots, availableKg, packedKg, distributedKg };
  }, [lots]);

  const totalPages = Math.ceil(filteredLots.length / pageSize) || 1;
  const pagedLots = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLots.slice(start, start + pageSize);
  }, [filteredLots, currentPage, pageSize]);

  const handleCopyLotCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedLot(code);
    showToast(`Đã sao chép mã lô GS1: ${code}`, 'success');
    setTimeout(() => setCopiedLot(null), 2000);
  };

  const handleExportExcel = () => {
    if (filteredLots.length === 0) {
      showToast('Không có dữ liệu lô hàng để xuất!', 'warning');
      return;
    }
    const data = filteredLots.map((l, idx) => ({
      STT: idx + 1,
      'Mã lô GS1': l.lot_code,
      'Ngày thu hoạch': l.harvest_date,
      'Mùa vụ canh tác': l.season_name || '',
      'Mã thửa đất': l.plot_code || '',
      'Sản lượng ban đầu (kg)': l.quantity,
      'Sản lượng còn lại (kg)': l.remaining_quantity ?? l.quantity,
      'Trạng thái vòng đời': statusBadgeConfig[l.status]?.label || l.status,
      'Thông tin nguồn gốc': l.source_information || '',
      'Link truy xuất': `${window.location.origin}/trace/${l.lot_code}`,
    }));
    exportToExcel(data, `Danh_Sach_Lo_Hang_GS1_${new Date().toISOString().slice(0, 10)}`, 'LoHangGS1');
    showToast('Xuất danh sách lô hàng GS1 thành công!');
  };

  return (
    <div className="space-y-4">
      {/* 4 Mini KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-100 text-slate-700">
              <Boxes className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Tổng số Lô GS1</p>
              <p className="text-lg font-black text-slate-900">{stats.totalLots} <span className="text-xs font-normal text-slate-500">lô</span></p>
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
              <PackageCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Sẵn sàng xuất (Kho)</p>
              <p className="text-lg font-black text-emerald-700">
                {stats.availableKg.toLocaleString('vi-VN')} <span className="text-xs font-normal text-slate-500">kg</span>
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-100 text-blue-700">
              <Boxes className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Đã đóng gói OCOP</p>
              <p className="text-lg font-black text-blue-700">
                {stats.packedKg.toLocaleString('vi-VN')} <span className="text-xs font-normal text-slate-500">kg</span>
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Đã phân phối chuỗi</p>
              <p className="text-lg font-black text-indigo-700">
                {stats.distributedKg.toLocaleString('vi-VN')} <span className="text-xs font-normal text-slate-500">kg</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {/* Controls Toolbar */}
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm mã lô GS1, thửa đất, vụ mùa..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái vòng đời</option>
              <option value="AVAILABLE">Sẵn sàng xuất</option>
              <option value="PACKED">Đã đóng gói OCOP</option>
              <option value="DISTRIBUTED">Đã phân phối chuỗi</option>
              <option value="EXPIRED">Hết hạn</option>
              <option value="RECALLED">⚠️ Đang thu hồi (VietGAP)</option>
              <option value="TRANSFORMED">Đã chia tách/gom</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất Excel (.xlsx)
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4">Mã lô GS1 Traceability</th>
                <th className="py-3 px-4">Ngày thu hoạch</th>
                <th className="py-3 px-4">Vụ mùa & Thửa đất</th>
                <th className="py-3 px-4 text-right">Ban đầu (kg)</th>
                <th className="py-3 px-4 text-right">Còn lại (kg)</th>
                <th className="py-3 px-4 text-center">Trạng thái vòng đời</th>
                <th className="py-3 px-4 text-center">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Đang tải danh sách lô hàng GS1...
                  </td>
                </tr>
              ) : pagedLots.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Boxes className="w-8 h-8 text-slate-300" />
                      <p className="font-bold text-slate-600">Không tìm thấy lô hàng GS1 nào</p>
                      <p className="text-[11.5px] text-slate-400">
                        Các lô hàng sẽ tự động sinh mã GS1 chuẩn khi bạn ghi nhận lệnh thu hoạch qua KCS.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedLots.map((lot) => {
                  const cfg = statusBadgeConfig[lot.status] || {
                    label: lot.status,
                    className: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={lot.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-emerald-800 bg-emerald-50/60 px-2 py-0.5 rounded-lg border border-emerald-200">
                              {lot.lot_code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyLotCode(lot.lot_code)}
                              title="Sao chép mã lô"
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer rounded"
                            >
                              {copiedLot === lot.lot_code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          {lot.gtin && (
                            <div className="text-[10px] font-mono text-slate-500 pl-0.5">
                              GTIN: <span className="font-bold text-slate-700">{lot.gtin}</span>
                            </div>
                          )}
                          {lot.status === 'RECALLED' && (
                            <div className="text-[10px] font-black text-rose-700 flex items-center gap-1 mt-0.5">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                              <span>LÔ ĐANG THU HỒI</span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{lot.harvest_date}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{lot.season_name || 'Vụ Canh Tác'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{lot.plot_code || 'Thửa đất HTX'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                        {lot.quantity.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                        {(lot.remaining_quantity ?? lot.quantity).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${cfg.className}`}>
                          {cfg.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedLotForQr(lot)}
                            title="Xem mã QR & In tem GS1"
                            className="inline-flex items-center gap-1 px-2 py-1 text-emerald-700 hover:bg-emerald-50 rounded-lg border border-emerald-200 font-semibold cursor-pointer text-[11px]"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            Tem QR
                          </button>

                          {/* Split Lot button: for AVAILABLE or PACKED lots */}
                          {(lot.status === 'AVAILABLE' || lot.status === 'PACKED') && (
                            <button
                              type="button"
                              onClick={() => {
                                setLotToSplit(lot);
                                const currentQty = lot.remaining_quantity ?? lot.quantity;
                                const half = Math.round((currentQty / 2) * 10) / 10;
                                setSplitItems([
                                  { quantity: String(half), packaging_type: 'Khay 500g màng thở OCOP' },
                                  { quantity: String(Math.round((currentQty - half) * 10) / 10), packaging_type: 'Thùng carton 5kg xuất khẩu' },
                                ]);
                                setSplitTareLoss('0');
                              }}
                              title="Chia tách lô thành phẩm đóng gói"
                              className="inline-flex items-center gap-1 px-2 py-1 text-purple-700 hover:bg-purple-50 rounded-lg border border-purple-200 font-semibold cursor-pointer text-[11px]"
                            >
                              <Split className="w-3.5 h-3.5" />
                              Tách lô
                            </button>
                          )}

                          {/* Recall Lot button: for active lots */}
                          {lot.status !== 'RECALLED' && lot.status !== 'TRANSFORMED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setLotToRecall(lot);
                                setRecallReason('');
                              }}
                              title="Khóa khẩn cấp & Thu hồi Lô (VietGAP Mục 4.10)"
                              className="inline-flex items-center gap-1 px-2 py-1 text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-200 font-semibold cursor-pointer text-[11px]"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Thu hồi
                            </button>
                          )}

                          {lot.status !== 'RECALLED' && lot.status !== 'TRANSFORMED' && (
                            <select
                              value={lot.status}
                              onChange={(e) => onUpdateStatus(lot.id, e.target.value as LotLifecycleStatus)}
                              className="px-1.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg text-slate-700 cursor-pointer focus:ring-1 focus:ring-emerald-500"
                              title="Chuyển trạng thái vòng đời"
                            >
                              <option value="AVAILABLE">Sẵn sàng</option>
                              <option value="PACKED">Đóng gói</option>
                              <option value="DISTRIBUTED">Phân phối</option>
                              <option value="EXPIRED">Hết hạn</option>
                            </select>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/trace/${encodeURIComponent(lot.lot_code)}`;
                              navigator.clipboard.writeText(url);
                              showToast(`Đã sao chép link truy xuất: ${lot.lot_code}`, 'success');
                            }}
                            title="Sao chép link tra cứu công khai"
                            className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <a
                            href={`/trace/${encodeURIComponent(lot.lot_code)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Mở cổng truy xuất công khai"
                            className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredLots.length > pageSize && (
          <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="text-xs text-slate-500 font-medium">
              Hiển thị <strong>{(currentPage - 1) * pageSize + 1}</strong>–
              <strong>{Math.min(currentPage * pageSize, filteredLots.length)}</strong> trên tổng số{' '}
              <strong>{filteredLots.length}</strong> lô hàng
            </div>
            <Pagination
              currentPage={currentPage}
              totalItems={filteredLots.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* QR Code & Label Print Modal */}
      {selectedLotForQr && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedLotForQr(null);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200">
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-700" />
                Tem Nhãn QR Truy Xuất GS1 Digital Link
              </h3>
              <button
                type="button"
                onClick={() => setSelectedLotForQr(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              ref={qrCardRef}
              data-pdf-container="true"
              className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center space-y-3"
            >
              <div className="inline-block p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
                <QrCodeSvg value={`${window.location.origin}/trace/${selectedLotForQr.lot_code}`} size={160} />
              </div>

              <div>
                <p className="font-mono font-black text-slate-900 text-sm break-words">{selectedLotForQr.lot_code}</p>
                <p className="text-xs text-slate-500 mt-0.5 break-words">{selectedLotForQr.season_name} • {selectedLotForQr.plot_code}</p>
                <p className="text-xs text-emerald-700 font-bold mt-1">
                  Khối lượng: {(selectedLotForQr.remaining_quantity ?? selectedLotForQr.quantity).toLocaleString('vi-VN')} kg
                </p>
              </div>

              <div className="text-[11px] text-slate-500 font-mono break-all bg-white p-2 rounded-lg border border-slate-200">
                {`${window.location.origin}/trace/${selectedLotForQr.lot_code}`}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-center pt-2 border-t border-slate-100 gap-2">
              <a
                href={`/trace/${encodeURIComponent(selectedLotForQr.lot_code)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-800 font-bold"
              >
                Xem trang công khai <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSelectedLotForQr(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                  title="In tem nhãn QR trực tiếp"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In tem</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={async () => {
                    if (!qrCardRef.current || !selectedLotForQr) return;
                    try {
                      setIsExportingPdf(true);
                      await exportPdfFromElement(
                        qrCardRef.current,
                        `Tem_QR_${selectedLotForQr.lot_code}.pdf`,
                        { format: 'a4', orientation: 'portrait' }
                      );
                    } finally {
                      setIsExportingPdf(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                  title="Tải tem nhãn QR dạng PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedLotForQr) return;
                    const wb = XLSX.utils.book_new();
                    const ws = XLSX.utils.aoa_to_sheet([
                      ['MÃ LÔ GS1', 'MÙA VỤ', 'THỬA ĐẤT', 'KHỐI LƯỢNG (KG)', 'TRẠNG THÁI', 'LINK TRUY XUẤT'],
                      [
                        selectedLotForQr.lot_code,
                        selectedLotForQr.season_name || '',
                        selectedLotForQr.plot_code || '',
                        selectedLotForQr.remaining_quantity ?? selectedLotForQr.quantity,
                        selectedLotForQr.status,
                        `${window.location.origin}/trace/${selectedLotForQr.lot_code}`,
                      ],
                    ]);
                    XLSX.utils.book_append_sheet(wb, ws, 'Lot_QR');
                    XLSX.writeFile(wb, `Lot_${selectedLotForQr.lot_code}.xlsx`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                  title="Tải bảng kê thông tin lô ra Excel (.xlsx)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Tải Excel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recall Lot Modal (VietGAP Mục 4.10) */}
      {lotToRecall && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isRecalling) setLotToRecall(null);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-rose-100">
              <h3 className="font-black text-rose-800 text-sm flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                Khóa Khẩn Cấp & Thu Hồi Lô Hàng (VietGAP Mục 4.10)
              </h3>
              <button
                type="button"
                disabled={isRecalling}
                onClick={() => setLotToRecall(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-xl space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-900 leading-relaxed font-medium">
                  <strong>CẢNH BÁO QUAN TRỌNG:</strong> Khi kích hoạt lệnh thu hồi, lô hàng{' '}
                  <span className="font-mono font-bold">{lotToRecall.lot_code}</span> sẽ bị khóa lập tức.
                  Trang tra cứu công khai và tem nhãn GS1 sẽ hiển thị banner đỏ cảnh báo người tiêu dùng và đại lý phân phối,
                  đáp ứng yêu cầu diễn tập hoặc xử lý sự cố an toàn thực phẩm.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-500">Mã Lô:</span>{' '}
                <span className="font-mono font-bold text-slate-900">{lotToRecall.lot_code}</span>
              </div>
              <div>
                <span className="text-slate-500">Mã GTIN:</span>{' '}
                <span className="font-mono font-bold text-slate-900">{lotToRecall.gtin || 'Chưa gắn GTIN'}</span>
              </div>
              <div>
                <span className="text-slate-500">Mùa vụ:</span>{' '}
                <span className="font-semibold text-slate-800">{lotToRecall.season_name}</span>
              </div>
              <div>
                <span className="text-slate-500">Khối lượng tồn:</span>{' '}
                <span className="font-mono font-black text-rose-700">
                  {(lotToRecall.remaining_quantity ?? lotToRecall.quantity).toLocaleString('vi-VN')} kg
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                Lý do thu hồi / Nội dung thông báo kiểm định <span className="text-rose-600">*</span>:
              </label>
              <textarea
                rows={3}
                value={recallReason}
                onChange={(e) => setRecallReason(e.target.value)}
                placeholder="Ví dụ: Diễn tập thu hồi sản phẩm định kỳ VietGAP / Mẫu kiểm định lưu kho có dấu hiệu quá hạn / Vi phạm quy chuẩn..."
                className="w-full text-xs p-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:border-rose-500 transition-colors"
                disabled={isRecalling}
              />
              <div className="text-[11px] text-slate-500 italic">
                * Lý do này sẽ được lưu vào biên bản kiểm toán SHA-256 và hiển thị trên cổng truy xuất công khai.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isRecalling}
                onClick={() => setLotToRecall(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isRecalling || !recallReason.trim()}
                onClick={handleRecallSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isRecalling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang kích hoạt...</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    <span>Kích hoạt lệnh Thu hồi</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Split Lot Modal */}
      {lotToSplit && (() => {
        const parentQty = lotToSplit.remaining_quantity ?? lotToSplit.quantity;
        const currentSum = splitItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0) + (Number(splitTareLoss) || 0);
        const diff = Math.round((currentSum - parentQty) * 100) / 100;
        const isBalanced = Math.abs(diff) <= 0.05;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !isSplitting) setLotToSplit(null);
            }}
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3 border-purple-100">
                <h3 className="font-black text-purple-900 text-sm flex items-center gap-2">
                  <Split className="w-5 h-5 text-purple-600" />
                  Chia Tách Lô Thành Phẩm Đóng Gói (Batch Split)
                </h3>
                <button
                  type="button"
                  disabled={isSplitting}
                  onClick={() => setLotToSplit(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Parent Lot Info */}
              <div className="bg-purple-50/60 border border-purple-200 p-3 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-purple-700 font-semibold uppercase tracking-wider">Lô gốc (Cha)</div>
                  <div className="font-mono font-bold text-slate-900 text-sm">{lotToSplit.lot_code}</div>
                  <div className="text-xs text-slate-600">{lotToSplit.season_name} • {lotToSplit.plot_code}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-purple-700 font-semibold">Khối lượng khả dụng</div>
                  <div className="font-mono font-black text-purple-900 text-base">
                    {parentQty.toLocaleString('vi-VN')} kg
                  </div>
                </div>
              </div>

              {/* Split Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    Phân bổ các lô đóng gói thành phẩm con:
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSplitItems([
                        ...splitItems,
                        { quantity: '', packaging_type: 'Khay 500g màng thở OCOP' },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-lg border border-purple-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm quy cách
                  </button>
                </div>

                <div className="space-y-2">
                  {splitItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <span className="text-xs font-bold font-mono text-purple-800 w-6 text-center">
                        #{idx + 1}
                      </span>
                      <div className="flex-1">
                        <input
                          type="text"
                          value={item.packaging_type}
                          onChange={(e) => {
                            const next = [...splitItems];
                            next[idx].packaging_type = e.target.value;
                            setSplitItems(next);
                          }}
                          placeholder="Quy cách đóng gói (Khay 500g, Thùng 5kg...)"
                          className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-purple-500"
                        />
                      </div>
                      <div className="w-32">
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={item.quantity}
                            onChange={(e) => {
                              const next = [...splitItems];
                              next[idx].quantity = e.target.value;
                              setSplitItems(next);
                            }}
                            placeholder="Số lượng"
                            className="w-full text-xs p-2 pr-7 border border-slate-300 rounded-lg bg-white font-mono font-bold text-right focus:ring-1 focus:ring-purple-500"
                          />
                          <span className="absolute right-2 top-2 text-[10px] text-slate-400 font-bold">kg</span>
                        </div>
                      </div>
                      {splitItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSplitItems(splitItems.filter((_, i) => i !== idx));
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Tare loss */}
                <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-xs font-medium text-slate-700">
                    <span className="font-bold">Hao hụt sơ chế / phân loại (Tare loss):</span>
                    <p className="text-[11px] text-slate-500">Lá úa, cuống gãy, bụi đất loại bỏ khi đóng gói</p>
                  </div>
                  <div className="w-32">
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={splitTareLoss}
                        onChange={(e) => setSplitTareLoss(e.target.value)}
                        className="w-full text-xs p-2 pr-7 border border-slate-300 rounded-lg bg-white font-mono font-bold text-right focus:ring-1 focus:ring-purple-500"
                      />
                      <span className="absolute right-2 top-2 text-[10px] text-slate-400 font-bold">kg</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mass Balance Indicator */}
              <div
                className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                  isBalanced
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div>
                  <div className="font-bold flex items-center gap-1.5">
                    {isBalanced ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Cân bằng khối lượng chuẩn xác (Mass Balance Verified)</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>Chưa cân bằng khối lượng (Chênh lệch: {diff > 0 ? `+${diff}` : diff} kg)</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] mt-0.5 opacity-80">
                    Tổng phân bổ: <strong>{currentSum.toLocaleString('vi-VN')} kg</strong> / Lô gốc: <strong>{parentQty.toLocaleString('vi-VN')} kg</strong>
                  </div>
                </div>
                <div className="font-mono font-black text-sm">
                  {Math.round((currentSum / (parentQty || 1)) * 100)}%
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSplitting}
                  onClick={() => setLotToSplit(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={isSplitting || !isBalanced}
                  onClick={handleSplitSubmit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSplitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tạo các lô con...</span>
                    </>
                  ) : (
                    <>
                      <Split className="w-4 h-4" />
                      <span>Xác nhận Chia Tách Lô</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
