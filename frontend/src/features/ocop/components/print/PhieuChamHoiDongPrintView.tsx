import React from 'react';
import { OcopDossier } from '../../../../services/ocopService';
import { OCOP_QD148_CRITERIA_DATA, type CriteriaGroup } from '../../data/ocopQd148Data';
import { councilStarVerdict } from '../../utils/starRuleLabels';

interface PhieuChamHoiDongPrintViewProps {
  dossier: OcopDossier;
  scores?: Record<string, number>;
  /** Nhóm tiêu chí của phiên bản gắn với hồ sơ. Không truyền thì dùng bộ QĐ 148 mặc định. */
  groups?: CriteriaGroup[];
}

export const PhieuChamHoiDongPrintView: React.FC<PhieuChamHoiDongPrintViewProps> = ({
  dossier,
  scores = {},
  groups = OCOP_QD148_CRITERIA_DATA,
}) => {
  const getScore = (code: string) => {
    const n = Number(scores[code]);
    return Number.isFinite(n) ? n : 0;
  };
  const allIndicators = groups.flatMap((g) => g.indicators);
  const totalScore = allIndicators.reduce((sum, ind) => sum + getScore(ind.code), 0);
  const totalMaxScore = allIndicators.reduce((sum, ind) => sum + ind.maxScore, 0);

  return (
    <div className="nd30-document nd30-a4-page text-[13pt] text-black">
      {/* 2-Column Administrative Header */}
      <table className="w-full border-none mb-3" style={{ borderCollapse: 'collapse' }}>
        <tbody>
          <tr>
            <td className="w-1/2 align-top text-center p-0">
              <p className="text-[12pt] uppercase tracking-tight">HỘI ĐỒNG ĐÁNH GIÁ, PHÂN HẠNG</p>
              <p className="text-[12pt] font-bold uppercase tracking-tight">SẢN PHẨM OCOP CẤP TỈNH</p>
              <div className="w-32 border-b border-black mx-auto mt-1 mb-1"></div>
              <p className="text-[12pt] text-slate-800">Số: {dossier.code ? dossier.code : '.......'}/PĐG-HĐOCOP</p>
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
          PHIẾU ĐÁNH GIÁ, CHẤM ĐIỂM SẢN PHẨM OCOP
        </h2>
        <p className="text-[13pt] font-bold uppercase tracking-tight">
          CỦA THÀNH VIÊN HỘI ĐỒNG THẨM ĐỊNH CẤP TỈNH
        </p>
        <p className="text-[12pt] italic text-slate-700">
          (Áp dụng theo Quyết định số 148/QĐ-TTg &amp; Quyết định số 1489/QĐ-TTg ngày 06/07/2025)
        </p>
      </div>

      {/* Evaluator & Subject Information */}
      <div className="my-3 p-3 border border-black text-[12.5pt] space-y-1.5 leading-snug">
        <div className="grid grid-cols-2 gap-2">
          <p><strong>Thành viên Hội đồng:</strong> ..................................</p>
          <p><strong>Chức vụ:</strong> ..................................</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <p><strong>Cơ quan công tác:</strong> ..................................</p>
          <p><strong>Nhiệm vụ:</strong> ..................................</p>
        </div>
        <p><strong>Tên sản phẩm thẩm định:</strong> {dossier.productName}</p>
        <p><strong>Chủ thể sản xuất:</strong> {dossier.subjectName}</p>
        <p><strong>Địa chỉ cơ sở:</strong> {dossier.address}</p>
      </div>

      {/* Evaluation Scores Table */}
      <div className="my-3">
        <p className="font-bold text-[13pt] mb-1.5">Kết quả đánh giá, chấm điểm chi tiết:</p>
        <table className="w-full border-collapse border border-black text-[12pt]">
          <thead>
            <tr className="font-bold bg-slate-50">
              <th className="border border-black p-1.5 text-center w-16">Mã TC</th>
              <th className="border border-black p-1.5 text-center">Nội dung tiêu chí đánh giá</th>
              <th className="border border-black p-1.5 text-center w-20">Điểm tối đa</th>
              <th className="border border-black p-1.5 text-center w-20">Điểm chấm</th>
              <th className="border border-black p-1.5 text-center">Ý kiến nhận xét của thành viên</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <React.Fragment key={group.code}>
                <tr className="font-bold bg-slate-50 break-inside-avoid">
                  <td className="border border-black p-1.5" colSpan={5}>
                    {group.fullName || group.name} (tối đa {group.maxScore.toFixed(1)}đ)
                  </td>
                </tr>
                {group.indicators.map((ind) => (
                  <tr key={ind.code} className="break-inside-avoid">
                    <td className="border border-black p-1.5 text-center font-bold">{ind.code}</td>
                    <td className="border border-black p-1.5 break-words whitespace-normal">
                      {ind.name}
                      {ind.isMandatory ? ' (*)' : ''}
                    </td>
                    <td className="border border-black p-1.5 text-center">{ind.maxScore.toFixed(1)}</td>
                    <td className="border border-black p-1.5 text-center font-bold">{getScore(ind.code).toFixed(1)}</td>
                    <td className="border border-black p-1.5 text-[11pt]"></td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
            <tr className="font-bold bg-slate-50">
              <td className="border border-black p-1.5 text-center uppercase" colSpan={2}>
                TỔNG ĐIỂM ĐÁNH GIÁ (QUY ĐỔI THANG 100)
              </td>
              <td className="border border-black p-1.5 text-center">{totalMaxScore.toFixed(1)}</td>
              <td className="border border-black p-1.5 text-center text-[13pt]">{totalScore.toFixed(1)}</td>
              <td className="border border-black p-1.5 text-center">
                {councilStarVerdict(totalScore)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Conclusion & Recommendation */}
      <div className="my-4 text-[12.5pt] space-y-1">
        <p><strong>Kết luận và Đề xuất của Thành viên Hội đồng:</strong></p>
        <p className="text-justify indent-8">
          Ý kiến nhận xét và đề xuất hạng sao của thành viên Hội đồng: ......................................................................................................................................................................................................................
        </p>
      </div>

      {/* Signature Section */}
      <table className="w-full border-none mt-6" style={{ borderCollapse: 'collapse' }}>
        <tbody>
          <tr>
            <td className="w-1/2 align-top text-center p-0">
              <p className="font-bold text-[12pt] uppercase">Ý KIẾN CỦA TỔ TRƯỞNG TỔ GIÚP VIỆC</p>
              <p className="italic text-[11.5pt]">(Ký, ghi rõ họ tên)</p>
              <div className="h-20"></div>
              <p className="font-bold text-[12pt] uppercase"></p>
            </td>
            <td className="w-1/2 align-top text-center p-0">
              <p className="font-bold text-[13pt] uppercase">THÀNH VIÊN HỘI ĐỒNG</p>
              <p className="italic text-[12pt]">(Ký và ghi rõ họ tên)</p>
              <div className="h-20"></div>
              <p className="font-bold text-[13pt] uppercase"></p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
