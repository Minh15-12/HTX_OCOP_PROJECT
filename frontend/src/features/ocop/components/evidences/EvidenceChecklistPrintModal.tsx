import React, { useRef, useState, useEffect } from 'react';
import { X, Printer, Download, FileSpreadsheet, Loader2, ShieldCheck } from 'lucide-react';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { formatDate, getVietnamDateString } from '@/utils/formatters';
import { EvidenceRecord, EvidenceVaultSummaryData } from './evidenceTypes';

interface EvidenceChecklistPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  evidences: EvidenceRecord[];
  summary: EvidenceVaultSummaryData | null;
}

export const EvidenceChecklistPrintModal: React.FC<EvidenceChecklistPrintModalProps> = ({
  isOpen,
  onClose,
  evidences,
  summary,
}) => {
  const printRef = useRef<HTMLDivElement>(null);
  const { activeCooperative } = useTenantContextStore();
  const { user } = useAuthStore();
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const coopName =
    activeCooperative?.legal_name || activeCooperative?.display_name || 'HỢP TÁC XÃ NÔNG NGHIỆP';
  const versionLabel = summary?.criteria_version
    ? `${summary.criteria_version.version_code} — ${summary.criteria_version.name}`
    : 'QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg';

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        printRef.current,
        `bang_ke_danh_muc_minh_chung_ocop_${getVietnamDateString()}.pdf`,
        { orientation: 'landscape' }
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExportingExcel(true);
      const checklistRows = (summary?.checklist_matrix || []).map((slot) => [
        slot.stt,
        slot.code,
        slot.label,
        slot.mandatory_level,
        slot.legal_basis,
        slot.matched_count,
        slot.status,
      ]);

      const fileRows = evidences.map((ev, i) => [
        i + 1,
        ev.name,
        ev.isSharedVault ? 'Kho dùng chung HTX' : ev.dossierCode,
        ev.indicators.map((ind) => ind.code).join(', '),
        ev.semanticTag || '',
        ev.legalReference || '',
        ev.validFrom ? formatDate(ev.validFrom) : '',
        ev.validTo ? formatDate(ev.validTo) : 'Không thời hạn',
        ev.statusLabel,
        ev.checksum || '',
      ]);

      await exportSheetsToExcel(
        [
          {
            name: 'MaTranQuyChuan',
            rows: [
              ['BẢNG KÊ ĐỐI CHIẾU DANH MỤC MINH CHỨNG OCOP'],
              ['Đơn vị HTX', coopName],
              ['Phiên bản quy chuẩn', versionLabel],
              [],
              ['STT', 'Mã mục', 'Tên đầu mục minh chứng', 'Mức độ', 'Căn cứ pháp lý', 'Số tệp khớp', 'Trạng thái'],
              ...checklistRows,
            ],
            colWidths: [6, 24, 38, 14, 38, 12, 18],
          },
          {
            name: 'DanhSachTepMinhChung',
            rows: [
              ['DANH SÁCH CHI TIẾT TỆP MINH CHỨNG SỐ (SHA-256)'],
              [],
              ['STT', 'Tên tài liệu', 'Phạm vi / Hồ sơ', 'Chỉ tiêu gắn', 'Semantic Tag', 'Văn bản căn cứ', 'Ngày cấp', 'Hạn hiệu lực', 'Trạng thái', 'Mã băm SHA-256'],
              ...fileRows,
            ],
            colWidths: [6, 36, 22, 22, 22, 26, 14, 16, 16, 48],
          },
        ],
        `bang_ke_minh_chung_ocop_${getVietnamDateString()}.xlsx`
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 print:max-h-none print:max-w-none print:shadow-none print:border-none print:rounded-none">
        {/* Toolbar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-extrabold">
                Bảng kê Danh mục Minh chứng OCOP (Chuẩn A4 — Phụ lục II Biểu 02)
              </h3>
              <p className="text-[11px] text-slate-300">
                Đầy đủ 3 phương thức In trực tiếp, Tải PDF và Xuất Excel cho mọi thiết bị
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              In trực tiếp
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Tải PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isExportingExcel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              Xuất Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng kê minh chứng"
              className="p-2 rounded-xl hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-100 print:bg-white print:p-0 print:overflow-visible">
          <div
            ref={printRef}
            data-pdf-container="true"
            className="bg-white border border-slate-200 rounded-2xl p-8 max-w-5xl mx-auto text-slate-900 space-y-5 shadow-sm print:shadow-none print:border-none print:p-0"
          >
            <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-300 pb-4">
              <div>
                <div className="text-xs font-extrabold uppercase">{coopName}</div>
                <div className="text-[11px] text-slate-600">Tổ Công tác Chuẩn bị Hồ sơ OCOP</div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div className="text-[11px] font-semibold">Độc lập - Tự do - Hạnh phúc</div>
              </div>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-lg font-black uppercase">
                BẢNG KÊ DANH MỤC TÀI LIỆU MINH CHỨNG SỐ OCOP
              </h2>
              <p className="text-xs text-slate-600">
                Phiên bản quy chuẩn đối chiếu: <strong>{versionLabel}</strong> • Độ phủ:{' '}
                <strong>
                  {summary?.stats.checklist_covered_items ?? 0}/{summary?.stats.checklist_total_items ?? 14} đầu mục
                </strong>
              </p>
            </div>

            {/* Table-fixed 100% width compliant with R-SYS-012 & R-SYS-013 */}
            <table className="w-full table-fixed border-collapse border border-slate-300 text-[10.5px]">
              <thead style={{ display: 'table-header-group' }}>
                <tr className="bg-slate-100 font-bold text-slate-800">
                  <th className="border border-slate-300 p-1.5 w-[5%] text-center">STT</th>
                  <th className="border border-slate-300 p-1.5 w-[24%]">Tên tài liệu minh chứng</th>
                  <th className="border border-slate-300 p-1.5 w-[14%]">Phạm vi / Hồ sơ</th>
                  <th className="border border-slate-300 p-1.5 w-[13%]">Chỉ tiêu & Tag</th>
                  <th className="border border-slate-300 p-1.5 w-[12%]">Hiệu lực</th>
                  <th className="border border-slate-300 p-1.5 w-[11%]">Trạng thái</th>
                  <th className="border border-slate-300 p-1.5 w-[21%]">Mã băm SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {evidences.map((ev, idx) => (
                  <tr key={ev.id} style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                    <td className="border border-slate-300 p-1.5 text-center align-top">{idx + 1}</td>
                    <td className="border border-slate-300 p-1.5 align-top whitespace-normal break-words">
                      <div className="font-semibold">{ev.name}</div>
                      {ev.legalReference && (
                        <div className="text-[9.5px] text-slate-600">{ev.legalReference}</div>
                      )}
                    </td>
                    <td className="border border-slate-300 p-1.5 align-top whitespace-normal break-words">
                      {ev.isSharedVault ? 'Kho dùng chung HTX' : ev.dossierCode}
                    </td>
                    <td className="border border-slate-300 p-1.5 align-top font-mono text-[9.5px] whitespace-normal break-all">
                      {ev.indicators.length > 0 ? ev.indicators.map((i) => i.code).join(', ') : '—'}
                      {ev.semanticTag ? ` (#${ev.semanticTag})` : ''}
                    </td>
                    <td className="border border-slate-300 p-1.5 align-top font-mono text-[9.5px] whitespace-normal break-words">
                      {ev.validTo ? formatDate(ev.validTo) : 'Không giới hạn'}
                    </td>
                    <td className="border border-slate-300 p-1.5 align-top font-semibold whitespace-normal break-words">
                      {ev.statusLabel}
                    </td>
                    <td className="border border-slate-300 p-1.5 align-top font-mono text-[9px] leading-tight whitespace-normal break-all">
                      {ev.checksum || 'Chưa có'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div
              className="grid grid-cols-2 gap-8 pt-6 text-center text-xs"
              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            >
              <div className="space-y-12">
                <div>
                  <div className="font-bold uppercase">Cán bộ tổng hợp hồ sơ</div>
                  <div className="text-[11px] text-slate-500 italic">(Ký, ghi rõ họ tên)</div>
                </div>
                <div className="font-semibold">{user?.full_name || ''}</div>
              </div>
              <div className="space-y-12">
                <div>
                  <div className="font-bold uppercase">Đại diện theo pháp luật của HTX</div>
                  <div className="text-[11px] text-slate-500 italic">(Ký tên, đóng dấu)</div>
                </div>
                <div className="text-slate-400">........................................</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
