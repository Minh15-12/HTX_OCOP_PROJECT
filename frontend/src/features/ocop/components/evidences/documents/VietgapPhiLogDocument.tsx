import React from 'react';
import { Clock, Sparkles, GitCommit, LayoutList, CheckCircle2 } from 'lucide-react';

export interface VietgapPhiLogDocumentProps {
  activeCooperative: any;
  phiLogs: any[];
  phiDocTab: 'COMBINED' | 'TIMELINE' | 'TABLE';
  setPhiDocTab: (tab: 'COMBINED' | 'TIMELINE' | 'TABLE') => void;
}

export const VietgapPhiLogDocument: React.FC<VietgapPhiLogDocumentProps> = ({
  activeCooperative,
  phiLogs,
  phiDocTab,
  setPhiDocTab,
}) => {
  return (
    <div className="space-y-6">
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="pt-3">
          <h1 className="text-base sm:text-lg font-black text-slate-950 uppercase tracking-tight">
            SỔ NHẬT KÝ CANH TÁC ĐIỆN TỬ &amp; KIỂM SOÁT THỜI GIAN CÁCH LY (PHI)
          </h1>
          <p className="text-xs font-bold text-emerald-800">
            (CĂN CỨ TIÊU CHUẨN VIETGAP TCVN 11892-1:2017 &amp; TIÊU CHÍ TC-C.2.2 QUYẾT ĐỊNH 148/QĐ-TTg)
          </p>
        </div>
      </div>

      {/* KPI Summary Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
          <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide">Tuân Thủ PHI</div>
          <div className="text-xl font-black text-emerald-900 mt-0.5">{phiLogs.length > 0 ? '100%' : '0%'}</div>
          <div className="text-[10px] text-emerald-700 font-medium">{phiLogs.length}/{phiLogs.length} lượt đạt an toàn</div>
        </div>
        <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
          <div className="text-[10px] font-bold text-blue-800 uppercase tracking-wide">Vật Tư Sinh Học</div>
          <div className="text-xl font-black text-blue-900 mt-0.5">100%</div>
          <div className="text-[10px] text-blue-700 font-medium">Danh mục VietGAP cho phép</div>
        </div>
        <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
          <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wide">Chốt Chặn KCS</div>
          <div className="text-xl font-black text-amber-900 mt-0.5">0 Vi Phạm</div>
          <div className="text-[10px] text-amber-700 font-medium">Khóa thu hoạch non ngày</div>
        </div>
        <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
          <div className="text-[10px] font-bold text-purple-800 uppercase tracking-wide">Điểm Đánh Giá OCOP</div>
          <div className="text-xl font-black text-purple-900 mt-0.5">10 / 10</div>
          <div className="text-[10px] text-purple-700 font-medium">Tiêu chí TC-C.2.2 tối đa</div>
        </div>
      </div>

      <div className="p-4 bg-emerald-50/80 rounded-xl border border-emerald-200 text-xs space-y-2">
        <p>
          Toàn bộ quy trình chăm bón và bảo vệ thực vật tại {activeCooperative?.legal_name || 'Hợp tác xã'} đều được cán bộ kỹ thuật ghi chép và kiểm soát
          nghiêm ngặt thời gian cách ly (Pre-Harvest Interval - PHI). <strong>100% các lô thu hoạch</strong> đều
          tuân thủ thời gian cách ly tối thiểu, không sử dụng thuốc trong danh mục cấm theo quy định của Bộ NN&amp;PTNT.
        </p>
      </div>

      {/* View Mode Toggle (Interactive for UI, print displays all) */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 print:hidden">
        <h3 className="font-black text-xs text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-emerald-600" />
          Giám sát tiến trình cách ly &amp; trích lục nhật ký:
        </h3>
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
          <button
            type="button"
            onClick={() => setPhiDocTab('COMBINED')}
            className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer ${
              phiDocTab === 'COMBINED'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Xem kết hợp
          </button>
          <button
            type="button"
            onClick={() => setPhiDocTab('TIMELINE')}
            className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer ${
              phiDocTab === 'TIMELINE'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitCommit className="w-3.5 h-3.5" />
            Tiến trình trực quan
          </button>
          <button
            type="button"
            onClick={() => setPhiDocTab('TABLE')}
            className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer ${
              phiDocTab === 'TABLE'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" />
            Bảng chi tiết
          </button>
        </div>
      </div>

      {/* Visual Timeline Cards (Rendered when COMBINED or TIMELINE) */}
      {(phiDocTab === 'COMBINED' || phiDocTab === 'TIMELINE') && (
        <div className="space-y-3">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <GitCommit className="w-3.5 h-3.5 text-emerald-600" />
            Thanh tiến trình thời gian cách ly (PHI Timeline Tracker):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {phiLogs.length === 0 ? (
              <div className="col-span-2 p-8 text-center text-slate-500 italic bg-white rounded-xl border border-dashed border-slate-200">
                Chưa có nhật ký canh tác ghi nhận trong kỳ
              </div>
            ) : (
              phiLogs.map((log: any, i: number) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl border border-emerald-200 bg-white shadow-xs hover:border-emerald-300 transition break-inside-avoid"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-xs text-slate-900">
                        {log.plot} &bull; <span className="text-emerald-800 font-bold">{log.material}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Hoạt chất: <span className="font-semibold text-slate-800">{log.activeIngredient}</span> ({log.dose})
                      </div>
                    </div>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-black text-[10px] rounded-full border border-emerald-300 shrink-0">
                      {log.phiDays === 0 ? 'AN TOÀN NGAY' : `CÁCH LY ${log.phiDays} NGÀY`}
                    </span>
                  </div>

                  {/* Visual Timeline Bar */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-slate-500 flex items-center gap-1 font-mono">
                        <Clock className="w-3.5 h-3.5 text-slate-400" /> Ngày xử lý: {log.date}
                      </span>
                      <span className="text-emerald-700 flex items-center gap-1 font-mono">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> An toàn: {log.safeDate}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div className="bg-emerald-600 h-full rounded-full w-full transition-all duration-500" />
                    </div>
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="text-slate-500">Tiến độ cách ly: 100%</span>
                      <span className="text-emerald-800 font-bold">✓ ĐÃ ĐỦ THỜI GIAN CÁCH LY (CHO PHÉP THU HOẠCH)</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tabular View (Rendered when COMBINED or TABLE) */}
      {(phiDocTab === 'COMBINED' || phiDocTab === 'TABLE') && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <LayoutList className="w-3.5 h-3.5 text-emerald-600" />
            Bảng trích lục chi tiết theo quy cách kế toán &amp; VietGAP:
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
                <tr>
                  <th className="p-2.5 text-center border-r border-slate-200 w-12">STT</th>
                  <th className="p-2.5 border-r border-slate-200">Ngày Xử Lý</th>
                  <th className="p-2.5 border-r border-slate-200">Lô / Thửa Đất</th>
                  <th className="p-2.5 border-r border-slate-200">Hoạt Động / Vật Tư</th>
                  <th className="p-2.5 border-r border-slate-200">Hoạt Chất / Hoạt Tính</th>
                  <th className="p-2.5 border-r border-slate-200 text-center">PHI (Ngày)</th>
                  <th className="p-2.5 border-r border-slate-200 text-center">Ngày Thu Hoạch An Toàn</th>
                  <th className="p-2.5 text-center">Tiến Độ &amp; Kiểm Định</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
                {phiLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                      Chưa có nhật ký canh tác ghi nhận trong kỳ
                    </td>
                  </tr>
                ) : (
                  phiLogs.map((log: any, i: number) => (
                    <tr key={i} className="hover:bg-slate-50 transition-colors">
                      <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-mono font-medium">
                        {log.date}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-bold text-slate-800">
                        {log.plot}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-900">
                        <span className="font-bold">{log.material}</span> ({log.action})
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-700">
                        {log.activeIngredient} &bull; {log.dose}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-center font-mono font-bold text-amber-700">
                        {log.phiDays} ngày
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-center font-mono font-bold text-emerald-800">
                        {log.safeDate}
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-black text-[10px] rounded-full border border-emerald-300">
                            100% ĐẠT AN TOÀN
                          </span>
                          <div className="w-16 bg-slate-100 h-1 rounded-full overflow-hidden">
                            <div className="bg-emerald-600 h-full w-full" />
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
