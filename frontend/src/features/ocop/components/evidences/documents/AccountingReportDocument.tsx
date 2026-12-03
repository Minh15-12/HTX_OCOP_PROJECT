import React from 'react';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface AccountingReportDocumentProps {
  title?: string;
}

export const AccountingReportDocument: React.FC<AccountingReportDocumentProps> = ({ title }) => {
  const { activeCooperative } = useTenantContextStore();
  const coopName = activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';
  const coopCode = activeCooperative?.cooperative_code || '-';

  return (
    <div className="bg-white border border-slate-300 rounded-xl p-8 max-w-3xl mx-auto text-slate-900 space-y-5 shadow-sm">
      <div className="flex justify-between items-start border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-bold uppercase text-slate-700">{coopName}</p>
          <p className="text-xs text-slate-500">Mã số HTX: {coopCode}</p>
        </div>
        <div className="text-right text-xs text-slate-600">
          <p className="font-bold">Chế độ Kế toán HTX</p>
          <p className="italic">Thông tư 71/2024/TT-BTC</p>
        </div>
      </div>

      <div className="text-center">
        <h3 className="text-base font-black uppercase text-slate-900">
          MINH CHỨNG HOẠT ĐỘNG KẾ TOÁN &amp; TÀI CHÍNH HỢP TÁC XÃ
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          {title || 'Tổng hợp sổ quỹ tiền mặt, công nợ thành viên và phân phối thặng dư (Điều 83–85 Luật HTX 2023)'}
        </p>
      </div>

      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 text-xs space-y-2 leading-relaxed">
        <p><strong>1. Hệ thống sổ sách áp dụng:</strong> Sổ quỹ tiền mặt, Sổ chi tiết công nợ phải thu/phải trả (5 kỳ tuổi nợ), Bảng phân phối thặng dư nội bộ.</p>
        <p><strong>2. Tuân thủ Luật HTX 17/2023/QH15:</strong> Trích lập Quỹ chung không chia tối thiểu 5% thu nhập giao dịch bên ngoài; phân phối tối thiểu 51% thặng dư nội bộ theo mức độ sử dụng dịch vụ.</p>
        <p><strong>3. Nguồn dữ liệu đối soát:</strong> Đồng bộ trực tiếp từ phân hệ Tài chính &amp; Sổ quỹ của hệ thống HTX-OCOP.</p>
      </div>
    </div>
  );
};
