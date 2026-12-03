import React from 'react';
import { Clock, Sparkles, GitCommit, LayoutList, CheckCircle2 } from 'lucide-react';

export interface VietgapPhiLogDocumentProps {
  activeCooperative: any;
  phiLogs: any[];
  phiDocTab: 'COMBINED' | 'TIMELINE' | 'TABLE';
  setPhiDocTab: (tab: 'COMBINED' | 'TIMELINE' | 'TABLE') => void;
  summary?: {
    total_valid_logs?: number;
    verified_count?: number;
    submitted_count?: number;
    rejected_excluded_count?: number;
    active_quarantine_count?: number;
    phi_violation_harvests_count?: number;
    compliance_status?: string;
    compliance_conclusion?: string;
  };
}

export const VietgapPhiLogDocument: React.FC<VietgapPhiLogDocumentProps> = ({
  activeCooperative,
  phiLogs,
  phiDocTab,
  setPhiDocTab,
  summary,
}) => {
  const totalValid = summary?.total_valid_logs ?? phiLogs.length;
  const verifiedCount = summary?.verified_count ?? phiLogs.filter((l) => l.status === 'VERIFIED').length;
  const rejectedExcluded = summary?.rejected_excluded_count ?? 0;
  const activeQuarantine = summary?.active_quarantine_count ?? phiLogs.filter((l) => l.isInQuarantine).length;
  const violationsCount = summary?.phi_violation_harvests_count ?? 0;
  const verifiedPct = totalValid > 0 ? Math.round((verifiedCount / totalValid) * 100) : 0;
  const conclusionText =
    summary?.compliance_conclusion ||
    (totalValid === 0
      ? 'Chưa có lượt nhật ký canh tác hợp lệ trong phạm vi trích xuất.'
      : violationsCount > 0
      ? `CẢNH BÁO: Phát hiện ${violationsCount} phiếu thu hoạch trước ngày an toàn PHI.`
      : `Đã ghi nhận ${totalValid} lượt nhật ký hợp lệ (${verifiedCount} lượt đã thẩm định ICS, loại trừ ${rejectedExcluded} lượt bị từ chối).`);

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
          <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide">Đã Thẩm Định ICS</div>
          <div className="text-xl font-black text-emerald-900 mt-0.5">{verifiedPct}%</div>
          <div className="text-[10px] text-emerald-700 font-medium">{verifiedCount}/{totalValid} lượt hợp lệ</div>
        </div>
        <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
          <div className="text-[10px] font-bold text-blue-800 uppercase tracking-wide">Đang Cách Ly PHI</div>
          <div className="text-xl font-black text-blue-900 mt-0.5">{activeQuarantine} lượt</div>
          <div className="text-[10px] text-blue-700 font-medium">Loại trừ REJECTED: {rejectedExcluded}</div>
        </div>
        <div className={`p-3 rounded-xl border ${violationsCount > 0 ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'}`}>
          <div className={`text-[10px] font-bold uppercase tracking-wide ${violationsCount > 0 ? 'text-rose-800' : 'text-amber-800'}`}>Chốt Chặn KCS</div>
          <div className={`text-xl font-black mt-0.5 ${violationsCount > 0 ? 'text-rose-900' : 'text-amber-900'}`}>{violationsCount} Vi Phạm</div>
          <div className={`text-[10px] font-medium ${violationsCount > 0 ? 'text-rose-700' : 'text-amber-700'}`}>Đối soát thu hoạch vs PHI</div>
        </div>
        <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
          <div className="text-[10px] font-bold text-purple-800 uppercase tracking-wide">Trạng Thái TC-C.2.2</div>
          <div className="text-xl font-black text-purple-900 mt-0.5">{violationsCount === 0 && verifiedCount > 0 ? 'Đạt 5.0 / 5.0' : 'Cần Rà Soát'}</div>
          <div className="text-[10px] text-purple-700 font-medium">Thang tối đa 5.0đ (QĐ 148)</div>
        </div>
      </div>

      <div className={`p-4 rounded-xl border text-xs space-y-2 ${violationsCount > 0 ? 'bg-rose-50 border-rose-200 text-rose-950' : 'bg-emerald-50/80 border-emerald-200'}`}>
        <p>
          <strong>Kết luận kiểm soát tại {activeCooperative?.legal_name || 'Hợp tác xã'}:</strong> {conclusionText}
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
              phiLogs.map((log: any, i: number) => {
                const isVerified = !log.status || log.status === 'VERIFIED';
                const inQuarantine = Boolean(log.isInQuarantine);
                return (
                <div
                  key={i}
                  className={`p-3.5 rounded-xl border bg-white shadow-xs transition break-inside-avoid ${
                    inQuarantine
                      ? 'border-amber-300 hover:border-amber-400'
                      : 'border-emerald-200 hover:border-emerald-300'
                  }`}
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
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 font-black text-[10px] rounded-full border ${
                          inQuarantine
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        }`}
                      >
                        {inQuarantine
                          ? `ĐANG CÁCH LY (${log.phiDays} NGÀY)`
                          : log.phiDays === 0
                          ? 'AN TOÀN NGAY'
                          : `CÁCH LY ${log.phiDays} NGÀY`}
                      </span>
                      <span
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded ${
                          isVerified
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isVerified ? 'Đã duyệt ICS' : 'Chờ duyệt ICS'}
                      </span>
                    </div>
                  </div>

                  {/* Visual Timeline Bar */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="text-slate-500 flex items-center gap-1 font-mono">
                        <Clock className="w-3.5 h-3.5 text-slate-400" /> Ngày xử lý: {log.date}
                      </span>
                      <span className={`${inQuarantine ? 'text-amber-700' : 'text-emerald-700'} flex items-center gap-1 font-mono`}>
                        <CheckCircle2 className={`w-3.5 h-3.5 ${inQuarantine ? 'text-amber-600' : 'text-emerald-600'}`} /> An toàn: {log.safeDate}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          inQuarantine ? 'bg-amber-500 w-2/3' : 'bg-emerald-600 w-full'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="text-slate-500">
                        {inQuarantine ? 'Trạng thái: Đang cách ly PHI' : 'Tiến độ cách ly: 100%'}
                      </span>
                      <span className={`${inQuarantine ? 'text-amber-800' : 'text-emerald-800'} font-bold`}>
                        {inQuarantine
                          ? 'CHƯA ĐẾN NGÀY THU HOẠCH AN TOÀN'
                          : isVerified
                          ? '✓ ĐÃ ĐỦ THỜI GIAN CÁCH LY (CHO PHÉP THU HOẠCH)'
                          : '✓ ĐỦ NGÀY PHI (CHỜ DUYỆT ICS)'}
                      </span>
                    </div>
                  </div>
                </div>
                );
              })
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
                  <th className="p-2.5 text-center border-r border-slate-200 w-10">STT</th>
                  <th className="p-2.5 border-r border-slate-200">Ngày Xử Lý</th>
                  <th className="p-2.5 border-r border-slate-200">Lô / Thửa Đất &amp; Diện Tích</th>
                  <th className="p-2.5 border-r border-slate-200">Hoạt Động / Vật Tư</th>
                  <th className="p-2.5 border-r border-slate-200">Hoạt Chất &amp; Liều Lượng</th>
                  <th className="p-2.5 border-r border-slate-200">Đối Tượng Phòng Trừ</th>
                  <th className="p-2.5 border-r border-slate-200 text-center">PHI &amp; Ngày An Toàn</th>
                  <th className="p-2.5 border-r border-slate-200">Người Thực Hiện</th>
                  <th className="p-2.5 text-center">Tiến Độ &amp; Kiểm Định</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
                {phiLogs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500 italic">
                      Chưa có nhật ký canh tác ghi nhận trong kỳ
                    </td>
                  </tr>
                ) : (
                  phiLogs.map((log: any, i: number) => {
                    const isVerified = !log.status || log.status === 'VERIFIED';
                    const inQuarantine = Boolean(log.isInQuarantine);
                    return (
                    <tr key={i} className="hover:bg-slate-50 transition-colors">
                      <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-mono font-medium">
                        {log.date}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 font-bold text-slate-800">
                        <div>{log.plot}</div>
                        {log.area && <div className="text-[10px] font-normal text-slate-500">{log.area}</div>}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-900">
                        <span className="font-bold">{log.material}</span> ({log.action})
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-700">
                        {log.activeIngredient} &bull; {log.dose}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-700">
                        {log.pestTarget || 'Phòng ngừa định kỳ'}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-center font-mono">
                        <div className="font-bold text-amber-700">{log.phiDays} ngày</div>
                        <div className="text-[10px] font-bold text-emerald-800">{log.safeDate}</div>
                      </td>
                      <td className="p-2.5 border-r border-slate-200 text-slate-700">
                        {log.performer || 'Xã viên phụ trách'}
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`px-2 py-0.5 font-black text-[10px] rounded-full border ${
                              inQuarantine
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : isVerified
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-blue-100 text-blue-800 border-blue-300'
                            }`}
                          >
                            {inQuarantine
                              ? 'ĐANG CÁCH LY PHI'
                              : isVerified
                              ? 'ĐẠT AN TOÀN (ĐÃ DUYỆT)'
                              : 'ĐỦ PHI (CHỜ DUYỆT)'}
                          </span>
                          <div className="w-16 bg-slate-100 h-1 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                inQuarantine ? 'bg-amber-500 w-2/3' : 'bg-emerald-600 w-full'
                              }`}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
