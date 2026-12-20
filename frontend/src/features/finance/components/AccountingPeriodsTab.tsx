import React, { useState } from 'react';
import {
  CalendarCheck,
  Lock,
  Unlock,
  Plus,
  ExternalLink,
  AlertCircle,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Scale,
  Archive,
  Download,
  Calculator,
} from 'lucide-react';
import {
  AccountingPeriodRecord,
  financeApi,
  PreCloseChecklistResult,
  PeriodBalancesResult,
} from '@/services/financeApi';
import {
  PreCloseChecklistModal,
  PeriodBalancesModal,
  ReopenPeriodModal,
} from './PeriodGovernanceModals';

interface AccountingPeriodsTabProps {
  periods: AccountingPeriodRecord[];
  isLoading: boolean;
  error?: unknown;
  canClosePeriod: boolean;
  canReopenPeriod?: boolean;
  onOpenPeriod: (payload: { period_code: string; start_date: string; end_date: string }) => void;
  onClosePeriod: (id: string) => Promise<any> | void;
  onReopenPeriod?: (id: string, reason: string) => Promise<any> | void;
  onYearEndClose?: (year: number) => Promise<any> | void;
  onArchivePeriod?: (id: string) => Promise<any> | void;
  onViewCashbookPeriod: (periodId: string) => void;
  isSubmitting?: boolean;
  onRetry?: () => void;
}

export const AccountingPeriodsTab: React.FC<AccountingPeriodsTabProps> = ({
  periods,
  isLoading,
  error,
  canClosePeriod,
  canReopenPeriod = false,
  onOpenPeriod,
  onClosePeriod,
  onReopenPeriod,
  onYearEndClose,
  onArchivePeriod,
  onViewCashbookPeriod,
  isSubmitting = false,
  onRetry,
}) => {
  const currentYear = new Date().getFullYear();
  const [periodCode, setPeriodCode] = useState(`${currentYear + 1}-Q1`);
  const [startDate, setStartDate] = useState(`${currentYear + 1}-01-01`);
  const [endDate, setEndDate] = useState(`${currentYear + 1}-03-31`);
  const [closingYear, setClosingYear] = useState<number>(currentYear);

  // Pre-close checklist modal state
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [checklistData, setChecklistData] = useState<PreCloseChecklistResult | null>(null);
  const [checklistError, setChecklistError] = useState<string | null>(null);

  // Sealed balances S05-HTX modal state
  const [balancesOpen, setBalancesOpen] = useState(false);
  const [balancesLoading, setBalancesLoading] = useState(false);
  const [balancesData, setBalancesData] = useState<PeriodBalancesResult | null>(null);
  const [balancesError, setBalancesError] = useState<string | null>(null);

  // Reopen & Archive states
  const [reopenTarget, setReopenTarget] = useState<AccountingPeriodRecord | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodCode.trim() || !startDate || !endDate) return;
    onOpenPeriod({
      period_code: periodCode.trim().toUpperCase(),
      start_date: startDate,
      end_date: endDate,
    });
  };

  const handleOpenPreClose = async (periodId: string) => {
    setChecklistOpen(true);
    setChecklistLoading(true);
    setChecklistError(null);
    setChecklistData(null);
    try {
      const res = await financeApi.getPreCloseCheck(periodId);
      setChecklistData(res);
    } catch (err: any) {
      setChecklistError(err?.response?.data?.message || err?.message || 'Không thể kiểm tra tiền khóa sổ');
    } finally {
      setChecklistLoading(false);
    }
  };

  const handleConfirmClose = async (periodId: string) => {
    await onClosePeriod(periodId);
    setChecklistOpen(false);
  };

  const handleOpenBalances = async (periodId: string) => {
    setBalancesOpen(true);
    setBalancesLoading(true);
    setBalancesError(null);
    setBalancesData(null);
    try {
      const res = await financeApi.getPeriodBalances(periodId);
      setBalancesData(res);
    } catch (err: any) {
      setBalancesError(err?.response?.data?.message || err?.message || 'Không thể tải bảng cân đối số dư');
    } finally {
      setBalancesLoading(false);
    }
  };

  const handleArchive = async (periodId: string) => {
    if (!onArchivePeriod) return;
    setArchivingId(periodId);
    try {
      await onArchivePeriod(periodId);
    } finally {
      setArchivingId(null);
    }
  };

  const handleDownloadArchive = async (period: AccountingPeriodRecord) => {
    setDownloadingId(period.id);
    try {
      await financeApi.downloadPeriodArchive(period.id, period.period_code);
    } finally {
      setDownloadingId(null);
    }
  };

  const yearOptions = Array.from({ length: 5 }, (_, idx) => currentYear - 3 + idx);

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden space-y-0">
      {/* Top Info + Open Period Form + Year-End Closing 911 */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-emerald-600" />
              Quản lý Kỳ Kế Toán, Niêm Phong Số Dư &amp; Lưu Trữ Niên Độ (TT 71/2024/TT-BTC)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Khóa sổ kỳ chạy tiền kiểm 4 bước, niêm phong Bảng CĐSPS (S05-HTX) bằng <strong>SHA-256</strong> và hỗ trợ đóng gói lưu trữ bất biến lên <strong>MinIO</strong>.
            </p>
          </div>
          {!canClosePeriod && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
              <ShieldAlert className="w-3.5 h-3.5" /> Chế độ chỉ xem (Cần quyền Kế toán / Giám đốc HTX)
            </span>
          )}
        </div>

        {canClosePeriod && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <form
              onSubmit={handleSubmit}
              className="xl:col-span-8 flex flex-wrap items-end gap-2.5 bg-white p-3 rounded-xl border border-slate-200"
            >
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Mã kỳ kế toán *
                </label>
                <input
                  type="text"
                  required
                  value={periodCode}
                  onChange={(e) => setPeriodCode(e.target.value)}
                  placeholder="VD: 2027-Q1"
                  className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 w-32 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Từ ngày *</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 outline-none focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Đến ngày *</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 outline-none focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Mở kỳ kế toán mới
              </button>
            </form>

            {onYearEndClose && (
              <div className="xl:col-span-4 flex flex-wrap items-end justify-between gap-2 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200">
                <div>
                  <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                    Kết chuyển cuối năm (TK 911 → 421)
                  </label>
                  <select
                    value={closingYear}
                    onChange={(e) => setClosingYear(Number(e.target.value))}
                    className="px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-bold text-indigo-900 cursor-pointer"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        Niên độ {y}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onYearEndClose(closingYear)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  Kết chuyển 911
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {Boolean(error) && (
        <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải danh sách kỳ kế toán.</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              Thử lại
            </button>
          )}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
            <span>Đang tải danh sách kỳ kế toán...</span>
          </div>
        ) : periods.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <CalendarCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-600">Chưa có kỳ kế toán nào được mở</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Tạo kỳ kế toán theo Quý hoặc Tháng để theo dõi và khóa sổ cuối kỳ.
            </p>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4">Mã Kỳ</th>
                <th className="py-3 px-4">Khoảng thời gian</th>
                <th className="py-3 px-4">Trạng thái &amp; Niêm phong</th>
                <th className="py-3 px-4">Lưu trữ Sổ sách (MinIO)</th>
                <th className="py-3 px-4 text-center">Thao tác kế toán</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {periods.map((period) => {
                const isClosed = period.status === 'CLOSED';
                const hasArchive = Boolean(period.archive_path);
                return (
                  <tr key={period.id} className="hover:bg-slate-50/80 align-top">
                    <td className="py-3 px-4 font-mono font-black text-slate-900 whitespace-nowrap">
                      {period.period_code}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      <div>{period.start_date} → {period.end_date}</div>
                      {period.closed_at && (
                        <div className="text-[10.5px] text-slate-400 mt-0.5">
                          Khóa lúc: {period.closed_at.slice(0, 16).replace('T', ' ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 space-y-1">
                      <div>
                        {isClosed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                            <Lock className="w-3 h-3" /> Đã khóa sổ
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Unlock className="w-3 h-3" /> Đang mở (OPEN)
                          </span>
                        )}
                      </div>
                      {period.snapshot_hash && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700">
                          <ShieldCheck className="w-3 h-3 shrink-0" />
                          <span>SHA-256: {period.snapshot_hash.slice(0, 12)}…</span>
                        </div>
                      )}
                      {period.reopen_reason && !isClosed && (
                        <div className="text-[10.5px] text-amber-700 break-words whitespace-normal max-w-xs">
                          Mở khóa lại: {period.reopen_reason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[11px]">
                      {hasArchive ? (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[10.5px]">
                            <Archive className="w-3 h-3" /> {(period.archive_disk || 'minio').toUpperCase()}
                          </span>
                          <div className="font-mono text-[10px] text-slate-500">
                            Hash: {period.archive_hash?.slice(0, 12)}…
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Chưa đóng gói</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenBalances(period.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <Scale className="w-3 h-3" /> Số dư S05
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewCashbookPeriod(period.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" /> Sổ quỹ
                        </button>
                        {!isClosed && canClosePeriod && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleOpenPreClose(period.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Lock className="w-3 h-3" /> Tiền kiểm &amp; Khóa sổ
                          </button>
                        )}
                        {isClosed && canClosePeriod && onArchivePeriod && (
                          <button
                            type="button"
                            disabled={archivingId === period.id}
                            onClick={() => handleArchive(period.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {archivingId === period.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Archive className="w-3 h-3" />
                            )}
                            {hasArchive ? 'Đóng gói lại' : 'Đóng gói ZIP'}
                          </button>
                        )}
                        {isClosed && hasArchive && (
                          <button
                            type="button"
                            disabled={downloadingId === period.id}
                            onClick={() => handleDownloadArchive(period)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {downloadingId === period.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            Tải ZIP
                          </button>
                        )}
                        {isClosed && canReopenPeriod && onReopenPeriod && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => setReopenTarget(period)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Unlock className="w-3 h-3" /> Mở khóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <PreCloseChecklistModal
        isOpen={checklistOpen}
        isLoading={checklistLoading}
        checklist={checklistData}
        error={checklistError}
        isClosing={isSubmitting}
        onClose={() => setChecklistOpen(false)}
        onConfirmClose={handleConfirmClose}
      />

      <PeriodBalancesModal
        isOpen={balancesOpen}
        isLoading={balancesLoading}
        data={balancesData}
        error={balancesError}
        onClose={() => setBalancesOpen(false)}
      />

      <ReopenPeriodModal
        period={reopenTarget}
        isSubmitting={isSubmitting}
        onClose={() => setReopenTarget(null)}
        onConfirm={async (id, reason) => {
          if (onReopenPeriod) {
            await onReopenPeriod(id, reason);
          }
          setReopenTarget(null);
        }}
      />
    </div>
  );
};
