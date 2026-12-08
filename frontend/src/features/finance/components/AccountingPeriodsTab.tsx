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
} from 'lucide-react';
import { AccountingPeriodRecord } from '@/services/financeApi';

interface AccountingPeriodsTabProps {
  periods: AccountingPeriodRecord[];
  isLoading: boolean;
  error?: unknown;
  canClosePeriod: boolean;
  onOpenPeriod: (payload: { period_code: string; start_date: string; end_date: string }) => void;
  onClosePeriod: (id: string) => void;
  onViewCashbookPeriod: (periodId: string) => void;
  isSubmitting?: boolean;
  onRetry?: () => void;
}

export const AccountingPeriodsTab: React.FC<AccountingPeriodsTabProps> = ({
  periods,
  isLoading,
  error,
  canClosePeriod,
  onOpenPeriod,
  onClosePeriod,
  onViewCashbookPeriod,
  isSubmitting = false,
  onRetry,
}) => {
  const currentYear = new Date().getFullYear();
  const [periodCode, setPeriodCode] = useState(`${currentYear}-Q${Math.floor(new Date().getMonth() / 3) + 1}`);
  const [startDate, setStartDate] = useState(`${currentYear}-01-01`);
  const [endDate, setEndDate] = useState(`${currentYear}-03-31`);
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodCode.trim() || !startDate || !endDate) return;
    onOpenPeriod({
      period_code: periodCode.trim().toUpperCase(),
      start_date: startDate,
      end_date: endDate,
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden space-y-0">
      {/* Top Info + Open Period Form */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-emerald-600" />
              Quản lý Kỳ Kế Toán &amp; Khóa Sổ Cuối Kỳ (TT 71/2024/TT-BTC)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Khi kỳ kế toán đã chuyển sang trạng thái <strong>Đã khóa sổ (CLOSED)</strong>, mọi thao tác lập/sửa/ghi sổ chứng từ phát sinh trong khoảng ngày đó sẽ bị hệ thống chặn tự động để bảo toàn số liệu BCTC.
            </p>
          </div>
          {!canClosePeriod && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
              <ShieldAlert className="w-3.5 h-3.5" /> Chế độ chỉ xem (Cần quyền Kế toán / Giám đốc HTX)
            </span>
          )}
        </div>

        {canClosePeriod && (
          <form
            onSubmit={handleSubmit}
            className="flex flex-wrap items-end gap-2.5 bg-white p-3 rounded-xl border border-slate-200"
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
                placeholder="VD: 2025-Q1"
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 w-36 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Từ ngày *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 outline-none focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Đến ngày *
              </label>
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
                <th className="py-3 px-4">Ngày Bắt Đầu</th>
                <th className="py-3 px-4">Ngày Kết Thúc</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4">Thời Điểm Khóa Sổ</th>
                <th className="py-3 px-4 text-center">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {periods.map((period) => {
                const isClosed = period.status === 'CLOSED';
                const isConfirming = confirmCloseId === period.id;
                return (
                  <tr key={period.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono font-black text-slate-900">
                      {period.period_code}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{period.start_date}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{period.end_date}</td>
                    <td className="py-3 px-4">
                      {isClosed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                          <Lock className="w-3 h-3" /> Đã khóa sổ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <Unlock className="w-3 h-3" /> Đang mở (OPEN)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                      {period.closed_at ? period.closed_at.slice(0, 16).replace('T', ' ') : '—'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onViewCashbookPeriod(period.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" /> Xem Sổ Quỹ Kỳ Này
                        </button>
                        {!isClosed && canClosePeriod && !isConfirming && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => setConfirmCloseId(period.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Lock className="w-3 h-3" /> Khóa sổ
                          </button>
                        )}
                        {!isClosed && canClosePeriod && isConfirming && (
                          <div className="inline-flex items-center gap-1.5 bg-rose-50 px-2 py-1 rounded-lg border border-rose-300">
                            <span className="text-[10.5px] font-bold text-rose-800">
                              Chắc chắn khóa?
                            </span>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => {
                                onClosePeriod(period.id);
                                setConfirmCloseId(null);
                              }}
                              className="px-2 py-0.5 bg-rose-600 text-white rounded text-[10.5px] font-bold cursor-pointer"
                            >
                              Xác nhận
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCloseId(null)}
                              className="px-2 py-0.5 bg-white text-slate-700 border border-slate-300 rounded text-[10.5px] font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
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
    </div>
  );
};
