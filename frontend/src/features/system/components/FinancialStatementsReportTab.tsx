import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, FileDown, Printer, RefreshCw, AlertCircle, Landmark } from 'lucide-react';
import { apiClient } from '@/services/apiClient';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';

const fmt = (n: number) => `${(n || 0).toLocaleString('vi-VN')} ₫`;

export const FinancialStatementsReportTab: React.FC = () => {
  const { activeCooperative } = useTenantContextStore();
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [exportingPdf, setExportingPdf] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['financialStatements', activeCooperative?.id, year],
    queryFn: async () => {
      const res: any = await apiClient.get('/reports/financial-statements', { params: { year } });
      return res?.data?.data || res?.data || res;
    },
  });

  const b01 = data?.b01_htx || {};
  const b02 = data?.b02_htx || {};
  const b03 = data?.b03_htx || {};

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 6 }, (_, idx) => currentYear - 3 + idx);

  const handleExportPdf = async () => {
    if (!data || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportPdfFromElement('bctc-report-printable', `BCTC_TT71_2024_${year}.pdf`, {
        orientation: 'landscape',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    if (!data) return;
    const rows = [
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Tiền mặt tại quỹ (TK 111)', 'Số tiền (VNĐ)': b01.cash_111 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Tiền gửi ngân hàng (TK 112)', 'Số tiền (VNĐ)': b01.bank_112 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Phải thu (TK 131/136/138)', 'Số tiền (VNĐ)': b01.receivables_131_136 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Hàng tồn kho & nông sản (TK 152/156)', 'Số tiền (VNĐ)': b01.inventory_152_156 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Tài sản cố định vô hình (TK 213)', 'Số tiền (VNĐ)': b01.intangible_assets_213 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Tổng Tài sản', 'Số tiền (VNĐ)': b01.total_assets || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Phải trả (TK 331/336/338)', 'Số tiền (VNĐ)': b01.payables_331_336 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Vốn góp thành viên (TK 411)', 'Số tiền (VNĐ)': b01.equity_411 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Quỹ đầu tư & Quỹ chung không chia (TK 414)', 'Số tiền (VNĐ)': b01.reserve_fund_414 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Thặng dư chưa phân phối lũy kế (TK 421)', 'Số tiền (VNĐ)': b01.undistributed_surplus_421 || 0 },
      { 'Báo cáo': 'B01-HTX', 'Chỉ tiêu': 'Tổng Nguồn vốn & Nợ phải trả', 'Số tiền (VNĐ)': b01.total_liabilities_and_equity || 0 },
      { 'Báo cáo': 'B02-HTX', 'Chỉ tiêu': 'Thu nội bộ (Xã viên)', 'Số tiền (VNĐ)': b02.internal?.revenue || 0 },
      { 'Báo cáo': 'B02-HTX', 'Chỉ tiêu': 'Chi nội bộ', 'Số tiền (VNĐ)': b02.internal?.expense || 0 },
      { 'Báo cáo': 'B02-HTX', 'Chỉ tiêu': 'Thặng dư nội bộ', 'Số tiền (VNĐ)': b02.internal?.surplus || 0 },
      { 'Báo cáo': 'B02-HTX', 'Chỉ tiêu': 'Thu bên ngoài (Khách vãng lai)', 'Số tiền (VNĐ)': b02.external?.revenue || 0 },
      { 'Báo cáo': 'B02-HTX', 'Chỉ tiêu': 'Chi bên ngoài', 'Số tiền (VNĐ)': b02.external?.expense || 0 },
      { 'Báo cáo': 'B02-HTX', 'Chỉ tiêu': 'Thặng dư bên ngoài', 'Số tiền (VNĐ)': b02.external?.surplus || 0 },
      { 'Báo cáo': 'B03-HTX', 'Chỉ tiêu': 'Tổng thu lưu chuyển tiền', 'Số tiền (VNĐ)': b03.total_inflow || 0 },
      { 'Báo cáo': 'B03-HTX', 'Chỉ tiêu': 'Tổng chi lưu chuyển tiền', 'Số tiền (VNĐ)': b03.total_outflow || 0 },
      { 'Báo cáo': 'B03-HTX', 'Chỉ tiêu': 'Lưu chuyển tiền thuần', 'Số tiền (VNĐ)': b03.net_cashflow || 0 },
    ];
    exportToExcel(rows, `bctc_tt71_2024_${year}`, 'BCTC_TT71');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Bộ Báo cáo Tài chính Hợp tác xã (Thông tư 71/2024/TT-BTC)
            </h2>
            <p className="text-xs text-slate-500">
              Tổng hợp B01-HTX (số dư lũy kế), B02-HTX (tách Nội bộ / Bên ngoài) và B03-HTX cho kế toán kiểm tra &amp; đối chiếu.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-slate-50"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>Niên độ {y}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!data}
            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Xuất Excel
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={!data || exportingPdf}
            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" /> {exportingPdf ? 'Đang tạo PDF...' : 'Tải PDF'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> In báo cáo
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="p-6 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 animate-pulse">
          Đang tổng hợp số liệu Báo cáo Tài chính niên độ {year}...
        </div>
      )}

      {isError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Không thể tải Báo cáo Tài chính. Vui lòng kiểm tra quyền FINANCE.READ / REPORT.READ.</span>
        </div>
      )}

      {!isLoading && !isError && data && (
        <div id="bctc-report-printable" data-pdf-container="true" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* B01-HTX */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
              <h3 className="text-xs font-black uppercase text-slate-800">
                B01-HTX — Báo cáo Tình hình Tài chính (đến 31/12/{year})
              </h3>
              {data?.trial_balance && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    data.trial_balance.b01_equation_balanced
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {data.trial_balance.b01_equation_balanced ? 'Cân đối Nợ/Có' : 'Lệch cân đối'}
                </span>
              )}
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-2"><span>Tiền mặt tại quỹ (TK 111)</span><strong className="font-mono">{fmt(b01.cash_111)}</strong></div>
              <div className="flex justify-between gap-2"><span>Tiền gửi ngân hàng (TK 112)</span><strong className="font-mono">{fmt(b01.bank_112)}</strong></div>
              <div className="flex justify-between gap-2"><span>Phải thu (TK 131 / 136 / 138)</span><strong className="font-mono">{fmt(b01.receivables_131_136)}</strong></div>
              <div className="flex justify-between gap-2"><span>Hàng tồn kho &amp; nông sản (TK 152 / 156)</span><strong className="font-mono">{fmt(b01.inventory_152_156)}</strong></div>
              <div className="flex justify-between gap-2"><span>Tài sản cố định vô hình (TK 213)</span><strong className="font-mono">{fmt(b01.intangible_assets_213)}</strong></div>
              <div className="flex justify-between gap-2 pt-2 border-t border-slate-100 font-bold text-emerald-800">
                <span>Tổng Tài sản</span><span className="font-mono">{fmt(b01.total_assets)}</span>
              </div>
              <div className="flex justify-between gap-2 pt-2"><span>Phải trả (TK 331 / 336 / 338)</span><strong className="font-mono">{fmt(b01.payables_331_336)}</strong></div>
              <div className="flex justify-between gap-2"><span>Vốn góp thành viên (TK 411)</span><strong className="font-mono">{fmt(b01.equity_411)}</strong></div>
              <div className="flex justify-between gap-2"><span>Quỹ chung không chia (TK 414)</span><strong className="font-mono">{fmt(b01.reserve_fund_414)}</strong></div>
              <div className="flex justify-between gap-2"><span>Thặng dư chưa phân phối lũy kế (TK 421)</span><strong className="font-mono">{fmt(b01.undistributed_surplus_421)}</strong></div>
              <div className="flex justify-between gap-2 pt-2 border-t border-slate-100 font-bold text-blue-800">
                <span>Tổng Nguồn vốn &amp; Nợ phải trả</span><span className="font-mono">{fmt(b01.total_liabilities_and_equity)}</span>
              </div>
            </div>
          </div>

          {/* B02-HTX & B03-HTX */}
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
              <h3 className="text-xs font-black uppercase text-slate-800 border-b border-slate-100 pb-2">
                B02-HTX — Kết quả Hoạt động (Nội bộ / Bên ngoài)
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-emerald-50/60 rounded-xl space-y-1">
                  <p className="font-bold text-emerald-900">Giao dịch Nội bộ (Xã viên)</p>
                  <div className="flex justify-between"><span>Thu:</span><strong>{fmt(b02.internal?.revenue)}</strong></div>
                  <div className="flex justify-between"><span>Chi:</span><strong>{fmt(b02.internal?.expense)}</strong></div>
                  <div className="flex justify-between border-t border-emerald-200 pt-1">
                    <span>Thặng dư:</span><strong>{fmt(b02.internal?.surplus)}</strong>
                  </div>
                </div>
                <div className="p-3 bg-amber-50/60 rounded-xl space-y-1">
                  <p className="font-bold text-amber-900">Giao dịch Bên ngoài</p>
                  <div className="flex justify-between"><span>Thu:</span><strong>{fmt(b02.external?.revenue)}</strong></div>
                  <div className="flex justify-between"><span>Chi:</span><strong>{fmt(b02.external?.expense)}</strong></div>
                  <div className="flex justify-between border-t border-amber-200 pt-1">
                    <span>Thặng dư:</span><strong>{fmt(b02.external?.surplus)}</strong>
                  </div>
                </div>
              </div>
              <div className="flex justify-between text-xs font-bold pt-2 border-t border-slate-100">
                <span>Tổng Thặng dư kỳ báo cáo</span>
                <span className="text-emerald-700">{fmt(b02.total_surplus)}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 text-xs">
              <h3 className="text-xs font-black uppercase text-slate-800 border-b border-slate-100 pb-2">
                B03-HTX — Lưu chuyển Tiền tệ
              </h3>
              <div className="flex justify-between"><span>Tổng thu lưu chuyển</span><strong>{fmt(b03.total_inflow)}</strong></div>
              <div className="flex justify-between"><span>Tổng chi lưu chuyển</span><strong>{fmt(b03.total_outflow)}</strong></div>
              <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-slate-900">
                <span>Lưu chuyển tiền thuần</span><span>{fmt(b03.net_cashflow)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
