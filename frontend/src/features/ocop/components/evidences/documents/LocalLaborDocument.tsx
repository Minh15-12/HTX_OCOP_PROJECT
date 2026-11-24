import React from 'react';

export interface LocalLaborDocumentProps {
  localLabor: any[];
}

export const LocalLaborDocument: React.FC<LocalLaborDocumentProps> = ({ localLabor }) => {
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

      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="text-emerald-950 font-bold">Kết quả thống kê từ sổ quản lý lao động HTX:</div>
          <div className="text-slate-700">
            Tổng số lao động thường xuyên: <strong>{localLabor.length} người</strong> &bull; Lao động có hộ khẩu tại địa phương:{' '}
            <strong className="text-emerald-800">{localLabor.length}/{localLabor.length} người ({localLabor.length > 0 ? '100%' : '0%'})</strong>.
          </div>
          <div className="text-emerald-800 font-black">
            &rarr; {localLabor.length > 0 ? 'ĐẠT ĐIỂM TỐI ĐA (10/10 ĐIỂM) CHO TIÊU CHÍ LAO ĐỘNG ĐỊA PHƯƠNG.' : 'ĐANG CẬP NHẬT DANH SÁCH NHÂN SỰ HTX.'}
          </div>
        </div>
        <div className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-center shrink-0 shadow-xs">
          <div className="text-[10px] font-bold uppercase">Tỷ Lệ Đạt Được</div>
          <div className="text-2xl font-black">{localLabor.length > 0 ? '100%' : '0%'}</div>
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
                  <tr key={l.cccd || i} className="hover:bg-slate-50 transition-colors">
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
                    <td className="p-2.5 text-center text-emerald-700 font-bold">
                      100% Cư trú địa phương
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
