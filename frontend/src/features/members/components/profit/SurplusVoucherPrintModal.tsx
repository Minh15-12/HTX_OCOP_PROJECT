import React, { useRef, useState, useEffect } from 'react';
import { Printer, Download, FileSpreadsheet, X, Building2 } from 'lucide-react';
import { SurplusDistributionItem, SurplusDistributionPlan } from '@/types/memberTypes';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { formatDate, getVietnamDateString, numberToVietnameseWords } from '@/utils/formatters';

interface SurplusVoucherPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSurplusItem: SurplusDistributionItem | null;
  surplusPlan: SurplusDistributionPlan;
}

export const SurplusVoucherPrintModal: React.FC<SurplusVoucherPrintModalProps> = ({
  isOpen,
  onClose,
  selectedSurplusItem,
  surplusPlan,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const printContainerRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !selectedSurplusItem) return null;

  const coopName = activeCooperative?.legal_name || activeCooperative?.display_name || 'HỢP TÁC XÃ NÔNG NGHIỆP';
  const coopAddress = activeCooperative?.address || '—';
  const coopTax = activeCooperative?.tax_code || activeCooperative?.cooperative_code || '—';

  const servicePct = surplusPlan.patronage_rebate_rate || 70;
  const capitalPct = Math.max(0, 100 - servicePct);

  const totalAmount = Number(selectedSurplusItem.total_payout_amount || 0);
  const serviceAmount =
    selectedSurplusItem.service_share_amount != null
      ? Number(selectedSurplusItem.service_share_amount)
      : Math.round(totalAmount * (servicePct / 100));
  const capitalAmount =
    selectedSurplusItem.capital_share_amount != null
      ? Number(selectedSurplusItem.capital_share_amount)
      : Math.max(0, totalAmount - serviceAmount);
  const debtDeduction = Number(selectedSurplusItem.debt_deduction || 0);
  const remainingAfterDebt = Math.max(0, totalAmount - debtDeduction);
  const isReinvest = Boolean(selectedSurplusItem.reinvest_as_capital);
  const netCashPayout = isReinvest
    ? 0
    : selectedSurplusItem.net_payout_amount != null
    ? Number(selectedSurplusItem.net_payout_amount)
    : remainingAfterDebt;

  const serviceVolumeVnd = Number(
    selectedSurplusItem.service_usage_snapshot ?? selectedSurplusItem.internal_service_usage_amount ?? 0
  );
  const produceKg = Number(selectedSurplusItem.service_usage_produce_kg ?? 0);

  const voucherCode =
    selectedSurplusItem.payout_voucher_number ||
    selectedSurplusItem.reinvest_certificate_code ||
    `BLTD-${selectedSurplusItem.member_code}-${surplusPlan.fiscal_year}`;

  const payoutMethodLabel = isReinvest
    ? `Tái đầu tư bổ sung vốn điều lệ (TK 411)${selectedSurplusItem.reinvest_certificate_code ? ` — Mã GCN: ${selectedSurplusItem.reinvest_certificate_code}` : ''}`
    : selectedSurplusItem.payout_channel === 'BANK_112'
    ? 'Chuyển khoản ngân hàng (TK 112)'
    : selectedSurplusItem.payout_channel === 'CASH_111'
    ? 'Chi tiền mặt tại quỹ HTX (TK 111)'
    : selectedSurplusItem.payout_channel === 'DEBT_OFFSET_ONLY'
    ? 'Cấn trừ toàn bộ vào công nợ vật tư (TK 136)'
    : 'Chờ xác nhận hình thức chi trả';

  const amountForWords = isReinvest ? remainingAfterDebt : netCashPayout;
  const amountInWords = numberToVietnameseWords(Math.round(amountForWords));

  const handleExportPdf = async () => {
    if (!printContainerRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        printContainerRef.current,
        `bien_lai_thang_du_${selectedSurplusItem.member_code}_${surplusPlan.fiscal_year}.pdf`,
        { margin: [8, 10, 8, 10] }
      );
    } catch (err) {
      console.error('PDF export error:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExportingExcel(true);
      const data = [
        ['HỢP TÁC XÃ', coopName],
        ['MÃ SỐ THUẾ', coopTax],
        ['ĐỊA CHỈ', coopAddress],
        ['CĂN CỨ PHÁP LÝ', 'Điều 83, 84, 85 Luật Hợp tác xã số 17/2023/QH15 & Thông tư 71/2024/TT-BTC'],
        ['NGHỊ QUYẾT ĐHTV', surplusPlan.resolution_number || '—'],
        [],
        ['BIÊN LAI PHÂN PHỐI THẶNG DƯ NIÊN ĐỘ', surplusPlan.fiscal_year],
        ['SỐ HIỆU CHỨNG TỪ', voucherCode],
        ['NGÀY LẬP CHỨNG TỪ', formatDate(getVietnamDateString())],
        [],
        ['THÔNG TIN XÃ VIÊN THỤ HƯỞNG'],
        ['Họ và tên xã viên', selectedSurplusItem.member_name],
        ['Mã số xã viên', selectedSurplusItem.member_code],
        ['Loại thành viên', selectedSurplusItem.member_type === 'LIEN_KET' ? 'Thành viên liên kết' : 'Thành viên chính thức'],
        ['Tổng giá trị giao dịch dịch vụ nội bộ (VNĐ)', serviceVolumeVnd],
        ['Sản lượng nông sản thu mua hợp lệ (kg)', produceKg],
        ['Tổng vốn đã góp (VNĐ)', selectedSurplusItem.capital_contributed || 0],
        [],
        ['CHI TIẾT PHÂN BỔ THẶNG DƯ', 'TỶ LỆ (%)', 'SỐ TIỀN (VNĐ)'],
        ['Thưởng theo Mức độ Sử dụng Dịch vụ (Điều 85 Luật HTX 2023)', `${servicePct}%`, serviceAmount],
        ['Chia thặng dư theo Tỷ lệ Vốn góp', `${capitalPct}%`, capitalAmount],
        ['Tổng thặng dư được phân phối', '100%', totalAmount],
        ['Cấn trừ công nợ vật tư (TK 136)', '', -debtDeduction],
        [isReinvest ? 'KẾT CHUYỂN TÁI ĐẦU TƯ VỐN GÓP (TK 411)' : 'SỐ TIỀN THỰC LĨNH', '', isReinvest ? remainingAfterDebt : netCashPayout],
        ['Bằng chữ', amountInWords, ''],
        [],
        ['Hình thức thanh toán', payoutMethodLabel],
        ['Ghi chú', `Quyết toán thặng dư năm tài chính ${surplusPlan.fiscal_year}`],
      ];

      await exportSheetsToExcel(
        [{ name: 'BienLaiThangDu', rows: data }],
        `bien_lai_thang_du_${selectedSurplusItem.member_code}_${surplusPlan.fiscal_year}.xlsx`
      );
    } catch (err) {
      console.error('Excel export error:', err);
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
        className="relative w-full max-w-2xl overflow-hidden print:overflow-visible rounded-3xl border border-white/40 bg-white shadow-2xl animate-fade-in p-6 space-y-4 my-8 print:shadow-none print:border-none print:max-w-none print:my-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-100 pb-3 print:hidden">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-600" />
              Biên Lai Phân Phối Thặng Dư Cá Nhân
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Căn cứ Điều 83, 84, 85 Luật Hợp tác xã số 17/2023/QH15 &amp; Thông tư 71/2024/TT-BTC
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
            title="Đóng (Escape)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar - Trio Buttons (R-SYS-011) */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-200/80 print:hidden">
          <span className="text-xs font-bold text-slate-600">Đa phương thức In &amp; Tải chứng từ:</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> In Trực Tiếp
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isExportingPdf ? 'Đang tạo PDF...' : 'Tải File PDF (.pdf)'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {isExportingExcel ? 'Đang xuất Excel...' : 'Tải File Excel (.xlsx)'}
            </button>
          </div>
        </div>

        {/* Printable Voucher Content - Anti-Truncation (R-SYS-012) */}
        <div
          ref={printContainerRef}
          data-pdf-container="true"
          className="p-6 border border-slate-200 rounded-2xl bg-white space-y-4 text-xs font-sans text-slate-800 break-words whitespace-normal"
          style={{ minHeight: '420px' }}
        >
          <div className="border-b-2 border-emerald-800 pb-3 text-center space-y-1">
            <h4 className="font-black text-sm uppercase text-slate-900 tracking-wide break-words whitespace-normal">
              {coopName}
            </h4>
            <p className="text-[11px] text-slate-600 break-words whitespace-normal">
              Địa chỉ: {coopAddress} • MST: {coopTax}
            </p>
            <div className="pt-2">
              <h5 className="font-black text-base uppercase text-emerald-800 tracking-tight">
                {isReinvest
                  ? `BIÊN BẢN KẾT CHUYỂN TÁI ĐẦU TƯ THẶNG DƯ NIÊN ĐỘ ${surplusPlan.fiscal_year}`
                  : `BIÊN LAI CHI TRẢ THẶNG DƯ NIÊN ĐỘ ${surplusPlan.fiscal_year}`}
              </h5>
              <p className="text-[11px] text-slate-600 font-mono mt-0.5">
                Số hiệu: <strong>{voucherCode}</strong>
                {surplusPlan.resolution_number ? ` • Căn cứ NQ ĐHTV số: ${surplusPlan.resolution_number}` : ''}
              </p>
              <p className="text-[10px] text-slate-500 italic">
                (Phân bổ theo mức độ sử dụng dịch vụ {servicePct}% và tỷ lệ vốn góp {capitalPct}% theo Luật HTX 17/2023/QH15)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 py-2 border-b border-dashed border-slate-200 text-xs">
            <div className="break-words whitespace-normal">
              <span className="text-slate-500">Xã viên thụ hưởng:</span>{' '}
              <strong className="text-slate-900 font-bold">{selectedSurplusItem.member_name}</strong>
            </div>
            <div>
              <span className="text-slate-500">Mã số xã viên:</span>{' '}
              <strong className="font-mono text-emerald-800">{selectedSurplusItem.member_code}</strong>
            </div>
            <div>
              <span className="text-slate-500">Loại thành viên:</span>{' '}
              <span className="font-medium text-slate-800">
                {selectedSurplusItem.member_type === 'LIEN_KET' ? 'Thành viên liên kết' : 'Thành viên chính thức'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Vốn góp ghi nhận:</span>{' '}
              <span className="font-mono font-bold text-slate-800">
                {Math.round(selectedSurplusItem.capital_contributed || 0).toLocaleString('vi-VN')} ₫
              </span>
            </div>
            <div className="col-span-2 break-words whitespace-normal">
              <span className="text-slate-500">Hình thức thanh toán:</span>{' '}
              <strong className="text-slate-900">{payoutMethodLabel}</strong>
            </div>
          </div>

          <table className="w-full text-left text-xs border border-slate-200 print:overflow-visible">
            <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-700 text-[11px]" style={{ display: 'table-header-group' }}>
              <tr>
                <th className="py-2 px-3">Khoản mục phân bổ</th>
                <th className="py-2 px-3 text-center w-24">Tỷ lệ</th>
                <th className="py-2 px-3 text-right w-36">Số tiền (VNĐ)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              <tr className="break-inside-avoid">
                <td className="py-2 px-3 break-words whitespace-normal">
                  <div className="font-semibold text-slate-800">1. Thưởng theo Mức độ Sử dụng Dịch vụ</div>
                  <div className="text-[10px] text-slate-500">
                    Tổng doanh số giao dịch nội bộ (vật tư &amp; thu mua): <strong>{Math.round(serviceVolumeVnd).toLocaleString('vi-VN')} ₫</strong>
                    {produceKg > 0 ? ` (Sản lượng thu mua: ${produceKg.toLocaleString('vi-VN')} kg)` : ''}
                  </div>
                </td>
                <td className="py-2 px-3 text-center font-mono font-bold text-emerald-700">{servicePct}%</td>
                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                  +{Math.round(serviceAmount).toLocaleString('vi-VN')} ₫
                </td>
              </tr>
              <tr className="break-inside-avoid">
                <td className="py-2 px-3 break-words whitespace-normal">
                  <div className="font-semibold text-slate-800">2. Chia thặng dư theo Tỷ lệ Vốn góp</div>
                  <div className="text-[10px] text-slate-500">
                    Vốn góp tại thời điểm chốt sổ: {Math.round(selectedSurplusItem.capital_contributed || 0).toLocaleString('vi-VN')} ₫
                  </div>
                </td>
                <td className="py-2 px-3 text-center font-mono font-bold text-blue-700">{capitalPct}%</td>
                <td className="py-2 px-3 text-right font-mono font-bold text-blue-800">
                  +{Math.round(capitalAmount).toLocaleString('vi-VN')} ₫
                </td>
              </tr>
              <tr className="bg-slate-50/60 font-bold text-slate-900 break-inside-avoid">
                <td className="py-2 px-3">Tổng thặng dư được phân phối:</td>
                <td className="py-2 px-3 text-center font-mono">100%</td>
                <td className="py-2 px-3 text-right font-mono text-emerald-900">
                  {Math.round(totalAmount).toLocaleString('vi-VN')} ₫
                </td>
              </tr>
              {debtDeduction > 0 && (
                <tr className="text-amber-800 bg-amber-50/40 break-inside-avoid">
                  <td className="py-2 px-3 break-words whitespace-normal" colSpan={2}>
                    <div className="font-bold">3. Khấu trừ công nợ vật tư xã viên (TK 136):</div>
                    <div className="text-[10px] text-amber-700">Theo Quy chế tài chính &amp; Nghị quyết Đại hội thành viên</div>
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                    -{Math.round(debtDeduction).toLocaleString('vi-VN')} ₫
                  </td>
                </tr>
              )}
              {isReinvest ? (
                <>
                  <tr className="bg-emerald-50/80 font-black text-xs text-emerald-950 border-t-2 border-emerald-600 break-inside-avoid">
                    <td className="py-2.5 px-3 break-words whitespace-normal" colSpan={2}>
                      SỐ TIỀN KẾT CHUYỂN TÁI ĐẦU TƯ VÀO VỐN ĐIỀU LỆ (TK 411):
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-sm text-emerald-900">
                      {Math.round(remainingAfterDebt).toLocaleString('vi-VN')} ₫
                    </td>
                  </tr>
                  <tr className="bg-slate-50 text-[11px] text-slate-700 break-inside-avoid">
                    <td className="py-1.5 px-3" colSpan={2}>Số tiền mặt / chuyển khoản thực lĩnh:</td>
                    <td className="py-1.5 px-3 text-right font-mono font-bold">0 ₫</td>
                  </tr>
                </>
              ) : (
                <tr className="bg-emerald-50/80 font-black text-sm text-emerald-950 border-t-2 border-emerald-600 break-inside-avoid">
                  <td className="py-2.5 px-3" colSpan={2}>TỔNG SỐ TIỀN THỰC LĨNH:</td>
                  <td className="py-2.5 px-3 text-right font-mono text-base text-emerald-900">
                    {Math.round(netCashPayout).toLocaleString('vi-VN')} ₫
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 text-[11.5px] text-slate-700 break-words whitespace-normal">
            <span className="font-bold">Số tiền bằng chữ: </span>
            <em className="font-semibold text-slate-900 capitalize">{amountInWords}</em>
          </div>

          <div className="grid grid-cols-3 text-center pt-5 text-[11px] text-slate-700 break-inside-avoid">
            <div>
              <p className="font-bold text-slate-800">Người lập biểu</p>
              <p className="text-[10px] text-slate-400 italic">(Ký, ghi rõ họ tên)</p>
              <div className="h-14"></div>
              <p className="font-semibold text-slate-600">Kế toán HTX</p>
            </div>
            <div>
              <p className="font-bold text-slate-800">Xã viên xác nhận</p>
              <p className="text-[10px] text-slate-400 italic">(Ký, ghi rõ họ tên)</p>
              <div className="h-14"></div>
              <p className="font-semibold text-slate-900 break-words">{selectedSurplusItem.member_name}</p>
            </div>
            <div>
              <p className="font-bold text-slate-800">Giám đốc HTX</p>
              <p className="text-[10px] text-slate-400 italic">(Ký tên, đóng dấu)</p>
              <div className="h-14"></div>
              <p className="font-semibold text-emerald-900">Ban Giám Đốc</p>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Đóng cửa sổ
          </button>
        </div>
      </div>
    </div>
  );
};

export default SurplusVoucherPrintModal;
