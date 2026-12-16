import React from 'react';
import type { FarmingLog } from '@/types/agriculture';

interface VietgapPestSectionProps {
  pestLogs: FarmingLog[];
  formatDateDisplay: (dateStr?: string) => string;
}

export const VietgapPestSection: React.FC<VietgapPestSectionProps> = ({
  pestLogs,
  formatDateDisplay,
}) => {
  return (
    <section className="space-y-4 print:break-inside-avoid">
      <div className="border-b-2 border-emerald-900 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-emerald-950 uppercase tracking-tight">
            Mục IV: Sổ Nhật Ký Sử Dụng Thuốc BVTV &amp; Tank-Mix (Tuân Thủ TT 75/2025/TT-BNNMT)
          </h3>
          <span className="px-2 py-0.5 rounded text-[10.5px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
            100% Không Có Hoạt Chất Cấm
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          Kiểm soát tuyệt đối thời gian cách ly PHI, số lô xuất xưởng và luân phiên nhóm hoạt chất IRAC/FRAC
        </p>
      </div>

      <div className="overflow-x-visible">
        <table className="w-full table-fixed text-left text-[10px] border border-slate-300 border-collapse">
          <colgroup>
            <col className="w-[3.5%]" />
            <col className="w-[8.5%]" />
            <col className="w-[12.5%]" />
            <col className="w-[16%]" />
            <col className="w-[12.5%]" />
            <col className="w-[7%]" />
            <col className="w-[11.5%]" />
            <col className="w-[12%]" />
            <col className="w-[9%]" />
            <col className="w-[7.5%]" />
          </colgroup>
          <thead className="bg-slate-100 text-[9.5px] font-bold text-slate-700 uppercase border-b border-slate-300">
            <tr>
              <th className="p-1.5 border border-slate-300 text-center">STT</th>
              <th className="p-1.5 border border-slate-300 text-center">Ngày phun</th>
              <th className="p-1.5 border border-slate-300 text-center">Thửa</th>
              <th className="p-1.5 border border-slate-300">Tên thuốc &amp; Dịch hại</th>
              <th className="p-1.5 border border-slate-300">Hoạt chất &amp; IRAC</th>
              <th className="p-1.5 border border-slate-300 text-center">Liều dùng</th>
              <th className="p-1.5 border border-slate-300 text-center">Số lô &amp; Phiếu XK</th>
              <th className="p-1.5 border border-slate-300 text-center">Cách ly PHI &amp; Ngày an toàn</th>
              <th className="p-1.5 border border-slate-300">Người phun</th>
              <th className="p-1.5 border border-slate-300 text-center">ICS Duyệt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {pestLogs.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-4 text-center text-slate-400 italic">
                  Chưa có ghi chép sử dụng thuốc BVTV hoặc biện pháp sinh học nào trong vụ này.
                </td>
              </tr>
            ) : (
              pestLogs.map((l, idx) => (
                <tr key={l.id}>
                  <td className="p-1.5 border border-slate-300 text-center font-bold text-slate-400">{idx + 1}</td>
                  <td className="p-1.5 border border-slate-300 font-mono font-bold text-center whitespace-nowrap text-[9px]">
                    {formatDateDisplay(l.activity_date)}
                  </td>
                  <td className="p-1 border border-slate-300 font-mono font-semibold text-center whitespace-nowrap text-[8.5px] tracking-tight">
                    {l.plot_code}
                  </td>
                  <td className="p-1.5 border border-slate-300 break-words whitespace-normal font-bold text-slate-900 leading-tight">
                    {l.items && l.items.length > 0 ? (
                      <div className="space-y-1">
                        {l.items.length > 1 && (
                          <span className="inline-block px-1 py-0.2 rounded text-[8.5px] font-black bg-purple-100 text-purple-800 border border-purple-200">
                            Tank-Mix {l.items.length} món
                          </span>
                        )}
                        {l.items.map((it, i) => (
                          <div key={i}>• {it.item_name || it.material_name}</div>
                        ))}
                      </div>
                    ) : (
                      l.material_name || 'Chế phẩm sinh học'
                    )}
                    {l.pest_target && (
                      <div className="text-[8.5px] font-semibold text-rose-800 mt-0.5">
                        Trị: {l.pest_target}
                      </div>
                    )}
                    {l.application_equipment && (
                      <div className="text-[8px] font-normal text-slate-500">
                        TB: {l.application_equipment}
                      </div>
                    )}
                  </td>
                  <td className="p-1.5 border border-slate-300 break-words whitespace-normal text-slate-700 leading-tight text-[9px]">
                    {l.items && l.items.length > 0 ? (
                      <div className="space-y-1">
                        {l.items.map((it, i) => (
                          <div key={i}>
                            {it.active_ingredient || 'Sinh học'}{' '}
                            {it.resistance_group && <span className="font-mono text-purple-700 text-[8.5px]">[{it.resistance_group}]</span>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      l.active_ingredient || 'Sinh học'
                    )}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-center break-words text-[9.5px]">
                    {l.items && l.items.length > 0 ? (
                      <div className="space-y-1">
                        {l.items.map((it, i) => (
                          <div key={i}>{it.dosage_per_ha ? `${it.dosage_per_ha}/ha` : `${it.quantity_applied || ''} ${it.unit || ''}`}</div>
                        ))}
                      </div>
                    ) : (
                      l.quantity_applied ? `${l.quantity_applied} ${l.unit || 'L'}` : '-'
                    )}
                  </td>
                  <td className="p-1 border border-slate-300 font-mono text-[8px] text-center whitespace-normal break-words tracking-tight">
                    {l.items && l.items.length > 0 ? (
                      <div className="space-y-1">
                        {l.items.map((it, i) => (
                          <div key={i}>
                            <div>{it.material_lot_number || '—'}</div>
                            {it.material_export_slip_code && (
                              <div className="text-[7.5px] text-emerald-800 font-bold">
                                {it.material_export_slip_code}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <div>{l.material_lot_number || l.material_batch_number || '—'}</div>
                        {l.material_export_slip_code && (
                          <div className="text-[7.5px] text-emerald-800 font-bold">{l.material_export_slip_code}</div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-center leading-tight">
                    <div className="font-black text-rose-800 text-[10px] whitespace-nowrap">
                      {l.phi_days ? `${l.phi_days} ngày` : '0 ngày'}
                    </div>
                    <div className="text-[9px] font-bold text-emerald-800 whitespace-nowrap mt-0.5">
                      An toàn: {formatDateDisplay(l.safe_harvest_date || l.activity_date)}
                    </div>
                  </td>
                  <td className="p-1 border border-slate-300 text-slate-800 text-[9px] leading-tight break-words">
                    {l.performer_name || 'Xã viên'}
                  </td>
                  <td className="p-1 border border-slate-300 text-center font-bold text-emerald-800 whitespace-nowrap text-[9px]">
                    {l.status === 'VERIFIED' ? '✓ Đã duyệt' : 'Chờ duyệt'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
