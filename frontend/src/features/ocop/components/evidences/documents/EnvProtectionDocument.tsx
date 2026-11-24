import React from 'react';
import { ShieldCheck, CheckCircle2, Leaf, Recycle, Trash2 } from 'lucide-react';

interface EnvProtectionDocumentProps {
  cooperativeName?: string;
  sha256?: string;
}

export const EnvProtectionDocument: React.FC<EnvProtectionDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  sha256 = 'd5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6',
}) => {
  return (
    <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md space-y-6 text-slate-800 print:border-none print:p-0">
      {/* Official Header */}
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="pt-3">
          <div className="text-xs font-black text-slate-600 uppercase">
            UBND TỈNH LÂM ĐỒNG — SỞ TÀI NGUYÊN VÀ MÔI TRƯỜNG
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-950 uppercase tracking-tight mt-1">
            KẾ HOẠCH BẢO VỆ MÔI TRƯỜNG & BIÊN BẢN THU GOM RÁC THẢI NGUY HẠI
          </h1>
          <p className="text-xs font-mono font-bold text-emerald-800">
            Số hồ sơ: 09/ĐA-STNMT &bull; Phê duyệt theo Quyết định số 148/QĐ-TTg (Tiêu chí TC-A.4.1)
          </p>
        </div>
      </div>

      {/* Overview & Legal Base */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs space-y-2">
        <p className="font-semibold text-slate-700">
          Căn cứ Thông tư liên tịch số <strong>05/2016/TTLT-BNNPTNT-BTNMT</strong> về việc hướng dẫn thu gom, vận chuyển và xử lý bao gói thuốc bảo vệ thực vật sau sử dụng;
        </p>
        <p className="font-semibold text-slate-700">
          Chủ cơ sở thực hiện: <strong className="text-slate-950 uppercase">{cooperativeName}</strong> (Địa bàn hoạt động: Xã Đạ Sar, Huyện Lạc Dương & Phường 12, TP. Đà Lạt).
        </p>
      </div>

      {/* 3 Core Environmental Measures */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
        <div className="border border-emerald-200 rounded-xl p-4 bg-emerald-50/50 space-y-2">
          <div className="font-extrabold text-emerald-950 flex items-center gap-1.5 text-[11px]">
            <Trash2 className="w-4 h-4 text-emerald-700 shrink-0" />
            24 BỂ CHỨA BAO GÓI BVTV
          </div>
          <p className="text-slate-700 leading-relaxed text-[10.5px]">
            Bố trí 24 bể chứa bằng xi măng đúc tiêu chuẩn, có nắp đậy kín chống mưa tràn tại đầu các luống nhà kính canh tác. Tuyệt đối không để chai lọ thuốc vứt bỏ ngoài ruộng.
          </p>
        </div>

        <div className="border border-blue-200 rounded-xl p-4 bg-blue-50/50 space-y-2">
          <div className="font-extrabold text-blue-950 flex items-center gap-1.5 text-[11px]">
            <Recycle className="w-4 h-4 text-blue-700 shrink-0" />
            TÁI CHẾ PHỤ PHẨM HỮU CƠ
          </div>
          <p className="text-slate-700 leading-relaxed text-[10.5px]">
            Toàn bộ cành lá, tàn dư thực vật sau thu hoạch (khoảng 35 tấn/năm) được thu gom và ủ yếm khí bằng men vi sinh Trichoderma thành phân compost bón lót ngược lại cho đất.
          </p>
        </div>

        <div className="border border-purple-200 rounded-xl p-4 bg-purple-50/50 space-y-2">
          <div className="font-extrabold text-purple-950 flex items-center gap-1.5 text-[11px]">
            <Leaf className="w-4 h-4 text-purple-700 shrink-0" />
            TIẾT KIỆM NƯỚC TƯỚI 40%
          </div>
          <p className="text-slate-700 leading-relaxed text-[10.5px]">
            100% diện tích sử dụng hệ thống tưới nhỏ giọt tự động bù áp Israel kết hợp châm phân Fertigation, tiết kiệm 40% lượng nước ngầm so với phương pháp tưới phun truyền thống.
          </p>
        </div>
      </div>

      {/* Hazardous Waste Transfer Handover Table */}
      <div className="space-y-2">
        <div className="font-extrabold text-xs text-slate-900 uppercase">
          Biên bản bàn giao chất thải nguy hại (Bao gói thuốc BVTV sau sử dụng):
        </div>
        <div className="overflow-x-auto border border-slate-300 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300 text-[11px]">
              <tr>
                <th className="p-2.5 text-center w-12 border-r border-slate-200">Đợt</th>
                <th className="p-2.5 border-r border-slate-200">Thời gian bàn giao</th>
                <th className="p-2.5 border-r border-slate-200">Đơn vị tiếp nhận vận chuyển & xử lý</th>
                <th className="p-2.5 text-center border-r border-slate-200">Khối lượng (kg)</th>
                <th className="p-2.5 text-center border-r border-slate-200">Mã chất thải nguy hại</th>
                <th className="p-2.5 text-center">Xác nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px]">
              <tr className="hover:bg-slate-50">
                <td className="p-2.5 text-center font-mono border-r border-slate-200">01</td>
                <td className="p-2.5 border-r border-slate-200 font-mono">15/06/2025</td>
                <td className="p-2.5 border-r border-slate-200 font-semibold">Công ty CP Dịch vụ Đô thị Đà Lạt</td>
                <td className="p-2.5 text-center font-mono font-bold border-r border-slate-200">128.5 kg</td>
                <td className="p-2.5 text-center font-mono border-r border-slate-200">19 02 01</td>
                <td className="p-2.5 text-center text-emerald-700 font-bold">ĐÃ THIÊU HỦY</td>
              </tr>
              <tr className="hover:bg-slate-50">
                <td className="p-2.5 text-center font-mono border-r border-slate-200">02</td>
                <td className="p-2.5 border-r border-slate-200 font-mono">20/12/2025</td>
                <td className="p-2.5 border-r border-slate-200 font-semibold">Công ty CP Dịch vụ Đô thị Đà Lạt</td>
                <td className="p-2.5 text-center font-mono font-bold border-r border-slate-200">142.0 kg</td>
                <td className="p-2.5 text-center font-mono border-r border-slate-200">19 02 01</td>
                <td className="p-2.5 text-center text-emerald-700 font-bold">ĐÃ THIÊU HỦY</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Signatures & Hash */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-slate-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 đối soát hồ sơ môi trường:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-slate-50 p-2 rounded border border-slate-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">Lâm Đồng, ngày 25 tháng 12 năm 2025</div>
          <div className="font-extrabold text-slate-900 uppercase">
            XÁC NHẬN CỦA ĐƠN VỊ THU GOM XỬ LÝ
          </div>
          <div className="pt-8 font-serif font-black text-slate-900 text-sm">
            Công ty Cổ phần Dịch vụ Đô thị Đà Lạt
          </div>
        </div>
      </div>
    </div>
  );
};
