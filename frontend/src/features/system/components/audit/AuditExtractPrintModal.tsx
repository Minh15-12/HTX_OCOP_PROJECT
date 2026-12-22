import React, { useEffect, useRef, useState } from 'react';
import { X, Printer, Download, FileSpreadsheet, Loader2, ShieldCheck } from 'lucide-react';
import { AuditLogItem, HashChainVerificationResult } from '@/services/auditApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { formatDate, formatDateTime, getVietnamDateString } from '@/utils/formatters';
import {
  getActionLabel,
  getEntityTypeLabel,
  getModuleMeta,
  SEVERITY_META,
} from '../../utils/auditDictionaries';
import { AuditFilterState } from '../../hooks/useAuditLogsData';

interface AuditExtractPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  filters: AuditFilterState;
  verifyResult: HashChainVerificationResult | null;
  fetchExtractLogs: (maxRows?: number) => Promise<AuditLogItem[]>;
}

export const AuditExtractPrintModal: React.FC<AuditExtractPrintModalProps> = ({
  isOpen,
  onClose,
  filters,
  verifyResult,
  fetchExtractLogs,
}) => {
  const printRef = useRef<HTMLDivElement>(null);
  const { activeCooperative } = useTenantContextStore();
  const { user } = useAuthStore();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    fetchExtractLogs(500)
      .then((items) => {
        if (active) setLogs(items);
      })
      .catch((err: any) => {
        if (active) {
          setLoadError(
            err?.response?.data?.message || err?.message || 'Không thể tải dữ liệu trích lục kiểm toán.'
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, fetchExtractLogs]);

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
  const generatedAt = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        printRef.current,
        `bien_ban_trich_luc_kiem_toan_${getVietnamDateString()}.pdf`,
        { orientation: 'landscape' }
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (logs.length === 0) return;
    try {
      setIsExportingExcel(true);
      const headerRows: any[][] = [
        ['BIÊN BẢN TRÍCH LỤC NHẬT KÝ KIỂM TOÁN HỆ THỐNG (SHA-256)'],
        ['Đơn vị Hợp tác xã', coopName],
        ['Người trích lục', user?.full_name || user?.username || '—'],
        ['Thời điểm trích lục', generatedAt],
        [
          'Phạm vi thời gian lọc',
          filters.dateFrom || filters.dateTo
            ? `${filters.dateFrom ? formatDate(filters.dateFrom) : '...'} đến ${filters.dateTo ? formatDate(filters.dateTo) : '...'}`
            : 'Toàn bộ thời gian',
        ],
        ['Tổng số bản ghi trích lục', logs.length],
        [],
        [
          'STT',
          'Thời gian',
          'Mức độ',
          'Phân hệ',
          'Người thực hiện',
          'Tài khoản',
          'Hành động',
          'Mã hành động',
          'Đối tượng',
          'Mã đối tượng',
          'IP nguồn',
          'Request ID',
          'Mã băm SHA-256 (Current Hash)',
        ],
      ];

      const bodyRows = logs.map((log, i) => [
        i + 1,
        formatDateTime(log.rawCreatedAt || log.createdAt),
        SEVERITY_META[log.severity]?.label || log.severity,
        getModuleMeta(log.module).label,
        log.userName,
        log.actorUsername || '',
        getActionLabel(log.action, log.entityType),
        log.action,
        getEntityTypeLabel(log.entityType),
        log.entityId || '',
        log.ipAddress || '',
        log.requestId || '',
        log.hashSha256 || '',
      ]);

      await exportSheetsToExcel(
        [
          {
            name: 'TrichLucKiemToan',
            rows: [...headerRows, ...bodyRows],
            colWidths: [6, 20, 18, 18, 24, 16, 30, 26, 24, 24, 15, 22, 48],
          },
        ],
        `bien_ban_trich_luc_kiem_toan_${getVietnamDateString()}.xlsx`
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:static print:inset-auto print:block print:bg-white print:p-0 print:overflow-visible">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 print:max-h-none print:max-w-none print:w-full print:overflow-visible print:shadow-none print:border-none print:rounded-none">
        {/* Toolbar (hidden on print) */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-extrabold">
                Xem trước & Xuất Biên bản Trích lục Nhật ký Kiểm toán (A4)
              </h3>
              <p className="text-[11px] text-slate-300">
                Hỗ trợ đầy đủ In trực tiếp, Tải PDF và Xuất Excel cho thiết bị không có máy in
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={isLoading || logs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              In trực tiếp
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isLoading || logs.length === 0 || isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Tải PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isLoading || logs.length === 0 || isExportingExcel}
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
              aria-label="Đóng xem trước biên bản"
              className="p-2 rounded-xl hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-100 print:bg-white print:p-0 print:overflow-visible">
          {isLoading ? (
            <div className="py-16 text-center text-slate-600 text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto mb-2" />
              Đang tổng hợp dữ liệu trích lục kiểm toán theo bộ lọc...
            </div>
          ) : loadError ? (
            <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {loadError}
            </div>
          ) : (
            <div
              ref={printRef}
              data-pdf-container="true"
              className="bg-white border border-slate-200 rounded-2xl p-8 max-w-5xl mx-auto text-slate-900 space-y-5 shadow-sm print:shadow-none print:border-none print:p-0"
            >
              {/* Header */}
              <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-300 pb-4">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800 break-words">
                    {coopName}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Ban Kiểm soát / Bộ phận Kiểm toán Nội bộ
                  </div>
                </div>
                <div className="text-left sm:text-right space-y-0.5">
                  <div className="text-xs font-bold uppercase">
                    CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                  </div>
                  <div className="text-[11px] font-semibold">Độc lập - Tự do - Hạnh phúc</div>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h2 className="text-lg font-black uppercase tracking-tight">
                  BIÊN BẢN TRÍCH LỤC NHẬT KÝ KIỂM TOÁN HỆ THỐNG (SHA-256)
                </h2>
                <p className="text-xs text-slate-600">
                  Căn cứ Luật HTX số 17/2023/QH15, TT 71/2024/TT-BTC, TCVN 12850:2019 & Chuẩn mật mã NIST FIPS 180-4
                </p>
              </div>

              {/* Metadata Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <div className="break-words">
                  <strong>Người trích lục:</strong> {user?.full_name || user?.username || '—'}
                </div>
                <div className="break-words">
                  <strong>Thời điểm trích lục:</strong> {generatedAt}
                </div>
                <div className="break-words">
                  <strong>Phạm vi thời gian:</strong>{' '}
                  {filters.dateFrom || filters.dateTo
                    ? `${filters.dateFrom ? formatDate(filters.dateFrom) : '...'} → ${filters.dateTo ? formatDate(filters.dateTo) : '...'}`
                    : 'Toàn bộ lịch sử theo bộ lọc'}
                </div>
                <div className="break-words">
                  <strong>Số bản ghi trích lục:</strong> {logs.length} bản ghi
                  {verifyResult
                    ? ` • Chuỗi SHA-256: ${verifyResult.is_valid ? 'Hợp lệ 100%' : `Cảnh báo (${verifyResult.anomaly_count} lỗi)`}`
                    : ''}
                </div>
              </div>

              {/* Table (R-SYS-012 & R-SYS-013 compliant: table-fixed 100% width, break-words, no right-edge clipping, repeat thead) */}
              <table className="w-full table-fixed border-collapse border border-slate-300 text-[10.5px]">
                <thead style={{ display: 'table-header-group' }}>
                  <tr className="bg-slate-100 font-bold text-slate-800">
                    <th className="border border-slate-300 p-1.5 w-[5%] text-center">STT</th>
                    <th className="border border-slate-300 p-1.5 w-[13%]">Thời gian</th>
                    <th className="border border-slate-300 p-1.5 w-[9%]">Mức độ</th>
                    <th className="border border-slate-300 p-1.5 w-[15%]">Người thực hiện</th>
                    <th className="border border-slate-300 p-1.5 w-[21%]">Hành động & Mã sự kiện</th>
                    <th className="border border-slate-300 p-1.5 w-[17%]">Đối tượng tác động</th>
                    <th className="border border-slate-300 p-1.5 w-[20%]">Mã băm SHA-256</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log, idx) => (
                    <tr
                      key={log.id}
                      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                    >
                      <td className="border border-slate-300 p-1.5 text-center align-top">{idx + 1}</td>
                      <td className="border border-slate-300 p-1.5 align-top font-mono whitespace-normal break-words">
                        <div>{formatDateTime(log.rawCreatedAt || log.createdAt)}</div>
                        {log.ipAddress && (
                          <div className="text-[9.5px] text-slate-600 break-all">
                            IP: {log.ipAddress}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 p-1.5 align-top font-bold whitespace-normal break-words">
                        {SEVERITY_META[log.severity]?.shortLabel || log.severity}
                      </td>
                      <td className="border border-slate-300 p-1.5 align-top whitespace-normal break-words">
                        <div className="font-semibold">{log.userName}</div>
                        {log.actorUsername && (
                          <div className="font-mono text-[9.5px] text-slate-600 break-all">
                            @{log.actorUsername}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 p-1.5 align-top whitespace-normal break-words">
                        <div className="font-semibold">
                          {getActionLabel(log.action, log.entityType)}
                        </div>
                        <div className="font-mono text-[9.5px] text-slate-600 break-all">
                          {log.action}
                        </div>
                      </td>
                      <td className="border border-slate-300 p-1.5 align-top whitespace-normal break-words">
                        <div>{getEntityTypeLabel(log.entityType)}</div>
                        {log.entityId && (
                          <div className="font-mono text-[9.5px] text-slate-600 break-all">
                            {log.entityId}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 p-1.5 align-top font-mono text-[9px] leading-tight whitespace-normal break-all">
                        {log.hashSha256 || 'Thiếu mã băm'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Signatures */}
              <div
                className="grid grid-cols-3 gap-6 pt-6 text-center text-xs"
                style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
              >
                <div className="space-y-12">
                  <div>
                    <div className="font-bold uppercase">Người lập biểu / Trích lục</div>
                    <div className="text-[11px] text-slate-500 italic">(Ký, ghi rõ họ tên)</div>
                  </div>
                  <div className="font-semibold">{user?.full_name || ''}</div>
                </div>
                <div className="space-y-12">
                  <div>
                    <div className="font-bold uppercase">Trưởng Ban Kiểm soát</div>
                    <div className="text-[11px] text-slate-500 italic">(Ký, ghi rõ họ tên)</div>
                  </div>
                  <div className="text-slate-400">........................................</div>
                </div>
                <div className="space-y-12">
                  <div>
                    <div className="font-bold uppercase">Chủ tịch HĐQT / Giám đốc HTX</div>
                    <div className="text-[11px] text-slate-500 italic">(Ký tên, đóng dấu)</div>
                  </div>
                  <div className="text-slate-400">........................................</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
