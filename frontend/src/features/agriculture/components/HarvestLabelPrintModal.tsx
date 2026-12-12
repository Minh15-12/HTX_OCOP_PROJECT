import React, { useRef, useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { X, Printer, QrCode, CheckCircle, ShieldCheck, Award, Download, FileSpreadsheet, Loader2, Barcode } from 'lucide-react';
import type { HarvestItem } from '@/types/agriculture';
import { QrCodeSvg } from './QrCodeSvg';
import { Gs1BarcodeSvg } from './Gs1BarcodeSvg';
import { downloadDocumentHtml, openInteractivePrintWindow, exportPdfFromElement } from '@/utils/pdfExportUtils';
import { safeAoaToSheet } from '@/utils/exportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface HarvestLabelPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  harvest: HarvestItem | null;
}

export const HarvestLabelPrintModal: React.FC<HarvestLabelPrintModalProps> = ({
  isOpen,
  onClose,
  harvest,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const labelRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !harvest) return null;

  const lotCode = harvest.lot_code || `LOT-${harvest.harvest_date.replace(/-/g, '')}`;
  const qrUrl = `${window.location.origin}/trace/${lotCode}`;
  const coopName = activeCooperative?.display_name || activeCooperative?.legal_name || 'HỢP TÁC XÃ NÔNG NGHIỆP';
  const coopAddress = activeCooperative?.address || '—';
  const productName = (harvest as any).product_name || harvest.crop_season_name || 'Nông sản HTX';
  const pucCode = harvest.puc_code || '—';

  // GS1 Application Identifiers (AI)
  const gtin = harvest.gtin || '0000000000000';
  const expDateStr = harvest.expiry_date || '—';
  const expYymmdd = harvest.expiry_date ? harvest.expiry_date.replace(/-/g, '').slice(2, 8) : '000000';
  const gs1BarcodeValue = `(01)${gtin}(10)${lotCode}(15)${expYymmdd}`;
  const gs1HriText = `(01) ${gtin} (10) ${lotCode} (15) ${expYymmdd}`;

  // 1. Tải file PDF thực sự
  const handleExportPdf = async () => {
    if (!labelRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        labelRef.current,
        `Tem_Nhan_GS1_${lotCode}.pdf`,
        {
          format: 'a4',
          orientation: 'portrait',
          scale: 2,
        }
      );
    } catch (err: any) {
      console.error('Lỗi xuất PDF tem nhãn:', err);
      handlePrint();
    } finally {
      setIsExportingPdf(false);
    }
  };

  // 2. Tải file Excel cho cán bộ / logistics lưu trữ đối soát
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const dataRows = [
      ['BẢNG KÊ THÔNG TIN TEM NHÃN TRUY XUẤT NGUỒN GỐC GS1 NÔNG SẢN OCOP'],
      [`Hợp tác xã: ${coopName}`],
      [`Địa chỉ: ${coopAddress}`],
      [''],
      ['Mã Lô GS1', 'Mã GTIN-13', 'GS1 AI HRI', 'Tên Sản Phẩm', 'Mã Vùng Trồng (PUC)', 'Thửa Đất', 'Ngày Thu Hoạch', 'Hạn Sử Dụng', 'Phẩm Cấp KCS', 'Độ Ngọt Brix', 'Link Tra Cứu Nguồn Gốc'],
      [
        lotCode,
        gtin,
        gs1HriText,
        productName,
        pucCode,
        `${harvest.plot_code} - ${harvest.plot_name}`,
        harvest.harvest_date,
        harvest.cold_storage_temp_c != null ? `${expDateStr} (Bảo quản ${harvest.cold_storage_temp_c}°C)` : expDateStr,
        harvest.quality_grade === 'GRADE_A'
          ? 'GRADE A (Thượng hạng)'
          : harvest.quality_grade === 'GRADE_B'
          ? 'GRADE B'
          : 'REJECT',
        harvest.brix_level != null ? `${harvest.brix_level}°` : '—',
        qrUrl,
      ],
    ];

    const ws = safeAoaToSheet(dataRows);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 32 },
      { wch: 20 },
      { wch: 30 },
      { wch: 15 },
      { wch: 20 },
      { wch: 22 },
      { wch: 15 },
      { wch: 45 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Tem_Nhan_GS1');
    XLSX.writeFile(wb, `Tem_Nhan_GS1_${lotCode}.xlsx`);
  };

  const handlePrint = () => {
    if (!labelRef.current) {
      window.print();
      return;
    }
    const content = labelRef.current.outerHTML;
    openInteractivePrintWindow({
      title: `Tem Nhãn GS1 Nông Sản - ${lotCode}`,
      filename: `tem_nhan_gs1_${lotCode}.html`,
      contentHtml: `<div style="display:flex; justify-content:center; align-items:center; padding:20px;">${content}</div>`,
      orientation: 'landscape',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm overflow-y-auto">
      {/* Print styles injected for 100mm x 75mm physical label */}
      <style>{`
        @media print {
          @page {
            size: 100mm 75mm;
            margin: 0;
          }
          body, html {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
          body * {
            visibility: hidden;
          }
          /* Reset transform trên modal cha tránh lệch tọa độ trên Safari/Firefox */
          .animate-scale-up {
            transform: none !important;
            animation: none !important;
          }
          #harvest-label-print-area, #harvest-label-print-area * {
            visibility: visible;
          }
          #harvest-label-print-area {
            position: fixed;
            left: 0;
            top: 0;
            width: 100mm;
            height: 75mm;
            margin: 0;
            padding: 4mm;
            border: 1px solid #000 !important;
            box-shadow: none !important;
            background: #fff !important;
            z-index: 99999;
          }
        }
      `}</style>

      <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Printer className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-extrabold tracking-tight">
                In Tem Nhãn GS1 QR Nông Sản OCOP (100mm × 75mm)
              </h3>
              <p className="text-xs text-slate-300">
                Chuẩn tem dán thùng carton / khay đóng gói {coopName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-6">
          <div className="text-xs text-slate-500 flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            <span>Kích thước tem nhãn: <strong>100mm × 75mm</strong> (Tỷ lệ 4:3)</span>
            <span className="text-emerald-700 font-bold flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> Mã QR hợp chuẩn GS1 Digital Link
            </span>
          </div>

          {/* Label Container (100mm x 75mm mockup) */}
          <div className="flex justify-center">
            <div
              id="harvest-label-print-area"
              ref={labelRef}
              data-pdf-container="true"
              className="w-[390px] min-h-[325px] border-2 border-slate-900 rounded-xl p-2.5 bg-white text-slate-900 shadow-lg flex flex-col justify-between font-sans select-none"
            >
              {/* Header section */}
              <div className="border-b-2 border-slate-900 pb-1 text-center">
                <div className="text-[11px] font-black tracking-wider uppercase text-slate-900 break-words">
                  {coopName}
                </div>
                <div className="text-[12.5px] font-extrabold text-emerald-800 tracking-tight leading-tight mt-0.5 uppercase break-words">
                  {productName}
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[8.5px] font-extrabold text-amber-700 mt-0.5 flex-wrap">
                  <span>VIETGAP TCVN 11892-1:2017</span>
                  <span>•</span>
                  <span>MÃ PUC: {pucCode}</span>
                  <span>•</span>
                  <span>KCS: {harvest.kcs_status}</span>
                </div>
              </div>

              {/* Middle Section: QR Code + Details */}
              <div className="grid grid-cols-5 gap-2 items-center py-1">
                {/* QR Code (Col 2) */}
                <div className="col-span-2 flex flex-col items-center justify-center border-r border-slate-200 pr-1.5">
                  <div className="p-1 bg-white border border-slate-900 rounded-md shadow-2xs">
                    <QrCodeSvg value={qrUrl} size={90} />
                  </div>
                  <span className="text-[7px] font-mono text-slate-500 mt-0.5 uppercase text-center font-bold">
                    GS1 Digital Link
                  </span>
                </div>

                {/* Information Table (Col 3) */}
                <div className="col-span-3 space-y-0.5 text-[9.5px] pl-0.5">
                  <div>
                    <span className="text-slate-500 font-semibold block text-[8px] uppercase">Mã Lô GS1 (Lot Code):</span>
                    <span className="font-mono font-black text-slate-950 text-[10px] leading-tight block break-words">
                      {lotCode}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    <div>
                      <span className="text-slate-500 text-[7.5px] uppercase font-bold block">Thu hoạch:</span>
                      <span className="font-bold text-slate-900 text-[9px]">{harvest.harvest_date}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[7.5px] uppercase font-bold block">Hạn dùng (15):</span>
                      <span className="font-bold text-slate-900 text-[9px]">{expDateStr}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    <div>
                      <span className="text-slate-500 text-[7.5px] uppercase font-bold block">Phân hạng:</span>
                      <span className="font-black text-emerald-800 text-[9.5px]">
                        {harvest.quality_grade === 'GRADE_A'
                          ? 'GRADE A'
                          : harvest.quality_grade === 'GRADE_B'
                          ? 'GRADE B'
                          : 'REJECT'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[7.5px] uppercase font-bold block">Độ ngọt Brix:</span>
                      <span className="font-bold text-slate-900 text-[9.5px]">
                        {harvest.brix_level != null ? `${harvest.brix_level}°` : '—'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 text-[7.5px] uppercase font-bold block">Thửa đất xuất xứ:</span>
                    <span className="font-bold text-slate-800 text-[9px] break-words block">
                      {harvest.plot_code} • {harvest.plot_name}
                    </span>
                  </div>
                </div>
              </div>

              {/* Linear Barcode Section (GS1-128) */}
              <div className="border-t border-slate-200 pt-1 pb-0.5 px-1 bg-slate-50/50 rounded-lg">
                <Gs1BarcodeSvg
                  value={gs1BarcodeValue}
                  hriText={gs1HriText}
                  height={36}
                  width="100%"
                />
              </div>

              {/* Footer Bar */}
              <div className="border-t border-slate-900 pt-0.5 flex items-center justify-between text-[7.5px] text-slate-600 font-medium">
                <div className="break-words max-w-[240px]">Đóng gói tại: {coopName}, {coopAddress}</div>
                <div className="font-mono font-bold whitespace-nowrap">Hotline: {activeCooperative?.phone_number || activeCooperative?.contact_phone || '—'}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-4 gap-3">
          <div className="text-xs text-slate-500 text-center sm:text-left">
            <div>Link tra cứu: <span className="font-mono text-emerald-700 font-bold">{qrUrl}</span></div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              💡 <em>Đa phương thức: In trực tiếp ra máy in nhãn, tải tệp PDF hoặc xuất bảng kê Excel (.xlsx)</em>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              title="In trực tiếp ra máy in tem nhiệt hoặc hộp thoại in trình duyệt"
            >
              <Printer className="w-4 h-4" />
              <span>In Tem Nhãn</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="px-3.5 py-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Tải file PDF tem nhãn trực tiếp về máy"
            >
              {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{isExportingPdf ? 'Đang tạo PDF...' : 'Tải file PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Xuất bảng kê dữ liệu tem nhãn và link QR ra file Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Tải Excel</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
