import React from 'react';
import type { FarmingLog } from '@/types/agriculture';

interface VietgapSoilPrepSectionProps {
  landLogs: FarmingLog[];
  formatDateDisplay: (dateStr?: string) => string;
}

export const VietgapSoilPrepSection: React.FC<VietgapSoilPrepSectionProps> = ({
  landLogs,
  formatDateDisplay,
}) => {
  return (
    <section className="space-y-4 print:break-inside-avoid">
      <div className="border-b-2 border-emerald-900 pb-2">
        <h3 className="text-base font-black text-emerald-950 uppercase tracking-tight">
          Mục II: Sổ Theo Dõi Xử Lý Đất, Giá Thể &amp; Bón Lót Ban Đầu
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Xử lý xơ dừa, nấm đối kháng Trichoderma và rửa mặn giá thể trước khi xuống giống
        </p>
      </div>

      <div className="overflow-x-visible">
        <table className="w-full table-fixed text-left text-xs border border-slate-300 border-collapse">
          <colgroup>
            <col className="w-[6%]" />
            <col className="w-[14%]" />
            <col className="w-[15%]" />
            <col className="w-[33%]" />
            <col className="w-[11%]" />
            <col className="w-[11%]" />
            <col className="w-[10%]" />
          </colgroup>
          <thead className="bg-slate-100 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-300">
            <tr>
              <th className="p-2 border border-slate-300 text-center">STT</th>
              <th className="p-2 border border-slate-300">Ngày làm</th>
              <th className="p-2 border border-slate-300">Thửa đất</th>
              <th className="p-2 border border-slate-300">Nội dung công việc &amp; Vật tư</th>
              <th className="p-2 border border-slate-300">Liều lượng</th>
              <th className="p-2 border border-slate-300">Người thực hiện</th>
              <th className="p-2 border border-slate-300 text-center">ICS Duyệt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {landLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-slate-400 italic">
                  Chưa có ghi chép xử lý đất / giá thể đầu vụ.
                </td>
              </tr>
            ) : (
              landLogs.map((l, idx) => (
                <tr key={l.id}>
                  <td className="p-2 border border-slate-300 text-center font-bold text-slate-400">{idx + 1}</td>
                  <td className="p-2 border border-slate-300 font-mono font-bold text-center whitespace-nowrap text-[10.5px]">
                    {formatDateDisplay(l.activity_date)}
                  </td>
                  <td className="p-2 border border-slate-300 font-semibold text-center whitespace-nowrap text-[10.5px]">
                    {l.plot_code}
                  </td>
                  <td className="p-2 border border-slate-300 break-words whitespace-normal leading-relaxed text-[11px]">
                    {l.description || l.material_name || 'Xử lý giá thể khử khuẩn'}
                  </td>
                  <td className="p-2 border border-slate-300 text-center whitespace-nowrap font-medium text-[10.5px]">
                    {l.quantity_applied ? `${l.quantity_applied} ${l.unit || 'kg'}` : '-'}
                  </td>
                  <td className="p-2 border border-slate-300 break-words text-[10.5px]">{l.performer_name || 'Xã viên'}</td>
                  <td className="p-2 border border-slate-300 text-center font-bold text-emerald-800 whitespace-nowrap text-[10.5px]">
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
