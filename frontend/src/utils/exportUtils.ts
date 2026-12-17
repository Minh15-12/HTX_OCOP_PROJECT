import { getVietnamDateString } from '@/utils/formatters';
import {
  buildOpenXmlXlsxBuffer,
  OpenXmlSheetInput,
  parseOpenXmlXlsxBuffer,
  sanitizeAoaRows,
  sanitizeSheetName,
  sanitizeSpreadsheetCell,
} from '@/utils/openXmlXlsxBuilder';

export type ExcelSheetSpec = OpenXmlSheetInput;

export {
  parseOpenXmlXlsxBuffer,
  sanitizeAoaRows,
  sanitizeSheetName,
  sanitizeSpreadsheetCell,
};

export const buildExcelBuffer = async (sheets: ExcelSheetSpec[]): Promise<ArrayBuffer> =>
  buildOpenXmlXlsxBuffer(sheets);

const triggerFileDownload = (blob: Blob, filename: string): void => {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Export one or more sanitized worksheets to an authentic OpenXML .xlsx file (zero-CVE fflate engine).
 */
export const exportSheetsToExcel = async (
  sheets: ExcelSheetSpec[],
  filename: string
): Promise<void> => {
  if (!sheets || sheets.length === 0) {
    return;
  }

  const buffer = await buildExcelBuffer(sheets);
  const finalName = filename.toLowerCase().endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerFileDownload(blob, finalName);
};

/**
 * Export data array to Excel (.xlsx) file
 * @param data Array of objects to export
 * @param filename File name without extension
 * @param sheetName Sheet name (default: 'DuLieu')
 */
export const exportToExcel = async (
  data: Record<string, any>[],
  filename: string,
  sheetName: string = 'DuLieu'
): Promise<void> => {
  if (!data || data.length === 0) {
    return;
  }

  const headers = Object.keys(data[0]);
  const dataRows = data.map((row) => headers.map((key) => row[key] ?? ''));
  const colWidths = headers.map((key) => {
    const maxValLength = Math.max(
      key.length,
      ...data.map((row) => String(sanitizeSpreadsheetCell(row[key] ?? '')).length)
    );
    return Math.min(Math.max(maxValLength + 4, 12), 40);
  });

  const dateStr = getVietnamDateString();
  await exportSheetsToExcel(
    [{ name: sheetName, rows: [headers, ...dataRows], colWidths }],
    `${filename}_${dateStr}.xlsx`
  );
};

/**
 * Build UTF-8 BOM CSV string with formula-injection sanitization (pure helper for testing & download).
 */
export const buildCsvContent = (data: Record<string, any>[]): string => {
  if (!data || data.length === 0) {
    return '';
  }

  const headers = Object.keys(data[0]);
  const safeHeaders = headers.map(
    (h) => `"${String(sanitizeSpreadsheetCell(h)).replace(/"/g, '""')}"`
  );
  const csvRows = [safeHeaders.join(',')];

  for (const row of data) {
    const values = headers.map((header) => {
      const safeVal = sanitizeSpreadsheetCell(row[header] ?? '');
      const escaped = String(safeVal).replace(/"/g, '""');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }

  return '\uFEFF' + csvRows.join('\n');
};

/**
 * Export data array to CSV file with UTF-8 BOM for Excel compatibility
 */
export const exportToCSV = (data: Record<string, any>[], filename: string) => {
  if (!data || data.length === 0) {
    return;
  }

  const csvContent = buildCsvContent(data);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const dateStr = getVietnamDateString();
  triggerFileDownload(blob, `${filename}_${dateStr}.csv`);
};

/**
 * Tải file Excel OpenXML (.xlsx) chuẩn trực tiếp từ máy chủ Backend
 * @param endpoint Endpoint xuất báo cáo (VD: '/reports/export/members')
 * @param fallbackFilename Tên file mặc định khi tải về
 * @param params Tham số lọc ngày tháng hoặc điều kiện truy vấn
 */
export const downloadServerReportXlsx = async (
  endpoint: string,
  fallbackFilename: string,
  params?: Record<string, any>
): Promise<void> => {
  const { apiClient } = await import('@/services/apiClient');
  const response: any = await apiClient.get(endpoint, {
    params,
    responseType: 'blob',
  });

  const rawData = response instanceof Blob ? response : (response?.data ?? response);
  const blob =
    rawData instanceof Blob
      ? rawData
      : new Blob([rawData], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

  triggerFileDownload(blob, fallbackFilename);
};
