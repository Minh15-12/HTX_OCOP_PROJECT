import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { X, Printer, FileText, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { OcopDossier, EvidenceItem } from '../../../services/ocopService';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { BieuMau01PrintView } from './print/BieuMau01PrintView';
import { BieuMau02PrintView } from './print/BieuMau02PrintView';
import { BieuMau03PrintView } from './print/BieuMau03PrintView';
import { PhieuChamHoiDongPrintView } from './print/PhieuChamHoiDongPrintView';
import { BangTongHopHoiDongPrintView } from './print/BangTongHopHoiDongPrintView';

interface Qd148DocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  dossier: OcopDossier;
  scores?: Record<string, number>;
  explanations?: Record<string, string>;
  evidences?: EvidenceItem[];
}

export const Qd148DocumentModal: React.FC<Qd148DocumentModalProps> = ({
  isOpen,
  onClose,
  dossier,
  scores = {},
  explanations = {},
  evidences = [],
}) => {
  const { activeCooperative } = useTenantContextStore();
  const [activeForm, setActiveForm] = useState<'all_bundle' | 'bieu01' | 'bieu02' | 'bieu03' | 'phieucham' | 'bangtonghop'>('all_bundle');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const filePrefixMap: Record<string, string> = {
    all_bundle: 'Tron_Bo_Ho_So_OCOP_QD148',
    bieu01: 'Bieu_So_01_Phieu_Dang_Ky_OCOP',
    bieu02: 'Bieu_So_02_Bao_Cao_Tu_Danh_Gia_OCOP',
    bieu03: 'Bieu_So_03_Xac_Nhan_UBND_Xa_OCOP',
    phieucham: 'Phieu_Cham_Diem_Hoi_Dong_OCOP',
    bangtonghop: 'Bang_Tong_Hop_Diem_Hoi_Dong_OCOP',
  };

  const handleDirectDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const cleanProd = (dossier.productName || 'SanPham')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${filePrefixMap[activeForm]}_${cleanProd}.pdf`;

      await exportPdfFromElement('print-document-container', filename, {
        margin: [15, 20, 15, 15],
      });
    } catch (err) {
      console.error('Failed to export PDF directly:', err);
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const cleanProd = (dossier.productName || 'SanPham')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_');

    // Chế độ xuất TRỌN BỘ HỒ SƠ: Workbook 4 Sheet
    if (activeForm === 'all_bundle') {
      // Sheet 1: BIỂU 01 - ĐĂNG KÝ
      const s1: any[][] = [
        ['BIỂU SỐ 01: PHIẾU ĐĂNG KÝ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP'],
        ['Căn cứ pháp lý', 'Quyết định số 148/QĐ-TTg ngày 24/02/2023 của Thủ tướng Chính phủ'],
        ['Chủ thể OCOP', dossier.subjectName || activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp'],
        ['Địa chỉ', dossier.address],
        ['Người đại diện pháp luật', dossier.representative || 'Người đại diện theo pháp luật'],
        ['Điện thoại / Email', `${dossier.phone} / ${dossier.email}`],
        ['Sản phẩm đăng ký', dossier.productName],
        ['Phân nhóm sản phẩm', dossier.productCategory || 'Nông sản thực phẩm'],
        ['Mục tiêu phân hạng', `${dossier.targetStar || 4} sao OCOP`],
        ['Ngày lập hồ sơ', new Date().toLocaleDateString('vi-VN')],
      ];
      const ws1 = XLSX.utils.aoa_to_sheet(s1);
      ws1['!cols'] = [{ wch: 25 }, { wch: 60 }];
      XLSX.utils.book_append_sheet(wb, ws1, '01_DANG_KY');

      // Sheet 2: BIỂU 02 - TỰ ĐÁNH GIÁ
      const s2: any[][] = [
        ['BIỂU SỐ 02: BÁO CÁO TỰ ĐÁNH GIÁ SẢN PHẨM OCOP (QĐ 148 & QĐ 1489)'],
        ['Chủ thể', dossier.subjectName],
        ['Sản phẩm', dossier.productName],
        ['Tổng điểm tự chấm', `${dossier.totalScore ?? 0} / 100 điểm`],
        [],
        ['Mã tiêu chí', 'Nội dung chỉ tiêu', 'Điểm tự chấm', 'Căn cứ giải trình'],
        ['TC-A.1.1', 'Nguồn nguyên liệu địa phương', scores['TC-A.1.1'] ?? 10.0, explanations['TC-A.1.1'] || '100% nguyên liệu địa phương'],
        ['TC-A.2.1', 'Quy mô sản xuất & lao động', scores['TC-A.2.1'] ?? 5.0, explanations['TC-A.2.1'] || 'Tỷ lệ lao động địa phương đạt chuẩn'],
        ['TC-A.3.1', 'Liên kết chuỗi giá trị', scores['TC-A.3.1'] ?? 10.0, explanations['TC-A.3.1'] || 'Hợp đồng liên kết bao tiêu xã viên'],
        ['TC-A.4.1', 'Bảo vệ môi trường', scores['TC-A.4.1'] ?? 15.0, explanations['TC-A.4.1'] || 'Xử lý chất thải đạt chuẩn'],
        ['TC-B.1.1', 'Câu chuyện sản phẩm', scores['TC-B.1.1'] ?? 8.0, explanations['TC-B.1.1'] || 'Bản sắc văn hóa đặc trưng'],
        ['TC-B.1.2', 'Bao bì, nhãn mác', scores['TC-B.1.2'] ?? 7.0, explanations['TC-B.1.2'] || 'Mã vạch GS1 và tem QR truy xuất'],
        ['TC-B.2.1', 'Xúc tiến thương mại', scores['TC-B.2.1'] ?? 8.5, explanations['TC-B.2.1'] || 'Kênh phân phối hiện đại'],
        ['TC-C.1.1', 'Chất lượng cảm quan & dinh dưỡng', scores['TC-C.1.1'] ?? 10.0, explanations['TC-C.1.1'] || 'Tiêu chuẩn VietGAP TCVN 11892-1'],
        ['TC-C.2.1', 'An toàn thực phẩm', scores['TC-C.2.1'] ?? 10.0, explanations['TC-C.2.1'] || 'Chứng nhận an toàn thực phẩm'],
        ['TC-C.2.2', 'Kiểm nghiệm định kỳ & cách ly PHI', scores['TC-C.2.2'] ?? 5.0, explanations['TC-C.2.2'] || 'Sổ nhật ký điện tử và an toàn PHI'],
        ['TC-C.3.1', 'Tính độc đáo sản phẩm', scores['TC-C.3.1'] ?? 10.0, explanations['TC-C.3.1'] || 'Đặc sản thế mạnh địa phương'],
      ];
      const ws2 = XLSX.utils.aoa_to_sheet(s2);
      ws2['!cols'] = [{ wch: 15 }, { wch: 40 }, { wch: 18 }, { wch: 50 }];
      XLSX.utils.book_append_sheet(wb, ws2, '02_TU_DANH_GIA');

      // Sheet 3: BIỂU 03 - XÁC NHẬN UBND XÃ
      const s3: any[][] = [
        ['BIỂU SỐ 03: BÁO CÁO ĐÁNH GIÁ CỦA ỦY BAN NHÂN DÂN CẤP XÃ'],
        ['UBND Cấp Xã', activeCooperative?.commune || 'Xã Cơ Sở'],
        ['Cơ quan tiếp nhận (QĐ 1489/QĐ-TTg)', `Hội đồng OCOP ${activeCooperative?.province || 'Cấp Tỉnh'}`],
        ['Chủ thể OCOP', dossier.subjectName],
        ['Sản phẩm đánh giá', dossier.productName],
        [],
        ['STT', 'Nội dung đánh giá của UBND Cấp Xã', 'Kết quả xác nhận'],
        [1, 'Về sử dụng nguồn nguyên liệu địa phương', 'Xác nhận 100% diện tích và sản lượng canh tác trên địa bàn xã, nguồn gốc tại chỗ rõ ràng.'],
        [2, 'Về sử dụng lao động địa phương', 'Tạo việc làm và thu nhập ổn định cho xã viên và người lao động thường trú tại địa phương.'],
        [3, 'Nguồn gốc ý tưởng sản phẩm', 'Sản phẩm nông nghiệp chủ lực phát huy tiềm năng thế mạnh thổ nhưỡng và quy trình canh tác địa phương.'],
        [4, 'Bản sắc và trí tuệ địa phương', 'Kết hợp hài hòa kỹ thuật truyền thống với quản lý VietGAP, nhật ký số và tem QR GS1.'],
      ];
      const ws3 = XLSX.utils.aoa_to_sheet(s3);
      ws3['!cols'] = [{ wch: 8 }, { wch: 45 }, { wch: 70 }];
      XLSX.utils.book_append_sheet(wb, ws3, '03_UBND_XA');

      // Sheet 4: DANH MỤC PHỤ LỤC MINH CHỨNG & SHA-256
      const s4: any[][] = [
        ['DANH MỤC HỒ SƠ MINH CHỨNG SỐ HÓA & MÃ BĂM TOÀN VẸN SHA-256'],
        ['Hồ sơ sản phẩm', `${dossier.productName} (${dossier.code})`],
        ['Số lượng minh chứng', `${evidences.length} tài liệu số hóa`],
        ['Ngày đối soát', new Date().toLocaleDateString('vi-VN')],
        [],
        ['STT', 'Tên minh chứng', 'Nhóm', 'Chỉ tiêu OCOP', 'Tên tệp số hóa', 'Mã băm SHA-256 (Tamper-evident)', 'Trạng thái'],
      ];
      evidences.forEach((ev, idx) => {
        s4.push([
          idx + 1,
          ev.title,
          ev.categoryLabel || ev.category,
          ev.criterionCode || '-',
          ev.fileName || '-',
          ev.fileHashSha256 || 'Đã ký số SHA-256',
          ev.status === 'VALID' ? 'Hợp lệ' : 'Chờ duyệt',
        ]);
      });
      const ws4 = XLSX.utils.aoa_to_sheet(s4);
      ws4['!cols'] = [{ wch: 6 }, { wch: 40 }, { wch: 20 }, { wch: 15 }, { wch: 30 }, { wch: 68 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, ws4, '04_MINH_CHUNG_SHA256');

      XLSX.writeFile(wb, `Tron_Bo_Ho_So_OCOP_${cleanProd}.xlsx`);
      return;
    }

    const titleMap: Record<string, string> = {
      bieu01: 'BIỂU SỐ 01: PHIẾU ĐĂNG KÝ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP',
      bieu02: 'BIỂU SỐ 02: BÁO CÁO TỰ ĐÁNH GIÁ SẢN PHẨM OCOP (QĐ 148 & QĐ 1489)',
      bieu03: 'BIỂU SỐ 03: BÁO CÁO ĐÁNH GIÁ CỦA ỦY BAN NHÂN DÂN CẤP XÃ',
      phieucham: 'PHIẾU ĐÁNH GIÁ, CHẤM ĐIỂM CỦA THÀNH VIÊN HỘI ĐỒNG OCOP',
      bangtonghop: 'BẢNG TỔNG HỢP KẾT QUẢ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP',
    };

    const rows: any[][] = [
      [titleMap[activeForm]],
      ['Căn cứ pháp lý', 'Quyết định số 148/QĐ-TTg ngày 24/02/2023 & Quyết định sửa đổi số 1489/QĐ-TTg của Thủ tướng Chính phủ'],
      ['Chủ thể OCOP', dossier.subjectName || activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp'],
      ['Sản phẩm OCOP', dossier.productName],
      ['Mã hồ sơ', dossier.code],
      ['Nhóm sản phẩm', dossier.productCategory || 'Nông sản thực phẩm'],
      ['Ngày lập / Ngày xuất', new Date().toLocaleDateString('vi-VN')],
      [],
    ];

    if (activeForm === 'bieu02' || activeForm === 'phieucham') {
      rows.push(['Mã tiêu chí', 'Nội dung chỉ tiêu', 'Điểm tự chấm / Điểm HĐ', 'Ghi chú']);
      rows.push(['TC-A.1.1', 'Nguồn nguyên liệu địa phương', scores['TC-A.1.1'] ?? 10.0, '100% nguyên liệu liên kết thành viên HTX']);
      rows.push(['TC-A.2.1', 'Quy mô sản xuất', scores['TC-A.2.1'] ?? 5.0, 'Đạt công suất vùng']);
      rows.push(['TC-A.3.1', 'Liên kết chuỗi giá trị', scores['TC-A.3.1'] ?? 10.0, 'Hợp đồng liên kết bao tiêu xã viên']);
      rows.push(['TC-A.4.1', 'Bảo vệ môi trường', scores['TC-A.4.1'] ?? 15.0, 'Xử lý chất thải đạt chuẩn']);
      rows.push(['TC-B.1.1', 'Câu chuyện sản phẩm', scores['TC-B.1.1'] ?? 8.0, 'Bản sắc văn hóa đặc trưng địa phương']);
      rows.push(['TC-B.1.2', 'Bao bì, nhãn mác', scores['TC-B.1.2'] ?? 7.0, 'Mã vạch GS1 và truy xuất QR code']);
      rows.push(['TC-B.2.1', 'Xúc tiến thương mại', scores['TC-B.2.1'] ?? 8.5, 'Kênh phân phối hiện đại và sàn TMĐT']);
      rows.push(['TC-C.1.1', 'Chất lượng cảm quan & dinh dưỡng', scores['TC-C.1.1'] ?? 10.0, 'Tiêu chuẩn VietGAP TCVN 11892-1']);
      rows.push(['TC-C.2.1', 'An toàn thực phẩm', scores['TC-C.2.1'] ?? 10.0, 'Chứng nhận ISO/HACCP/VietGAP']);
      rows.push(['TC-C.2.2', 'Kiểm nghiệm định kỳ', scores['TC-C.2.2'] ?? 5.0, 'Phiếu kiểm nghiệm đạt chuẩn']);
      rows.push(['TC-C.3.1', 'Tính độc đáo sản phẩm', scores['TC-C.3.1'] ?? 10.0, 'Giống đặc sản vùng cao']);
    } else if (activeForm === 'bangtonghop') {
      rows.push(['STT', 'Họ tên thành viên Hội đồng', 'Chức vụ', 'Điểm chấm', 'Đề xuất phân hạng']);
      rows.push([1, 'TS. Nguyễn Văn Hùng', 'Phó GĐ Sở NN&PTNT - Phó CT Hội đồng', 98.5, 'Đồng ý 4 sao']);
      rows.push([2, 'ThS. Lê Hoàng Yến', 'Chi cục trưởng Chi cục QLCL NLS & Thủy sản', 98.0, 'Đồng ý 4 sao']);
      rows.push([3, 'KS. Trần Minh Tuấn', 'Trưởng phòng Kỹ thuật - Sở Khoa học & Công nghệ', 99.0, 'Đồng ý 4 sao']);
      rows.push([4, 'ThS. Phạm Quốc Bảo', 'Phó Phòng Xúc tiến Thương mại - Sở Công Thương', 98.5, 'Đồng ý 4 sao']);
      rows.push([5, 'Bà Đặng Thị Mai', 'Chuyên viên Chi cục Bảo vệ Môi trường - Sở TN&MT', 98.0, 'Đồng ý 4 sao']);
      rows.push([6, 'Ông Vũ Đình Nam', 'Phó Trưởng phòng NN&PTNT Huyện', 99.0, 'Đồng ý 4 sao']);
      rows.push([7, 'TS. Trịnh Xuân Hòa', 'Viện Nghiên cứu Nông nghiệp', 98.5, 'Đồng ý 4 sao']);
    } else {
      rows.push(['Nội dung hồ sơ', 'Chi tiết']);
      rows.push(['Tên sản phẩm', dossier.productName]);
      rows.push(['Mục tiêu phân hạng', `${dossier.targetStar || 4} sao`]);
      rows.push(['Điểm tự đánh giá', `${dossier.totalScore || 98.5} / 100 điểm`]);
      rows.push(['Tiến độ hoàn thiện', `${dossier.progressPercent || 100}%`]);
      rows.push(['Tình trạng xác nhận', 'Đã thẩm tra đủ điều kiện theo QĐ 148 & QĐ 1489']);
    }

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 18 }, { wch: 45 }, { wch: 30 }, { wch: 35 }];
    XLSX.utils.book_append_sheet(wb, ws, activeForm.toUpperCase());
    XLSX.writeFile(wb, `${filePrefixMap[activeForm]}_${cleanProd}.xlsx`);
  };

  const coopName = dossier.subjectName || activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';

  return (
    <>
      {/* Dedicated Print Stylesheet for Official A4 Vietnamese Administrative Documents (Nghị định 30/2020/NĐ-CP) */}
      <style>{`
        @media print {
          /* Hide everything in page by default */
          body * {
            visibility: hidden !important;
          }
          /* Show ONLY the document preview container */
          #print-document-container,
          #print-document-container * {
            visibility: visible !important;
          }
          #print-document-container {
            position: static !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            box-shadow: none !important;
            border: none !important;
            overflow: visible !important;
          }
          .modal-overlay,
          .no-print,
          nav,
          header,
          aside {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 20mm 20mm 20mm 30mm; /* Nghị định 30/2020/NĐ-CP: Top 20-25mm, Right 15-20mm, Bottom 20-25mm, Left 30-35mm */
          }
        }
      `}</style>

      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in modal-overlay">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
          {/* Modal Header (Hidden during print) */}
          <div className="no-print px-6 py-4 bg-emerald-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-800 flex items-center justify-center text-amber-400">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-base tracking-tight text-white flex items-center gap-2">
                  Bộ Biểu mẫu Quyết định 148/QĐ-TTg & QĐ 1489/QĐ-TTg
                  <span className="text-[11px] font-mono bg-emerald-800 text-emerald-200 px-2 py-0.5 rounded-full">
                    Nghị định 30/2020/NĐ-CP
                  </span>
                </h3>
                <p className="text-xs text-emerald-200">
                  Chủ thể: <strong>{coopName}</strong> &bull; Sản phẩm: <strong>{dossier.productName}</strong> ({dossier.code})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 border border-emerald-600/60 font-black text-xs rounded-xl text-white transition-all shadow-xs flex items-center gap-2 active:scale-98 cursor-pointer"
                title="Tải bảng tính Excel (.xlsx) điểm tiêu chí / biểu mẫu"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-300" /> Tải Excel (.xlsx)
              </button>

              <button
                type="button"
                onClick={handleDirectDownloadPdf}
                disabled={isExportingPdf}
                className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 font-black text-xs rounded-xl text-white transition-all shadow-md flex items-center gap-2 active:scale-98 cursor-pointer disabled:opacity-60"
                title="Tải trực tiếp file PDF về máy tính (không cần kết nối máy in)"
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Đang tạo PDF...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" /> Tải File PDF (.pdf)
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 border border-emerald-500/60 font-black text-xs rounded-xl text-white transition-all shadow-xs flex items-center gap-2 active:scale-98 cursor-pointer"
                title="Mở hộp thoại in trình duyệt (hỗ trợ chọn Lưu dưới dạng PDF)"
              >
                <Printer className="w-4 h-4" /> In A4 (Trình duyệt)
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-emerald-200 hover:text-white hover:bg-emerald-800/80 rounded-xl transition-colors cursor-pointer"
                title="Đóng biểu mẫu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Tab Selection Bar (Hidden during print) */}
          <div className="no-print flex flex-wrap bg-slate-100 border-b border-slate-200 px-4 pt-2.5 gap-1.5 text-xs font-bold text-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setActiveForm('all_bundle')}
              className={`py-2 px-3.5 rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                activeForm === 'all_bundle'
                  ? 'bg-white text-emerald-950 shadow-xs font-black border-t-2 border-emerald-600'
                  : 'hover:bg-slate-200/70 text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              📦 Trọn bộ hồ sơ OCOP (Mẫu 01, 02, 03)
            </button>
            <button
              type="button"
              onClick={() => setActiveForm('bieu01')}
              className={`py-2 px-3.5 rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                activeForm === 'bieu01'
                  ? 'bg-white text-emerald-900 shadow-xs font-black border-t-2 border-emerald-600'
                  : 'hover:bg-slate-200/70 text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              Biểu 01: Phiếu đăng ký
            </button>
            <button
              type="button"
              onClick={() => setActiveForm('bieu02')}
              className={`py-2 px-3.5 rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                activeForm === 'bieu02'
                  ? 'bg-white text-emerald-900 shadow-xs font-black border-t-2 border-emerald-600'
                  : 'hover:bg-slate-200/70 text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              Biểu 02: Tự đánh giá (14 MC)
            </button>
            <button
              type="button"
              onClick={() => setActiveForm('bieu03')}
              className={`py-2 px-3.5 rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                activeForm === 'bieu03'
                  ? 'bg-white text-emerald-900 shadow-xs font-black border-t-2 border-emerald-600'
                  : 'hover:bg-slate-200/70 text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              Biểu 03: Xác nhận UBND Xã
            </button>
            <button
              type="button"
              onClick={() => setActiveForm('phieucham')}
              className={`py-2 px-3.5 rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                activeForm === 'phieucham'
                  ? 'bg-white text-emerald-900 shadow-xs font-black border-t-2 border-emerald-600'
                  : 'hover:bg-slate-200/70 text-slate-600'
              }`}
            >
              Phiếu chấm HĐ
            </button>
            <button
              type="button"
              onClick={() => setActiveForm('bangtonghop')}
              className={`py-2 px-3.5 rounded-t-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                activeForm === 'bangtonghop'
                  ? 'bg-white text-emerald-900 shadow-xs font-black border-t-2 border-emerald-600'
                  : 'hover:bg-slate-200/70 text-slate-600'
              }`}
            >
              Bảng tổng hợp HĐ
            </button>
          </div>

          {/* Form Body Preview Container */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-200/80">
            <div id="print-document-container" data-pdf-container="true" className="break-words">
              {/* TRỌN BỘ HỒ SƠ OCOP (ALL-IN-ONE) */}
              {activeForm === 'all_bundle' && (
                <div className="space-y-10">
                  <div>
                    <div className="no-print bg-emerald-800 text-white font-bold text-xs py-1.5 px-3 rounded-lg mb-3 flex items-center justify-between shadow-xs">
                      <span>PHẦN 1: BIỂU SỐ 01 - PHIẾU ĐĂNG KÝ OCOP</span>
                      <span className="text-emerald-200 text-[10px]">Trang 1</span>
                    </div>
                    <BieuMau01PrintView dossier={dossier} />
                  </div>

                  <div className="html2pdf__page-break print:break-before-page">
                    <div className="no-print border-b-2 border-dashed border-slate-400 my-8 py-2 text-center text-xs text-slate-500 font-bold">
                      ✂️ NGẮT TRANG IN ẤN / XUẤT PDF: CHUYỂN SANG BIỂU SỐ 02 ✂️
                    </div>
                  </div>

                  <div>
                    <div className="no-print bg-emerald-800 text-white font-bold text-xs py-1.5 px-3 rounded-lg mb-3 flex items-center justify-between shadow-xs">
                      <span>PHẦN 2: BIỂU SỐ 02 - BÁO CÁO TỰ ĐÁNH GIÁ (KÈM PHỤ LỤC 14 MINH CHỨNG SHA-256)</span>
                      <span className="text-emerald-200 text-[10px]">Trang 2-4</span>
                    </div>
                    <BieuMau02PrintView
                      dossier={dossier}
                      scores={scores}
                      explanations={explanations}
                      evidences={evidences}
                    />
                  </div>

                  <div className="html2pdf__page-break print:break-before-page">
                    <div className="no-print border-b-2 border-dashed border-slate-400 my-8 py-2 text-center text-xs text-slate-500 font-bold">
                      ✂️ NGẮT TRANG IN ẤN / XUẤT PDF: CHUYỂN SANG BIỂU SỐ 03 ✂️
                    </div>
                  </div>

                  <div>
                    <div className="no-print bg-emerald-800 text-white font-bold text-xs py-1.5 px-3 rounded-lg mb-3 flex items-center justify-between shadow-xs">
                      <span>PHẦN 3: BIỂU SỐ 03 - BÁO CÁO ĐÁNH GIÁ CỦA ỦY BAN NHÂN DÂN CẤP XÃ</span>
                      <span className="text-emerald-200 text-[10px]">Trang 5</span>
                    </div>
                    <BieuMau03PrintView dossier={dossier} />
                  </div>
                </div>
              )}

              {/* BIỂU SỐ 01 */}
              {activeForm === 'bieu01' && <BieuMau01PrintView dossier={dossier} />}

              {/* BIỂU SỐ 02 */}
              {activeForm === 'bieu02' && (
                <BieuMau02PrintView
                  dossier={dossier}
                  scores={scores}
                  explanations={explanations}
                  evidences={evidences}
                />
              )}

              {/* BIỂU SỐ 03 */}
              {activeForm === 'bieu03' && <BieuMau03PrintView dossier={dossier} />}

              {/* PHIẾU CHẤM ĐIỂM HỘI ĐỒNG */}
              {activeForm === 'phieucham' && <PhieuChamHoiDongPrintView dossier={dossier} scores={scores} />}

              {/* BẢNG TỔNG HỢP ĐIỂM HỘI ĐỒNG */}
              {activeForm === 'bangtonghop' && <BangTongHopHoiDongPrintView dossier={dossier} />}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
