import React, { useRef, useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { X, Printer, Download, Copy, Check, QrCode, ShieldCheck, Loader2, FileSpreadsheet, Award } from 'lucide-react';
import { MemberToolTracking } from '../../../types/inventory';
import { QrCodeSvg } from '@/features/agriculture/components/QrCodeSvg';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportPdfFromElement } from '../../../utils/pdfExportUtils';
import { safeAoaToSheet } from '../../../utils/exportUtils';
import { getVietnamDateString } from '@/utils/formatters';

interface AssetTagQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  tool: MemberToolTracking | null;
}

export const AssetTagQRModal: React.FC<AssetTagQRModalProps> = ({
  isOpen,
  onClose,
  tool,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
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

  if (!isOpen || !tool) return null;

  const coopName =
    activeCooperative?.display_name ||
    activeCooperative?.legal_name ||
    'HỢP TÁC XÃ NÔNG NGHIỆP';
  const coopPhone = activeCooperative?.phone || activeCooperative?.phone_number || '—';
  const coopAddress = activeCooperative?.address || '—';

  // GS1 Digital Link trỏ tới trang tra cứu tài sản nông cụ
  const assetUrl = `${window.location.origin}/tools/${tool.serial_number || tool.id}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(assetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows = [
      ['TEM NHÃN ĐỊNH DANH QR TÀI SẢN / NÔNG CỤ (TK 005)'],
      ['Hợp tác xã', coopName],
      ['Địa chỉ / SĐT', `${coopAddress} | ${coopPhone}`],
      [],
      ['Mã Serial / Tài sản', 'Tên công cụ / Thiết bị', 'Xã viên quản lý', 'Mã xã viên', 'Tình trạng', 'GS1 Link'],
      [
        tool.serial_number || tool.id,
        tool.material_name || getDeviceLabel(tool.device_type),
        tool.member_name || '—',
        tool.member_code || '—',
        tool.status || '—',
        assetUrl,
      ],
    ];
    const ws = safeAoaToSheet(rows);
    ws['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 45 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Tem_QR_CCDC');
    XLSX.writeFile(wb, `Tem_QR_Tai_San_${tool.serial_number || 'CCDC'}_${getVietnamDateString()}.xlsx`);
  };

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    setIsExportingPdf(true);
    try {
      await exportPdfFromElement(
        printRef.current,
        `Tem_QR_Tai_San_${tool.serial_number || 'CCDC'}_${tool.member_code || 'TK005'}.pdf`,
        {
          format: 'a4',
          orientation: 'portrait',
          scale: 2,
        }
      );
    } catch (err) {
      console.error('Lỗi khi xuất PDF tem nhãn tài sản:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const getDeviceLabel = (type?: string) => {
    switch (type) {
      case 'BRIX_METER':
        return 'Máy đo độ ngọt Brix KCS';
      case 'PH_EC_METER':
        return 'Bút đo pH / EC dinh dưỡng';
      case 'SCALE':
        return 'Cân điện tử kiểm định KCS';
      case 'SPRAYER':
        return 'Bình phun điện tử áp lực';
      case 'PRUNING_SHEARS':
        return 'Kéo tỉa cành định danh';
      default:
        return type || 'Nông cụ / Thiết bị';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scale-in">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 bg-emerald-950 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400">
              <QrCode className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold tracking-wide uppercase">
                Tem Nhãn QR Tài Sản Nông Cụ & Thiết Bị Đo Lường (TK 005)
              </h3>
              <p className="text-[11px] text-emerald-200/80">
                Chuẩn hóa nhãn định danh tài sản vật tư giao xã viên theo Thông tư 71/2024/TT-BTC
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-emerald-200/70 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-slate-50 border-b border-slate-200 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã định danh GS1 Digital Link cho thiết bị kiểm định KCS OCOP</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold border border-slate-300 rounded-lg transition-colors cursor-pointer"
              title="Sao chép liên kết GS1 Digital Link để quét tra cứu"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Đã chép link' : 'Chép GS1 Link'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200 rounded-lg transition-colors cursor-pointer"
              title="Xuất bảng kê thông tin tem tài sản Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Xuất Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold border border-blue-200 rounded-lg transition-colors cursor-pointer"
              title="Tải nhãn tem về máy tính dạng file PDF cho laptop"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{isExportingPdf ? 'Đang tạo PDF...' : 'Tải PDF Tem'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg transition-colors cursor-pointer shadow-xs"
              title="In trực tiếp ra máy in tem nhiệt hoặc máy in văn phòng"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Tem Nhãn</span>
            </button>
          </div>
        </div>

        {/* Preview Container */}
        <div className="p-6 bg-slate-100 flex flex-col items-center justify-center max-h-[70vh] overflow-y-auto">
          {/* Vùng in Tem Nhãn Tài Sản Chống Nước (In nhiệt hoặc Giấy Decal dán) */}
          <div
            ref={printRef}
            id="asset-tag-print-area"
            className="w-full max-w-[480px] bg-white rounded-xl border-2 border-slate-800 p-4.5 shadow-md text-slate-900 font-sans"
            style={{ minHeight: '260px' }}
          >
            {/* Header Tem */}
            <div className="flex items-center justify-between border-b-2 border-slate-800 pb-2.5 mb-3">
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-emerald-900 leading-tight">
                  {coopName}
                </div>
                <div className="text-[9.5px] text-slate-600 mt-0.5">
                  Đ/C: {coopAddress} | Hotline: <span className="font-semibold">{coopPhone}</span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="px-2 py-0.5 rounded-sm bg-slate-900 text-white text-[9px] font-extrabold uppercase tracking-wide">
                  TK 005 - TT 71
                </span>
              </div>
            </div>

            {/* Nội dung chính: QR Code & Thông tin định danh */}
            <div className="grid grid-cols-12 gap-3.5 items-center">
              {/* Cột QR Code (5/12) */}
              <div className="col-span-5 flex flex-col items-center justify-center p-2 bg-slate-50 border border-slate-300 rounded-lg">
                <QrCodeSvg value={assetUrl} size={118} />
                <div className="text-[8.5px] font-mono font-bold text-slate-600 mt-1.5 text-center leading-tight">
                  SCAN TO VERIFY<br />
                  GS1 DIGITAL LINK
                </div>
              </div>

              {/* Cột Thông tin chi tiết (7/12) */}
              <div className="col-span-7 space-y-1.5 text-[11px]">
                <div>
                  <div className="text-[9.5px] uppercase font-bold text-slate-500">Tên Nông Cụ / Thiết Bị</div>
                  <div className="font-black text-slate-950 text-xs leading-snug break-words">
                    {tool.material_name}
                  </div>
                  {tool.brand && (
                    <div className="text-[10px] font-bold text-emerald-700">
                      Hãng / Model: {tool.brand} ({getDeviceLabel(tool.device_type)})
                    </div>
                  )}
                </div>

                <div className="bg-slate-100 p-1.5 rounded-md border border-slate-200">
                  <div className="text-[9px] uppercase font-bold text-slate-500">Số Serial Quản Lý</div>
                  <div className="font-mono font-black text-emerald-950 text-xs tracking-wider">
                    {tool.serial_number || 'CCDC-CHUA-GAN-SERIAL'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                  <div>
                    <span className="text-[9px] text-slate-500 font-semibold block">Hộ Xã Viên:</span>
                    <span className="font-bold text-slate-900 block break-words whitespace-normal leading-tight" title={tool.member_name}>
                      {tool.member_name || 'Xã viên HTX'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 font-semibold block">Khu Vực:</span>
                    <span className="font-bold text-slate-900 block break-words whitespace-normal leading-tight" title={tool.farm_plot_name}>
                      {tool.farm_plot_name || 'Vùng trồng chính'}
                    </span>
                  </div>
                </div>

                {tool.next_calibration_date && (
                  <div className="p-1 rounded-sm bg-amber-50 border border-amber-300 text-amber-950 text-[10px]">
                    <span className="font-bold flex items-center gap-1">
                      <Award className="w-3 h-3 text-amber-700 inline" />
                      Hạn kiểm định KCS:
                    </span>
                    <span className="font-mono font-bold text-rose-800 ml-4">
                      {tool.next_calibration_date}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Tem */}
            <div className="mt-3 pt-2 border-t border-slate-300 flex items-center justify-between text-[8.5px] text-slate-500 font-medium">
              <div>
                Ngày giao: <span className="font-bold text-slate-700">{tool.assigned_date}</span>
              </div>
              <div className="italic text-center">
                * Không bóc tem / làm rách nhãn tài sản *
              </div>
              <div>
                ID: <span className="font-mono">{tool.id.slice(0, 8)}</span>
              </div>
            </div>
          </div>

          <div className="text-center text-xs text-slate-500 mt-3">
            💡 <em>Tem nhãn tài sản kích thước chuẩn decal 75x45mm dán bảo vệ thân máy đo và cán nông cụ lâu bền.</em>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500">
            Hỗ trợ máy in nhiệt Decal Barcode, máy in Laser văn phòng hoặc xuất file PDF.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
