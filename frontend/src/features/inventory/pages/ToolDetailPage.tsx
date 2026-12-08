import React from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Wrench, ShieldCheck, AlertCircle, Calendar, User, MapPin, Hash, Tag } from 'lucide-react';
import { inventoryApi } from '@/services/inventoryApi';

export const ToolDetailPage: React.FC = () => {
  const { serial } = useParams<{ serial: string }>();
  const navigate = useNavigate();

  const { data: tool, isLoading, error, refetch } = useQuery({
    queryKey: ['toolDetail', serial],
    queryFn: () => inventoryApi.getToolTrackingById(serial || ''),
    enabled: Boolean(serial),
  });

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto py-8 px-4 space-y-4">
        <div className="h-8 w-48 bg-slate-200 rounded-lg animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !tool) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">Không tìm thấy thông tin nông cụ (TK 005)</h2>
        <p className="text-sm text-slate-500">
          Mã định danh <strong>{serial}</strong> không tồn tại trong hệ thống HTX hoặc bạn không có quyền truy cập.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Thử lại
          </button>
          <button
            type="button"
            onClick={() => navigate('/inventory/materials?tab=tools_005')}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white cursor-pointer"
          >
            Quay về Kho & Nông cụ
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-6 px-4 space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <Link
          to="/inventory/materials?tab=tools_005"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Quản lý Nông cụ TK 005
        </Link>
        <span className="pill-badge pill-green text-xs">{tool.status}</span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-subtle overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-800 to-teal-700 px-6 py-5 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
              <Wrench className="w-6 h-6 text-emerald-200" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-bold">
                Hồ sơ Công cụ dụng cụ ngoài bảng TK 005
              </p>
              <h1 className="text-lg font-extrabold">{tool.material_name || 'Nông cụ định danh'}</h1>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-emerald-200">Số Serial / Tem QR</p>
            <p className="font-mono font-black text-base">{tool.serial_number || tool.id}</p>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="text-slate-500 flex items-center gap-1.5 font-semibold">
              <User className="w-3.5 h-3.5 text-emerald-600" /> Xã viên đang giữ tài sản
            </p>
            <p className="font-bold text-slate-900 text-sm break-words">
              {tool.member_name} {tool.member_code ? `(${tool.member_code})` : ''}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="text-slate-500 flex items-center gap-1.5 font-semibold">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Vùng trồng / Lô thửa áp dụng
            </p>
            <p className="font-bold text-slate-900 text-sm break-words">
              {tool.farm_plot_name || 'Chưa gắn vùng trồng cụ thể'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="text-slate-500 flex items-center gap-1.5 font-semibold">
              <Tag className="w-3.5 h-3.5 text-blue-600" /> Loại thiết bị & Nhãn hiệu
            </p>
            <p className="font-bold text-slate-900 break-words">
              {tool.device_type || 'Chưa phân loại'} {tool.brand ? `— ${tool.brand}` : ''}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="text-slate-500 flex items-center gap-1.5 font-semibold">
              <Hash className="w-3.5 h-3.5 text-blue-600" /> Số lượng & Ngày cấp phát
            </p>
            <p className="font-bold text-slate-900">
              {tool.quantity} cái &bull; Cấp ngày {tool.assigned_date}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 sm:col-span-2">
            <p className="text-slate-500 flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Kiểm định & Hiệu chuẩn KCS / OCOP
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <span>
                Trạng thái: <strong className="text-slate-900">{tool.calibration_status || 'Chưa thiết lập'}</strong>
              </span>
              <span className="flex items-center gap-1 text-slate-700">
                <Calendar className="w-3.5 h-3.5" /> Lần gần nhất: <strong>{tool.last_calibration_date || '—'}</strong>
              </span>
              <span className="flex items-center gap-1 text-slate-700">
                <Calendar className="w-3.5 h-3.5" /> Hạn kế tiếp: <strong>{tool.next_calibration_date || '—'}</strong>
              </span>
            </div>
          </div>

          {tool.note && (
            <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 sm:col-span-2">
              <p className="text-[11px] font-bold text-amber-800 mb-1">Ghi chú kỹ thuật & Lịch sử đổi trả:</p>
              <p className="text-xs text-slate-800 whitespace-normal break-words">{tool.note}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
