import React from 'react';
import { ShoppingCart, ShieldCheck, CheckCircle2, TrendingUp, Store, Globe } from 'lucide-react';

interface MarketDistributionDocumentProps {
  cooperativeName?: string;
  sha256?: string;
}

export const MarketDistributionDocument: React.FC<MarketDistributionDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  sha256 = 'e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7',
}) => {
  const distributionChannels = [
    {
      channel: 'Hệ thống Siêu thị WinMart & WinMart+',
      type: 'Bán lẻ hiện đại (Modern Trade - MT)',
      network: '45 điểm siêu thị tại TP.HCM, Bình Dương, Đồng Nai',
      volume: '8.5 - 12.0 tấn / tháng',
      contractNo: '04/2025/HĐ-WMT-TT',
      status: 'Đang cung ứng ổn định',
    },
    {
      channel: 'Sàn Thương mại Điện tử PostMart (VNPost)',
      type: 'Thương mại điện tử & OCOP Quốc gia',
      network: 'Gian hàng số hóa chính thức do Sở Công Thương Lâm Đồng bảo trợ',
      volume: '1.2 - 2.0 tấn / tháng (bán lẻ online giao hàng nhanh)',
      contractNo: '18/2025/HĐ-POSTMART-LD',
      status: 'Gian hàng chuẩn OCOP',
    },
    {
      channel: 'Chuỗi Cửa hàng Thực phẩm Sạch Bách Hóa Xanh & An Nam Gourmet',
      type: 'Chuỗi cửa hàng cao cấp & chuyên doanh',
      network: '18 cửa hàng chuyên doanh nông sản sạch tại TP. Đà Lạt & TP.HCM',
      volume: '3.5 tấn / tháng',
      contractNo: '11/2025/HĐ-AGM-TT',
      status: 'Đang cung ứng ổn định',
    },
  ];

  return (
    <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md space-y-6 text-slate-800 print:border-none print:p-0">
      {/* Official Header */}
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          HỒ SƠ NĂNG LỰC THỊ TRƯỜNG & HỆ THỐNG PHÂN PHỐI THƯƠNG MẠI
        </div>
        <div className="text-xs font-black text-emerald-900 uppercase">
          CHỨNG TỪ TIÊU THỤ NÔNG SẢN — ĐÁP ỨNG TIÊU CHÍ TC-B.1.1 (QUYẾT ĐỊNH 148/QĐ-TTg)
        </div>
        <h1 className="text-lg sm:text-xl font-black text-slate-950 uppercase tracking-tight pt-2">
          HỆ THỐNG KÊNH PHÂN PHỐI SIÊU THỊ WINMART & SÀN TMĐT POSTMART
        </h1>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1">
          <div className="text-[10.5px] font-bold text-emerald-800 uppercase flex items-center gap-1.5">
            <Store className="w-4 h-4 text-emerald-700" />
            ĐIỂM BÁN PHÂN PHỐI
          </div>
          <div className="text-2xl font-black text-emerald-950 font-mono">63+</div>
          <div className="text-[10.5px] text-slate-600">Siêu thị & Cửa hàng tiện lợi</div>
        </div>

        <div className="p-4 bg-blue-50 rounded-xl border border-blue-200 space-y-1">
          <div className="text-[10.5px] font-bold text-blue-800 uppercase flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-blue-700" />
            SẢN LƯỢNG TIÊU THỤ
          </div>
          <div className="text-2xl font-black text-blue-950 font-mono">180+ tấn</div>
          <div className="text-[10.5px] text-slate-600">Sản lượng phân phối năm 2025</div>
        </div>

        <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 space-y-1">
          <div className="text-[10.5px] font-bold text-purple-800 uppercase flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-purple-700" />
            DOANH THU KÊNH OCOP
          </div>
          <div className="text-2xl font-black text-purple-950 font-mono">5.4 tỷ</div>
          <div className="text-[10.5px] text-slate-600">Hóa đơn điện tử có đối soát VAT</div>
        </div>
      </div>

      {/* Distribution Channels Table */}
      <div className="space-y-2">
        <div className="font-extrabold text-xs text-slate-900 uppercase">
          Danh sách hợp đồng & kênh phân phối chính thức của {cooperativeName}:
        </div>
        <div className="overflow-x-auto border border-slate-300 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300 text-[11px]">
              <tr>
                <th className="p-2.5 border-r border-slate-200">Kênh tiêu thụ / Đối tác</th>
                <th className="p-2.5 border-r border-slate-200">Mô hình phân phối</th>
                <th className="p-2.5 border-r border-slate-200">Phạm vi mạng lưới</th>
                <th className="p-2.5 border-r border-slate-200">Sản lượng cam kết</th>
                <th className="p-2.5 border-r border-slate-200">Số hợp đồng</th>
                <th className="p-2.5 text-center">Tình trạng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px]">
              {distributionChannels.map((c, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="p-2.5 border-r border-slate-200 font-bold text-slate-900">{c.channel}</td>
                  <td className="p-2.5 border-r border-slate-200 text-slate-600">{c.type}</td>
                  <td className="p-2.5 border-r border-slate-200 text-slate-700">{c.network}</td>
                  <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-emerald-900">{c.volume}</td>
                  <td className="p-2.5 border-r border-slate-200 font-mono text-[10.5px]">{c.contractNo}</td>
                  <td className="p-2.5 text-center">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded-full text-[10px]">
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Electronic Invoices Proof */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs space-y-2">
        <div className="font-extrabold text-slate-900 uppercase">
          Minh chứng sao kê hóa đơn điện tử VAT đính kèm:
        </div>
        <p className="text-slate-700 leading-relaxed">
          Đính kèm danh mục 24 hóa đơn giá trị gia tăng điện tử ký số từ Tổng cục Thuế trong năm 2025 xuất cho WinCommerce, Co.opmart và các đơn vị bán lẻ, chứng minh tính minh bạch của doanh thu và sản lượng xuất bán nông sản thật của HTX.
        </p>
      </div>

      {/* Signatures & Hash */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-slate-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 đối soát thương mại:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-slate-50 p-2 rounded border border-slate-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">Lâm Đồng, ngày 05 tháng 01 năm 2026</div>
          <div className="font-extrabold text-slate-900 uppercase">
            BAN GIÁM ĐỐC HỢP TÁC XÃ
          </div>
          <div className="pt-8 font-serif font-black text-slate-900 text-sm">
            Nguyễn Văn Tiến
          </div>
        </div>
      </div>
    </div>
  );
};
