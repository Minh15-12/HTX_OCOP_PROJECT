import React from 'react';
import type { FarmPlot } from '@/types/agriculture';

interface VietgapPlotsSectionProps {
  pucCode: string;
  plots: FarmPlot[];
}

export const VietgapPlotsSection: React.FC<VietgapPlotsSectionProps> = ({ pucCode, plots }) => {
  return (
    <section className="space-y-4 print:break-inside-avoid">
      <div className="border-b-2 border-emerald-900 pb-2">
        <h3 className="text-base font-black text-emerald-950 uppercase tracking-tight flex items-center gap-2">
          <span>Mục I: Danh Sách Thửa Đất Canh Tác Thuộc Mã Vùng Trồng {pucCode}</span>
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Kiểm soát ranh giới tọa độ VN2000 / WGS-84 theo Nghị định 38/2026/NĐ-CP
        </p>
      </div>

      <div className="overflow-x-visible">
        <table className="w-full table-fixed text-left text-xs border border-slate-300 border-collapse">
          <colgroup>
            <col className="w-[6%]" />
            <col className="w-[17%]" />
            <col className="w-[18%]" />
            <col className="w-[13%]" />
            <col className="w-[18%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
          </colgroup>
          <thead className="bg-slate-100 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-300">
            <tr>
              <th className="p-2 border border-slate-300 text-center">STT</th>
              <th className="p-2 border border-slate-300 text-center">Mã Thửa</th>
              <th className="p-2 border border-slate-300 text-center">Tờ bản đồ / Số thửa</th>
              <th className="p-2 border border-slate-300 text-right">Diện tích</th>
              <th className="p-2 border border-slate-300">Loại nhà màng</th>
              <th className="p-2 border border-slate-300 text-right">Hạn mức sản lượng (Trần)</th>
              <th className="p-2 border border-slate-300 text-center">Tình trạng cách ly</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {plots.map((plot, idx) => (
              <tr key={plot.id} className="hover:bg-slate-50">
                <td className="p-2 border border-slate-300 text-center font-bold text-slate-400">{idx + 1}</td>
                <td className="p-2 border border-slate-300 font-mono font-bold text-slate-900 text-center whitespace-nowrap">
                  {plot.plot_code}
                </td>
                <td className="p-2 border border-slate-300 text-center whitespace-nowrap">
                  Tờ {plot.land_sheet_number || '-'} / Thửa {plot.land_parcel_number || '-'}
                </td>
                <td className="p-2 border border-slate-300 font-semibold text-right whitespace-nowrap">
                  {(() => {
                    const a = Number(plot.area || 0);
                    const ha = a < 100 ? a : a / 10000;
                    const m2 = a < 100 ? a * 10000 : a;
                    return `${ha.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ha (${m2.toLocaleString('vi-VN')} m²)`;
                  })()}
                </td>
                <td className="p-2 border border-slate-300 break-words">
                  {plot.greenhouse_type || 'Nhà màng công nghệ cao'}
                </td>
                <td className="p-2 border border-slate-300 font-bold text-slate-800 text-right whitespace-nowrap">
                  {(() => {
                    const a = Number(plot.area || 0);
                    const m2 = a < 100 ? a * 10000 : a;
                    const quota = plot.max_harvest_quota_kg || Math.round(m2 * 5.0 * 1.2);
                    return `${quota.toLocaleString('vi-VN')} kg`;
                  })()}
                </td>
                <td className="p-2 border border-slate-300 text-center whitespace-nowrap">
                  {plot.status === 'IN_QUARANTINE' ? (
                    <span className="font-bold text-rose-700">Đang cách ly</span>
                  ) : (
                    <span className="font-semibold text-emerald-700">An toàn thu hoạch</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
