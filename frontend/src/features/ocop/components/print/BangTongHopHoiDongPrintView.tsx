import React from 'react';
import { OcopDossier } from '../../../../services/ocopService';

interface BangTongHopHoiDongPrintViewProps {
  dossier: OcopDossier;
}

export const BangTongHopHoiDongPrintView: React.FC<BangTongHopHoiDongPrintViewProps> = ({ dossier }) => {
  // Dữ liệu chấm điểm Hội đồng chưa có trong hồ sơ -> in biểu mẫu trống để điền tay (R-SYS-006)
  const blankRows = Array.from({ length: 7 }, (_, i) => i + 1);

  return (
    <div className="nd30-document nd30-a4-page text-[13pt] text-black">
      {/* 2-Column Administrative Header */}
      <table className="w-full border-none mb-3" style={{ borderCollapse: 'collapse' }}>
        <tbody>
          <tr>
            <td className="w-1/2 align-top text-center p-0">
              <p className="text-[12pt] uppercase tracking-tight">HỘI ĐỒNG ĐÁNH GIÁ, PHÂN HẠNG</p>
              <p className="text-[12pt] font-bold uppercase tracking-tight">SẢN PHẨM OCOP</p>
              <div className="w-32 border-b border-black mx-auto mt-1 mb-1"></div>
              <p className="text-[12pt] text-slate-800">Số: ......./BB-HĐOCOP</p>
            </td>
            <td className="w-1/2 align-top text-center p-0">
              <p className="text-[12pt] font-bold uppercase tracking-tight">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
              <p className="text-[13pt] font-bold tracking-normal">Độc lập - Tự do - Hạnh phúc</p>
              <div className="w-40 border-b border-black mx-auto mt-1 mb-2"></div>
              <p className="text-[13pt] italic">Ngày ..... tháng ..... năm .......</p>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Document Title */}
      <div className="text-center my-4 space-y-1">
        <h2 className="text-[14pt] font-bold uppercase tracking-tight">
          BẢNG TỔNG HỢP KẾT QUẢ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP
        </h2>
        <p className="text-[13pt] font-bold uppercase tracking-tight text-slate-900">
          ĐỢT ..... NĂM .......
        </p>
      </div>

      {/* Product Summary */}
      <div className="my-3 p-3 border border-black text-[12.5pt] space-y-1">
        <p><strong>Tên sản phẩm:</strong> {dossier.productName}</p>
        <p><strong>Chủ thể sản xuất:</strong> {dossier.subjectName}</p>
        <p><strong>Địa chỉ:</strong> {dossier.address}</p>
        <p><strong>Ngày họp thẩm định Hội đồng:</strong> ................................................</p>
      </div>

      {/* Council Members Evaluation Table */}
      <div className="my-3">
        <p className="font-bold text-[13pt] mb-1.5">Kết quả chấm điểm của các thành viên Hội đồng:</p>
        <table className="w-full border-collapse border border-black text-[12pt]">
          <thead>
            <tr className="font-bold bg-slate-50">
              <th className="border border-black p-1.5 text-center w-12">STT</th>
              <th className="border border-black p-1.5 text-center">Họ và tên thành viên</th>
              <th className="border border-black p-1.5 text-center">Chức vụ / Cơ quan công tác</th>
              <th className="border border-black p-1.5 text-center w-24">Điểm chấm</th>
              <th className="border border-black p-1.5 text-center w-32">Ý kiến biểu quyết</th>
            </tr>
          </thead>
          <tbody>
            {blankRows.map((n) => (
              <tr key={n} className="break-inside-avoid">
                <td className="border border-black p-1.5 text-center">{n}</td>
                <td className="border border-black p-1.5 h-8"></td>
                <td className="border border-black p-1.5"></td>
                <td className="border border-black p-1.5"></td>
                <td className="border border-black p-1.5"></td>
              </tr>
            ))}
            <tr className="font-bold bg-slate-50">
              <td className="border border-black p-1.5 text-center uppercase" colSpan={3}>
                ĐIỂM TRUNG BÌNH CỘNG CỦA HỘI ĐỒNG
              </td>
              <td className="border border-black p-1.5 text-center text-[13pt] text-emerald-900"></td>
              <td className="border border-black p-1.5 text-center text-emerald-900"></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Council Conclusion */}
      <div className="my-4 text-[12.5pt] space-y-1.5">
        <p><strong>Kết luận của Hội đồng đánh giá, phân hạng sản phẩm OCOP Tỉnh:</strong></p>
        <p className="text-justify indent-8">
          1. Sản phẩm <strong>{dossier.productName}</strong> của <strong>{dossier.subjectName}</strong> đạt điểm trung bình <strong>....... / 100 điểm</strong>, theo Quyết định số 148/QĐ-TTg ngày 24/02/2023 và Quyết định số 1489/QĐ-TTg ngày 06/07/2025 của Thủ tướng Chính phủ.
        </p>
        <p className="text-justify indent-8">
          2. Có ..../.... thành viên Hội đồng có mặt biểu quyết, đề nghị cấp có thẩm quyền công nhận sản phẩm đạt hạng <strong>...... SAO OCOP</strong>.
        </p>
      </div>

      {/* Signatures */}
      <table className="w-full border-none mt-6" style={{ borderCollapse: 'collapse' }}>
        <tbody>
          <tr>
            <td className="w-1/2 align-top text-center p-0">
              <p className="font-bold text-[12pt] uppercase">THƯ KÝ HỘI ĐỒNG</p>
              <p className="italic text-[11.5pt]">(Ký, ghi rõ họ tên)</p>
              <div className="h-20"></div>
              <p className="font-bold text-[12pt] uppercase"></p>
            </td>
            <td className="w-1/2 align-top text-center p-0">
              <p className="font-bold text-[13pt] uppercase">TM. HỘI ĐỒNG</p>
              <p className="font-bold text-[13pt] uppercase">CHỦ TỊCH HỘI ĐỒNG</p>
              <p className="italic text-[12pt]">(Ký tên và đóng dấu)</p>
              <div className="h-20"></div>
              <p className="font-bold text-[13pt] uppercase"></p>
              <p className="text-[11.5pt] text-slate-700"></p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
