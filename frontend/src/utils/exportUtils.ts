import * as XLSX from 'xlsx';
import { getVietnamDateString } from '@/utils/formatters';

export const sanitizeSpreadsheetCell = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trimStart();
  if (/^[=+\-@\t\r]/.test(trimmed) && !/^-\d+(\.\d+)?$/.test(trimmed)) {
    return `'${value}`;
  }
  return value;
};

export const safeAoaToSheet = (rows: unknown[][]) =>
  XLSX.utils.aoa_to_sheet(rows.map((row) => row.map(sanitizeSpreadsheetCell)));

/**
 * Export data array to Excel (.xlsx) file
 * @param data Array of objects to export
 * @param filename File name without extension
 * @param sheetName Sheet name (default: 'DuLieu')
 */
export const exportToExcel = (data: Record<string, any>[], filename: string, sheetName: string = 'DuLieu') => {
  if (!data || data.length === 0) {
    return;
  }

  const sanitizedData = data.map((row) => {
    const cleanRow: Record<string, any> = {};
    for (const [key, val] of Object.entries(row)) {
      cleanRow[key] = sanitizeSpreadsheetCell(val);
    }
    return cleanRow;
  });

  const worksheet = XLSX.utils.json_to_sheet(sanitizedData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  // Auto-width columns calculation
  const maxWidths = Object.keys(sanitizedData[0] || {}).map((key) => {
    const maxValLength = Math.max(
      key.length,
      ...sanitizedData.map((row) => String(row[key] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxValLength + 4, 12), 40) };
  });
  worksheet['!cols'] = maxWidths;

  const dateStr = getVietnamDateString();
  XLSX.writeFile(workbook, `${filename}_${dateStr}.xlsx`);
};

/**
 * Export data array to CSV file with UTF-8 BOM for Excel compatibility
 */
export const exportToCSV = (data: Record<string, any>[], filename: string) => {
  if (!data || data.length === 0) {
    return;
  }

  const headers = Object.keys(data[0]);
  const csvRows = [headers.join(',')];

  for (const row of data) {
    const values = headers.map((header) => {
      const safeVal = sanitizeSpreadsheetCell(row[header] ?? '');
      const escaped = ('' + safeVal).replace(/"/g, '""');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }

  const csvContent = '\uFEFF' + csvRows.join('\n'); // Add UTF-8 BOM
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const dateStr = getVietnamDateString();
  link.setAttribute('download', `${filename}_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fallbackFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
