import React, { useRef, useState, useEffect } from 'react';
import { Printer, Download, FileSpreadsheet, X, FileText } from 'lucide-react';
import { SurplusDistributionItem, SurplusDistributionPlan } from '@/types/memberTypes';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { formatDate, getVietnamDateString, numberToVietnameseWords } from '@/utils/formatters';
import { getSurplusPlanStatusLabel } from './ProfitKpiCards';

interface SurplusPlanSummaryPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  surplusPlan: SurplusDistributionPlan;
  allocations: SurplusDistributionItem[];
}

export const SurplusPlanSummaryPrintModal: React.FC<SurplusPlanSummaryPrintModalProps> = ({
  isOpen,
  onClose,
  surplusPlan,
  allocations,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const coopName = activeCooperative?.legal_name || activeCooperative?.display_name || 'HỢP TÁC XÃ NÔNG NGHIỆP';
  const coopAddress = activeCooperative?.address || '—';
  const coopTax = activeCooperative?.tax_code || activeCooperative?.cooperative_code || '—';

  const totalServiceVolume = allocations.reduce((s, a) => s + Number(a.service_usage_snapshot || 0), 0);
  const totalCapitalSnap = allocations.reduce((s, a) => s + Number(a.capital_contributed || 0), 0);
  const totalSvcShare = allocations.reduce((s, a) => s + Number(a.service_share_amount || 0), 0);
  const totalCapShare = allocations.reduce((s, a) => s + Number(a.capital_share_amount || 0), 0);
  const totalAllocated = allocations.reduce((s, a) => s + Number(a.total_payout_amount || 0), 0);
  const totalDebtDeduction = allocations.reduce((s, a) => s + Number(a.debt_deduction || 0), 0);
  const totalNetCash = allocations.reduce(
    (s, a) => s + (a.reinvest_as_capital ? 0 : Number(a.net_payout_amount ?? Math.max(0, (a.total_payout_amount || 0) - (a.debt_deduction || 0)))),
    0
  );
  const totalReinvest = allocations.reduce(
    (s, a) => s + (a.reinvest_as_capital ? Math.max(0, (a.total_payout_amount || 0) - (a.debt_deduction || 0)) : 0),
    0
  );

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        printRef.current,
        `bang_tong_hop_phan_phoi_thang_du_${surplusPlan.fiscal_year}_${surplusPlan.plan_name}.pdf`,
        { margin: [8, 8, 8, 8], orientation: 'landscape' }
      );
    } catch (err) {
      console.error('Summary PDF export error:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExportingExcel(true);
      const summaryRows = [
        ['BẢNG TỔNG HỢP PHƯƠNG ÁN PHÂN PHỐI THẶNG DƯ NIÊN ĐỘ', surplusPlan.fiscal_year],
        ['Hợp tác xã', coopName],
        ['Mã số thuế', coopTax],
        ['Địa chỉ', coopAddress],
        ['Mã phương án', surplusPlan.plan_name],
        ['Trạng thái', getSurplusPlanStatusLabel(surplusPlan.status)],
        ['Số Nghị quyết ĐHTV', surplusPlan.resolution_number || '—'],
        ['Ngày Nghị quyết', surplusPlan.resolution_date ? formatDate(surplusPlan.resolution_date) : '—'],
        ['Cơ sở kế toán', surplusPlan.accounting_basis === 'DOUBLE_ENTRY_LEDGER' ? 'Sổ cái Kế toán kép B02-HTX (TT 71/2024)' : 'Sổ quỹ Thu-Chi'],
        ['Ngày xuất báo cáo', formatDate(getVietnamDateString())],
        [],
        ['CHỈ TIÊU TỔNG HỢP', 'TỶ LỆ (%)', 'SỐ TIỀN (VNĐ)'],
        ['Tổng thặng dư niên độ', '100%', surplusPlan.total_net_profit],
        ['Trích Quỹ chung không chia (Điều 84 Luật HTX 2023)', `${surplusPlan.reserve_fund_rate}%`, surplusPlan.unallocated_common_fund_amount],
        ['Trích Quỹ Đầu tư phát triển', `${surplusPlan.development_fund_rate || 0}%`, surplusPlan.development_fund_amount || 0],
        ['Trích Quỹ Khen thưởng & Phúc lợi', `${surplusPlan.welfare_fund_rate || 0}%`, surplusPlan.welfare_fund_amount || 0],
        ['Thặng dư khả dụng chia cho xã viên', `${surplusPlan.member_share_rate}%`, surplusPlan.member_share_amount],
        ['Tổng cấn trừ công nợ vật tư (TK 136)', '', totalDebtDeduction],
        ['Tổng tái đầu tư vào vốn điều lệ (TK 411)', '', totalReinvest],
        ['Tổng chi trả tiền mặt / ngân hàng', '', totalNetCash],
      ];

      const detailHeader = [
        'STT',
        'Mã xã viên',
        'Họ và tên xã viên',
        'Loại TV',
        'Vốn góp (VNĐ)',
        'Doanh số DV nội bộ (VNĐ)',
        'Sản lượng thu mua (kg)',
        `Chia dịch vụ (${surplusPlan.patronage_rebate_rate}%)`,
        `Chia vốn (${100 - surplusPlan.patronage_rebate_rate}%)`,
        'Tổng phân bổ (VNĐ)',
        'Cấn trừ nợ (VNĐ)',
        'Tái đầu tư vốn (VNĐ)',
        'Thực lĩnh tiền mặt/CK (VNĐ)',
        'Hình thức / Chứng từ',
      ];

      const detailRows = allocations.map((item, idx) => {
        const afterDebt = Math.max(0, (item.total_payout_amount || 0) - (item.debt_deduction || 0));
        const reinvestAmt = item.reinvest_as_capital ? afterDebt : 0;
        const cashAmt = item.reinvest_as_capital ? 0 : Number(item.net_payout_amount ?? afterDebt);
        return [
          idx + 1,
          item.member_code,
          item.member_name,
          item.member_type === 'LIEN_KET' ? 'Liên kết' : 'Chính thức',
          item.capital_contributed || 0,
          item.service_usage_snapshot || 0,
          item.service_usage_produce_kg || 0,
          item.service_share_amount || 0,
          item.capital_share_amount || 0,
          item.total_payout_amount || 0,
          item.debt_deduction || 0,
          reinvestAmt,
          cashAmt,
          item.reinvest_certificate_code || item.payout_voucher_number || item.payout_channel || 'Chưa thực thi',
        ];
      });

      detailRows.push([
        '',
        '',
        'TỔNG CỘNG',
        `${allocations.length} xã viên`,
        totalCapitalSnap,
        totalServiceVolume,
        allocations.reduce((s, a) => s + Number(a.service_usage_produce_kg || 0), 0),
        totalSvcShare,
        totalCapShare,
        totalAllocated,
        totalDebtDeduction,
        totalReinvest,
        totalNetCash,
        '',
      ]);

      await exportSheetsToExcel(
        [
          { name: 'TongHopPhuongAn', rows: summaryRows },
          { name: 'ChiTietXaVien', rows: [detailHeader, ...detailRows] },
        ],
        `bang_tong_hop_phan_phoi_thang_du_${surplusPlan.fiscal_year}.xlsx`
      );
    } catch (err) {
      console.error('Summary Excel export error:', err);
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden print:overflow-visible print:max-h-none rounded-3xl border border-white/40 bg-white shadow-2xl animate-fade-in p-6 space-y-4 print:shadow-none print:border-none print:max-w-none print:p-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-100 pb-3 shrink-0 print:hidden">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-600" />
              Bảng Tổng Hợp Phương Án Phân Phối Thặng Dư Toàn HTX (Niên độ {surplusPlan.fiscal_year})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Biểu mẫu trình Đại hội thành viên phê duyệt &amp; lưu hồ sơ minh chứng OCOP (MC_10_ACCOUNTING)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Trio Export Toolbar (R-SYS-011) */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-200/80 shrink-0 print:hidden">
          <span className="text-xs font-bold text-slate-600">Đa phương thức In &amp; Xuất chứng từ tổng hợp:</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> In Trực Tiếp
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isExportingPdf ? 'Đang tạo PDF...' : 'Tải File PDF (.pdf)'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {isExportingExcel ? 'Đang xuất Excel...' : 'Tải File Excel (.xlsx)'}
            </button>
          </div>
        </div>

        {/* Scrollable Document Area */}
        <div className="overflow-y-auto print:overflow-visible flex-1">
          <div
            ref={printRef}
            data-pdf-container="true"
            className="p-5 border border-slate-200 rounded-2xl bg-white space-y-4 text-xs font-sans text-slate-800 break-words whitespace-normal"
          >
            {/* Document Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-2 border-b-2 border-emerald-800 pb-3">
              <div className="space-y-0.5">
                <h4 className="font-black text-sm uppercase text-slate-900 break-words whitespace-normal">{coopName}</h4>
                <p className="text-[11px] text-slate-600 break-words whitespace-normal">Địa chỉ: {coopAddress}</p>
                <p className="text-[11px] text-slate-600">MST: {coopTax}</p>
              </div>
              <div className="text-left sm:text-right space-y-0.5">
                <div className="font-bold text-[11px] uppercase text-slate-800">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div className="text-[11px] font-semibold text-slate-700">Độc lập – Tự do – Hạnh phúc</div>
                <div className="text-[10.5px] text-slate-500 italic">Ngày lập: {formatDate(getVietnamDateString())}</div>
              </div>
            </div>

            <div className="text-center space-y-1">
              <h5 className="font-black text-base uppercase text-emerald-900">
                BẢNG TỔNG HỢP PHƯƠNG ÁN PHÂN PHỐI THẶNG DƯ NIÊN ĐỘ {surplusPlan.fiscal_year}
              </h5>
              <p className="text-[11px] text-slate-600">
                Mã phương án: <strong className="font-mono">{surplusPlan.plan_name}</strong>
                {surplusPlan.resolution_number ? ` • Nghị quyết ĐHTV số: ${surplusPlan.resolution_number}` : ''}
                {surplusPlan.resolution_date ? ` (ngày ${formatDate(surplusPlan.resolution_date)})` : ''}
              </p>
              <p className="text-[10.5px] text-slate-500 italic">
                Căn cứ Điều 83, 84, 85 Luật Hợp tác xã số 17/2023/QH15 &amp; Chế độ Kế toán HTX Thông tư 71/2024/TT-BTC
              </p>
            </div>

            {/* Summary KPIs Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2.5 border border-slate-200 rounded-xl bg-slate-50">
                <div className="text-slate-500">Tổng thặng dư niên độ</div>
                <div className="font-mono font-black text-slate-900 text-sm">{Math.round(surplusPlan.total_net_profit).toLocaleString('vi-VN')} ₫</div>
              </div>
              <div className="p-2.5 border border-purple-200 rounded-xl bg-purple-50/40">
                <div className="text-purple-700">Quỹ chung + ĐTPT + Phúc lợi</div>
                <div className="font-mono font-black text-purple-900 text-sm">
                  {Math.round(surplusPlan.total_net_profit - surplusPlan.member_share_amount).toLocaleString('vi-VN')} ₫
                </div>
              </div>
              <div className="p-2.5 border border-emerald-200 rounded-xl bg-emerald-50/40">
                <div className="text-emerald-800">Chia xã viên ({surplusPlan.patronage_rebate_rate}% DV / {100 - surplusPlan.patronage_rebate_rate}% Vốn)</div>
                <div className="font-mono font-black text-emerald-900 text-sm">{Math.round(surplusPlan.member_share_amount).toLocaleString('vi-VN')} ₫</div>
              </div>
              <div className="p-2.5 border border-blue-200 rounded-xl bg-blue-50/40">
                <div className="text-blue-800">Cấn trừ nợ / Tái đầu tư / Chi tiền</div>
                <div className="font-mono font-bold text-blue-900 text-[11px]">
                  Nợ: {Math.round(totalDebtDeduction).toLocaleString('vi-VN')} • Vốn: {Math.round(totalReinvest).toLocaleString('vi-VN')} • Chi: {Math.round(totalNetCash).toLocaleString('vi-VN')}
                </div>
              </div>
            </div>

            {/* Full Member Allocation Table (max 9 cols, anti-truncation R-SYS-012/013) */}
            <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
              <thead className="bg-slate-100 font-bold text-slate-800" style={{ display: 'table-header-group' }}>
                <tr>
                  <th className="border border-slate-300 py-1.5 px-2 text-center w-9">STT</th>
                  <th className="border border-slate-300 py-1.5 px-2 min-w-[140px]">Mã &amp; Họ tên xã viên</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right">Vốn góp (đ)</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right">Doanh số DV (đ)</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right">Chia DV ({surplusPlan.patronage_rebate_rate}%)</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right">Chia Vốn ({100 - surplusPlan.patronage_rebate_rate}%)</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right">Cấn trừ nợ</th>
                  <th className="border border-slate-300 py-1.5 px-2 text-right">Thực lĩnh / Tái ĐT</th>
                  <th className="border border-slate-300 py-1.5 px-2 min-w-[110px]">Hình thức &amp; Chứng từ</th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((item, idx) => {
                  const afterDebt = Math.max(0, (item.total_payout_amount || 0) - (item.debt_deduction || 0));
                  return (
                    <tr key={item.id} className="break-inside-avoid">
                      <td className="border border-slate-300 py-1.5 px-2 text-center">{idx + 1}</td>
                      <td className="border border-slate-300 py-1.5 px-2 break-words whitespace-normal">
                        <div className="font-bold text-slate-900">{item.member_name}</div>
                        <div className="text-[10px] font-mono text-slate-500">{item.member_code}</div>
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">
                        {Math.round(item.capital_contributed || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">
                        {Math.round(item.service_usage_snapshot || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono text-blue-800">
                        {Math.round(item.service_share_amount || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">
                        {Math.round(item.capital_share_amount || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono text-amber-800">
                        {Math.round(item.debt_deduction || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold text-emerald-900">
                        {Math.round(afterDebt).toLocaleString('vi-VN')}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 break-words whitespace-normal text-[10px]">
                        {item.reinvest_as_capital
                          ? `Tái ĐT vốn (${item.reinvest_certificate_code || 'TK 411'})`
                          : item.payout_channel === 'BANK_112'
                          ? `CK (${item.payout_voucher_number || 'TK 112'})`
                          : item.payout_channel === 'CASH_111'
                          ? `Tiền mặt (${item.payout_voucher_number || 'TK 111'})`
                          : item.payout_channel === 'DEBT_OFFSET_ONLY'
                          ? 'Cấn trừ hết nợ'
                          : 'Chờ thực thi'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-emerald-50 font-black text-slate-900 break-inside-avoid">
                  <td className="border border-slate-300 py-2 px-2 text-center" colSpan={2}>
                    TỔNG CỘNG ({allocations.length} XÃ VIÊN)
                  </td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono">{Math.round(totalCapitalSnap).toLocaleString('vi-VN')}</td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono">{Math.round(totalServiceVolume).toLocaleString('vi-VN')}</td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono">{Math.round(totalSvcShare).toLocaleString('vi-VN')}</td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono">{Math.round(totalCapShare).toLocaleString('vi-VN')}</td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono">{Math.round(totalDebtDeduction).toLocaleString('vi-VN')}</td>
                  <td className="border border-slate-300 py-2 px-2 text-right font-mono text-emerald-900">{Math.round(totalNetCash + totalReinvest).toLocaleString('vi-VN')}</td>
                  <td className="border border-slate-300 py-2 px-2"></td>
                </tr>
              </tbody>
            </table>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] break-words whitespace-normal">
              <strong>Tổng thặng dư phân phối cho xã viên bằng chữ: </strong>
              <em className="font-semibold text-slate-900 capitalize">{numberToVietnameseWords(Math.round(totalAllocated))}</em>
            </div>

            {/* 3 Signatures */}
            <div className="grid grid-cols-3 text-center pt-5 text-[11px] text-slate-700 break-inside-avoid">
              <div>
                <p className="font-bold text-slate-800">Người lập biểu (Kế toán trưởng)</p>
                <p className="text-[10px] text-slate-400 italic">(Ký, ghi rõ họ tên)</p>
                <div className="h-14"></div>
              </div>
              <div>
                <p className="font-bold text-slate-800">Trưởng Ban Kiểm soát</p>
                <p className="text-[10px] text-slate-400 italic">(Ký, ghi rõ họ tên)</p>
                <div className="h-14"></div>
              </div>
              <div>
                <p className="font-bold text-slate-800">Chủ tịch HĐQT / Giám đốc HTX</p>
                <p className="text-[10px] text-slate-400 italic">(Ký tên, đóng dấu)</p>
                <div className="h-14"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
