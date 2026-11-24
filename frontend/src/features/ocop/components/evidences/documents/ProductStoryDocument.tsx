import React from 'react';
import { BookOpen, Sparkles, Heart, Mountain, ShieldCheck, Sun, Compass } from 'lucide-react';

interface ProductStoryDocumentProps {
  cooperativeName?: string;
  sha256?: string;
}

export const ProductStoryDocument: React.FC<ProductStoryDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  sha256 = 'a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9',
}) => {
  return (
    <div className="bg-gradient-to-b from-amber-50/50 to-white border border-amber-200 p-6 sm:p-10 rounded-2xl shadow-md space-y-8 text-slate-800 print:border-none print:p-0">
      {/* Header Banner */}
      <div className="text-center space-y-2 border-b border-amber-200 pb-6">
        <span className="inline-block px-3 py-1 bg-amber-100 text-amber-900 font-extrabold text-[11px] uppercase tracking-wider rounded-full border border-amber-300">
          ẤN PHẨM CÂU CHUYỆN SẢN PHẨM OCOP 4 SAO (TIÊU CHÍ TC-B.2.1)
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-amber-950 uppercase tracking-tight font-serif pt-1">
          SWEET PALERMO TÂN TIẾN
        </h1>
        <p className="text-base font-serif italic text-emerald-900 font-bold">
          "Giọt Ngọt Tinh Túy Từ Cao Nguyên Langbiang"
        </p>
        <p className="text-xs text-slate-500 font-medium">
          Chủ thể OCOP: <strong className="text-slate-800">{cooperativeName}</strong> &bull; Lâm Đồng, Việt Nam
        </p>
      </div>

      {/* Chapter 1: The Origin */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-emerald-900 font-black text-sm uppercase">
          <Compass className="w-5 h-5 text-emerald-700" />
          <span>Chương 1: Duyên Lành Với Giống Ớt Ngọt Hoàng Gia</span>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed text-justify">
          Năm 2021, nhận thấy thổ nhưỡng và khí hậu vùng chân núi mẹ Langbiang có nhiều điểm tương đồng với vùng ôn đới Địa Trung Hải, Ban Giám đốc HTX Tân Tiến đã mạnh dạn hợp tác cùng tập đoàn giống cây trồng Rijk Zwaan (Hà Lan) đưa giống ớt ngọt cao cấp Sweet Palermo về trồng khảo nghiệm. Khác biệt hoàn toàn với vị hăng nồng của các giống ớt chuông thông thường, Sweet Palermo sở hữu vị ngọt thanh mát đậm đà như trái cây chín, vỏ mỏng giòn tan và gần như không có vị cay.
        </p>
      </div>

      {/* Chapter 2: Langbiang Terroir */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-emerald-900 font-black text-sm uppercase">
          <Mountain className="w-5 h-5 text-emerald-700" />
          <span>Chương 2: Đất Lành 1.500m & Nắng Gió Cao Nguyên</span>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed text-justify">
          Nằm ở độ cao 1.500m so với mực nước biển, thung lũng Đạ Sar và Hòn Bồ quanh năm sương phủ với biên độ nhiệt ngày - đêm dao động tới 10-12°C. Chính sự chênh lệch nhiệt độ tự nhiên này đã kích thích cây ớt tích lũy lượng đường tự nhiên lên tới <strong>9.4°Bx</strong> và hàm lượng Vitamin C đạt <strong>142.5 mg/100g</strong> (cao gấp 3 lần trái cam). Nguồn nước tưới được chắt lọc từ mạch nước ngầm tinh khiết đầu nguồn sông Đa Nhim, nuôi dưỡng nên từng quả ớt thon dài, bóng bẩy sắc đỏ rực rỡ.
        </p>
      </div>

      {/* Chapter 3: People and Circular Agriculture */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-emerald-900 font-black text-sm uppercase">
          <Heart className="w-5 h-5 text-emerald-700" />
          <span>Chương 3: Bàn Tay Nông Dân Bản Địa & Nông Nghiệp Tuần Hoàn</span>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed text-justify">
          Giá trị cốt lõi làm nên linh hồn của Sweet Palermo Tân Tiến chính là sự cần mẫn của 31 hộ xã viên, trong đó hơn 60% là bà con đồng bào dân tộc K'Ho. Từ những ngày đầu làm quen với hệ thống tưới nhỏ giọt tự động Israel, sổ nhật ký canh tác điện tử VietGAP đến việc tuân thủ tuyệt đối thời gian cách ly an toàn PHI, bà con đã biến từng mảnh vườn thành những nhà màng xanh sạch. Toàn bộ tàn dư thực vật sau thu hoạch đều được ủ men vi sinh hữu cơ tuần hoàn bón lót lại cho đất mẹ, không để lại rác thải nhựa hay hóa chất nguy hại ra môi trường.
        </p>
      </div>

      {/* Chapter 4: Vision & Value Proposition */}
      <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-300 text-xs space-y-2">
        <div className="font-black text-emerald-950 uppercase flex items-center gap-2 text-sm">
          <Sparkles className="w-4.5 h-4.5 text-emerald-700" />
          <span>Thông Điệp Gửi Trao: "Ăn Lành — Sống Khỏe"</span>
        </div>
        <p className="text-slate-800 leading-relaxed text-justify">
          Mỗi quả ớt chuông Sweet Palermo Tân Tiến đến tay người tiêu dùng không chỉ là một nông sản tươi ngon, giàu chất chống oxy hóa bảo vệ sức khỏe cho mọi gia đình, mà còn là lời cam kết của người nông dân xứ sương mù về một nền nông nghiệp tử tế, bền vững và nhân văn. Đó là vị ngọt kết tinh từ đất trời Langbiang và tình người Lâm Đồng hiền hòa, mến khách.
        </p>
      </div>

      {/* Signatures & Hash */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-amber-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 ấn phẩm OCOP số:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-white p-2 rounded border border-amber-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">Đà Lạt, lưu chiểu ấn phẩm OCOP</div>
          <div className="font-extrabold text-slate-900 uppercase">
            HỘI ĐỒNG OCOP TỈNH LÂM ĐỒNG
          </div>
          <div className="pt-8 font-serif font-black text-emerald-950 text-sm">
            Ấn phẩm đạt chuẩn đánh giá 4 sao
          </div>
        </div>
      </div>
    </div>
  );
};
