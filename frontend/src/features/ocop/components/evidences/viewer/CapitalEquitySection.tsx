import React from 'react';

interface CapitalEquitySectionProps {
  criterionCode: string;
  snapshot: any;
  capitalRows: any[];
}

export const CapitalEquitySection: React.FC<CapitalEquitySectionProps> = ({
  criterionCode,
  snapshot,
  capitalRows,
}) => {
  return (
    <div className="space-y-5">
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="pt-3">
          <h1 className="text-base sm:text-lg font-black text-slate-950 uppercase tracking-tight">
            BÁO CÁO CƠ CẤU VỐN GÓP XÃ VIÊN &amp; NĂNG LỰC TÀI CHÍNH HTX
          </h1>
          <p className="text-xs font-bold text-emerald-800">
            (CĂN CỨ ĐIỀU 74 LUẬT HỢP TÁC XÃ 17/2023/QH15 &amp; TIÊU CHÍ {criterionCode})
          </p>
        </div>
      </div>

      {snapshot?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
            <div className="text-[10px] font-bold text-emerald-800 uppercase">Vốn thực góp (PAID)</div>
            <div className="text-base font-black text-emerald-950 mt-0.5 font-mono">
              {Number(snapshot.summary.total_paid_capital || 0).toLocaleString('vi-VN')} ₫
            </div>
          </div>
          <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
            <div className="text-[10px] font-bold text-blue-800 uppercase">Tỷ lệ cá nhân tối đa</div>
            <div className="text-base font-black text-blue-950 mt-0.5 font-mono">
              {snapshot.summary.max_individual_ratio ?? 0}%
            </div>
            <div className="text-[10px] text-blue-700">Trần Luật HTX: &le; 30%</div>
          </div>
          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
            <div className="text-[10px] font-bold text-amber-800 uppercase">Nhóm liên kết góp vốn</div>
            <div className="text-base font-black text-amber-950 mt-0.5 font-mono">
              {snapshot.summary.associate_ratio ?? 0}%
            </div>
            <div className="text-[10px] text-amber-700">Trần Luật HTX: &le; 30%</div>
          </div>
          <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
            <div className="text-[10px] font-bold text-purple-800 uppercase">Tuân thủ Điều 74</div>
            <div className="text-xs font-black text-purple-950 mt-1">
              {snapshot.summary.is_compliant ? 'ĐẠT CHUẨN (<= 30%)' : 'CẦN RÀ SOÁT'}
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
            <tr>
              <th className="p-2.5 text-center border-r border-slate-200 w-12">STT</th>
              <th className="p-2.5 border-r border-slate-200">Mã Xã Viên</th>
              <th className="p-2.5 border-r border-slate-200">Họ Và Tên</th>
              <th className="p-2.5 border-r border-slate-200">Loại Thành Viên</th>
              <th className="p-2.5 border-r border-slate-200 text-right">Vốn Thực Góp</th>
              <th className="p-2.5 border-r border-slate-200 text-center">Tỷ Lệ (%)</th>
              <th className="p-2.5 text-right">Hạn Mức Tín Dụng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
            {capitalRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                  Chưa có dữ liệu góp vốn trong phạm vi trích xuất
                </td>
              </tr>
            ) : (
              capitalRows.map((c: any, idx: number) => (
                <tr key={c.member_id || idx} className="hover:bg-slate-50">
                  <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-emerald-800">
                    {c.member_code}
                  </td>
                  <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">
                    {c.full_name}
                  </td>
                  <td className="p-2.5 border-r border-slate-200 text-slate-700">{c.member_type}</td>
                  <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold">
                    {c.paid_formatted}
                  </td>
                  <td className="p-2.5 border-r border-slate-200 text-center font-mono font-bold">
                    {c.ratio_percent}%
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-700">{c.credit_formatted}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
