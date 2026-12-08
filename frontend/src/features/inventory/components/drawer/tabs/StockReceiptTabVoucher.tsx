import React, { useRef } from 'react';
import { Printer, FileDown, FileSpreadsheet } from 'lucide-react';
import { StockReceipt } from '@/types/inventory';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';

interface StockReceiptTabVoucherProps {
  receipt: StockReceipt;
}

const num = (n: number) => n.toLocaleString('vi-VN');
const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';

export const StockReceiptTabVoucher: React.FC<StockReceiptTabVoucherProps> = ({ receipt }) => {
  const { activeCooperative } = useTenantContextStore();
  const voucherRef = useRef<HTMLDivElement>(null);
  const isIn = receipt.type === 'IN';

  const normalizedLines =
    receipt.lines && receipt.lines.length > 0
      ? receipt.lines.map((l: any) => ({
          name: l.material?.name || l.material_name || receipt.itemName,
          unit: l.material?.unit || l.material_unit || receipt.unit,
          qty: Number(l.quantity ?? 0),
          unitPrice: Number(l.unit_price ?? 0),
          amount: Number(l.total_price ?? Number(l.quantity ?? 0) * Number(l.unit_price ?? 0)),
        }))
      : [
          {
            name: receipt.itemName,
            unit: receipt.unit,
            qty: Number(receipt.qty || 0),
            unitPrice: Number(receipt.unitPrice || 0),
            amount: Number(receipt.totalAmount || Number(receipt.qty || 0) * Number(receipt.unitPrice || 0)),
          },
        ];

  const totalValue = normalizedLines.reduce((sum, l) => sum + l.amount, 0);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!voucherRef.current) return;
    await exportPdfFromElement(voucherRef.current, `${isIn ? 'Phieu_nhap_kho' : 'Phieu_xuat_kho'}_${receipt.id}.pdf`, {
      orientation: 'portrait',
    });
  };

  const handleDownloadExcel = () => {
    const rows = normalizedLines.map((l, idx) => ({
      'STT': idx + 1,
      'Số Chứng Từ': receipt.id,
      'Ngày Chứng Từ': receipt.date,
      'Kho': receipt.warehouseName || 'Kho HTX',
      'Tên Vật Tư': l.name,
      'ĐVT': l.unit,
      'Số Lượng': l.qty,
      'Đơn Giá (VNĐ)': l.unitPrice,
      'Thành Tiền (VNĐ)': l.amount,
    }));
    exportToExcel(rows, `${isIn ? 'Phieu_nhap_kho' : 'Phieu_xuat_kho'}_${receipt.id}`, 'Chung_tu_kho');
  };

  return (
    <div className="space-y-4">
      {/* Multi-channel action bar (R-SYS-011) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200 print:hidden">
        <div>
          <p className="text-xs font-bold text-slate-800">
            Xem trước Phiếu {isIn ? 'Nhập kho (Mẫu 01-VT)' : 'Xuất kho (Mẫu 02-VT)'}
          </p>
          <p className="text-[11px] text-slate-500">
            Chế độ kế toán HTX theo Thông tư 71/2024/TT-BTC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            In chứng từ
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Tải PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Tải Excel
          </button>
        </div>
      </div>

      {/* Printable Voucher Paper (R-SYS-012 anti-truncation) */}
      <div
        ref={voucherRef}
        className="p-6 bg-white border border-slate-300 rounded-2xl shadow-sm text-slate-900 font-serif space-y-4 print:border-none print:shadow-none print:p-0"
      >
        {/* Voucher Header */}
        <div className="flex justify-between items-start gap-4 border-b border-slate-200 pb-3 font-sans">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-800 break-words whitespace-normal">
              {activeCooperative?.legal_name || activeCooperative?.short_name || 'HỢP TÁC XÃ'}
            </div>
            <div className="text-[11px] text-slate-500 break-words whitespace-normal">
              Mã số thuế: {activeCooperative?.tax_code || '—'}
            </div>
            {activeCooperative?.address && (
              <div className="text-[11px] text-slate-500 break-words whitespace-normal">
                Địa chỉ: {activeCooperative.address}
              </div>
            )}
          </div>
          <div className="text-right text-[11px] text-slate-500 shrink-0">
            <div className="font-bold">Mẫu số: {isIn ? '01-VT' : '02-VT'}</div>
            <div>(Ban hành theo TT số 71/2024/TT-BTC)</div>
          </div>
        </div>

        {/* Voucher Title */}
        <div className="text-center font-sans py-2">
          <h3 className="text-base font-black tracking-tight uppercase text-slate-900">
            {isIn ? 'PHIẾU NHẬP KHO VẬT TƯ' : 'PHIẾU XUẤT KHO CẤP PHÁT VẬT TƯ'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
            Số: <strong>{receipt.id}</strong> — Ngày: {receipt.date || new Date().toISOString().slice(0, 10)}
          </p>
        </div>

        {/* Voucher Info */}
        <div className="text-xs space-y-1.5 font-sans">
          <div className="flex justify-between gap-4">
            <span className="text-slate-600 shrink-0">
              {isIn ? 'Đơn vị giao hàng / NCC:' : 'Họ và tên người nhận hàng:'}
            </span>
            <span className="font-bold text-slate-900 text-right break-words whitespace-normal">
              {(isIn ? receipt.supplierName : receipt.memberName) || receipt.person || '—'}
            </span>
          </div>
          {receipt.seasonName && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-600 shrink-0">Mùa vụ áp dụng:</span>
              <span className="font-semibold text-slate-800 text-right break-words whitespace-normal">
                {receipt.seasonName}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="text-slate-600 shrink-0">Lý do xuất / nhập kho:</span>
            <span className="text-slate-800 italic text-right break-words whitespace-normal">
              {receipt.note || 'Giao dịch vật tư HTX'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-600 shrink-0">Địa điểm kho:</span>
            <span className="text-slate-800 text-right break-words whitespace-normal">
              {receipt.warehouseName || 'Kho vật tư HTX'}
            </span>
          </div>
        </div>

        {/* Item Table */}
        <table className="w-full text-left text-xs border border-slate-300 border-collapse font-sans mt-3">
          <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
            <tr>
              <th className="py-2 px-3 border-r border-slate-300 text-center w-10">STT</th>
              <th className="py-2 px-3 border-r border-slate-300 min-w-[160px]">Tên danh mục vật tư</th>
              <th className="py-2 px-3 border-r border-slate-300 text-center w-16">ĐVT</th>
              <th className="py-2 px-3 border-r border-slate-300 text-right w-20">Số lượng</th>
              <th className="py-2 px-3 border-r border-slate-300 text-right w-24">Đơn giá</th>
              <th className="py-2 px-3 text-right w-28">Thành tiền</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {normalizedLines.map((line, idx) => (
              <tr key={idx} className="break-inside-avoid">
                <td className="py-2 px-3 text-center border-r border-slate-300 font-mono">{idx + 1}</td>
                <td className="py-2 px-3 border-r border-slate-300 font-semibold break-words whitespace-normal">
                  {line.name}
                </td>
                <td className="py-2 px-3 text-center border-r border-slate-300">{line.unit}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-300">
                  {num(line.qty)}
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-300">
                  {line.unitPrice > 0 ? money(line.unitPrice) : '—'}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                  {line.amount > 0 ? money(line.amount) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-300 bg-slate-50 font-bold">
            <tr>
              <td colSpan={5} className="py-2 px-3 text-right border-r border-slate-300">
                Tổng cộng:
              </td>
              <td className="py-2 px-3 text-right font-mono text-emerald-800">
                {totalValue > 0 ? money(totalValue) : '—'}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* 4 Signatures */}
        <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-sans pt-6 break-inside-avoid">
          <div>
            <div className="font-bold text-slate-800">Người lập phiếu</div>
            <div className="text-[10px] text-slate-400 italic">(Ký, họ tên)</div>
            <div className="mt-8 font-semibold text-slate-700 break-words whitespace-normal">
              {receipt.person || 'Thủ kho'}
            </div>
          </div>
          <div>
            <div className="font-bold text-slate-800">{isIn ? 'Người giao' : 'Người nhận'}</div>
            <div className="text-[10px] text-slate-400 italic">(Ký, họ tên)</div>
            <div className="mt-8 font-semibold text-slate-700 break-words whitespace-normal">
              {(isIn ? receipt.supplierName : receipt.memberName) || 'Đại diện bên giao/nhận'}
            </div>
          </div>
          <div>
            <div className="font-bold text-slate-800">Thủ kho / Người duyệt</div>
            <div className="text-[10px] text-slate-400 italic">(Ký, họ tên)</div>
            <div className="mt-8 font-semibold text-slate-700 break-words whitespace-normal">
              {receipt.approverName || 'Thủ kho HTX'}
            </div>
          </div>
          <div>
            <div className="font-bold text-slate-800">Giám đốc HTX</div>
            <div className="text-[10px] text-slate-400 italic">(Ký, đóng dấu)</div>
            <div className="mt-8 font-semibold text-slate-700">Ban Giám Đốc</div>
          </div>
        </div>
      </div>
    </div>
  );
};
