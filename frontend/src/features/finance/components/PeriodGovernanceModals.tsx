import React, { useRef, useState } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  Lock,
  Unlock,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  FileSpreadsheet,
  Download,
  Printer,
  AlertTriangle,
} from 'lucide-react';
import {
  AccountingPeriodRecord,
  PreCloseChecklistResult,
  PeriodBalancesResult,
} from '@/services/financeApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement } from '@/utils/pdfExportUtils';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface PreCloseChecklistModalProps {
  isOpen: boolean;
  isLoading: boolean;
  checklist: PreCloseChecklistResult | null;
  error?: string | null;
  isClosing: boolean;
  onClose: () => void;
  onConfirmClose: (periodId: string) => void;
}

export const PreCloseChecklistModal: React.FC<PreCloseChecklistModalProps> = ({
  isOpen,
  isLoading,
  checklist,
  error,
  isClosing,
  onClose,
  onConfirmClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-rose-100 text-rose-700">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Kiểm tra Tiền Khóa Sổ {checklist ? `[${checklist.period_code}]` : ''}
              </h3>
              <p className="text-[11px] text-slate-500">
                Đảm bảo 4 tiêu chí toàn vẹn kế toán TT 71/2024/TT-BTC trước khi niêm phong SHA-256
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Đang chạy 4 tiêu chí đối soát tiền khóa sổ...</span>
          </div>
        ) : error ? (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold">
            {error}
          </div>
        ) : checklist ? (
          <>
            <div className="space-y-2">
              {checklist.checks.map((item) => (
                <div
                  key={item.key}
                  className={`p-3 rounded-xl border text-xs ${
                    item.passed
                      ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50/70 border-rose-200 text-rose-950'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {item.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 flex-1 break-words whitespace-normal">
                      <p className="font-bold">{item.label}</p>
                      <p className="text-[11.5px] opacity-90">{item.message}</p>
                      {!item.passed &&
                        item.key === 'no_unposted_cash_vouchers' &&
                        Array.isArray(item.details) &&
                        item.details.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.details.map((v: any) => (
                              <span
                                key={v.voucher_number}
                                className="px-2 py-0.5 rounded bg-white border border-rose-200 font-mono text-[10.5px] text-rose-800"
                              >
                                {v.voucher_number} ({v.status})
                              </span>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div>
                <span className="text-[10.5px] text-slate-500 font-bold uppercase">
                  Tồn quỹ Tiền mặt (TK 111)
                </span>
                <p className="font-mono font-black text-slate-900 mt-0.5">
                  {money(checklist.summary_preview.cash_111_closing)}
                </p>
              </div>
              <div>
                <span className="text-[10.5px] text-slate-500 font-bold uppercase">
                  Tồn Tiền gửi NH (TK 112)
                </span>
                <p className="font-mono font-black text-slate-900 mt-0.5">
                  {money(checklist.summary_preview.bank_112_closing)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={!checklist.can_close || isClosing}
                onClick={() => onConfirmClose(checklist.period_id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold disabled:opacity-45 cursor-pointer"
              >
                {isClosing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                Xác nhận Khóa Sổ &amp; Niêm Phong SHA-256
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

interface PeriodBalancesModalProps {
  isOpen: boolean;
  isLoading: boolean;
  data: PeriodBalancesResult | null;
  error?: string | null;
  onClose: () => void;
}

export const PeriodBalancesModal: React.FC<PeriodBalancesModalProps> = ({
  isOpen,
  isLoading,
  data,
  error,
  onClose,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const printRef = useRef<HTMLDivElement>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  if (!isOpen) return null;

  const handleExportExcel = async () => {
    if (!data) return;
    const rows: unknown[][] = [
      [activeCooperative?.legal_name || 'HỢP TÁC XÃ'],
      [`BẢNG CÂN ĐỐI SỐ PHÁT SINH TÀI KHOẢN (MẪU S05-HTX / TT 71/2024)`],
      [`Kỳ kế toán: ${data.period_code} (${data.start_date} → ${data.end_date})`, `SHA-256: ${data.snapshot_hash || 'Chưa khóa sổ'}`],
      [],
      [
        'Mã TK',
        'Tên Tài khoản',
        'Dư Đầu Kỳ (Nợ)',
        'Dư Đầu Kỳ (Có)',
        'Phát Sinh (Nợ)',
        'Phát Sinh (Có)',
        'Dư Cuối Kỳ (Nợ)',
        'Dư Cuối Kỳ (Có)',
      ],
      ...data.balances.map((b) => [
        b.account_code,
        b.account_name,
        b.opening_debit,
        b.opening_credit,
        b.period_debit,
        b.period_credit,
        b.closing_debit,
        b.closing_credit,
      ]),
      [
        'TỔNG CỘNG',
        '',
        data.totals.opening_debit,
        data.totals.opening_credit,
        data.totals.period_debit,
        data.totals.period_credit,
        data.totals.closing_debit,
        data.totals.closing_credit,
      ],
    ];
    await exportSheetsToExcel(
      [
        {
          name: 'Bang_Can_Doi_SPS',
          rows,
          colWidths: [10, 38, 18, 18, 18, 18, 18, 18],
        },
      ],
      `bang_can_doi_sps_${data.period_code}.xlsx`
    );
  };

  const handleExportPdf = async () => {
    if (!printRef.current || !data) return;
    try {
      setExportingPdf(true);
      await exportPdfFromElement(
        printRef.current,
        `bang_can_doi_sps_${data.period_code}`,
        { orientation: 'landscape' }
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-5xl w-full p-5 space-y-4 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Bảng Cân Đối Số Phát Sinh Kỳ {data ? `[${data.period_code}]` : ''} (Mẫu S05-HTX)
            </h3>
            <p className="text-[11px] text-slate-500">
              Số dư đầu kỳ, phát sinh Nợ/Có trong kỳ và số dư cuối kỳ niêm phong theo Thông tư 71/2024/TT-BTC
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!data}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Xuất Excel
            </button>
            <button
              type="button"
              disabled={!data || exportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Tải PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> In trực tiếp
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Đang tải bảng cân đối số phát sinh...</span>
          </div>
        ) : error ? (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold">
            {error}
          </div>
        ) : data ? (
          <div ref={printRef} data-pdf-container="true" className="space-y-3 break-words whitespace-normal">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div>
                <p className="font-black text-slate-900 uppercase">
                  {activeCooperative?.legal_name || 'HỢP TÁC XÃ'}
                </p>
                <p className="text-[11px] text-slate-600">
                  Kỳ kế toán: <strong className="font-mono">{data.period_code}</strong> ({data.start_date} → {data.end_date})
                </p>
              </div>
              <div className="text-right">
                {data.hash_verified === true ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                    <ShieldCheck className="w-3.5 h-3.5" /> Niêm phong SHA-256 Toàn vẹn
                  </span>
                ) : data.hash_verified === false ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 font-bold text-[11px]">
                    <ShieldAlert className="w-3.5 h-3.5" /> CẢNH BÁO: Lệch Hash Niêm Phong!
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold text-[11px]">
                    Số liệu tạm tính (Kỳ đang mở)
                  </span>
                )}
                {data.snapshot_hash && (
                  <p className="text-[10px] font-mono text-slate-500 mt-1 break-all">
                    SHA-256: {data.snapshot_hash}
                  </p>
                )}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10.5px]">
                  <tr className="border-b border-slate-200">
                    <th className="py-2.5 px-3">Mã TK</th>
                    <th className="py-2.5 px-3 min-w-[180px]">Tên Tài khoản (TT 71/2024)</th>
                    <th className="py-2.5 px-3 text-right">Đầu kỳ Nợ</th>
                    <th className="py-2.5 px-3 text-right">Đầu kỳ Có</th>
                    <th className="py-2.5 px-3 text-right">Phát sinh Nợ</th>
                    <th className="py-2.5 px-3 text-right">Phát sinh Có</th>
                    <th className="py-2.5 px-3 text-right">Cuối kỳ Nợ</th>
                    <th className="py-2.5 px-3 text-right">Cuối kỳ Có</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.balances.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        Chưa có phát sinh tài khoản trong kỳ này.
                      </td>
                    </tr>
                  ) : (
                    data.balances.map((b) => (
                      <tr key={b.account_code} className="hover:bg-slate-50/70 break-inside-avoid">
                        <td className="py-2 px-3 font-mono font-black text-slate-900 whitespace-nowrap">
                          {b.account_code}
                        </td>
                        <td className="py-2 px-3 text-slate-700 break-words whitespace-normal">
                          {b.account_name}
                        </td>
                        <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                          {b.opening_debit > 0 ? money(b.opening_debit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                          {b.opening_credit > 0 ? money(b.opening_credit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                          {b.period_debit > 0 ? money(b.period_debit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-blue-700 whitespace-nowrap">
                          {b.period_credit > 0 ? money(b.period_credit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {b.closing_debit > 0 ? money(b.closing_debit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {b.closing_credit > 0 ? money(b.closing_credit) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {data.balances.length > 0 && (
                  <tfoot className="bg-slate-100 font-black border-t-2 border-slate-300 text-slate-900">
                    <tr>
                      <td colSpan={2} className="py-2.5 px-3 uppercase">
                        Tổng Cộng Cân Đối
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {money(data.totals.opening_debit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {money(data.totals.opening_credit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-800 whitespace-nowrap">
                        {money(data.totals.period_debit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-blue-800 whitespace-nowrap">
                        {money(data.totals.period_credit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {money(data.totals.closing_debit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {money(data.totals.closing_credit)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

interface ReopenPeriodModalProps {
  period: AccountingPeriodRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (periodId: string, reason: string) => void;
}

export const ReopenPeriodModal: React.FC<ReopenPeriodModalProps> = ({
  period,
  isSubmitting,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  if (!period) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 10) return;
    onConfirm(period.id, reason.trim());
    setReason('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-amber-100 text-amber-800">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Mở Khóa Khẩn Cấp Kỳ [{period.period_code}]
              </h3>
              <p className="text-[11px] text-slate-500">
                Chỉ Chủ tịch HTX / Quản trị hệ thống — Ghi vết kiểm toán SHA-256
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11.5px]">
            Lưu ý: Chỉ có thể mở khóa ngược từ kỳ khóa gần nhất. Bảng niêm phong số dư hiện tại của kỳ này sẽ được giải tỏa để hạch toán bổ sung và niêm phong lại khi khóa sổ.
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Lý do mở khóa bắt buộc (tối thiểu 10 ký tự) *
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Điều chỉnh bút toán khấu trừ công nợ theo biên bản đối chiếu của Ban Kiểm Soát ngày..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting || reason.trim().length < 10}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlock className="w-3.5 h-3.5" />}
              Xác nhận Mở khóa
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
