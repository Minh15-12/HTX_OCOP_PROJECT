import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Printer,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Lock,
  Award,
  Loader2,
} from 'lucide-react';
import type { FarmingLog, FarmPlot, HarvestItem, SeasonMaterialReconciliation } from '@/types/agriculture';
import type { CropSeason } from '@/services/cropSeasonApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { useToast } from '@/components/ui/ToastNotification';
import { VietgapPlotsSection } from './dossier/VietgapPlotsSection';
import { VietgapSoilPrepSection } from './dossier/VietgapSoilPrepSection';
import { VietgapFertigationSection } from './dossier/VietgapFertigationSection';
import { VietgapPestSection } from './dossier/VietgapPestSection';
import { VietgapHarvestSection } from './dossier/VietgapHarvestSection';

interface VietgapLogbookDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  season?: CropSeason;
  plots: FarmPlot[];
  logs: FarmingLog[];
  harvests: HarvestItem[];
  reconciliations: SeasonMaterialReconciliation[];
}

export const VietgapLogbookDossierModal: React.FC<VietgapLogbookDossierModalProps> = ({
  isOpen,
  onClose,
  season,
  plots,
  logs,
  harvests,
  reconciliations,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const { showToast } = useToast();
  const printContainerRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pageOrientation, setPageOrientation] = useState<'portrait' | 'landscape'>('portrait');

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

  const htxName = activeCooperative?.display_name || activeCooperative?.legal_name || 'HỢP TÁC XÃ NÔNG NGHIỆP';
  const htxAddress = activeCooperative?.address || '—';
  const htxTax = activeCooperative?.tax_code || '—';
  const pucCode = (season as any)?.unit_code || (season as any)?.puc_code || 'Chưa cấp mã PUC';
  const seasonName = season?.name || 'Kế hoạch mùa vụ';
  const cropName = season?.crop || '—';

  // Tách riêng nhật ký hợp lệ khỏi các bản ghi đã Hủy mềm (VOIDED) để ghi nhận vào Phụ lục VI
  const activeLogs = logs.filter((l) => (l.status || 'SUBMITTED').toUpperCase() !== 'VOIDED');
  const voidedLogs = logs.filter((l) => (l.status || 'SUBMITTED').toUpperCase() === 'VOIDED');
  const logsWithRevisions = logs.filter((l) => Array.isArray(l.revisions) && l.revisions.length > 0);
  const logsWithAmendments = logs.filter((l) => Array.isArray(l.amendments) && l.amendments.length > 0);

  // Sắp xếp các danh mục nhật ký
  const landLogs = activeLogs.filter(
    (l) => l.activity_type === 'LAND_PREPARATION' || l.activity_type === 'SOIL_TILLAGE' || l.activity_type === 'SUBSTRATE_MIXING'
  );
  const fertigationLogs = activeLogs.filter(
    (l) =>
      l.activity_type === 'FERTILIZATION' ||
      l.activity_type === 'FERTILIZING' ||
      Boolean(l.ec_solution) ||
      Boolean(l.tank_composition) ||
      Boolean(l.fertigation_method)
  );
  const pestLogs = activeLogs.filter(
    (l) =>
      l.activity_type === 'SPRAYING' ||
      l.activity_type === 'PEST_CONTROL' ||
      l.activity_type === 'BIOCONTROL' ||
      l.activity_type === 'IPM_SCOUTING' ||
      Boolean(l.active_ingredient) ||
      Boolean(l.phi_days && l.phi_days > 0)
  );
  const isFrozen = season?.logbook_status === 'FROZEN_ARCHIVED' || season?.status === 'COMPLETED';

  // Helper định dạng ngày Việt Nam (DD/MM/YYYY) chống gãy dòng
  const formatDateDisplay = (dateStr?: string) => {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  // 1. In trực tiếp
  const handlePrint = () => {
    window.print();
  };

  // 2. Xuất file PDF thực sự (.pdf) tải về máy
  const handleExportPdf = async () => {
    if (!printContainerRef.current) return;
    try {
      setIsExportingPdf(true);
      showToast(`Đang kết xuất và tạo tệp PDF hồ sơ VietGAP khổ A4 (${pageOrientation === 'landscape' ? 'ngang' : 'dọc'})...`, 'info');
      await exportPdfFromElement(
        printContainerRef.current,
        `Ho_So_Nhat_Ky_VietGAP_${pucCode}.pdf`,
        {
          format: 'a4',
          orientation: pageOrientation,
          scale: 2,
        }
      );
      showToast('Đã tải tệp PDF về máy thành công!', 'success');
    } catch (err: any) {
      console.error('Lỗi xuất PDF:', err);
      showToast('Không thể tạo file PDF trực tiếp. Đang mở hộp thoại in để bạn chọn "Lưu dạng PDF"...', 'warning');
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  // 3. Xuất dữ liệu ra file Excel chuẩn VietGAP
  const handleExportExcel = () => {
    try {
      const rows = logs.map((log, idx) => {
        const itemNames = log.items && log.items.length > 0
          ? log.items.map((i) => `${i.item_name || i.material_name} (${i.dosage_per_ha || i.quantity_applied || ''})`).join(', ')
          : log.material_name || 'Không có';
        const statusUpper = (log.status || 'SUBMITTED').toUpperCase();

        return {
          STT: idx + 1,
          'Mã nhật ký': log.log_code || log.id,
          'Ngày ghi nhận': log.activity_date,
          'Thửa đất': log.plot_name || log.plot_code,
          'Hoạt động': log.activity_type,
          'Vật tư / Chế phẩm': itemNames,
          'Luồng Rủi Ro ICS': log.ics_risk_tier || 'GREEN',
          'Nồng độ / EC': log.ec_solution ? `EC: ${log.ec_solution} mS/cm` : 'N/A',
          'Độ pH': log.ph_solution || 'N/A',
          'Thời gian cách ly (PHI)': log.phi_days ? `${log.phi_days} ngày` : '0 ngày',
          'Ngày an toàn thu hoạch': log.safe_harvest_date || log.activity_date,
          'Tọa độ GPS': log.gps_latitude ? `${log.gps_latitude}, ${log.gps_longitude}` : 'N/A',
          'Kiểm tra ranh giới': log.is_gps_verified ? 'Hợp lệ trong thửa' : 'Lệch dung sai',
          'Trạng thái ICS':
            statusUpper === 'VOIDED'
              ? `ĐÃ HỦY (${log.void_reason || 'VOIDED'})`
              : statusUpper === 'VERIFIED'
              ? 'Đã thẩm định'
              : statusUpper === 'REJECTED'
              ? 'Từ chối'
              : 'Chờ duyệt',
          'Số lần sửa đổi (Revisions)': log.revision_count || log.revisions?.length || 0,
          'Số đính chính (Amendments)': log.amendments?.length || 0,
          'Người ghi chép': log.performer_name || 'Xã viên',
          'Người thẩm định': log.verifier_name || 'Tổ trưởng ICS',
          'Mã băm SHA-256': log.hash_sha256 || 'N/A',
        };
      });

      exportToExcel(rows, `Ho_So_Nhat_Ky_VietGAP_${pucCode}`, 'NhatKyVietGAP');
      showToast('Đã xuất toàn bộ hồ sơ nhật ký VietGAP sang file Excel thành công!', 'success');
    } catch (err: any) {
      showToast('Lỗi khi xuất file Excel!', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4 backdrop-blur-sm animate-fade-in text-slate-800 print:static print:inset-auto print:block print:p-0 print:bg-white print:overflow-visible">
      <div className="relative w-full max-w-5xl max-h-[96vh] bg-slate-100 rounded-3xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden print:max-h-none print:max-w-none print:w-full print:overflow-visible print:shadow-none print:border-none print:rounded-none print:bg-white">
        {/* Top Control Bar (Screen Only - Hidden in Print) */}
        <div className="print:hidden px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Award className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <span>Hồ Sơ Nhật Ký Canh Tác VietGAP Hoàn Chỉnh (A4 Dossier)</span>
                {isFrozen && (
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Đã Khóa Sổ Merkle
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Quy chuẩn TCVN 11892-1:2017 • TCVN 12850:2019 • TT 75/2025/TT-BNNMT • TT 71/2024/TT-BTC
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Bộ chọn khổ giấy A4 Dọc / Ngang */}
            <div className="hidden sm:flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setPageOrientation('portrait')}
                className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  pageOrientation === 'portrait'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Khổ giấy A4 dọc chuẩn văn bản hành chính"
              >
                Khổ Dọc A4
              </button>
              <button
                type="button"
                onClick={() => setPageOrientation('landscape')}
                className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  pageOrientation === 'landscape'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Khổ giấy A4 ngang tối ưu cho bảng biểu nhiều cột (Mục III & IV)"
              >
                Khổ Ngang A4
              </button>
            </div>

            {/* Nút 1: In trực tiếp */}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer"
              title="In trực tiếp ra máy in hoặc Lưu dưới dạng PDF (Ctrl+P)"
            >
              <Printer className="w-4 h-4" />
              <span>In Hồ Sơ A4</span>
            </button>

            {/* Nút 2: Tải PDF */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Tải tệp PDF hồ sơ VietGAP (.pdf) trực tiếp về máy"
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
              ) : (
                <Download className="w-4 h-4 text-emerald-700" />
              )}
              <span>{isExportingPdf ? 'Đang tạo PDF...' : 'Tải PDF (.pdf)'}</span>
            </button>

            {/* Nút 3: Tải Excel */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition active:scale-95 cursor-pointer"
              title="Tải bảng tính Excel toàn bộ nhật ký để đối soát số liệu"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Tải Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-4 sm:p-8 overflow-y-auto print:p-0 print:overflow-visible bg-slate-200 print:bg-white">
          <style>{`
            @page {
              size: A4 ${pageOrientation};
              margin: 10mm;
            }
            .html2pdf__page-break {
              page-break-before: always !important;
              break-before: page !important;
              display: block;
              height: 0;
              margin: 0;
              padding: 0;
            }
            @media print {
              .html2pdf__page-break {
                page-break-before: always !important;
                break-before: page !important;
              }
              thead {
                display: table-header-group !important;
              }
              tr {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
            }
          `}</style>
          <div
            ref={printContainerRef}
            data-pdf-container="true"
            className={`${
              pageOrientation === 'landscape' ? 'max-w-6xl' : 'max-w-4xl'
            } mx-auto bg-white p-6 sm:p-10 shadow-md print:shadow-none print:p-0 print:m-0 print:max-w-none text-slate-900 space-y-10 transition-all`}
            style={{ minHeight: pageOrientation === 'landscape' ? '210mm' : '297mm' }}
          >
            {/* TRANG BÌA HỒ SƠ VIETGAP */}
            <div className="border-4 border-double border-emerald-900 p-8 sm:p-12 rounded-2xl text-center space-y-6 print:break-inside-avoid">
              <div className="space-y-1">
                <p className="font-bold text-xs tracking-widest uppercase text-slate-700">
                  CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                </p>
                <p className="font-medium text-xs text-slate-600">Độc lập - Tự do - Hạnh phúc</p>
                <div className="w-24 h-0.5 bg-slate-400 mx-auto mt-2" />
              </div>

              <div className="py-6 space-y-3">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-50 text-emerald-900 border border-emerald-300">
                  TIÊU CHUẨN VIỆT NAM TCVN 11892-1:2017 &amp; TCVN 12850:2019
                </span>
                <h1 className="text-2xl sm:text-4xl font-black text-emerald-950 uppercase tracking-tight font-serif">
                  SỔ NHẬT KÝ CANH TÁC VIETGAP
                </h1>
                <h2 className="text-lg sm:text-xl font-bold text-slate-800">
                  Sản phẩm: {cropName}
                </h2>
              </div>

              <div className="max-w-lg mx-auto text-left text-xs sm:text-sm space-y-2 border-t border-b border-slate-200 py-4 font-medium">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Đơn vị chủ quản:</span>
                  <strong className="text-slate-900 text-right">{htxName}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Mã số thuế HTX:</span>
                  <span className="font-mono font-bold text-slate-900">{htxTax}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Mã số vùng trồng (PUC):</span>
                  <span className="font-mono font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {pucCode}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Niên vụ canh tác:</span>
                  <strong className="text-slate-900">{seasonName}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Thời gian mùa vụ:</span>
                  <span className="font-bold text-slate-800">
                    {season?.start_date || '01/08/2026'} đến {season?.expected_end_date || (season as any)?.end_date || '31/01/2027'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Địa chỉ vùng sản xuất:</span>
                  <span className="text-slate-900 text-right">{htxAddress}</span>
                </div>
              </div>

              {isFrozen && (season?.logbook_final_hash || (season as any)?.merkle_root) && (
                <div className="p-3 bg-emerald-50/80 rounded-xl border border-emerald-200 max-w-lg mx-auto text-center space-y-1">
                  <span className="text-[11px] font-black uppercase text-emerald-900 flex items-center justify-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    BẢO CHỨNG SỐ KHÓA SỔ BẤT BIẾN (MERKLE ROOT SHA-256)
                  </span>
                  <code className="text-[10px] font-mono text-emerald-800 break-all block">
                    {season?.logbook_final_hash || (season as any)?.merkle_root}
                  </code>
                </div>
              )}

              <p className="text-[11px] text-slate-400 italic">
                Lưu trữ hồ sơ chứng từ thanh tra VietGAP • Giữ gìn tối thiểu 24 tháng theo quy định
              </p>
            </div>

            {/* Ngắt trang sau bìa hồ sơ */}
            <div className="html2pdf__page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page' }} />

            {/* MỤC I: THÔNG TIN CÁC THỬA ĐẤT THAM GIA MÙA VỤ */}
            <VietgapPlotsSection pucCode={pucCode} plots={plots} />

            {/* MỤC II: SỔ THEO DÕI XỬ LÝ ĐẤT & GIÁ THỂ */}
            <VietgapSoilPrepSection landLogs={landLogs} formatDateDisplay={formatDateDisplay} />

            {/* Ngắt trang trước Mục III: Sổ Dinh Dưỡng Fertigation */}
            <div className="html2pdf__page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page' }} />

            {/* MỤC III: SỔ DINH DƯỠNG & FERTIGATION */}
            <VietgapFertigationSection fertigationLogs={fertigationLogs} formatDateDisplay={formatDateDisplay} />

            {/* Ngắt trang trước Mục IV: Sổ Bảo Vệ Thực Vật & Tank-Mix */}
            <div className="html2pdf__page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page' }} />

            {/* MỤC IV: SỔ BẢO VỆ THỰC VẬT & PHỐI TRỘN TANK-MIX (QUAN TRỌNG) */}
            <VietgapPestSection pestLogs={pestLogs} formatDateDisplay={formatDateDisplay} />

            {/* Ngắt trang trước Mục V: Sổ Thu Hoạch & Đối Soát */}
            <div className="html2pdf__page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page' }} />

            {/* MỤC V: SỔ THU HOẠCH & MỤC VI: ĐỐI SOÁT VẬT TƯ */}
            <VietgapHarvestSection
              harvests={harvests}
              reconciliations={reconciliations}
              formatDateDisplay={formatDateDisplay}
            />

            {/* PHỤ LỤC VII: NHẬT KÝ SỬA ĐỔI (REVISIONS), HỦY MỀM (VOIDED) & ĐÍNH CHÍNH BỔ SUNG (AMENDMENTS) */}
            {(voidedLogs.length > 0 || logsWithRevisions.length > 0 || logsWithAmendments.length > 0) && (
              <div className="space-y-4 pt-6 border-t-2 border-slate-300 print:break-inside-avoid">
                <div>
                  <h4 className="text-sm font-black uppercase text-slate-900">
                    PHỤ LỤC VII: LỊCH SỬ SỬA ĐỔI (REVISIONS), HỦY MỀM (VOIDED) &amp; ĐÍNH CHÍNH BẤT BIẾN (AMENDMENTS)
                  </h4>
                  <p className="text-[11px] text-slate-600 whitespace-normal break-words">
                    Phụ lục giải trình tính toàn vẹn kiểm toán (Audit-Safe) theo quy chế ICS và tiêu chuẩn TCVN 12850:2019 — mọi bút toán sai sót đều lưu vết lịch sử, không xóa cứng dữ liệu.
                  </p>
                </div>

                {voidedLogs.length > 0 && (
                  <div className="space-y-1.5 print:break-inside-avoid">
                    <h5 className="text-xs font-black text-slate-800 uppercase">
                      VII.1. Danh sách bản ghi đã đánh dấu Hủy (VOIDED) ({voidedLogs.length})
                    </h5>
                    <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
                      <thead className="bg-slate-100 [display:table-header-group]">
                        <tr>
                          <th className="p-2 border border-slate-300 font-black min-w-[90px]">Mã NK</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[85px]">Ngày ghi</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[110px]">Thửa / Hoạt động</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[180px]">Lý do hủy mềm (VOID Reason)</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[110px]">Người thực hiện hủy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {voidedLogs.map((vl) => (
                          <tr key={vl.id} className="print:break-inside-avoid">
                            <td className="p-2 border border-slate-300 font-mono whitespace-normal break-words">
                              {vl.log_code || vl.id}
                            </td>
                            <td className="p-2 border border-slate-300 whitespace-normal break-words">
                              {formatDateDisplay(vl.activity_date)}
                            </td>
                            <td className="p-2 border border-slate-300 whitespace-normal break-words">
                              {vl.plot_code} • {vl.activity_type}
                            </td>
                            <td className="p-2 border border-slate-300 whitespace-normal break-words">
                              {vl.void_reason || 'Không ghi nhận lý do chi tiết'}
                            </td>
                            <td className="p-2 border border-slate-300 whitespace-normal break-words">
                              {vl.voided_by_name || vl.performer_name || 'Cán bộ HTX'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {logsWithRevisions.length > 0 && (
                  <div className="space-y-1.5 print:break-inside-avoid">
                    <h5 className="text-xs font-black text-slate-800 uppercase">
                      VII.2. Lịch sử sửa đổi giải trình trước thu hoạch (Revisions)
                    </h5>
                    <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
                      <thead className="bg-slate-100 [display:table-header-group]">
                        <tr>
                          <th className="p-2 border border-slate-300 font-black min-w-[90px]">Mã NK / Phiên bản</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[150px]">Lý do sửa / Giải trình</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[200px]">Chi tiết thay đổi (Trước → Sau)</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[110px]">Người sửa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logsWithRevisions.flatMap((rl) =>
                          (rl.revisions || []).map((rev) => (
                            <tr key={rev.id} className="print:break-inside-avoid">
                              <td className="p-2 border border-slate-300 font-mono whitespace-normal break-words">
                                {rl.log_code || rl.id} (v{rev.version_no})
                              </td>
                              <td className="p-2 border border-slate-300 whitespace-normal break-words">
                                {rev.correction_reason}
                              </td>
                              <td className="p-2 border border-slate-300 font-mono text-[10px] whitespace-normal break-words">
                                {Object.entries(rev.diff_summary || {})
                                  .map(([k, v]) => `${k}: ${JSON.stringify(v?.before)} → ${JSON.stringify(v?.after)}`)
                                  .join('; ') || 'Cập nhật hồ sơ chi tiết'}
                              </td>
                              <td className="p-2 border border-slate-300 whitespace-normal break-words">
                                {rev.corrector_name || rl.performer_name || 'Xã viên'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {logsWithAmendments.length > 0 && (
                  <div className="space-y-1.5 print:break-inside-avoid">
                    <h5 className="text-xs font-black text-slate-800 uppercase">
                      VII.3. Bút toán đính chính bổ sung bất biến sau thẩm định / thu hoạch (Amendments)
                    </h5>
                    <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
                      <thead className="bg-slate-100 [display:table-header-group]">
                        <tr>
                          <th className="p-2 border border-slate-300 font-black min-w-[90px]">Mã NK / Loại</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[150px]">Giải trình nguyên nhân</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[170px]">Giá trị đính chính &amp; Ảnh hưởng PHI</th>
                          <th className="p-2 border border-slate-300 font-black min-w-[130px]">Người lập &amp; SHA-256</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logsWithAmendments.flatMap((al) =>
                          (al.amendments || []).map((am) => (
                            <tr key={am.id} className="print:break-inside-avoid">
                              <td className="p-2 border border-slate-300 font-mono whitespace-normal break-words">
                                {al.log_code || al.id}
                                <span className="block font-bold text-indigo-800">{am.amendment_type}</span>
                              </td>
                              <td className="p-2 border border-slate-300 whitespace-normal break-words">
                                {am.reason}
                              </td>
                              <td className="p-2 border border-slate-300 whitespace-normal break-words">
                                <div className="font-mono text-[10px] whitespace-normal break-words">
                                  {JSON.stringify(am.corrected_fields)}
                                </div>
                                {am.phi_impact_detected && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-bold text-[10px] whitespace-normal break-words">
                                    Cảnh báo vi phạm PHI • Số lô thu hồi: {am.triggered_recall_lot_ids?.length || 0}
                                  </span>
                                )}
                              </td>
                              <td className="p-2 border border-slate-300 whitespace-normal break-words">
                                <span>{am.creator_name || 'Quản trị ICS'}</span>
                                <code className="block font-mono text-[9.5px] text-slate-600 break-all mt-0.5">
                                  {am.hash_sha256}
                                </code>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* PHẦN KÝ TÊN VÀ XÁC NHẬN PHÁP LÝ 3 BÊN */}
            <div className="pt-8 border-t-2 border-slate-800 print:break-inside-avoid space-y-8">
              <div className="flex justify-end text-xs italic text-slate-600">
                Lâm Đồng, ngày {new Date().getDate()} tháng {new Date().getMonth() + 1} năm {new Date().getFullYear()}
              </div>

              <div className="grid grid-cols-3 gap-6 text-center text-xs">
                {/* 1. Xã viên */}
                <div className="space-y-16">
                  <div>
                    <h5 className="font-black uppercase text-slate-900">NGƯỜI GHI SỔ / XÃ VIÊN</h5>
                    <p className="text-[11px] text-slate-400 italic">(Ký và ghi rõ họ tên)</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-bold text-slate-900">Mai Văn Tân</p>
                    <p className="text-[10px] text-slate-500">Xã viên phụ trách nhà kính</p>
                  </div>
                </div>

                {/* 2. Tổ trưởng ICS */}
                <div className="space-y-16">
                  <div>
                    <h5 className="font-black uppercase text-slate-900">TỔ TRƯỞNG KỸ THUẬT ICS</h5>
                    <p className="text-[11px] text-slate-400 italic">(Ký, thẩm định và ghi rõ họ tên)</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-bold text-slate-900">Nguyễn Văn Kỹ Thuật</p>
                    <p className="text-[10px] text-slate-500">Kiểm soát nội bộ VietGAP</p>
                  </div>
                </div>

                {/* 3. Đại diện pháp luật HTX */}
                <div className="space-y-16">
                  <div>
                    <h5 className="font-black uppercase text-slate-900">GIÁM ĐỐC HỢP TÁC XÃ</h5>
                    <p className="text-[11px] text-slate-400 italic">(Ký tên, đóng dấu pháp nhân)</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-black text-slate-950 uppercase">{activeCooperative?.representative_name || 'ĐẠI DIỆN PHÁP LUẬT HTX'}</p>
                    <p className="text-[10px] text-slate-500">{htxName}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
