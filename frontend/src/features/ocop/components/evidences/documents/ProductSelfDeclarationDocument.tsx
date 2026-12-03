import React from 'react';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface ProductSelfDeclarationDocumentProps {
  title?: string;
  productName?: string;
}

export const ProductSelfDeclarationDocument: React.FC<ProductSelfDeclarationDocumentProps> = ({
  title,
  productName,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const coopName = activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';
  const address = activeCooperative?.address || 'Địa chỉ trụ sở chính của Hợp tác xã';
  const phone = activeCooperative?.phone_number || '-';
  const email = activeCooperative?.email || '-';

  return (
    <div className="bg-white border border-slate-300 rounded-xl p-8 max-w-3xl mx-auto text-slate-900 space-y-5 shadow-sm">
      <div className="text-center border-b border-slate-200 pb-4">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </p>
        <p className="text-xs font-bold underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </p>
        <h3 className="text-lg font-black uppercase text-emerald-800 mt-4">
          BẢN TỰ CÔNG BỐ SẢN PHẨM
        </h3>
        <p className="text-xs text-slate-500 italic">
          (Mẫu số 01 Phụ lục I ban hành kèm theo Nghị định số 15/2018/NĐ-CP)
        </p>
      </div>

      <div className="space-y-2.5 text-sm leading-relaxed">
        <p className="font-bold uppercase text-slate-800">I. Thông tin về tổ chức, cá nhân tự công bố sản phẩm</p>
        <p><strong>Tên tổ chức:</strong> {coopName}</p>
        <p><strong>Địa chỉ:</strong> {address}</p>
        <p><strong>Điện thoại:</strong> {phone} &nbsp;|&nbsp; <strong>Email:</strong> {email}</p>

        <p className="font-bold uppercase text-slate-800 pt-2">II. Thông tin về sản phẩm</p>
        <p><strong>1. Tên sản phẩm:</strong> {productName || title || 'Sản phẩm nông sản OCOP'}</p>
        <p><strong>2. Quy cách đóng gói &amp; chất liệu bao bì:</strong> Đóng gói đạt chuẩn vệ sinh an toàn thực phẩm, ghi nhãn đầy đủ theo Nghị định 43/2017/NĐ-CP và Nghị định 111/2021/NĐ-CP.</p>
        <p><strong>3. Tiêu chuẩn áp dụng:</strong> Tiêu chuẩn cơ sở (TCCS) và quy chuẩn an toàn thực phẩm theo Thông tư 50/2016/TT-BYT.</p>
      </div>
    </div>
  );
};
