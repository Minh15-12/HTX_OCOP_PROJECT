import React from 'react';
import type { FarmingLog } from '@/types/agriculture';

interface VietgapFertigationSectionProps {
  fertigationLogs: FarmingLog[];
  formatDateDisplay: (dateStr?: string) => string;
}

export const VietgapFertigationSection: React.FC<VietgapFertigationSectionProps> = ({
  fertigationLogs,
  formatDateDisplay,
}) => {
  return (
    <section className="space-y-4 print:break-inside-avoid">
      <div className="border-b-2 border-emerald-900 pb-2">
        <h3 className="text-base font-black text-emerald-950 uppercase tracking-tight">
          Mục III: Sổ Nhật Ký Dinh Dưỡng &amp; Tưới Nhỏ Giọt Fertigation Công Nghệ Cao
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Duy trì EC cấp 2.0 - 2.5 mS/cm, pH 5.8 - 6.2, kiểm soát nồng độ rễ và lưu lượng nước
        </p>
      </div>

      <div className="overflow-x-visible">
        <table className="w-full table-fixed text-left text-xs border border-slate-300 border-collapse">
          <colgroup>
            <col className="w-[4%]" />
            <col className="w-[10%]" />
            <col className="w-[14%]" />
            <col className="w-[8%]" />
            <col className="w-[8%]" />
            <col className="w-[6%]" />
            <col className="w-[8%]" />
            <col className="w-[28%]" />
            <col className="w-[14%]" />
          </colgroup>
          <thead className="bg-slate-100 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-300">
            <tr>
              <th className="p-2 border border-slate-300 text-center">STT</th>
              <th className="p-2 border border-slate-300 text-center">Ngày</th>
              <th className="p-2 border border-slate-300 text-center">Thửa</th>
              <th className="p-2 border border-slate-300 text-center">EC Cấp</th>
              <th className="p-2 border border-slate-300 text-center">EC Thoát</th>
              <th className="p-2 border border-slate-300 text-center">pH</th>
              <th className="p-2 border border-slate-300 text-center">Lượng nước</th>
              <th className="p-2 border border-slate-300">Thành phần phân bón</th>
              <th className="p-2 border border-slate-300">Người thực hiện</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {fertigationLogs.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-4 text-center text-slate-400 italic">
                  Chưa có lượt ghi fertigation nào.
                </td>
              </tr>
            ) : (
              fertigationLogs.map((l, idx) => (
                <tr key={l.id}>
                  <td className="p-2 border border-slate-300 text-center font-bold text-slate-400">{idx + 1}</td>
                  <td className="p-2 border border-slate-300 font-mono font-bold text-center whitespace-nowrap text-[10.5px]">
                    {formatDateDisplay(l.activity_date)}
                  </td>
                  <td className="p-1.5 border border-slate-300 font-mono font-semibold text-center whitespace-nowrap text-[8.5px] tracking-tight">
                    {l.plot_code}
                  </td>
                  <td className="p-2 border border-slate-300 font-mono font-bold text-teal-900 text-center whitespace-nowrap text-[10.5px]">
                    {l.ec_solution ? `${l.ec_solution} mS/cm` : '-'}
                  </td>
                  <td className="p-2 border border-slate-300 font-mono text-center whitespace-nowrap text-[10.5px]">
                    {l.ec_drain ? `${l.ec_drain} mS/cm` : '-'}
                  </td>
                  <td className="p-2 border border-slate-300 font-mono font-bold text-center whitespace-nowrap text-[10.5px]">
                    {l.ph_solution || '6.0'}
                  </td>
                  <td className="p-2 border border-slate-300 font-mono text-center whitespace-nowrap text-[10.5px]">
                    {l.water_volume_liters ? `${l.water_volume_liters.toLocaleString('vi-VN')} L` : '-'}
                  </td>
                  <td className="p-2 border border-slate-300 break-words whitespace-normal leading-relaxed text-[11px]">
                    {l.tank_composition ? (
                      <div className="space-y-0.5 text-[10.5px]">
                        {l.tank_composition.tank_a && (
                          <div>
                            <strong>A:</strong>{' '}
                            {typeof l.tank_composition.tank_a === 'string'
                              ? l.tank_composition.tank_a
                              : Array.isArray(l.tank_composition.tank_a)
                              ? l.tank_composition.tank_a.map((i: any) => `${i.name || ''} (${i.kg || i.amount || ''}kg)`).join(', ')
                              : JSON.stringify(l.tank_composition.tank_a)}
                          </div>
                        )}
                        {l.tank_composition.tank_b && (
                          <div>
                            <strong>B:</strong>{' '}
                            {typeof l.tank_composition.tank_b === 'string'
                              ? l.tank_composition.tank_b
                              : Array.isArray(l.tank_composition.tank_b)
                              ? l.tank_composition.tank_b.map((i: any) => `${i.name || ''} (${i.kg || i.amount || ''}kg)`).join(', ')
                              : JSON.stringify(l.tank_composition.tank_b)}
                          </div>
                        )}
                      </div>
                    ) : (
                      l.material_name || l.description || 'Dung dịch dinh dưỡng chuẩn HTX'
                    )}
                  </td>
                  <td className="p-2 border border-slate-300 break-words text-[10.5px]">{l.performer_name || 'Xã viên'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
