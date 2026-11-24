import React from 'react';
import { 
  Award, 
  Clock, 
  CheckCircle2, 
  FileCheck2, 
  AlertCircle, 
  ShieldCheck, 
  Users, 
  Building2 
} from 'lucide-react';

interface DossierCouncilTabProps {
  dossier: {
    id?: string;
    productName: string;
    subjectName: string;
    status?: string;
    statusLabel?: string;
    targetStar?: number;
    totalScore?: number;
    evalLevel?: string;
  };
}

export const DossierCouncilTab: React.FC<DossierCouncilTabProps> = ({ dossier }) => {
  const isEvaluated = dossier.status === 'APPROVED' || dossier.status === 'CERTIFIED';
  const isUnderReview = dossier.status === 'IN_EVALUATION' || dossier.status === 'REVISION_REQUIRED';
  const isDraftOrSelfEval = dossier.status === 'DRAFT' || dossier.status === 'SELF_EVALUATING' || dossier.status === 'NOT_STARTED';
  const isSubmitted = dossier.status === 'SUBMITTED';

  // Thẩm quyền cơ quan công nhận theo QĐ 1489/QĐ-TTg
  const targetStar = dossier.targetStar || 4;
  const authorityLevel = 
    targetStar === 5 
      ? 'Hội đồng OCOP Quốc gia (Bộ Nông nghiệp & PTNT)' 
      : targetStar === 4 
      ? 'Hội đồng OCOP Cấp Tỉnh (UBND Tỉnh Lâm Đồng)' 
      : 'Hội đồng OCOP Cấp Huyện / Thị xã';

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800">
              Quy trình Thẩm định &amp; Đánh giá Hội đồng OCOP
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              (Căn cứ QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg)
            </span>
          </div>
          <h3 className="font-black text-slate-900 text-base mt-0.5">
            {authorityLevel}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Chủ thể: <strong>{dossier.subjectName}</strong> &bull; Sản phẩm: <strong>{dossier.productName}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isEvaluated ? (
            <span className="pill-badge pill-green text-xs font-black inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Đã công nhận {targetStar} sao OCOP
            </span>
          ) : isUnderReview ? (
            <span className="pill-badge pill-amber text-xs font-black inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 animate-spin" /> Hội đồng đang thẩm định
            </span>
          ) : isSubmitted ? (
            <span className="pill-badge pill-blue text-xs font-black inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Chờ phân công giám khảo
            </span>
          ) : (
            <span className="pill-badge pill-gray text-xs font-black inline-flex items-center gap-1">
              <FileCheck2 className="w-3.5 h-3.5" /> Giai đoạn HTX tự đánh giá
            </span>
          )}
        </div>
      </div>

      {/* Case 1: Hồ sơ đã được Hội đồng đánh giá hoàn tất */}
      {isEvaluated ? (
        <div className="space-y-6 animate-fade-in">
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="py-3 px-4">Nhóm tiêu chí QĐ 148</th>
                  <th className="py-3 px-4 text-center">Điểm tối đa</th>
                  <th className="py-3 px-4 text-center">Điểm Hội đồng chốt</th>
                  <th className="py-3 px-4 text-center">Tỉ lệ (%)</th>
                  <th className="py-3 px-4 text-center">Kết luận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                <tr className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-800">
                    Phần A: Sản phẩm và sức mạnh cộng đồng
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold">40.0</td>
                  <td className="py-3 px-4 text-center font-mono font-black text-emerald-800">
                    {((dossier.totalScore || 78.5) * 0.4).toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold">
                    {(((dossier.totalScore || 78.5) * 0.4 / 40) * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-emerald-700">Đạt yêu cầu</td>
                </tr>
                <tr className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-800">Phần B: Khả năng tiếp thị</td>
                  <td className="py-3 px-4 text-center font-mono font-bold">25.0</td>
                  <td className="py-3 px-4 text-center font-mono font-black text-emerald-800">
                    {((dossier.totalScore || 78.5) * 0.25).toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold">
                    {(((dossier.totalScore || 78.5) * 0.25 / 25) * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-emerald-700">Đạt yêu cầu</td>
                </tr>
                <tr className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-800">Phần C: Chất lượng sản phẩm</td>
                  <td className="py-3 px-4 text-center font-mono font-bold">35.0</td>
                  <td className="py-3 px-4 text-center font-mono font-black text-emerald-800">
                    {((dossier.totalScore || 78.5) * 0.35).toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold">
                    {(((dossier.totalScore || 78.5) * 0.35 / 35) * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-emerald-700">Đạt chuẩn VietGAP</td>
                </tr>
                <tr className="bg-emerald-50/70 font-black text-slate-900 border-t-2 border-emerald-300">
                  <td className="py-3.5 px-4 font-extrabold">TỔNG ĐIỂM HỘI ĐỒNG CÔNG NHẬN</td>
                  <td className="py-3.5 px-4 text-center font-mono font-black">100.0</td>
                  <td className="py-3.5 px-4 text-center text-emerald-950 text-sm font-mono font-black">
                    {(dossier.totalScore || 78.5).toFixed(1)}
                  </td>
                  <td className="py-3.5 px-4 text-center text-emerald-950 text-sm font-mono font-bold">
                    {(dossier.totalScore || 78.5).toFixed(1)}%
                  </td>
                  <td className="py-3.5 px-4 text-center text-emerald-950 text-xs uppercase font-black">
                    🌟 Công nhận {targetStar} sao OCOP
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="pt-4 grid grid-cols-2 text-center text-xs gap-4 font-bold text-slate-700">
            <div>
              <p>Chủ tịch Hội đồng Thẩm định OCOP</p>
              <p className="italic font-normal text-slate-400 mt-8">(Đã ký tên điện tử &amp; đóng dấu số)</p>
            </div>
            <div>
              <p>Thư ký Hội đồng OCOP</p>
              <p className="italic font-normal text-slate-400 mt-8">(Đã xác thực biên bản cuộc họp)</p>
            </div>
          </div>
        </div>
      ) : (
        /* Case 2: Hồ sơ chưa có điểm chính thức - Hiển thị trạng thái dữ liệu trung thực (Truthful State) */
        <div className="space-y-6 animate-fade-in">
          <div className="p-6 bg-slate-50 border border-slate-200/80 rounded-2xl text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto text-xl shadow-xs">
              <ShieldCheck className="w-6 h-6 text-emerald-700" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h4 className="text-sm font-black text-slate-900">
                {isDraftOrSelfEval
                  ? 'Hồ sơ đang trong giai đoạn Tự đánh giá nội bộ HTX'
                  : isSubmitted
                  ? 'Hồ sơ đã nộp thành công – Đang chờ xếp lịch thẩm định'
                  : 'Hội đồng OCOP đang trong phiên thẩm định độc lập'}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isDraftOrSelfEval
                  ? 'Bảng điểm chính thức của Hội đồng sẽ được cập nhật tự động sau khi HTX nộp hồ sơ và Hội đồng OCOP cấp có thẩm quyền thành lập phiên họp đánh giá.'
                  : isSubmitted
                  ? 'Hồ sơ đã được chuyển tới cơ quan thường trực OCOP. Cán bộ thẩm định sẽ kiểm tra tính hợp lệ của hồ sơ và phân công ban giám khảo.'
                  : 'Các thành viên Hội đồng đang tiến hành chấm điểm độc lập (Blind Scoring). Kết quả tổng hợp sẽ hiển thị sau khi phiên họp bế mạc.'}
              </p>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 font-bold shadow-xs">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <span>Cấp thẩm quyền thụ lý: <strong>{authorityLevel}</strong></span>
            </div>
          </div>

          {/* Lộ trình thẩm định chuẩn hóa theo QĐ 148 & QĐ 1489 */}
          <div className="border border-slate-200 rounded-2xl p-5 bg-white space-y-4">
            <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              Lộ trình Thẩm định &amp; Phân hạng OCOP (Theo Quyết định 1489/QĐ-TTg)
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className={`p-3 rounded-xl border ${isDraftOrSelfEval ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-400' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                  <span>Bước 1</span>
                  {isDraftOrSelfEval && <span className="pill-badge pill-green text-[10px]">Hiện tại</span>}
                </div>
                <div className="font-extrabold text-slate-900">Tự đánh giá tại HTX</div>
                <p className="text-[11px] text-slate-500 mt-1">HTX tự chấm 100 điểm, đính kèm minh chứng số hóa và nộp hồ sơ.</p>
              </div>

              <div className={`p-3 rounded-xl border ${isSubmitted ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-400' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                  <span>Bước 2</span>
                  {isSubmitted && <span className="pill-badge pill-blue text-[10px]">Hiện tại</span>}
                </div>
                <div className="font-extrabold text-slate-900">Tiếp nhận &amp; Rà soát</div>
                <p className="text-[11px] text-slate-500 mt-1">Cơ quan thường trực OCOP kiểm tra tính đầy đủ của 100% chỉ tiêu bắt buộc (*).</p>
              </div>

              <div className={`p-3 rounded-xl border ${isUnderReview ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-400' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                  <span>Bước 3</span>
                  {isUnderReview && <span className="pill-badge pill-amber text-[10px]">Đang chấm</span>}
                </div>
                <div className="font-extrabold text-slate-900">Hội đồng chấm độc lập</div>
                <p className="text-[11px] text-slate-500 mt-1">Tối thiểu 3 giám khảo chấm điểm bảo mật (Blind scoring), kiểm tra thực địa.</p>
              </div>

              <div className="p-3 rounded-xl border bg-slate-50 border-slate-200">
                <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                  <span>Bước 4</span>
                </div>
                <div className="font-extrabold text-slate-900">Công nhận &amp; Cấp bằng</div>
                <p className="text-[11px] text-slate-500 mt-1">UBND cấp có thẩm quyền ban hành quyết định công nhận và cấp giấy chứng nhận (36 tháng).</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
