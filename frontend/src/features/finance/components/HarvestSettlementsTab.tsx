import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Printer,
  Sprout,
  CheckCircle2,
  Plus,
  Search,
  FileSpreadsheet,
  Calendar,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { HarvestSettlementRecord, HarvestSettlementsQuery } from '@/services/financeApi';
import { CropSeason } from '@/services/cropSeasonApi';

const money = (n: number) => (n || 0).toLocaleString('vi-VN') + ' ₫';

interface HarvestSettlementsTabProps {
  settlements: HarvestSettlementRecord[];
  seasons?: CropSeason[];
  filters: HarvestSettlementsQuery;
  onFiltersChange: (next: HarvestSettlementsQuery) => void;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  canManageFinance?: boolean;
  onViewVoucher: (s: HarvestSettlementRecord) => void;
  onOpenNewSettlement: () => void;
}

export const HarvestSettlementsTab: React.FC<HarvestSettlementsTabProps> = ({
  settlements,
  seasons = [],
  filters,
  onFiltersChange,
  isLoading = false,
  error,
  onRetry,
  canManageFinance = true,
  onViewVoucher,
  onOpenNewSettlement,
}) => {
  const [searchLocal, setSearchLocal] = useState(filters.search || '');

  const summary = useMemo(() => {
    let gross = 0;
    let offset = 0;
    let payout = 0;
    let fee = 0;
    settlements.forEach((s) => {
      const g = s.gross_amount ?? ((s.net_payout ?? s.amount) + (s.debt_offset ?? 0) + (s.service_fee ?? 0));
      gross += g;
      offset += s.debt_offset ?? 0;
      payout += s.net_payout ?? s.amount;
      fee += s.service_fee ?? 0;
    });
    return { gross, offset, payout, fee, count: settlements.length };
  }, [settlements]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows = [
      [
        'Số chứng từ',
        'Ngày quyết toán',
        'Xã viên',
        'Mùa vụ',
        'Kênh thanh toán',
        'Giá trị nông sản thô (VNĐ)',
        'Phí dịch vụ HTX (VNĐ)',
        'Cấn trừ nợ vật tư (VNĐ)',
        'Thực nhận chi trả (VNĐ)',
        'Mã công nợ liên kết',
        'Ghi chú',
      ],
      ...settlements.map((s) => {
        const net = s.net_payout ?? s.amount;
        const offset = s.debt_offset ?? 0;
        const fee = s.service_fee ?? 0;
        const gross = s.gross_amount ?? net + offset + fee;
        const channel =
          s.fund_channel === 'BANK_112'
            ? 'Ngân hàng (TK 112)'
            : s.fund_channel === 'PAYABLE_336'
            ? 'Phải trả xã viên (TK 336)'
            : 'Tiền mặt (TK 111)';
        return [
          s.voucher_number,
          s.settlement_date,
          s.member_name,
          s.season_name || '—',
          channel,
          gross,
          fee,
          offset,
          net,
          s.debt_code || '—',
          s.note || '',
        ];
      }),
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 14 },
      { wch: 24 },
      { wch: 22 },
      { wch: 22 },
      { wch: 20 },
      { wch: 18 },
      { wch: 20 },
      { wch: 20 },
      { wch: 16 },
      { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Quyet_Toan_Mua_Vu');
    XLSX.writeFile(wb, `quyet_toan_mua_vu_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-b-2xl shadow-xs overflow-hidden space-y-0">
      {/* Header Banner */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Sprout className="w-4 h-4 text-emerald-600" />
              Nhật ký Quyết toán Sản lượng &amp; Cấn trừ Công nợ (Điều 74 Luật HTX 2023)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tra cứu lịch sử quyết toán theo mùa vụ, năm cũ, xã viên và in lại phiếu quyết toán kèm VietQR.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={settlements.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Xuất Quyết toán (.xlsx)
            </button>
            {canManageFinance && (
              <button
                type="button"
                onClick={onOpenNewSettlement}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Lập Quyết Toán Mới
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-white px-3 py-2 rounded-xl border border-slate-200">
            <span className="text-[10.5px] font-bold uppercase text-slate-400">Tổng giá trị thu mua</span>
            <p className="font-mono font-black text-slate-900 mt-0.5">{money(summary.gross)}</p>
          </div>
          <div className="bg-white px-3 py-2 rounded-xl border border-slate-200">
            <span className="text-[10.5px] font-bold uppercase text-slate-400">Phí dịch vụ HTX</span>
            <p className="font-mono font-bold text-slate-700 mt-0.5">-{money(summary.fee)}</p>
          </div>
          <div className="bg-white px-3 py-2 rounded-xl border border-amber-200">
            <span className="text-[10.5px] font-bold uppercase text-amber-700">Tổng đã cấn trừ nợ</span>
            <p className="font-mono font-black text-amber-700 mt-0.5">-{money(summary.offset)}</p>
          </div>
          <div className="bg-white px-3 py-2 rounded-xl border border-emerald-200">
            <span className="text-[10.5px] font-bold uppercase text-emerald-700">Thực chi trả xã viên</span>
            <p className="font-mono font-black text-emerald-700 mt-0.5">{money(summary.payout)}</p>
          </div>
        </div>

        {/* Server Historical Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/60">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchLocal}
              onChange={(e) => {
                setSearchLocal(e.target.value);
                onFiltersChange({ ...filters, search: e.target.value });
              }}
              placeholder="Tìm theo tên xã viên, số phiếu PC-QT, mã nợ..."
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={filters.crop_season_id || ''}
            onChange={(e) => onFiltersChange({ ...filters, crop_season_id: e.target.value })}
            className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="">Tất cả mùa vụ</option>
            {seasons.map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.season_name || s.name}
              </option>
            ))}
          </select>

          <select
            value={filters.year || ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                year: e.target.value ? Number(e.target.value) : '',
                date_from: '',
                date_to: '',
              })
            }
            className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="">Tất cả các năm</option>
            <option value={2026}>Năm 2026</option>
            <option value={2025}>Năm 2025</option>
            <option value={2024}>Năm 2024</option>
            <option value={2023}>Năm 2023</option>
          </select>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={filters.date_from || ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, year: '', date_from: e.target.value })
              }
              className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
            />
            <span>–</span>
            <input
              type="date"
              value={filters.date_to || ''}
              onChange={(e) =>
                onFiltersChange({ ...filters, year: '', date_to: e.target.value })
              }
              className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 outline-none"
            />
          </div>
        </div>
      </div>

      {Boolean(error) && (
        <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Không thể tải lịch sử quyết toán mùa vụ.</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 bg-white border border-rose-300 rounded-lg font-bold text-rose-700 cursor-pointer"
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
            <span>Đang tải lịch sử quyết toán mùa vụ...</span>
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4">Số Phiếu Chi</th>
                <th className="py-3 px-4">Ngày Quyết toán</th>
                <th className="py-3 px-4">Xã viên / Mùa vụ</th>
                <th className="py-3 px-4">Kênh chi / Mã nợ</th>
                <th className="py-3 px-4 text-right">Giá trị thô</th>
                <th className="py-3 px-4 text-right">Cấn trừ nợ</th>
                <th className="py-3 px-4 text-right font-black text-emerald-800">Thực nhận</th>
                <th className="py-3 px-4 text-center">Trạng thái</th>
                <th className="py-3 px-4 text-center">In &amp; VietQR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {settlements.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Sprout className="w-8 h-8 text-slate-300" />
                      <p className="font-bold text-slate-600">Chưa có đợt quyết toán nào khớp bộ lọc</p>
                      <p className="text-[11.5px] text-slate-400">
                        Bấm "Lập Quyết Toán Mới" để tổng hợp sản lượng KCS và cấn trừ công nợ tự động.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                settlements.map((s) => {
                  const netPayout = s.net_payout ?? s.amount;
                  const debtOffset = s.debt_offset ?? 0;
                  const serviceFee = s.service_fee ?? 0;
                  const grossAmount = s.gross_amount ?? netPayout + debtOffset + serviceFee;

                  return (
                    <tr
                      key={s.id}
                      onClick={() => onViewVoucher(s)}
                      className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {s.voucher_number || 'PC-QT-001'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {s.settlement_date}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{s.member_name}</div>
                        {s.season_name && (
                          <div className="text-[10.5px] text-emerald-700 font-semibold mt-0.5">
                            {s.season_name}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 space-y-0.5">
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-bold ${
                              s.fund_channel === 'BANK_112'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : s.fund_channel === 'PAYABLE_336'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.fund_channel === 'BANK_112'
                              ? 'TK 112 (NH)'
                              : s.fund_channel === 'PAYABLE_336'
                              ? 'TK 336 (Phải trả)'
                              : 'TK 111 (Tiền mặt)'}
                          </span>
                        </div>
                        <div className="font-mono text-[10.5px] text-amber-800">{s.debt_code || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {money(grossAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-amber-700 whitespace-nowrap">
                        -{money(debtOffset)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700 text-xs whitespace-nowrap">
                        {money(netPayout)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3" /> {s.status === 'POSTED' ? 'Đã ghi sổ' : s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewVoucher(s);
                          }}
                          className="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" /> Phiếu chi &amp; QR
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
