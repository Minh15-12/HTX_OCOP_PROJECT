import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookMarked,
  Landmark,
  FileSpreadsheet,
  Download,
  Printer,
  Sprout,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { financeApi, AccountingPeriodRecord } from '@/services/financeApi';
import { CropSeason } from '@/services/cropSeasonApi';
import { Member } from '@/types/memberTypes';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';
import { getVietnamDateString } from '@/utils/formatters';
import { CashBankBookView } from './books/CashBankBookView';
import { AccountLedgerView } from './books/AccountLedgerView';
import { SeasonFinancialView } from './books/SeasonFinancialView';

interface AccountingBooksTabProps {
  periods: AccountingPeriodRecord[];
  seasons: CropSeason[];
  members: Member[];
}

type BookSubTab = 'cash_bank' | 'account_ledger' | 'season_financial';

export const AccountingBooksTab: React.FC<AccountingBooksTabProps> = ({
  periods,
  seasons,
  members,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);
  const [subTab, setSubTab] = useState<BookSubTab>('cash_bank');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Filters
  const [fundChannel, setFundChannel] = useState<'CASH_111' | 'BANK_112'>('CASH_111');
  const [accountCode, setAccountCode] = useState<string>('111');
  const [memberId, setMemberId] = useState<string>('');
  const [year, setYear] = useState<number | ''>(2026);
  const [periodId, setPeriodId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [seasonId, setSeasonId] = useState<string>('');

  const timeParams = {
    year: periodId || dateFrom || dateTo ? '' : year,
    accounting_period_id: periodId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  };

  const cashBookQuery = useQuery({
    queryKey: ['accountingBooks', 'cashBook', fundChannel, timeParams],
    queryFn: () => financeApi.getCashBookLedger({ fund_channel: fundChannel, ...timeParams }),
    enabled: subTab === 'cash_bank',
  });

  const accountLedgerQuery = useQuery({
    queryKey: ['accountingBooks', 'accountLedger', accountCode, memberId, timeParams],
    queryFn: () =>
      financeApi.getAccountLedger({
        account_code: accountCode,
        member_id: memberId || undefined,
        ...timeParams,
      }),
    enabled: subTab === 'account_ledger',
  });

  const seasonFinancialQuery = useQuery({
    queryKey: ['accountingBooks', 'seasonFinancial', seasonId],
    queryFn: () =>
      financeApi.getSeasonFinancialSummary({
        crop_season_id: seasonId || undefined,
      }),
    enabled: subTab === 'season_financial',
  });

  const coopName = activeCooperative?.legal_name || 'HỢP TÁC XÃ NÔNG NGHIỆP';

  const handleExportPdf = async () => {
    if (!printRef.current) return;
    try {
      setIsExportingPdf(true);
      const prefix =
        subTab === 'cash_bank'
          ? fundChannel === 'BANK_112'
            ? 'so_tien_gui_S07'
            : 'so_quy_S05'
          : subTab === 'account_ledger'
          ? `so_chi_tiet_TK_${accountCode}`
          : 'bao_cao_tai_chinh_mua_vu';
      await exportPdfFromElement(printRef.current, `${prefix}_${getVietnamDateString()}`, {
        orientation: 'landscape',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (subTab === 'cash_bank' && cashBookQuery.data) {
      const d = cashBookQuery.data;
      const rows: unknown[][] = [
        ['HỢP TÁC XÃ', coopName],
        ['SỔ KẾ TOÁN', `${d.book_name} (${d.book_code})`],
        ['KỲ DỮ LIỆU', `${d.date_from || 'Đầu kỳ'} → ${d.date_to || 'Hiện tại'}`],
        ['ĐỐI CHIẾU SỔ CÁI', `Sổ quỹ: ${d.closing_balance} | Sổ cái TK ${d.account_code}: ${d.gl_closing_balance} | Lệch: ${d.reconciliation_diff}`],
        [],
        ['Ngày ghi sổ', 'Số phiếu Thu', 'Số phiếu Chi', 'Đối tác', 'Diễn giải', 'TK đối ứng', 'Thu (VNĐ)', 'Chi (VNĐ)', 'Tồn lũy kế (VNĐ)'],
        ['', '', '', '', 'Số dư đầu kỳ chuyển sang', '', '', '', d.opening_balance],
        ...d.entries.map((r) => [
          r.transaction_date,
          r.receipt_voucher || '',
          r.payment_voucher || '',
          r.payer_payee,
          r.description || r.category,
          r.contra_accounts.join(', '),
          r.receipt_amount,
          r.payment_amount,
          r.running_balance,
        ]),
        ['', '', '', '', 'CỘNG PHÁT SINH & TỒN CUỐI KỲ', '', d.total_receipt, d.total_payment, d.closing_balance],
      ];
      await exportSheetsToExcel(
        [{ name: d.book_code, rows, colWidths: [14, 18, 18, 24, 34, 14, 18, 18, 20] }],
        `${d.book_code}_${getVietnamDateString()}.xlsx`
      );
      return;
    }

    if (subTab === 'account_ledger' && accountLedgerQuery.data) {
      const d = accountLedgerQuery.data;
      const rows: unknown[][] = [
        ['HỢP TÁC XÃ', coopName],
        ['SỔ CHI TIẾT TÀI KHOẢN', `TK ${d.account.account_code} - ${d.account.account_name}`],
        ['KỲ DỮ LIỆU', `${d.date_from || 'Đầu kỳ'} → ${d.date_to || 'Hiện tại'}`],
        [],
        ['Ngày ghi sổ', 'Số bút toán', 'Diễn giải', 'TK đối ứng', 'Đối tượng', 'Phát sinh Nợ', 'Phát sinh Có', 'Dư Nợ', 'Dư Có'],
        ['', '', 'Số dư đầu kỳ', '', '', '', '', d.opening_debit, d.opening_credit],
        ...d.entries.map((r) => [
          r.posting_date,
          r.entry_number,
          r.description,
          r.contra_accounts.join(', '),
          r.member_name || (r.partner_scope === 'INTERNAL_MEMBER' ? 'Nội bộ HTX' : 'Ngoài HTX'),
          r.debit_amount,
          r.credit_amount,
          r.running_debit,
          r.running_credit,
        ]),
        ['', '', 'CỘNG PHÁT SINH & SỐ DƯ CUỐI KỲ', '', '', d.period_debit, d.period_credit, d.closing_debit, d.closing_credit],
      ];
      await exportSheetsToExcel(
        [{ name: `TK_${d.account.account_code}`, rows, colWidths: [14, 20, 36, 14, 22, 16, 16, 16, 16] }],
        `so_chi_tiet_TK_${d.account.account_code}_${getVietnamDateString()}.xlsx`
      );
      return;
    }

    if (subTab === 'season_financial' && seasonFinancialQuery.data) {
      const d = seasonFinancialQuery.data;
      const rows: unknown[][] = [
        ['HỢP TÁC XÃ', coopName],
        ['BÁO CÁO', 'BÁO CÁO TÀI CHÍNH TỔNG HỢP MÙA VỤ'],
        [],
        ['Mùa vụ', 'Nông sản', 'Trạng thái', 'Đã chốt/Tổng đợt', 'Loại A (kg)', 'Loại B (kg)', 'Giá trị thu mua', 'Phí dịch vụ HTX', 'Cấn trừ nợ 136', 'Thực chi TM (111)', 'Thực chi NH (112)', 'Phải trả (336)', 'Dư nợ còn tồn'],
        ...d.seasons.map((s) => [
          s.season_name,
          s.crop,
          s.status,
          `${s.settled_harvests}/${s.total_harvests}`,
          s.total_grade_a_kg,
          s.total_grade_b_kg,
          s.gross_produce_value,
          s.service_fee,
          s.debt_offset,
          s.net_payout_cash,
          s.net_payout_bank,
          s.net_payout_payable_336,
          s.receivable_outstanding,
        ]),
      ];
      await exportSheetsToExcel(
        [{ name: 'Tai_Chinh_Mua_Vu', rows, colWidths: [30, 20, 12, 14, 14, 14, 18, 16, 18, 18, 18, 16, 18] }],
        `bao_cao_tai_chinh_mua_vu_${getVietnamDateString()}.xlsx`
      );
    }
  };

  const activeError =
    subTab === 'cash_bank'
      ? cashBookQuery.error
      : subTab === 'account_ledger'
      ? accountLedgerQuery.error
      : seasonFinancialQuery.error;

  const bookTitle =
    subTab === 'cash_bank'
      ? cashBookQuery.data?.book_name ||
        (fundChannel === 'BANK_112'
          ? 'Sổ Tiền gửi Ngân hàng (Mẫu S07-HTX — TK 112)'
          : 'Sổ Quỹ Tiền mặt (Mẫu S05-HTX — TK 111)')
      : subTab === 'account_ledger'
      ? `Sổ Chi Tiết Tài Khoản TK ${accountCode}${
          accountLedgerQuery.data?.account.account_name
            ? ` — ${accountLedgerQuery.data.account.account_name}`
            : ''
        }`
      : 'Báo Cáo Tài Chính Tổng Hợp Mùa Vụ';

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #printable-accounting-book, #printable-accounting-book * { visibility: visible; }
          #printable-accounting-book {
            position: static !important;
            width: 100%;
            border: none !important;
            box-shadow: none !important;
            background: white !important;
          }
          #printable-accounting-book thead { display: table-header-group; }
        }
      `}</style>

      {/* Sub-tabs & Export Bar */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap gap-1.5 bg-slate-200/70 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setSubTab('cash_bank')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition ${
                subTab === 'cash_bank' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" /> Sổ Quỹ S05 / Tiền Gửi S07
            </button>
            <button
              type="button"
              onClick={() => setSubTab('account_ledger')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition ${
                subTab === 'account_ledger' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" /> Sổ Chi Tiết Tài Khoản
            </button>
            <button
              type="button"
              onClick={() => setSubTab('season_financial')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition ${
                subTab === 'season_financial' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sprout className="w-3.5 h-3.5" /> Báo Cáo Tài Chính Mùa Vụ
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Xuất Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={handleExportPdf}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl text-blue-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Tải PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> In trực tiếp
            </button>
          </div>
        </div>

        {/* Dynamic Filter Controls per Sub-tab */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 text-xs">
          {subTab === 'cash_bank' && (
            <select
              value={fundChannel}
              onChange={(e) => setFundChannel(e.target.value as 'CASH_111' | 'BANK_112')}
              className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-bold text-emerald-800 cursor-pointer"
            >
              <option value="CASH_111">Sổ Quỹ Tiền Mặt — Mẫu S05-HTX (TK 111)</option>
              <option value="BANK_112">Sổ Tiền Gửi Ngân Hàng — Mẫu S07-HTX (TK 112)</option>
            </select>
          )}

          {subTab === 'account_ledger' && (
            <>
              <select
                value={accountCode}
                onChange={(e) => setAccountCode(e.target.value)}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-bold text-emerald-800 cursor-pointer"
              >
                {(accountLedgerQuery.data?.accounts || [
                  { account_code: '111', account_name: 'Tiền mặt' },
                  { account_code: '112', account_name: 'Tiền gửi ngân hàng' },
                  { account_code: '131', account_name: 'Phải thu khách hàng' },
                  { account_code: '136', account_name: 'Phải thu nội bộ & xã viên' },
                  { account_code: '152', account_name: 'Nguyên vật liệu nông nghiệp' },
                  { account_code: '331', account_name: 'Phải trả nhà cung cấp' },
                  { account_code: '336', account_name: 'Phải trả nội bộ & xã viên' },
                  { account_code: '411', account_name: 'Vốn góp điều lệ' },
                  { account_code: '421', account_name: 'Thặng dư chưa phân phối' },
                  { account_code: '511', account_name: 'Doanh thu bán hàng & dịch vụ' },
                  { account_code: '632', account_name: 'Giá vốn hàng bán' },
                  { account_code: '642', account_name: 'Chi phí quản lý HTX' },
                  { account_code: '911', account_name: 'Xác định kết quả hoạt động' },
                ]).map((acc) => (
                  <option key={acc.account_code} value={acc.account_code}>
                    TK {acc.account_code} — {acc.account_name}
                  </option>
                ))}
              </select>

              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">Tất cả đối tượng / xã viên</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </>
          )}

          {subTab !== 'season_financial' ? (
            <>
              <select
                value={year}
                onChange={(e) => {
                  setYear(e.target.value ? Number(e.target.value) : '');
                  setPeriodId('');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">Toàn thời gian</option>
                <option value={2026}>Năm 2026</option>
                <option value={2025}>Năm 2025</option>
                <option value={2024}>Năm 2024</option>
                <option value={2023}>Năm 2023</option>
              </select>

              <select
                value={periodId}
                onChange={(e) => {
                  setPeriodId(e.target.value);
                  setDateFrom('');
                  setDateTo('');
                }}
                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">Theo kỳ kế toán...</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.period_code} ({p.start_date} → {p.end_date})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-slate-400">Từ:</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPeriodId('');
                  }}
                  className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs"
                />
                <span className="text-slate-400">Đến:</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPeriodId('');
                  }}
                  className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </>
          ) : (
            <select
              value={seasonId}
              onChange={(e) => setSeasonId(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-bold text-emerald-800 cursor-pointer"
            >
              <option value="">Tất cả các mùa vụ của HTX</option>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.crop}) — {s.status}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {Boolean(activeError) && (
        <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800 font-bold">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Không thể tải dữ liệu sổ kế toán từ máy chủ. Vui lòng thử lại.</span>
        </div>
      )}

      {/* Printable Book Container */}
      <div
        ref={printRef}
        id="printable-accounting-book"
        data-pdf-container="true"
        className="p-5 space-y-4 break-words whitespace-normal"
      >
        <div className="flex flex-wrap items-start justify-between border-b border-slate-200 pb-3 gap-2">
          <div>
            <div className="font-black text-slate-900 uppercase text-xs">{coopName}</div>
            {activeCooperative?.tax_code && (
              <div className="text-[11px] text-slate-500">MST: {activeCooperative.tax_code}</div>
            )}
            <h3 className="text-base font-black text-slate-900 mt-1">{bookTitle}</h3>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            <div className="font-bold text-slate-700">Chế độ kế toán HTX — Thông tư 71/2024/TT-BTC</div>
            <div>Ngày xuất biểu: {getVietnamDateString()}</div>
          </div>
        </div>

        {subTab === 'cash_bank' && (
          <CashBankBookView data={cashBookQuery.data} isLoading={cashBookQuery.isLoading} />
        )}
        {subTab === 'account_ledger' && (
          <AccountLedgerView data={accountLedgerQuery.data} isLoading={accountLedgerQuery.isLoading} />
        )}
        {subTab === 'season_financial' && (
          <SeasonFinancialView
            data={seasonFinancialQuery.data}
            isLoading={seasonFinancialQuery.isLoading}
          />
        )}
      </div>
    </div>
  );
};
