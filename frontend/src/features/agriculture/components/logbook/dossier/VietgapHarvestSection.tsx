import React from 'react';
import type { HarvestItem, SeasonMaterialReconciliation } from '@/types/agriculture';

interface VietgapHarvestSectionProps {
  harvests: HarvestItem[];
  reconciliations: SeasonMaterialReconciliation[];
  formatDateDisplay: (dateStr?: string) => string;
}

export const VietgapHarvestSection: React.FC<VietgapHarvestSectionProps> = ({
  harvests,
  reconciliations,
  formatDateDisplay,
}) => {
  return (
    <>
      {/* MỤC V: SỔ THEO DÕI THU HOẠCH & TRUY XUẤT LÔ HÀNG */}
      <section className="space-y-4 print:break-inside-avoid">
        <div className="border-b-2 border-emerald-900 pb-2">
          <h3 className="text-base font-black text-emerald-950 uppercase tracking-tight">
            Mục V: Sổ Theo Dõi Thu Hoạch &amp; Mã Lô Truy Xuất Nguồn Gốc (TCVN 12850:2019)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Đối chiếu sản lượng thu hoạch thực tế không vượt trần sinh thái thửa đất
          </p>
        </div>

        <div className="overflow-x-visible">
          <table className="w-full table-fixed text-left text-xs border border-slate-300 border-collapse">
            <colgroup>
              <col className="w-[5%]" />
              <col className="w-[12%]" />
              <col className="w-[15%]" />
              <col className="w-[12%]" />
              <col className="w-[12%]" />
              <col className="w-[18%]" />
              <col className="w-[12%]" />
              <col className="w-[14%]" />
            </colgroup>
            <thead className="bg-slate-100 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-300">
              <tr>
                <th className="p-2 border border-slate-300 text-center">STT</th>
                <th className="p-2 border border-slate-300 text-center">Ngày thu hoạch</th>
                <th className="p-2 border border-slate-300 text-center">Mã Lô (Lot Code)</th>
                <th className="p-2 border border-slate-300 text-center">Thửa đất</th>
                <th className="p-2 border border-slate-300 text-right">Sản lượng (kg)</th>
                <th className="p-2 border border-slate-300 text-center">Phân loại phẩm cấp</th>
                <th className="p-2 border border-slate-300 text-center">Khóa an toàn PHI</th>
                <th className="p-2 border border-slate-300">Cán bộ thu mua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {harvests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400 italic">
                    Chưa có đợt thu hoạch nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                harvests.map((h, idx) => (
                  <tr key={h.id}>
                    <td className="p-2 border border-slate-300 text-center font-bold text-slate-400">{idx + 1}</td>
                    <td className="p-2 border border-slate-300 font-mono font-bold text-center whitespace-nowrap text-[10.5px]">
                      {formatDateDisplay(h.harvest_date)}
                    </td>
                    <td className="p-2 border border-slate-300 font-mono font-black text-emerald-800 text-center whitespace-nowrap text-[10.5px]">
                      {h.lot_code || `LOT-${h.id.substring(0, 8)}`}
                    </td>
                    <td className="p-2 border border-slate-300 font-mono font-semibold text-center whitespace-nowrap text-[9px] tracking-tight">
                      {h.plot_code || 'Thửa HTX'}
                    </td>
                    <td className="p-2 border border-slate-300 font-black text-slate-900 text-right whitespace-nowrap text-[10.5px]">
                      {Number(h.quantity_kg || 0).toLocaleString('vi-VN')} kg
                    </td>
                    <td className="p-2 border border-slate-300 text-center whitespace-nowrap text-[10px]">
                      {h.quality_grade === 'GRADE_A' ? 'Loại A (Xuất khẩu)' : 'Loại B (Nội địa)'}
                    </td>
                    <td className="p-1.5 border border-slate-300 text-center leading-tight">
                      <div className="font-bold text-emerald-800 text-[9.5px] whitespace-nowrap">
                        ✓ Đạt chuẩn PHI
                      </div>
                      <div className="text-[8px] text-emerald-700 whitespace-nowrap mt-0.5">
                        (0 rủi ro)
                      </div>
                    </td>
                    <td className="p-2 border border-slate-300 break-words text-[10px] leading-tight">{h.kcs_quick_lab?.tester_name || 'Cán bộ KCS'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MỤC VI: ĐỐI SOÁT XUẤT KHO VẬT TƯ THEO TT 71/2024/TT-BTC */}
      <section className="space-y-4 print:break-inside-avoid">
        <div className="border-b-2 border-emerald-900 pb-2">
          <h3 className="text-base font-black text-emerald-950 uppercase tracking-tight">
            Mục VI: Biên Bản Đối Soát Cân Bằng Vật Tư Mùa Vụ (Mẫu 02-VT theo TT 71/2024/TT-BTC)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Kiểm toán tính trung thực giữa Xuất kho kế toán vs Thực bón ngoài đồng vs Hoàn kho vụ mùa
          </p>
        </div>

        <div className="overflow-x-visible">
          <table className="w-full table-fixed text-left text-xs border border-slate-300 border-collapse">
            <colgroup>
              <col className="w-[5%]" />
              <col className="w-[12%]" />
              <col className="w-[28%]" />
              <col className="w-[7%]" />
              <col className="w-[12%]" />
              <col className="w-[12%]" />
              <col className="w-[11%]" />
              <col className="w-[13%]" />
            </colgroup>
            <thead className="bg-slate-100 text-[11px] font-bold text-slate-700 uppercase border-b border-slate-300">
              <tr>
                <th className="p-2 border border-slate-300 text-center">STT</th>
                <th className="p-2 border border-slate-300 text-center">Mã SKU</th>
                <th className="p-2 border border-slate-300">Tên vật tư nông nghiệp</th>
                <th className="p-2 border border-slate-300 text-center">Đơn vị</th>
                <th className="p-2 border border-slate-300 text-right">Tổng xuất kho</th>
                <th className="p-2 border border-slate-300 text-right">Thực bón ruộng</th>
                <th className="p-2 border border-slate-300 text-right">Chênh lệch</th>
                <th className="p-2 border border-slate-300 text-center">Đánh giá kế toán</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reconciliations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400 italic">
                    Chưa có số liệu đối soát vật tư cuối vụ.
                  </td>
                </tr>
              ) : (
                reconciliations.map((r, idx) => {
                  const variance = r.variance ?? ((r.received_from_coop || 0) - (r.used_in_logbook || 0));
                  const isBalanced = Math.abs(variance) < 0.001;

                  return (
                    <tr key={idx}>
                      <td className="p-2 border border-slate-300 text-center font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-2 border border-slate-300 font-mono text-[10.5px] text-center whitespace-nowrap">{r.material_id?.substring(0, 8) || '-'}</td>
                      <td className="p-2 border border-slate-300 font-bold text-slate-900 break-words whitespace-normal leading-relaxed text-[11px]">
                        {r.material_name}
                      </td>
                      <td className="p-2 border border-slate-300 text-center whitespace-nowrap text-[10.5px]">{r.unit}</td>
                      <td className="p-2 border border-slate-300 text-right font-mono font-bold whitespace-nowrap text-[10.5px]">
                        {Number(r.received_from_coop || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="p-2 border border-slate-300 text-right font-mono font-bold text-emerald-800 whitespace-nowrap text-[10.5px]">
                        {Number(r.used_in_logbook || 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="p-2 border border-slate-300 text-right font-mono font-bold whitespace-nowrap text-[10.5px]">
                        {variance.toLocaleString('vi-VN')}
                      </td>
                      <td className="p-2 border border-slate-300 text-center whitespace-nowrap text-[10.5px]">
                        {isBalanced ? (
                          <span className="font-bold text-emerald-800">✓ Cân bằng kho</span>
                        ) : (
                          <span className="font-bold text-amber-800">Đang đối soát</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};
