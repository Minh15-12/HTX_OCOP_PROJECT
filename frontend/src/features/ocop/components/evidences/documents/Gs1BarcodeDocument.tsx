import React from 'react';
import { Barcode, QrCode, ShieldCheck, CheckCircle2, Package, Layers } from 'lucide-react';

interface Gs1BarcodeDocumentProps {
  cooperativeName?: string;
  taxCode?: string;
  sha256?: string;
}

export const Gs1BarcodeDocument: React.FC<Gs1BarcodeDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  taxCode = '5801452899',
  sha256 = 'f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8',
}) => {
  return (
    <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md space-y-6 text-slate-800 print:border-none print:p-0">
      {/* Official Header */}
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          TỔNG CỤC TIÊU CHUẨN ĐO LƯỜNG CHẤT LƯỢNG — VIỆN TIÊU CHUẨN CHẤT LƯỢNG VIỆT NAM
        </div>
        <div className="text-xs font-black text-emerald-900 uppercase">
          TRUNG TÂM MÃ SỐ MÃ VẠCH QUỐC GIA (GS1 VIETNAM)
        </div>
        <div className="pt-2">
          <h1 className="text-lg sm:text-xl font-black text-slate-950 uppercase tracking-tight">
            GIẤY CHỨNG NHẬN QUYỀN SỬ DỤNG MÃ SỐ MÃ VẠCH
          </h1>
          <p className="text-xs font-mono font-bold text-emerald-800">
            MÃ DOANH NGHIỆP GS1 TIỀN TỐ QUỐC GIA: <span className="text-slate-950 font-black">893853123401</span>
          </p>
        </div>
      </div>

      {/* Enterprise Info */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500">Đơn vị đăng ký:</span>
          <span className="font-extrabold text-slate-900 sm:col-span-2 uppercase">{cooperativeName}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500">Mã số thuế:</span>
          <span className="font-mono font-bold text-slate-900 sm:col-span-2">{taxCode}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500">Phạm vi ứng dụng:</span>
          <span className="text-slate-800 sm:col-span-2">
            Mã vạch thương phẩm quốc tế GTIN-13 cho dòng sản phẩm Ớt chuông ngọt Sweet Palermo đóng gói khay/túi 500g, 1kg và thùng carton 5kg xuất khẩu.
          </span>
        </div>
      </div>

      {/* Visual Barcode & Traceability QR Mockup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left: Barcode GTIN-13 */}
        <div className="border border-slate-200 rounded-xl p-4 bg-white text-center space-y-3">
          <div className="font-bold text-xs text-slate-700 uppercase flex items-center justify-center gap-1.5">
            <Barcode className="w-4 h-4 text-emerald-700" />
            Mã vạch thương phẩm quốc tế GTIN-13:
          </div>
          <div className="p-4 bg-slate-50 rounded-xl border border-dashed border-slate-300 inline-block">
            {/* Simulated Barcode */}
            <div className="flex items-center justify-center gap-[3px] h-16 w-56 mx-auto px-2 bg-white border border-slate-200 py-1">
              {[2, 4, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 4].map((w, idx) => (
                <div key={idx} className="bg-slate-900 h-full" style={{ width: `${w * 1.5}px` }} />
              ))}
            </div>
            <div className="font-mono text-sm font-black tracking-widest text-slate-950 mt-2">
              8 938531 234017
            </div>
          </div>
          <p className="text-[10.5px] text-slate-500">
            Đăng ký hợp chuẩn GS1 Global, quét được tại mọi hệ thống POS siêu thị toàn cầu.
          </p>
        </div>

        {/* Right: Traceability QR Code */}
        <div className="border border-slate-200 rounded-xl p-4 bg-white text-center space-y-3">
          <div className="font-bold text-xs text-slate-700 uppercase flex items-center justify-center gap-1.5">
            <QrCode className="w-4 h-4 text-emerald-700" />
            Tem QR truy xuất nguồn gốc (TCVN 12850:2019):
          </div>
          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 inline-block">
            <div className="p-2 bg-white rounded-lg border border-emerald-300 inline-block">
              <QrCode className="w-20 h-20 text-slate-900 mx-auto" />
            </div>
            <div className="font-mono text-[11px] font-bold text-emerald-950 mt-1">
              Mã Lô: VT-2026-01 &bull; Thửa: PL-PUC-01
            </div>
          </div>
          <p className="text-[10.5px] text-slate-500">
            Truy xuất trực tiếp: Vùng trồng, nhật ký phân bón, ngày cách ly PHI và giấy VietGAP.
          </p>
        </div>
      </div>

      {/* Regulatory Standards Compliance */}
      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
        <div className="font-extrabold text-slate-900 uppercase">
          Quy chuẩn kỹ thuật & Đóng gói nhãn mác tuân thủ:
        </div>
        <ul className="list-disc list-inside space-y-1 text-slate-700">
          <li><strong>TCVN 12850:2019:</strong> Yêu cầu chung đối với hệ thống truy xuất nguồn gốc nông sản.</li>
          <li><strong>Thông tư 17/2021/TT-BNNPTNT:</strong> Quy định truy xuất nguồn gốc, thu hồi và xử lý thực phẩm nông lâm thủy sản không bảo đảm an toàn.</li>
          <li><strong>Nghị định 43/2017/NĐ-CP & NĐ 111/2021/NĐ-CP:</strong> Ghi nhãn hàng hóa đầy đủ tên, định lượng, ngày sản xuất, hạn sử dụng, xuất xứ.</li>
          <li><strong>Bao bì màng sinh học PLA:</strong> Tự phân hủy sinh học trong 180 ngày, thân thiện môi trường theo chỉ tiêu OCOP.</li>
        </ul>
      </div>

      {/* Signatures & Hash */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-slate-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 lưu trữ số:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-slate-50 p-2 rounded border border-slate-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">Hà Nội, ngày 10 tháng 01 năm 2025</div>
          <div className="font-extrabold text-slate-900 uppercase">
            GIÁM ĐỐC TRUNG TÂM GS1 VIETNAM
          </div>
          <div className="pt-8 font-serif font-black text-slate-900 text-sm">
            TS. Vũ Văn Diện
          </div>
        </div>
      </div>
    </div>
  );
};
