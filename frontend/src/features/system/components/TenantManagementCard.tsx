import React from 'react';
import {
  Building2,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { getMembersFromApi } from '@/services/memberService';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { ocopServiceFull } from '@/services/ocopService';

export const TenantManagementCard: React.FC = () => {
  const { activeCooperative } = useTenantContextStore();

  const { data: members = [] } = useQuery({
    queryKey: ['members', activeCooperative?.id],
    queryFn: () => getMembersFromApi(),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(activeCooperative?.id),
  });

  const { data: plots = [] } = useQuery({
    queryKey: ['farmPlots', activeCooperative?.id],
    queryFn: () => fetchAllPlots(),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(activeCooperative?.id),
  });

  const { data: dossiers = [] } = useQuery({
    queryKey: ['ocopApplications', activeCooperative?.id],
    queryFn: () => ocopServiceFull.getDossiersList(),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(activeCooperative?.id),
  });

  const statusLabel =
    activeCooperative?.status === 'ACTIVE'
      ? 'Đang hoạt động'
      : activeCooperative?.status || 'Chưa xác định';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
          <Building2 className="w-4 h-4 text-emerald-600" /> Thông tin Ngữ cảnh Đơn vị Hợp tác xã (Tenant Context)
        </div>
        <h3 className="text-lg font-black text-slate-900 mt-0.5">
          Đơn vị Hợp tác xã đang được cô lập dữ liệu (Single-Cooperative Scope)
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Dữ liệu xã viên, vùng trồng, tài chính và hồ sơ OCOP được cô lập chặt chẽ theo phiên đăng nhập của từng Hợp tác xã trên máy chủ PostgreSQL.
        </p>
      </div>

      {!activeCooperative ? (
        <div className="p-6 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>Chưa có ngữ cảnh Hợp tác xã gắn với tài khoản hiện tại. Vui lòng đăng nhập lại hoặc liên hệ Quản trị viên hệ thống.</span>
        </div>
      ) : (
        <>
          <div className="p-4 bg-emerald-50/80 rounded-xl border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs">
                HTX
              </div>
              <div>
                <div className="text-[11px] text-emerald-800 font-bold uppercase">Ngữ cảnh Tenant đang hoạt động:</div>
                <div className="text-sm font-extrabold text-slate-900">
                  {activeCooperative.legal_name || activeCooperative.display_name || '—'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Mã HTX: {activeCooperative.cooperative_code || '—'} • UUID: {activeCooperative.id}
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Bảo mật cô lập Tenant Active
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <th className="py-3 px-4">Mã &amp; Tên Đơn vị HTX</th>
                  <th className="py-3 px-4">Địa chỉ / MST</th>
                  <th className="py-3 px-4">Quy mô dữ liệu</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Ngữ cảnh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                <tr className="bg-emerald-50/40">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">
                      {activeCooperative.legal_name || activeCooperative.display_name || '—'}
                    </div>
                    <div className="font-mono text-[11px] text-emerald-700">
                      {activeCooperative.cooperative_code || '—'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1 text-slate-700">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{activeCooperative.address || 'Chưa cập nhật địa chỉ'}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      MST: {activeCooperative.tax_code || '—'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-800 font-semibold">{members.length} xã viên</div>
                    <div className="text-[11px] text-slate-400">
                      {plots.length} vùng trồng • {dossiers.length} hồ sơ OCOP
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                        activeCooperative.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center justify-end gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Đang sử dụng
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
