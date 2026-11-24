import React from 'react';
import { Award, ShieldCheck, CheckCircle2, BookmarkCheck, FileText } from 'lucide-react';

interface ShttDecisionDocumentProps {
  cooperativeName?: string;
  sha256?: string;
}

export const ShttDecisionDocument: React.FC<ShttDecisionDocumentProps> = ({
  cooperativeName = 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
  sha256 = 'e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3',
}) => {
  return (
    <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md space-y-6 text-slate-800 print:border-none print:p-0">
      {/* Official Administrative Header */}
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="pt-3">
          <div className="text-xs font-black text-slate-600 uppercase">
            BỘ KHOA HỌC VÀ CÔNG NGHỆ — CỤC SỞ HỮU TRÍ TUỆ
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-950 uppercase tracking-tight mt-1">
            QUYẾT ĐỊNH
          </h1>
          <p className="text-xs font-bold text-slate-700">
            Về việc chấp nhận đơn hợp lệ đăng ký nhãn hiệu tập thể
          </p>
          <p className="text-xs font-mono font-bold text-emerald-800 mt-0.5">
            Số: 42819/QĐ-SHTT &bull; Ngày: 22/03/2025
          </p>
        </div>
      </div>

      {/* Decision Premises */}
      <div className="text-xs space-y-2 text-slate-700 leading-relaxed italic">
        <p>Căn cứ Luật Sở hữu trí tuệ số 50/2005/QH11 và Luật sửa đổi, bổ sung một số điều của Luật SHTT số 07/2022/QH15;</p>
        <p>Căn cứ Nghị định số 65/2023/NĐ-CP ngày 23/08/2023 quy định chi tiết một số điều và biện pháp thi hành Luật Sở hữu trí tuệ về sở hữu công nghiệp;</p>
        <p>Xét Đơn đăng ký nhãn hiệu tập thể số: <strong>4-2025-18922</strong> nộp ngày 15/03/2025 của {cooperativeName}.</p>
      </div>

      {/* Decision Articles */}
      <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3 text-xs">
        <div className="font-black text-slate-950 uppercase text-center text-sm pb-1 border-b border-slate-200">
          CỤC TRƯỞNG CỤC SỞ HỮU TRÍ TUỆ QUYẾT ĐỊNH:
        </div>
        <p>
          <strong>Điều 1:</strong> Chấp nhận đơn hợp lệ đối với Đơn đăng ký nhãn hiệu tập thể số <strong>4-2025-18922</strong> của <strong>{cooperativeName}</strong>.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-white rounded-xl border border-slate-200">
          <div>
            <span className="font-bold text-slate-500">Mẫu nhãn hiệu:</span>
            <div className="mt-1 font-serif font-black text-emerald-950 text-base">
              "Sweet Palermo Tân Tiến"
            </div>
            <div className="text-[10.5px] text-slate-500">
              Biểu trưng hình trái ớt chuông cách điệu kết hợp cánh hoa dã quỳ đặc trưng của cao nguyên Lâm Đồng.
            </div>
          </div>
          <div>
            <span className="font-bold text-slate-500">Phân nhóm hàng hóa (Nice 12):</span>
            <div className="mt-1 font-bold text-slate-900">
              Nhóm 31: Ớt chuông tươi, ớt ngọt quả tươi, nông sản tươi sạch.
            </div>
          </div>
        </div>
        <p>
          <strong>Điều 2:</strong> Đơn đăng ký được công bố trên Công báo Sở hữu công nghiệp số 442 tập A và tiến hành thẩm định nội dung theo quy định pháp luật.
        </p>
      </div>

      {/* Provincial Certification Mark Attachment */}
      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-300 text-xs space-y-2">
        <div className="font-extrabold text-emerald-950 flex items-center gap-2">
          <BookmarkCheck className="w-4.5 h-4.5 text-emerald-700" />
          <span>VĂN BẢN ĐÍNH KÈM CẤP TỈNH: QUYẾT ĐỊNH CỦA UBND TỈNH LÂM ĐỒNG</span>
        </div>
        <p className="text-slate-800 leading-relaxed">
          Kèm theo Quyết định số <strong>118/QĐ-UBND</strong> của Ủy ban Nhân dân Tỉnh Lâm Đồng về việc cấp quyền sử dụng nhãn hiệu chứng nhận <strong>"Đà Lạt - Kết tinh kỳ diệu từ đất lành"</strong> cho sản phẩm ớt chuông Sweet Palermo của {cooperativeName}.
        </p>
      </div>

      {/* Signatures & Hash */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4 items-end border-t border-slate-200 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-slate-500 font-mono text-[10.5px]">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Mã băm SHA-256 đối soát bảo chứng:</span>
          </div>
          <div className="font-mono text-[10px] text-slate-600 select-all bg-slate-50 p-2 rounded border border-slate-200 break-all">
            {sha256}
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="text-slate-500 italic">Hà Nội, ngày 22 tháng 03 năm 2025</div>
          <div className="font-extrabold text-slate-900 uppercase">
            KT. CỤC TRƯỞNG — PHÓ CỤC TRƯỞNG
          </div>
          <div className="pt-8 font-serif font-black text-slate-900 text-sm">
            Nguyễn Văn Bảy
          </div>
        </div>
      </div>
    </div>
  );
};
