import React from 'react';
import { Award, CheckCircle2, QrCode, ShieldCheck, Calendar, MapPin, Building, FileCheck } from 'lucide-react';

interface VietgapCertDocumentProps {
  cooperativeName?: string;
  taxCode?: string;
  address?: string;
  sha256?: string;
}

export const VietgapCertDocument: React.FC<VietgapCertDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  taxCode = '5801452899',
  address = 'Thôn Đạ Sar, Xã Đạ Sar, Huyện Lạc Dương & Phường 12, TP. Đà Lạt, Tỉnh Lâm Đồng',
  sha256 = 'c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1',
}) => {
  return (
    <div className="bg-white border-4 border-double border-amber-600/60 p-6 sm:p-10 rounded-2xl shadow-lg space-y-6 text-slate-800 relative overflow-hidden print:border-2 print:p-6 print:shadow-none">
      {/* Decorative Guilloche Border & Watermark */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] flex items-center justify-center">
        <Award className="w-[500px] h-[500px] text-emerald-900" />
      </div>

      {/* Header Authority */}
      <div className="text-center space-y-1.5 border-b-2 border-emerald-800 pb-4">
        <div className="text-xs font-black tracking-widest text-slate-600 uppercase">
          TỔNG CÔNG TY CỔ PHẦN CHỨNG NHẬN VÀ GIÁM ĐỊNH VINACERT
        </div>
        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          TỔ CHỨC ĐƯỢC BỘ NÔNG NGHIỆP & PHÁT TRIỂN NÔNG THÔN CHỈ ĐỊNH ĐÁNH GIÁ VIETGAP
        </div>
        <div className="pt-2">
          <span className="inline-block px-4 py-1 bg-emerald-800 text-white font-black text-xs uppercase tracking-widest rounded-full shadow-xs">
            CHỨNG CHỈ VIETGAP TRỒNG TRỌT QUỐC GIA
          </span>
        </div>
      </div>

      {/* Certificate Title */}
      <div className="text-center space-y-2 pt-2">
        <h1 className="text-xl sm:text-2xl font-black text-emerald-950 uppercase tracking-tight font-serif">
          GIẤY CHỨNG NHẬN VIETGAP
        </h1>
        <p className="text-xs font-mono font-bold text-emerald-800">
          Số chứng nhận: <span className="text-sm font-black text-slate-900">VietGAP-TT-2025-0988/VNC</span>
        </p>
        <p className="text-xs font-semibold text-slate-600">
          Chứng nhận cơ sở sản xuất đáp ứng đầy đủ yêu cầu của Tiêu chuẩn Quốc gia:
        </p>
        <div className="inline-block px-5 py-2 bg-emerald-50 rounded-xl border border-emerald-300">
          <span className="text-base font-black text-emerald-900">
            TCVN 11892-1:2017
          </span>
          <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
            Thực hành nông nghiệp tốt (VietGAP) — Phần 1: Trồng trọt
          </p>
        </div>
      </div>

      {/* Certified Entity Details Box */}
      <div className="bg-slate-50/90 rounded-2xl p-5 border border-slate-200 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500 sm:col-span-1">Tên đơn vị được cấp:</span>
          <span className="font-extrabold text-slate-900 sm:col-span-2 uppercase text-sm">
            {cooperativeName}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500 sm:col-span-1">Mã số thuế / ĐKKD:</span>
          <span className="font-mono font-bold text-slate-900 sm:col-span-2">{taxCode}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500 sm:col-span-1">Địa điểm sản xuất:</span>
          <span className="text-slate-800 font-semibold sm:col-span-2">{address}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500 sm:col-span-1">Loại nông sản chứng nhận:</span>
          <span className="font-extrabold text-emerald-900 sm:col-span-2">
            Ớt chuông ngọt Sweet Palermo (Đỏ, Vàng, Cam) — Tên khoa học: Capsicum annuum
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500 sm:col-span-1">Quy mô diện tích & Công nghệ:</span>
          <span className="font-bold text-slate-900 sm:col-span-2">
            12.5 ha nhà màng nông nghiệp công nghệ cao, tưới nhỏ giọt tự động Israel
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <span className="font-bold text-slate-500 sm:col-span-1">Sản lượng dự kiến:</span>
          <span className="font-mono font-black text-emerald-800 sm:col-span-2">450.0 tấn/năm</span>
        </div>
      </div>

      {/* Validity Dates and Assessment Info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
          <span className="text-[10.5px] font-bold text-emerald-800 uppercase block">Ngày cấp chứng chỉ</span>
          <span className="font-mono font-black text-sm text-emerald-950 mt-1 block">18/02/2025</span>
        </div>
        <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-center">
          <span className="text-[10.5px] font-bold text-amber-800 uppercase block">Có giá trị hiệu lực đến</span>
          <span className="font-mono font-black text-sm text-amber-950 mt-1 block">17/02/2028 (3 năm)</span>
        </div>
        <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 text-center">
          <span className="text-[10.5px] font-bold text-blue-800 uppercase block">Giám sát định kỳ</span>
          <span className="font-black text-sm text-blue-950 mt-1 block">12 tháng / lần</span>
        </div>
      </div>

      {/* Signatures & Seal Section */}
      <div className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-8 items-end border-t border-slate-200">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-slate-100 rounded-xl border border-slate-300">
              <QrCode className="w-12 h-12 text-slate-900" />
            </div>
            <div className="text-[10.5px] text-slate-500 space-y-0.5">
              <div className="font-bold text-slate-700">Mã QR tra cứu quốc gia</div>
              <div>Cơ sở dữ liệu VietGAP: Cục Trồng trọt</div>
              <div className="font-mono text-emerald-700 font-bold">vietgap.gov.vn/cert/0988-VNC</div>
            </div>
          </div>
          <div className="text-[10.5px] text-slate-400 font-mono">
            Mã băm SHA-256 xác thực: <span className="select-all text-slate-600 font-bold">{sha256.slice(0, 24)}...</span>
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-xs text-slate-600 italic">Hà Nội, ngày 18 tháng 02 năm 2025</div>
          <div className="font-bold text-xs uppercase text-slate-900">
            TỔNG GIÁM ĐỐC VINACERT
          </div>
          <div className="pt-8 text-center">
            <div className="inline-block relative">
              {/* Simulated Official Seal Stamp */}
              <div className="w-24 h-24 rounded-full border-2 border-dashed border-rose-500/80 flex items-center justify-center mx-auto text-rose-600 font-black text-[9px] uppercase tracking-tighter transform -rotate-12 select-none shadow-xs">
                VINACERT CERTIFIED
              </div>
            </div>
            <div className="font-serif font-black text-slate-900 text-sm mt-1">
              Nguyễn Hữu Dũng
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
