import React, { useRef, useState, useEffect } from 'react';
import { X, Printer, Download, Award, Loader2, Building2, FileSpreadsheet, Star } from 'lucide-react';
import { ProductItem } from '@/services/productApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { QrCodeSvg } from '@/features/agriculture/components/QrCodeSvg';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { getVietnamDateString } from '@/utils/formatters';

interface OcopProductCatalogueModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductItem[];
}

const money = (n?: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

export const OcopProductCatalogueModal: React.FC<OcopProductCatalogueModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);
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

  if (!isOpen) return null;

  const coopName =
    activeCooperative?.display_name ||
    activeCooperative?.legal_name ||
    'HỢP TÁC XÃ NÔNG NGHIỆP';
  const coopPhone = activeCooperative?.phone_number || activeCooperative?.phone || '—';
  const coopAddress = activeCooperative?.address || '—';
  const coopEmail = activeCooperative?.email || '—';

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    const rows: unknown[][] = [
      ['CATALOGUE & HỒ SƠ NĂNG LỰC SẢN PHẨM OCOP'],
      ['Chủ thể HTX', coopName],
      ['Địa chỉ', coopAddress],
      ['Liên hệ', `${coopPhone} | ${coopEmail}`],
      [],
      ['STT', 'Mã SP', 'Tên sản phẩm', 'Nhóm ngành', 'Hạng OCOP', 'Số QĐ công nhận', 'Giá tham khảo (VNĐ)'],
    ];
    products.forEach((p: any, i) => {
      const star = Number(p.star_rating ?? p.quality_information?.star_rating ?? 0);
      rows.push([
        i + 1,
        p.product_code,
        p.product_name,
        p.category || '—',
        star > 0 ? `${star} sao` : 'Tiềm năng',
        p.decision_number || p.quality_information?.ocop_cert_number || 'Đang thẩm định',
        Number(p.quality_information?.price || 0),
      ]);
    });
    await exportSheetsToExcel(
      [
        {
          name: 'Catalogue_OCOP',
          rows,
          colWidths: [6, 16, 32, 22, 14, 22, 18],
        },
      ],
      `Catalogue_San_Pham_OCOP_${getVietnamDateString()}.xlsx`
    );
  };

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    setIsExportingPdf(true);
    try {
      await exportPdfFromElement(
        printRef.current,
        `Catalogue_San_Pham_OCOP_${getVietnamDateString()}.pdf`,
        {
          format: 'a4',
          orientation: 'portrait',
          scale: 2,
        }
      );
    } catch (err) {
      console.error('Lỗi khi xuất PDF Catalogue OCOP:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs print:static print:inset-auto print:block print:p-0 print:bg-white print:overflow-visible">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scale-in flex flex-col max-h-[92vh] print:max-h-none print:max-w-none print:w-full print:overflow-visible print:shadow-none print:border-none print:rounded-none">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 bg-emerald-950 text-white shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold tracking-wide uppercase">
                Catalogue & Hồ Sơ Năng Lực Sản Phẩm OCOP
              </h3>
              <p className="text-[11px] text-emerald-200/80">
                Tiêu chuẩn Quyết định số 148/QĐ-TTg & 1489/QĐ-TTg của Thủ tướng Chính phủ
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="p-1.5 text-emerald-200/70 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-slate-50 border-b border-slate-200 text-xs shrink-0 print:hidden">
          <div className="flex items-center gap-2 text-slate-600 font-medium">
            <Building2 className="w-4 h-4 text-emerald-700" />
            <span>Chủ thể: <strong>{coopName}</strong> ({products.length} sản phẩm OCOP)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold border border-emerald-200 rounded-lg transition-colors cursor-pointer"
              title="Xuất danh mục sản phẩm OCOP ra Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Xuất Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold border border-blue-200 rounded-lg transition-colors cursor-pointer"
              title="Tải Catalogue dạng file PDF về laptop để gửi đối tác hoặc in ấn"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{isExportingPdf ? 'Đang tạo PDF...' : 'Tải PDF Catalogue'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg transition-colors cursor-pointer shadow-xs"
              title="In trực tiếp ra máy in Laser văn phòng (Khổ A4)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Catalogue (A4)</span>
            </button>
          </div>
        </div>

        {/* Printable Preview Area */}
        <div className="p-6 bg-slate-100 flex-1 overflow-y-auto flex justify-center print:p-0 print:overflow-visible print:bg-white print:block">
          <div
            ref={printRef}
            id="ocop-catalogue-printable"
            data-pdf-container="true"
            className="w-full max-w-[800px] bg-white rounded-xl shadow-md p-8 text-slate-900 font-sans space-y-6"
          >
            {/* Header Trang In */}
            <div className="border-b-2 border-emerald-800 pb-4 flex items-start justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">
                  HỒ SƠ NĂNG LỰC & CATALOGUE SẢN PHẨM OCOP
                </div>
                <h1 className="text-xl font-black text-emerald-950 uppercase tracking-wide mt-1">
                  {coopName}
                </h1>
                <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                  <p>📍 Địa chỉ: {coopAddress}</p>
                  <p>☎ Điện thoại: {coopPhone} | ✉ Email: {coopEmail}</p>
                </div>
              </div>
              <div className="text-right shrink-0 flex flex-col items-end">
                <div className="px-3 py-1 bg-emerald-800 text-white rounded-lg text-xs font-black uppercase tracking-wider">
                  OCOP VIỆT NAM
                </div>
                <div className="text-[10px] text-slate-500 font-semibold mt-1">
                  Quyết định 148 & 1489/QĐ-TTg
                </div>
              </div>
            </div>

            {/* Danh sách từng sản phẩm OCOP */}
            <div className="space-y-6">
              {products.map((p: any, idx) => {
                const star = Number(p.star_rating ?? p.quality_information?.star_rating ?? 0);
                const certNo = p.decision_number || p.quality_information?.ocop_cert_number || 'Đang thẩm định';
                const traceLotRef = p.lots?.[0]?.lot_code || p.lots?.[0]?.id || p.latest_lot_id || p.id;
                const traceUrl = `${window.location.origin}/trace/${traceLotRef}`;

                return (
                  <div
                    key={p.id || idx}
                    className="border border-slate-300 rounded-xl p-4.5 bg-slate-50/50 space-y-3 break-inside-avoid"
                  >
                    {/* Hàng tiêu đề sản phẩm */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded">
                            {p.product_code}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {p.category}
                          </span>
                        </div>
                        <h2 className="text-base font-black text-slate-950 mt-1">
                          {p.product_name}
                        </h2>
                      </div>

                      {/* Huy hiệu sao OCOP */}
                      <div className="shrink-0 text-right">
                        {p.ocop_status === 'CERTIFIED' ? (
                          <div className="bg-amber-50 border border-amber-300 px-3 py-1 rounded-xl shadow-2xs">
                            <div className="flex items-center gap-1 justify-end">
                              {Array.from({ length: star }).map((_, i) => (
                                <Star key={i} className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              ))}
                            </div>
                            <div className="text-[11px] font-black text-amber-900 mt-0.5">
                              ĐẠT OCOP {star} SAO
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold">
                            {p.ocop_status === 'IN_EVALUATION' ? 'Đang thẩm định Hội đồng' : 'Dự kiến tham gia OCOP'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Chi tiết thông số OCOP & QR GS1 */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-8 space-y-1.5 text-xs text-slate-700">
                        {p.product_story && (
                          <div className="italic text-slate-600 bg-white p-2 rounded-lg border border-slate-200">
                            "{p.product_story}"
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 text-[11.5px] pt-1">
                          <div>
                            <span className="font-bold text-slate-500">Mã vùng trồng (PUC): </span>
                            <span className="font-mono font-bold text-slate-900">
                              {p.puc_code || 'Chưa cập nhật'}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500">Mã vạch GTIN-13: </span>
                            <span className="font-mono font-bold text-slate-900">
                              {p.gtin_barcode || 'Chưa cập nhật'}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500">Tiêu chuẩn công bố: </span>
                            <span className="font-semibold text-slate-900">
                              {p.standard_applied || 'Chưa cập nhật'}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500">Quy cách bao gói: </span>
                            <span className="font-semibold text-slate-900">
                              {p.specification || 'Chưa cập nhật'}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500">Quyết định cấp sao: </span>
                            <span className="font-mono font-bold text-emerald-900">{certNo}</span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500">Hạn chứng nhận: </span>
                            <span className="font-mono font-bold text-slate-900">
                              {p.expiry_date || 'Chưa cấp hạn'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-1 flex items-baseline gap-2">
                          <span className="text-slate-500 font-bold">Giá tham chiếu:</span>
                          <span className="text-sm font-black text-emerald-700 font-mono">
                            {money(p.price)} / {p.unit || 'Kg'}
                          </span>
                        </div>
                      </div>

                      {/* Cột QR Code GS1 (4/12) */}
                      <div className="sm:col-span-4 flex flex-col items-center justify-center p-2.5 bg-white border border-slate-300 rounded-xl text-center">
                        <QrCodeSvg value={traceUrl} size={95} />
                        <div className="text-[9px] font-mono font-bold text-slate-600 mt-1 uppercase">
                          Quét mã GS1 Digital Link
                        </div>
                        <div className="text-[8.5px] text-slate-400">Truy xuất nhật ký VietGAP</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Xác thực HTX */}
            <div className="pt-6 border-t-2 border-slate-800 flex justify-between text-xs">
              <div className="text-slate-500 max-w-xs text-[11px] leading-relaxed">
                Cam kết nông sản sạch sản xuất theo quy trình VietGAP, kiểm soát dư lượng PHI an toàn và đạt tiêu chuẩn phân hạng OCOP Việt Nam.
              </div>
              <div className="text-center font-bold">
                <div className="uppercase tracking-wider">ĐẠI DIỆN HỢP TÁC XÃ</div>
                <div className="text-[11px] font-medium text-slate-500 italic mt-0.5">
                  (Ký tên, đóng dấu và chịu trách nhiệm)
                </div>
                <div className="mt-12 text-slate-900 font-black">
                  {(activeCooperative as any)?.representative_name || 'Đại diện theo pháp luật HTX'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between text-xs shrink-0 print:hidden">
          <div className="text-slate-500">
            Hỗ trợ in ấn trực tiếp hoặc tải file PDF gửi đối tác thương mại, siêu thị.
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
