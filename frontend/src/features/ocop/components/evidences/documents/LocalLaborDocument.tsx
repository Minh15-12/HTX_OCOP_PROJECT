import React from 'react';

export interface LocalLaborDocumentProps {
  localLabor: any[];
  summary?: {
    total?: number;
    local_count?: number;
    non_local_count?: number;
    missing_address_count?: number;
    local_ratio?: number;
    qd148_assessment?: string;
  };
}

export const LocalLaborDocument: React.FC<LocalLaborDocumentProps> = ({ localLabor, summary }) => {
  const totalCount = summary?.total ?? localLabor.length;
  const localCount = summary?.local_count ?? localLabor.filter((l) => l.residencyStatus === 'LOCAL').length;
  const localRatio = summary?.local_ratio ?? (totalCount > 0 ? Math.round((localCount / totalCount) * 1000) / 10 : 0);
  const assessmentText =
    summary?.qd148_assessment ||
    (totalCount === 0
      ? 'CHƯA CÓ DỮ LIỆU THÀNH VIÊN HOẠT ĐỘNG TRONG PHẠM VI TRÍCH XUẤT.'
      : localRatio >= 80
      ? `ĐẠT NGƯỠNG >= 80% (${localRatio}%) — ĐẠT MỨC TỐI ĐA 5.0/5.0 ĐIỂM CHO TIÊU CHÍ TC-A.2.1.`
      : `TỶ LỆ LAO ĐỘNG ĐỊA PHƯƠNG ${localRatio}% — CẦN BỔ SUNG ĐỊA CHỈ CƯ TRÚ HOẶC ĐỐI SOÁT THEO QĐ 148.`);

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
            BÁO CÁO TỶ LỆ SỬ DỤNG LAO ĐỘNG ĐỊA PHƯƠNG
          </h1>
          <p className="text-xs font-bold text-emerald-800">
            (ĐÁP ỨNG TIÊU CHÍ TC-A.2.1 THEO QUYẾT ĐỊNH 148/QĐ-TTg — YÊU CẦU &ge; 80%)
          </p>
        </div>
      </div>

      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs ${localRatio >= 80 ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
        <div className="space-y-1">
          <div className="text-slate-900 font-bold">Kết quả đối soát thực tế từ sổ thành viên HTX (ACTIVE):</div>
          <div className="text-slate-700">
            Tổng số thành viên hoạt động: <strong>{totalCount} người</strong> &bull; Lao động cư trú tại địa phương:{' '}
            <strong className="text-emerald-800">{localCount}/{totalCount} người ({localRatio}%)</strong>
            {(summary?.missing_address_count ?? 0) > 0 && (
              <span className="text-amber-700 font-semibold"> &bull; Thiếu địa chỉ: {summary?.missing_address_count}</span>
            )}
          </div>
          <div className={`font-black ${localRatio >= 80 ? 'text-emerald-800' : 'text-amber-800'}`}>
            &rarr; {assessmentText}
          </div>
        </div>
        <div className={`px-4 py-2 text-white rounded-xl text-center shrink-0 shadow-xs ${localRatio >= 80 ? 'bg-emerald-600' : 'bg-amber-600'}`}>
          <div className="text-[10px] font-bold uppercase">Tỷ Lệ Đạt Được</div>
          <div className="text-2xl font-black">{localRatio}%</div>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-black text-xs text-slate-900 uppercase tracking-wide">
          Danh sách trích lục nhân sự &amp; hộ khẩu địa phương:
        </h3>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
              <tr>
                <th className="p-2.5 text-center border-r border-slate-200 w-12">STT</th>
                <th className="p-2.5 border-r border-slate-200">Họ và Tên</th>
                <th className="p-2.5 border-r border-slate-200 text-center">Năm Sinh</th>
                <th className="p-2.5 border-r border-slate-200">Số CCCD</th>
                <th className="p-2.5 border-r border-slate-200">Hộ Khẩu Thường Trú</th>
                <th className="p-2.5 border-r border-slate-200">Vị Trí Công Tác</th>
                <th className="p-2.5 text-center">Xác Nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
              {localLabor.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                    Chưa có dữ liệu danh sách lao động
                  </td>
                </tr>
              ) : (
                localLabor.map((l: any, i: number) => (
                  <tr key={l.code || l.cccd || i} className="hover:bg-slate-50 transition-colors">
                    <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                      {String(i + 1).padStart(2, '0')}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">
                      {l.name}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-center font-mono">
                      {l.birthYear}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-mono text-slate-600">
                      {l.cccd}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-slate-700">
                      {l.address}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-semibold text-slate-800">
                      {l.role}
                    </td>
                    <td className="p-2.5 text-center font-bold">
                      {l.residencyStatus === 'MISSING' ? (
                        <span className="text-amber-700">Thiếu thông tin ĐC</span>
                      ) : l.residencyStatus === 'NON_LOCAL' ? (
                        <span className="text-slate-600">Ngoài địa bàn</span>
                      ) : (
                        <span className="text-emerald-700">Cư trú địa phương</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
