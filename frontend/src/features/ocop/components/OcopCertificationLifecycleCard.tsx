import React from 'react';
import { ShieldCheck, Calendar, Clock, AlertCircle, FileCheck2, ArrowUpRight } from 'lucide-react';
import { OcopDossierItem } from '../../../services/ocopService';

interface OcopCertificationLifecycleCardProps {
  dossiers: OcopDossierItem[];
}

export const OcopCertificationLifecycleCard: React.FC<OcopCertificationLifecycleCardProps> = ({ dossiers }) => {
  const certifiedDossiers = dossiers.filter((d) => d.status === 'CERTIFIED' || d.status === 'APPROVED');
  const inProgressDossiers = dossiers.filter((d) => d.status !== 'CERTIFIED' && d.status !== 'APPROVED');

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 leading-tight">
              Giám sát Chu kỳ Hiệu lực Chứng nhận OCOP (36 Tháng)
            </h3>
            <p className="text-[11px] text-slate-500 font-medium">
              Căn cứ Điều 15 Quyết định 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg của Thủ tướng Chính phủ
            </p>
          </div>
        </div>

        <span className="pill-badge pill-green text-xs font-bold self-start sm:self-auto">
          Quy chuẩn QĐ 148 / 1489
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Quy định thời hạn */}
        <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 font-bold">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span>Thời hạn chứng nhận theo luật</span>
          </div>
          <p className="text-slate-600 leading-relaxed text-[11.5px]">
            Giấy chứng nhận OCOP có giá trị <strong>36 tháng (03 năm)</strong>. Hệ thống sẽ tự động gửi cảnh báo trước <strong>03 tháng</strong> khi chứng nhận hết hiệu lực để HTX thực hiện thủ tục đánh giá lại hoặc nâng hạng sao.
          </p>
        </div>

        {/* Card 2: Sản phẩm đã cấp sao */}
        <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-2 text-xs">
          <div className="flex items-center justify-between text-emerald-900 font-bold">
            <span className="flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-emerald-700" />
              Sản phẩm có hiệu lực OCOP
            </span>
            <span className="font-mono text-sm font-black text-emerald-800">
              {certifiedDossiers.length} sản phẩm
            </span>
          </div>
          {certifiedDossiers.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              {certifiedDossiers.slice(0, 2).map((d) => (
                <div key={d.id} className="p-2 bg-white rounded-lg border border-emerald-100 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-800 break-words whitespace-normal">{d.productName}</span>
                  <span className="text-emerald-700 font-mono font-bold shrink-0">Hiệu lực 36 tháng</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11.5px] text-slate-500 italic">
              Hiện có {inProgressDossiers.length} hồ sơ đang trong quy trình tự đánh giá và thẩm định.
            </p>
          )}
        </div>

        {/* Card 3: Khống chế tiêu chí cứng */}
        <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900 font-bold">
            <AlertCircle className="w-4 h-4 text-amber-700" />
            <span>Điều kiện khống chế bắt buộc (*)</span>
          </div>
          <p className="text-slate-700 leading-relaxed text-[11.5px]">
            Hồ sơ OCOP bắt buộc phải đạt điểm &gt; 0 và đính kèm minh chứng hợp lệ tại các tiêu chí: <strong>VietGAP (TC-C.2.1)</strong>, <strong>Bảo vệ môi trường (TC-A.4.1)</strong>, và <strong>Mã số mã vạch (TC-B.1.2)</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};
