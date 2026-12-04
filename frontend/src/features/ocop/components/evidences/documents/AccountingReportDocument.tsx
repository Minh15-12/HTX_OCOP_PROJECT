import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { apiClient } from '@/services/apiClient';

interface AccountingReportDocumentProps {
  title?: string;
}

const fmt = (n: number) => `${(n || 0).toLocaleString('vi-VN')} ₫`;

export const AccountingReportDocument: React.FC<AccountingReportDocumentProps> = ({ title }) => {
  const { activeCooperative } = useTenantContextStore();
  const coopName = activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';
  const coopCode = activeCooperative?.cooperative_code || '-';

  const { data, isLoading, isError } = useQuery({
    queryKey: ['financialStatements', activeCooperative?.id],
    queryFn: async () => {
      const res: any = await apiClient.get('/reports/financial-statements');
      return res?.data?.data || res?.data || res;
    },
  });

  const b01 = data?.b01_htx || {};
  const b02 = data?.b02_htx || {};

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
          MINH CHỨNG BÁO CÁO TÀI CHÍNH &amp; KẾ TOÁN HTX (MC-10)
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          {title || `Niên độ ${data?.financial_year || new Date().getFullYear()} — Tổng hợp B01-HTX & B02-HTX`}
        </p>
      </div>

      {isLoading && (
        <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-lg animate-pulse">
          Đang trích xuất số liệu tài chính thực tế từ sổ sách...
        </div>
      )}

      {isError && (
        <div className="p-4 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
          Không thể tải số liệu Báo cáo Tài chính từ hệ thống. Vui lòng kiểm tra quyền truy cập hoặc thử lại.
        </div>
      )}

      {!isLoading && !isError && data && (
        <div className="space-y-4 text-xs">
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2">
            <p className="font-bold text-slate-800 uppercase">1. B01-HTX — Tình hình Tài chính</p>
            <div className="grid grid-cols-2 gap-2">
              <div>Tiền mặt tại quỹ (TK 111): <strong>{fmt(b01.cash_111)}</strong></div>
              <div>Tiền gửi ngân hàng (TK 112): <strong>{fmt(b01.bank_112)}</strong></div>
              <div>Phải thu (TK 131/136): <strong>{fmt(b01.receivables_131_136)}</strong></div>
              <div>Phải trả (TK 331/336): <strong>{fmt(b01.payables_331_336)}</strong></div>
              <div>Vốn góp thành viên (TK 411): <strong>{fmt(b01.equity_411)}</strong></div>
              <div>Tổng Tài sản: <strong className="text-emerald-700">{fmt(b01.total_assets)}</strong></div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2">
            <p className="font-bold text-slate-800 uppercase">2. B02-HTX — Kết quả Hoạt động (Nội bộ / Bên ngoài)</p>
            <div className="grid grid-cols-2 gap-2">
              <div>Thu nội bộ (Xã viên): <strong>{fmt(b02.internal?.revenue)}</strong></div>
              <div>Chi nội bộ: <strong>{fmt(b02.internal?.expense)}</strong></div>
              <div>Thu bên ngoài: <strong>{fmt(b02.external?.revenue)}</strong></div>
              <div>Chi bên ngoài: <strong>{fmt(b02.external?.expense)}</strong></div>
              <div className="col-span-2 pt-1 border-t border-slate-200">
                Tổng thặng dư kỳ báo cáo: <strong className="text-emerald-700">{fmt(b02.total_surplus)}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
