import React from 'react';
import { FileText, CheckCircle2, ShieldCheck, QrCode } from 'lucide-react';

interface Quatest3ReportDocumentProps {
  cooperativeName?: string;
  sha256?: string;
}

export const Quatest3ReportDocument: React.FC<Quatest3ReportDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  sha256 = 'b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0',
}) => {
  const testResults = [
    {
      stt: 1,
      parameter: 'Độ ngọt cảm quan (Brix)',
      unit: '°Bx',
      standardReq: '≥ 8.0 °Bx (Chuẩn OCOP 4 sao)',
      result: '9.4',
      method: 'TCVN 7924-2:2008 (Khúc xạ kế quang học)',
      status: 'ĐẠT (VƯỢT CHUẨN)',
      isHighlight: true,
    },
    {
      stt: 2,
      parameter: 'Hàm lượng Vitamin C (Acid Ascorbic)',
      unit: 'mg/100g',
      standardReq: '≥ 80.0 mg/100g',
      result: '142.5',
      method: 'TCVN 8414:2010 (HPLC)',
      status: 'ĐẠT (GẤP 3 LẦN CAM)',
      isHighlight: true,
    },
    {
      stt: 3,
      parameter: 'Hàm lượng đường khử tổng số',
      unit: 'g/100g',
      standardReq: '5.0 - 8.0',
      result: '6.8',
      method: 'AOAC 967.21',
      status: 'ĐẠT',
      isHighlight: false,
    },
    {
      stt: 4,
      parameter: 'Kim loại nặng Chì (Pb)',
      unit: 'mg/kg',
      standardReq: '≤ 0.1 (QCVN 8-2:2011/BYT)',
      result: 'Không phát hiện (KPH, LOD=0.01)',
      method: 'TCVN 8126:2009 (AAS)',
      status: 'ĐẠT AN TOÀN',
      isHighlight: false,
    },
    {
      stt: 5,
      parameter: 'Kim loại nặng Cadimi (Cd)',
      unit: 'mg/kg',
      standardReq: '≤ 0.05 (QCVN 8-2:2011/BYT)',
      result: 'Không phát hiện (KPH, LOD=0.005)',
      method: 'TCVN 8126:2009 (AAS)',
      status: 'ĐẠT AN TOÀN',
      isHighlight: false,
    },
    {
      stt: 6,
      parameter: 'Vi sinh vật Coliforms',
      unit: 'CFU/g',
      standardReq: '≤ 10',
      result: 'Không phát hiện (KPH)',
      method: 'TCVN 6848:2007',
      status: 'ĐẠT AN TOÀN',
      isHighlight: false,
    },
    {
      stt: 7,
      parameter: 'Vi sinh vật Salmonella',
      unit: '/25g',
      standardReq: 'Không được có',
      result: 'Không phát hiện (KPH)',
      method: 'TCVN 10780-1:2017',
      status: 'ĐẠT AN TOÀN',
      isHighlight: false,
    },
  ];

  return (
    <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md space-y-6 text-slate-800 print:border-none print:p-0">
      {/* Official Header */}
      <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="text-[11px] font-black text-slate-900 uppercase tracking-wide">
            BỘ KHOA HỌC VÀ CÔNG NGHỆ — TỔNG CỤC TIÊU CHUẨN ĐO LƯỜNG CHẤT LƯỢNG
          </div>
          <div className="text-sm font-black text-emerald-900 uppercase mt-0.5">
            TRUNG TÂM KỸ THUẬT TIÊU CHUẨN ĐO LƯỜNG CHẤT LƯỢNG 3 (QUATEST 3)
          </div>
          <div className="text-[10.5px] text-slate-500">
            Phòng Thử nghiệm Thực phẩm — Chuẩn ISO/IEC 17025:2017 (VILAS 004)
          </div>
        </div>
        <div className="text-right sm:text-right shrink-0">
          <div className="font-mono text-xs font-bold text-slate-700">
            Số phiếu: <strong className="text-slate-950 font-black">KT3-04921/2025/TN</strong>
          </div>
          <div className="text-[10px] text-slate-500">Ngày phát hành: 15/01/2025</div>
        </div>
      </div>

      {/* Report Title */}
      <div className="text-center space-y-1">
        <h1 className="text-lg sm:text-xl font-black text-slate-950 uppercase tracking-tight">
          PHIẾU KẾT QUẢ THỬ NGHIỆM
        </h1>
        <p className="text-xs font-bold text-emerald-800 uppercase">
          (TEST REPORT — ĐÁNH GIÁ CHỈ TIÊU CHẤT LƯỢNG DINH DƯỠNG & AN TOÀN THỰC PHẨM OCOP)
        </p>
      </div>

      {/* Sample & Client Info */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <span className="font-bold text-slate-500">Tên mẫu thử:</span>{' '}
          <strong className="text-slate-900">Ớt chuông ngọt Sweet Palermo Đỏ Đà Lạt</strong>
        </div>
        <div>
          <span className="font-bold text-slate-500">Đơn vị gửi mẫu:</span>{' '}
          <strong className="text-slate-900">{cooperativeName}</strong>
        </div>
        <div>
          <span className="font-bold text-slate-500">Tình trạng mẫu:</span>{' '}
          <span className="text-slate-700">Mẫu tươi nguyên quả đóng gói chân không, 2.0 kg</span>
        </div>
        <div>
          <span className="font-bold text-slate-500">Thời gian thử nghiệm:</span>{' '}
          <span className="font-mono text-slate-800">10/01/2025 — 14/01/2025</span>
        </div>
      </div>

      {/* Results Table */}
      <div className="overflow-x-auto border border-slate-300 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300 text-[11px]">
            <tr>
              <th className="p-2.5 text-center w-12 border-r border-slate-200">STT</th>
              <th className="p-2.5 border-r border-slate-200">Tên chỉ tiêu thử nghiệm</th>
              <th className="p-2.5 text-center border-r border-slate-200 w-20">Đơn vị</th>
              <th className="p-2.5 border-r border-slate-200">Quy chuẩn / Ngưỡng OCOP</th>
              <th className="p-2.5 text-center border-r border-slate-200 font-bold text-emerald-900">Kết quả thử nghiệm</th>
              <th className="p-2.5 border-r border-slate-200">Phương pháp thử</th>
              <th className="p-2.5 text-center">Đánh giá</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[11px]">
            {testResults.map((r) => (
              <tr key={r.stt} className={r.isHighlight ? 'bg-emerald-50/70 font-semibold' : 'hover:bg-slate-50'}>
                <td className="p-2.5 text-center font-mono text-slate-500 border-r border-slate-200">{r.stt}</td>
                <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">{r.parameter}</td>
                <td className="p-2.5 text-center border-r border-slate-200 font-mono">{r.unit}</td>
                <td className="p-2.5 border-r border-slate-200 text-slate-700">{r.standardReq}</td>
                <td className="p-2.5 text-center border-r border-slate-200 font-mono font-black text-sm text-emerald-950">
                  {r.result}
                </td>
                <td className="p-2.5 border-r border-slate-200 text-slate-600 font-mono text-[10px]">{r.method}</td>
                <td className="p-2.5 text-center">
                  <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                    r.isHighlight ? 'bg-emerald-200 text-emerald-950' : 'bg-slate-100 text-slate-800'
                  }`}>
                    {r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary Verdict */}
      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-300 text-xs space-y-1">
        <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          KẾT LUẬN GIÁM ĐỊNH KỸ THUẬT:
        </div>
        <p className="text-slate-800 leading-relaxed">
          Mẫu thử nghiệm đáp ứng toàn diện các tiêu chí chất lượng đặc thù theo <strong>Quyết định 148/QĐ-TTg</strong> phân hạng OCOP 4 sao và Quy chuẩn kỹ thuật quốc gia <strong>QCVN 8-2:2011/BYT</strong> về giới hạn kim loại nặng và an toàn sinh học.
        </p>
      </div>

      {/* Footer Signatures */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-slate-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 đối soát:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-slate-50 p-2 rounded border border-slate-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">TP. Hồ Chí Minh, ngày 15 tháng 01 năm 2025</div>
          <div className="font-extrabold text-slate-900 uppercase">
            TRƯỞNG PHÒNG THỬ NGHIỆM THỰC PHẨM
          </div>
          <div className="pt-8 font-serif font-black text-slate-900 text-sm">
            TS. Trần Văn Khánh
          </div>
        </div>
      </div>
    </div>
  );
};
