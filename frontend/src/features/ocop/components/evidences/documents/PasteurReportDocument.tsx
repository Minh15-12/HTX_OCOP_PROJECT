import React from 'react';
import { ShieldCheck, CheckCircle2, FileCheck, AlertCircle } from 'lucide-react';

interface PasteurReportDocumentProps {
  cooperativeName?: string;
  sha256?: string;
}

export const PasteurReportDocument: React.FC<PasteurReportDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  sha256 = 'd1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2',
}) => {
  const activeIngredients = [
    { group: 'Nhóm Lân hữu cơ', items: ['Chlorpyrifos', 'Diazinon', 'Malathion', 'Fenitrothion', 'Dimethoate', 'Methamidophos', 'Acephate', 'ProfenoFos', 'Triazophos', 'Parathion-methyl'] },
    { group: 'Nhóm Cúc tổng hợp (Pyrethroid)', items: ['Cypermethrin', 'Deltamethrin', 'Permethrin', 'Lambda-cyhalothrin', 'Fenvalerate', 'Bifenthrin', 'Beta-cyfluthrin'] },
    { group: 'Nhóm Trừ nấm & Diệt khuẩn', items: ['Difenoconazole', 'Azoxystrobin', 'Metalaxyl', 'Hexaconazole', 'Carbendazim', 'Tebuconazole', 'Propiconazole', 'Mancozeb', 'Chlorothalonil', 'Kresoxim-methyl'] },
    { group: 'Nhóm Trừ sâu sinh học & Khác', items: ['Imidacloprid', 'Abamectin', 'Emamectin benzoate', 'Thiamethoxam', 'Acetamiprid', 'Clothianidin', 'Fipronil', 'Spinosad', 'Indoxacarb', 'Chlorantraniliprole', 'Diafenthiuron', 'Lufenuron', 'Pyridaben', 'Buprofezin', 'Glyphosate', 'Paraquat', '2,4-D', 'Atrazine'] },
  ];

  return (
    <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md space-y-6 text-slate-800 print:border-none print:p-0">
      {/* Official Header */}
      <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="text-[11px] font-black text-slate-900 uppercase tracking-wide">
            BỘ Y TẾ — CỤC AN TOÀN THỰC PHẨM
          </div>
          <div className="text-sm font-black text-blue-950 uppercase mt-0.5">
            VIỆN PASTEUR THÀNH PHỐ HỒ CHÍ MINH
          </div>
          <div className="text-[10.5px] text-slate-500">
            Khoa Xét nghiệm An toàn Thực phẩm & Dinh dưỡng — VILAS 047
          </div>
        </div>
        <div className="text-right sm:text-right shrink-0">
          <div className="font-mono text-xs font-bold text-slate-700">
            Số phiếu: <strong className="text-slate-950 font-black">PAST-LD-8821/2025</strong>
          </div>
          <div className="text-[10px] text-slate-500">Ngày trả kết quả: 18/01/2025</div>
        </div>
      </div>

      {/* Report Title */}
      <div className="text-center space-y-1">
        <h1 className="text-lg sm:text-xl font-black text-slate-950 uppercase tracking-tight">
          PHIẾU PHÂN TÍCH DƯ LƯỢNG THUỐC BẢO VỆ THỰC VẬT
        </h1>
        <p className="text-xs font-bold text-emerald-800 uppercase">
          (SÀNG LỌC ĐA DƯ LƯỢNG 45 HOẠT CHẤT THEO THÔNG TƯ 50/2016/TT-BYT & QUYẾT ĐỊNH 148/QĐ-TTg)
        </p>
      </div>

      {/* Sample Details Box */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <span className="font-bold text-slate-500">Khách hàng gửi mẫu:</span>{' '}
          <strong className="text-slate-900">{cooperativeName}</strong>
        </div>
        <div>
          <span className="font-bold text-slate-500">Ký hiệu mẫu:</span>{' '}
          <strong className="text-slate-900 font-mono">Ớt chuông Sweet Palermo (Lô VT-2026-01)</strong>
        </div>
        <div>
          <span className="font-bold text-slate-500">Phương pháp thử:</span>{' '}
          <span className="text-slate-700 font-mono">LC-MS/MS & GC-MS/MS (QuEChERS EN 15662)</span>
        </div>
        <div>
          <span className="font-bold text-slate-500">Giới hạn định lượng (LOQ):</span>{' '}
          <span className="font-mono text-slate-800">0.005 — 0.010 mg/kg</span>
        </div>
      </div>

      {/* 45 Active Ingredients Screen Matrix */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-black text-slate-900 uppercase tracking-wide">
            Danh mục 45 hoạt chất thuốc BVTV kiểm nghiệm:
          </span>
          <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-900 font-extrabold rounded-full text-[10.5px] border border-emerald-300">
            100% ĐẠT TIÊU CHUẨN AN TOÀN
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {activeIngredients.map((grp, i) => (
            <div key={i} className="border border-slate-200 rounded-xl p-3 bg-white space-y-2">
              <div className="font-bold text-slate-900 text-[11px] pb-1 border-b border-slate-100 flex items-center justify-between">
                <span>{grp.group} ({grp.items.length} hoạt chất)</span>
                <span className="text-emerald-700 font-black text-[10px]">KPH</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {grp.items.map((it, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-50 text-slate-700 border border-slate-200 rounded text-[10px] font-mono"
                    title={`${it}: Không phát hiện (KPH < LOQ)`}
                  >
                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                    <span>{it}</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Official Verdict */}
      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-300 text-xs space-y-1">
        <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          KẾT LUẬN KIỂM NGHIỆM:
        </div>
        <p className="text-slate-800 leading-relaxed">
          Tất cả <strong>45/45 hoạt chất thuốc bảo vệ thực vật</strong> trong danh mục phân tích đều có kết quả <strong>KHÔNG PHÁT HIỆN (KPH &lt; LOQ)</strong>. Mẫu hoàn toàn tuân thủ quy chuẩn an toàn vệ sinh thực phẩm theo <strong>Thông tư 50/2016/TT-BYT</strong> của Bộ Y tế và đáp ứng chỉ tiêu an toàn thực phẩm xuất khẩu.
        </p>
      </div>

      {/* Signatures & Hash */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-slate-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 xác thực:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-slate-50 p-2 rounded border border-slate-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">TP. Hồ Chí Minh, ngày 18 tháng 01 năm 2025</div>
          <div className="font-extrabold text-slate-900 uppercase">
            TRƯỞNG KHOA XÉT NGHIỆM ATTP
          </div>
          <div className="pt-8 font-serif font-black text-slate-900 text-sm">
            PGS. TS. Lê Thị Mai Lan
          </div>
        </div>
      </div>
    </div>
  );
};
