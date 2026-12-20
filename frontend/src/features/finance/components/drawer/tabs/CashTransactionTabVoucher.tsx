import React, { useRef, useState } from 'react';
import { Printer, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { CashTransaction } from '@/services/financeApi';
import { numberToVietnameseWords } from '@/utils/formatters';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { resolveTransactionDoubleEntry } from '../../../utils/accountingEntryHelper';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface CashTransactionTabVoucherProps {
  transaction: CashTransaction;
}

export const CashTransactionTabVoucher: React.FC<CashTransactionTabVoucherProps> = ({
  transaction,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const voucherRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const isIncome = transaction.transactionType === 'INCOME';
  const dateObj = new Date(transaction.transactionDate);
  const day = dateObj.getDate() || 1;
  const month = dateObj.getMonth() + 1 || 1;
  const year = dateObj.getFullYear() || new Date().getFullYear();

  const coopName =
    transaction.cooperativeName ||
    activeCooperative?.legal_name ||
    activeCooperative?.short_name ||
    'HỢP TÁC XÃ';
  const coopTaxCode = activeCooperative?.tax_code || '';
  const coopAddress = activeCooperative?.address || '';
  const voucherFormCode = isIncome ? '01-TT' : '02-TT';
  const isCash111 = transaction.fundChannel !== 'BANK_112';
  const doubleEntry = resolveTransactionDoubleEntry(transaction);
  const debitAcc = doubleEntry.debitSummary.replace(/TK /g, '');
  const creditAcc = doubleEntry.creditSummary.replace(/TK /g, '');

  const handleExportPdf = async () => {
    if (!voucherRef.current) return;
    try {
      setIsExportingPdf(true);
      await exportPdfFromElement(
        voucherRef.current,
        `chung_tu_${transaction.voucherNumber}_${transaction.transactionDate}`,
        { orientation: 'portrait' }
      );
    } catch (err) {
      console.error('Lỗi xuất PDF phiếu thu/chi:', err);
      alert('Không thể tạo PDF tự động. Vui lòng chọn "In trực tiếp" -> "Lưu dưới dạng PDF".');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    const rows = [
      ['ĐƠN VỊ', coopName],
      ['MÃ SỐ THUẾ', coopTaxCode],
      ['ĐỊA CHỈ', coopAddress],
      ['CĂN CỨ CHẾ ĐỘ KẾ TOÁN', `Mẫu số ${voucherFormCode} - Thông tư 71/2024/TT-BTC`],
      [],
      [isIncome ? 'PHIẾU THU' : 'PHIẾU CHI', `Số: ${transaction.voucherNumber}`],
      ['Ngày chứng từ', `${day}/${month}/${year}`],
      ['Tài khoản Nợ / Có', `Nợ TK ${debitAcc} | Có TK ${creditAcc}`],
      [],
      [isIncome ? 'Họ tên người nộp tiền' : 'Họ tên người nhận tiền', transaction.personName],
      ['Hạng mục / Khoản mục', transaction.category],
      ['Kênh quỹ', isCash111 ? 'Tiền mặt (TK 111)' : 'Ngân hàng (TK 112)'],
      ['Lý do / Diễn giải', transaction.description || '—'],
      ['Số tiền (VNĐ)', transaction.amount],
      ['Bằng chữ', numberToVietnameseWords(transaction.amount)],
      ['Trạng thái chứng từ', transaction.status],
    ];
    await exportSheetsToExcel(
      [
        {
          name: isIncome ? 'Phieu_Thu' : 'Phieu_Chi',
          rows,
          colWidths: [30, 48],
        },
      ],
      `${transaction.voucherNumber}.xlsx`
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          Mẫu {voucherFormCode} (TT 71/2024/TT-BTC)
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-[11px] rounded-xl cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Excel
          </button>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-[11px] rounded-xl cursor-pointer disabled:opacity-50"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Tải PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] rounded-xl cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            In trực tiếp
          </button>
        </div>
      </div>

      {/* Printable Standard Accounting Voucher (TT 71/2024/TT-BTC) */}
      <div
        ref={voucherRef}
        className="bg-white border-2 border-slate-800 rounded-xl p-6 text-slate-900 font-serif text-xs shadow-sm space-y-4 break-words whitespace-normal print:border-black print:shadow-none break-inside-avoid"
      >
        <div className="flex justify-between items-start gap-4 border-b border-slate-300 pb-3">
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="font-bold text-slate-900 uppercase text-xs break-words whitespace-normal">
              {coopName}
            </div>
            {coopTaxCode && (
              <div className="text-[11px] text-slate-600 font-sans">MST: {coopTaxCode}</div>
            )}
            {coopAddress && (
              <div className="text-[11px] text-slate-600 font-sans break-words whitespace-normal">
                Địa chỉ: {coopAddress}
              </div>
            )}
          </div>
          <div className="text-center font-sans shrink-0">
            <div className="font-bold text-[11px]">Mẫu số {voucherFormCode}</div>
            <div className="text-[9.5px] text-slate-500">
              (Ban hành kèm theo TT số 71/2024/TT-BTC của BTC)
            </div>
          </div>
        </div>

        <div className="text-center space-y-1 py-1">
          <h4 className="text-lg font-black uppercase tracking-wider font-sans">
            {isIncome ? 'PHIẾU THU' : 'PHIẾU CHI'}
          </h4>
          <p className="italic text-[11.5px]">
            Ngày {day} tháng {month} năm {year}
          </p>
          <div className="text-[11px] font-mono text-slate-600 space-x-3 pt-1">
            <span>
              Số: <strong className="text-slate-900">{transaction.voucherNumber}</strong>
            </span>
            <span>|</span>
            <span>Nợ TK: {debitAcc}</span>
            <span>/</span>
            <span>Có TK: {creditAcc}</span>
          </div>
        </div>

        <div className="space-y-2.5 text-xs pt-2 font-sans break-words whitespace-normal">
          <div className="flex items-start gap-2">
            <span className="shrink-0 text-slate-600">
              {isIncome ? 'Họ và tên người nộp tiền:' : 'Họ và tên người nhận tiền:'}
            </span>
            <span className="font-bold border-b border-dotted border-slate-400 flex-1 pb-0.5 break-words whitespace-normal">
              {transaction.personName}
            </span>
          </div>

          <div className="flex items-start gap-2">
            <span className="shrink-0 text-slate-600">
              {isIncome ? 'Lý do nộp:' : 'Lý do chi:'}
            </span>
            <span className="font-medium border-b border-dotted border-slate-400 flex-1 pb-0.5 break-words whitespace-normal">
              {transaction.category} {transaction.description ? `– ${transaction.description}` : ''}
            </span>
          </div>

          <div className="flex items-start gap-2">
            <span className="shrink-0 text-slate-600">Số tiền:</span>
            <span className="font-mono font-black text-slate-900 border-b border-dotted border-slate-400 flex-1 pb-0.5">
              {money(transaction.amount)}
            </span>
          </div>

          <div className="flex items-start gap-2">
            <span className="shrink-0 text-slate-600">(Viết bằng chữ):</span>
            <span className="italic font-semibold border-b border-dotted border-slate-400 flex-1 pb-0.5 break-words whitespace-normal">
              {numberToVietnameseWords(transaction.amount)}
            </span>
          </div>

          <div className="flex items-start gap-2">
            <span className="shrink-0 text-slate-600">Kênh quỹ thanh toán:</span>
            <span className="font-medium border-b border-dotted border-slate-400 flex-1 pb-0.5">
              {isCash111 ? 'Quỹ Tiền mặt tại HTX (TK 111)' : 'Tài khoản Ngân hàng HTX (TK 112)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-sans pt-6 pb-8">
          <div>
            <p className="font-bold">Giám đốc HTX</p>
            <p className="text-[9.5px] text-slate-400 italic">(Ký, họ tên, đóng dấu)</p>
          </div>
          <div>
            <p className="font-bold">Kế toán trưởng</p>
            <p className="text-[9.5px] text-slate-400 italic">(Ký, họ tên)</p>
          </div>
          <div>
            <p className="font-bold">Thủ quỹ</p>
            <p className="text-[9.5px] text-slate-400 italic">(Ký, họ tên)</p>
          </div>
          <div>
            <p className="font-bold">{isIncome ? 'Người nộp tiền' : 'Người nhận tiền'}</p>
            <p className="text-[9.5px] text-slate-400 italic">(Ký, họ tên)</p>
          </div>
        </div>
      </div>
    </div>
  );
};
