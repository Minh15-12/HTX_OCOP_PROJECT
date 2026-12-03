import React from 'react';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface CoopRegistrationDocumentProps {
  title?: string;
}

export const CoopRegistrationDocument: React.FC<CoopRegistrationDocumentProps> = () => {
  const { activeCooperative } = useTenantContextStore();
  const coopName = activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';
  const coopCode = activeCooperative?.cooperative_code || '5801458921';
  const address = activeCooperative?.address || 'Địa chỉ trụ sở chính của Hợp tác xã';
  const repName = activeCooperative?.representative_name || 'Người đại diện theo pháp luật';

  return (
    <div className="bg-white border border-slate-300 rounded-xl p-8 max-w-3xl mx-auto text-slate-900 space-y-5 shadow-sm">
      <div className="text-center border-b border-slate-200 pb-4">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </p>
        <p className="text-xs font-bold underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </p>
        <h3 className="text-lg font-black uppercase text-red-700 mt-4">
          GIẤY CHỨNG NHẬN ĐĂNG KÝ HỢP TÁC XÃ
        </h3>
        <p className="text-xs text-slate-500 italic">
          (Theo Luật Hợp tác xã số 17/2023/QH15 và Nghị định số 92/2024/NĐ-CP)
        </p>
      </div>

      <div className="space-y-2.5 text-sm leading-relaxed">
        <p><strong>1. Tên Hợp tác xã:</strong> <span className="uppercase font-bold">{coopName}</span></p>
        <p><strong>2. Mã số Hợp tác xã / Mã số thuế:</strong> <span className="font-mono font-bold">{coopCode}</span></p>
        <p><strong>3. Địa chỉ trụ sở chính:</strong> {address}</p>
        <p><strong>4. Ngành, nghề kinh doanh chính:</strong> Trồng trọt, sơ chế, đóng gói và tiêu thụ nông sản an toàn (VietGAP/OCOP); cung ứng vật tư nông nghiệp cho thành viên.</p>
        <p><strong>5. Người đại diện theo pháp luật:</strong> {repName} — Chức danh: Giám đốc / Chủ tịch HĐQT</p>
        <p><strong>6. Cơ quan đăng ký kinh doanh cấp:</strong> Phòng Tài chính - Kế hoạch (Cơ quan Đăng ký kinh doanh)</p>
      </div>
    </div>
  );
};
