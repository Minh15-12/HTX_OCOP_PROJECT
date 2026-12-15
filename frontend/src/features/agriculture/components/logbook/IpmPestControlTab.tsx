import React, { useState } from 'react';
import {
  ShieldAlert,
  Bug,
  Search,
  Plus,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Info,
  Calendar,
  Layers,
  ShieldCheck,
  Ban
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import {
  formatFarmerUnitLabel,
  formatVietnamDate,
  isCleanPestDensity,
} from '../field/fieldActivityConfig';

interface IpmPestControlTabProps {
  logs: FarmingLog[];
  onAddLog: () => void;
  onViewDetail: (log: FarmingLog) => void;
  isReadOnly?: boolean;
}

export const IpmPestControlTab: React.FC<IpmPestControlTabProps> = ({
  logs,
  onAddLog,
  onViewDetail,
  isReadOnly = false,
}) => {
  const [filterType, setFilterType] = useState<'ALL' | 'SCOUTING' | 'BIOCONTROL' | 'CHEMICAL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Lọc các bản ghi liên quan đến IPM, Thiên địch và BVTV
  const ipmLogs = logs.filter((log) => {
    const isIpmRelated =
      log.activity_type === 'SPRAYING' ||
      log.activity_type === 'PEST_CONTROL' ||
      log.activity_type === 'BIOCONTROL' ||
      log.activity_type === 'IPM_SCOUTING' ||
      Boolean(log.pest_target) ||
      Boolean(log.active_ingredient) ||
      Boolean(log.phi_days && log.phi_days > 0);

    if (!isIpmRelated) return false;

    if (filterType === 'SCOUTING' && log.activity_type !== 'IPM_SCOUTING') return false;
    if (filterType === 'BIOCONTROL' && log.activity_type !== 'BIOCONTROL') return false;
    if (filterType === 'CHEMICAL' && log.activity_type !== 'SPRAYING') return false;

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchPest = log.pest_target?.toLowerCase().includes(term);
      const matchActive = log.active_ingredient?.toLowerCase().includes(term);
      const matchMat = log.material_name?.toLowerCase().includes(term);
      const matchPlot = log.plot_code?.toLowerCase().includes(term);
      const matchItems = log.items?.some(
        (it) =>
          it.material_name?.toLowerCase().includes(term) ||
          it.item_name?.toLowerCase().includes(term) ||
          it.active_ingredient?.toLowerCase().includes(term)
      );
      return Boolean(matchPest || matchActive || matchMat || matchPlot || matchItems);
    }

    return true;
  });

  return (
    <div className="space-y-5">
      {/* Banner Cảnh báo An Toàn IPM & PHI */}
      <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/70 text-sky-950 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold flex-shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-sky-900">Quy tắc 4 Đúng & Quản Lý Dịch Hại Tổng Hợp (IPM):</p>
            <p className="text-xs text-sky-800 opacity-90 mt-0.5">
              Ưu tiên biện pháp sinh học thả thiên địch. Khi thả thiên địch ngưng thuốc hóa học ít nhất 21 ngày. Tuân thủ Thông tư 75/2025/TT-BNNMT & VietGAP TCVN 11892-1:2017.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-auto flex-shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Không để ô trống
          </span>
        </div>
      </div>

      {/* Filter Bar & Add Button */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Quick Filter Buttons */}
          <button
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterType === 'ALL'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            Tất cả ({ipmLogs.length})
          </button>
          <button
            onClick={() => setFilterType('SCOUTING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterType === 'SCOUTING'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
            }`}
          >
            🔍 Điều tra Dịch hại
          </button>
          <button
            onClick={() => setFilterType('BIOCONTROL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterType === 'BIOCONTROL'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
            }`}
          >
            🐛 Thả Thiên Địch (Sinh học)
          </button>
          <button
            onClick={() => setFilterType('CHEMICAL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterType === 'CHEMICAL'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            🛡️ Thuốc BVTV & PHI
          </button>

          <div className="relative min-w-[200px] ml-auto">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm đối tượng hại, hoạt chất..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {!isReadOnly && (
          <button
            onClick={onAddLog}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-medium transition shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ghi Nhật Ký IPM / BVTV
          </button>
        )}
      </div>

      {/* Bảng Dịch Hại, Thiên Địch & Bảo Vệ Thực Vật Chuẩn VietGAP */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-xs uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Ngày ghi</th>
                <th className="py-3 px-4">Thửa</th>
                <th className="py-3 px-4">Phân loại</th>
                <th className="py-3 px-4">Đối tượng hại / Mật độ</th>
                <th className="py-3 px-4">Vật tư & Tên Hoạt chất (Tank-Mix)</th>
                <th className="py-3 px-4">Nhóm IRAC/FRAC</th>
                <th className="py-3 px-4">Số Lô & Phiếu Kho</th>
                <th className="py-3 px-4">Thời gian cách ly PHI</th>
                <th className="py-3 px-4">Trạng thái ICS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ipmLogs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <ShieldAlert className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-medium text-slate-500">Chưa có bản ghi dịch hại hoặc BVTV nào</p>
                    <p className="text-xs text-slate-400 mt-1">Bấm nút "Ghi Nhật Ký IPM / BVTV" để bắt đầu theo dõi</p>
                  </td>
                </tr>
              ) : (
                ipmLogs.map((log) => {
                  const isScouting = log.activity_type === 'IPM_SCOUTING';
                  const isBiocontrol = log.activity_type === 'BIOCONTROL';
                  const hasItems = Boolean(log.items && log.items.length > 0);
                  const tankMixGroups = hasItems
                    ? Array.from(new Set(log.items!.map((it) => it.resistance_group).filter(Boolean)))
                    : log.resistance_group
                    ? [log.resistance_group]
                    : [];
                  const tankMixLots = hasItems
                    ? Array.from(new Set(log.items!.map((it) => it.material_lot_number).filter(Boolean)))
                    : log.material_lot_number
                    ? [log.material_lot_number]
                    : [];

                  return (
                    <tr
                      key={log.id}
                      onClick={() => onViewDetail(log)}
                      className="hover:bg-slate-50/80 cursor-pointer transition"
                    >
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {formatVietnamDate(log.activity_date)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        Thửa {log.plot_code}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isScouting ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                            🔍 Thăm vườn &amp; Sâu bệnh
                          </span>
                        ) : isBiocontrol ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                            🐞 Thả thiên địch
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            🛡️ Phun thuốc sâu bệnh
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs space-y-0.5">
                          <p className="font-semibold text-slate-800">
                            {log.pest_target || (isScouting ? 'Kiểm tra sinh vật hại' : isBiocontrol ? 'Phòng trừ sinh học' : 'Phun bảo vệ thực vật')}
                          </p>
                          <p
                            className={`text-[11px] ${
                              isCleanPestDensity(log.pest_density, log.pest_target) || !log.pest_density
                                ? 'text-emerald-600 font-semibold'
                                : 'text-amber-700 font-semibold'
                            }`}
                          >
                            {log.pest_density || (isScouting ? 'Không phát hiện (Sạch sâu bệnh)' : '—')}
                          </p>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs space-y-1 min-w-[200px] break-words whitespace-normal">
                          {hasItems ? (
                            <>
                              {log.items!.length > 1 && (
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-black bg-purple-100 text-purple-800 border border-purple-200">
                                  Pha chung ({log.items!.length} thuốc)
                                </span>
                              )}
                              {log.items!.map((it, idx) => (
                                <div key={idx} className="leading-snug">
                                  <span className="font-bold text-slate-900">• {it.material_name || it.item_name}</span>
                                  <span className="text-slate-600 ml-1">
                                    ({it.quantity_applied} {formatFarmerUnitLabel(it.unit)})
                                  </span>
                                  {it.active_ingredient && (
                                    <span className="block text-[11px] text-slate-500 pl-2.5">
                                      HC: {it.active_ingredient}
                                      {it.phi_days ? ` • Cách ly ${it.phi_days} ngày` : ''}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </>
                          ) : (
                            <>
                              <p className="font-semibold text-slate-800 break-words">
                                {log.material_name || log.biocontrol_agent_name || (isScouting ? 'Thăm vườn không dùng thuốc' : 'Chưa ghi tên vật tư')}
                              </p>
                              <p className="text-slate-500 text-[11px]">
                                {isBiocontrol ? (
                                  <>
                                    Mật độ thả:{' '}
                                    <span className="font-semibold text-teal-800">
                                      {log.biocontrol_release_rate || 'Thả theo khuyến nghị'}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    Hoạt chất:{' '}
                                    <span className="font-semibold text-slate-700">{log.active_ingredient || '—'}</span>
                                  </>
                                )}
                              </p>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {tankMixGroups.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {tankMixGroups.map((g, idx) => (
                              <span
                                key={idx}
                                className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200"
                              >
                                {g}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        <p className="font-mono text-slate-700 font-medium">
                          {tankMixLots.length > 0 ? `Lot: ${tankMixLots.join(', ')}` : 'Lot: —'}
                        </p>
                        <p className="text-slate-400 text-[11px]">
                          {log.material_export_slip_code || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isBiocontrol ? (
                          <span className="inline-flex items-center gap-1 text-xs text-teal-700 font-medium">
                            <Clock className="w-3.5 h-3.5 text-teal-600" />
                            Ngưng hóa chất 21 ngày
                          </span>
                        ) : log.phi_days && log.phi_days > 0 ? (
                          <div className="text-xs space-y-0.5">
                            <span className="inline-flex items-center gap-1 font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                              <ShieldAlert className="w-3 h-3 text-rose-600" />
                              PHI: {log.phi_days} ngày
                            </span>
                            <p className="text-[11px] text-slate-500">
                              An toàn: <span className="font-medium text-emerald-700">{formatVietnamDate(log.safe_harvest_date)}</span>
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">0 ngày (An toàn)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        {(log.status || 'SUBMITTED').toUpperCase() === 'VERIFIED' ? (
                          <span className="px-2 py-0.5 rounded-md font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Đã duyệt
                          </span>
                        ) : (log.status || '').toUpperCase() === 'REJECTED' ? (
                          <span className="px-2 py-0.5 rounded-md font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            Từ chối
                          </span>
                        ) : (log.status || '').toUpperCase() === 'VOIDED' ? (
                          <span className="px-2 py-0.5 rounded-md font-bold bg-slate-200 text-slate-700 line-through">
                            Đã hủy
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            Chờ duyệt
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
