import React from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  Award,
  AlertCircle,
  Clock,
  Eye,
  XCircle,
} from 'lucide-react';
import { MemberToolTracking } from '../../../../types/inventory';

interface ToolTrackingTableSectionProps {
  search: string;
  onSearchChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  calibrationFilter: string;
  onCalibrationFilterChange: (val: string) => void;
  filtered: MemberToolTracking[];
  isLoading: boolean;
  onOpenQrModal: (tool: MemberToolTracking) => void;
  onOpenRecalibrate: (tool: MemberToolTracking) => void;
  onOpenReplace: (tool: MemberToolTracking) => void;
  onUpdateStatus: (id: string, action: string) => void;
}

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'IN_USE':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đang sử dụng
        </span>
      );
    case 'MAINTENANCE':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <Wrench className="w-3 h-3 text-amber-600" /> Đang bảo dưỡng
        </span>
      );
    case 'REPLACED':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
          <RefreshCw className="w-3 h-3 text-blue-600" /> Đã đổi mới 1:1
        </span>
      );
    case 'DAMAGED_RETURNED':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
          <AlertTriangle className="w-3 h-3 text-rose-600" /> Hỏng đã thu hồi
        </span>
      );
    case 'LOST':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
          Báo mất
        </span>
      );
    default:
      return <span>{status}</span>;
  }
};

const getCalibrationBadge = (item: MemberToolTracking) => {
  if (!item.next_calibration_date && !item.device_type) {
    return <span className="text-[10px] text-slate-400 font-medium italic">Không áp dụng</span>;
  }

  const today = new Date().toISOString().slice(0, 10);
  const fifteenDaysLater = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
  const nextDate = item.next_calibration_date || '';
  const isOverdue = nextDate && nextDate < today;
  const isDueSoon = nextDate && !isOverdue && nextDate <= fifteenDaysLater;

  if (isOverdue || item.calibration_status === 'OVERDUE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
        <AlertCircle className="w-3 h-3 text-rose-600" /> Quá hạn ({nextDate})
      </span>
    );
  }
  if (isDueSoon || item.calibration_status === 'DUE_SOON') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
        <Clock className="w-3 h-3 text-amber-600" /> Cận hạn ({nextDate})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đạt chuẩn ({nextDate || 'OCOP'})
    </span>
  );
};

export const ToolTrackingTableSection: React.FC<ToolTrackingTableSectionProps> = ({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  calibrationFilter,
  onCalibrationFilterChange,
  filtered,
  isLoading,
  onOpenQrModal,
  onOpenRecalibrate,
  onOpenReplace,
  onUpdateStatus,
}) => {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên nông cụ, serial, xã viên, hãng (Atago, Bluelab)..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:outline-hidden"
          >
            <option value="ALL">Tất cả trạng thái TK 005</option>
            <option value="IN_USE">Đang sử dụng</option>
            <option value="MAINTENANCE">Đang bảo dưỡng</option>
            <option value="REPLACED">Đã đổi mới 1:1</option>
            <option value="DAMAGED_RETURNED">Hỏng đã thu hồi</option>
            <option value="LOST">Báo mất</option>
          </select>

          <select
            value={calibrationFilter}
            onChange={(e) => onCalibrationFilterChange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:outline-hidden"
          >
            <option value="ALL">Tất cả hiệu chuẩn</option>
            <option value="KCS_ONLY">Chỉ thiết bị đo lường KCS</option>
            <option value="CALIBRATED">Đạt chuẩn (Còn hạn)</option>
            <option value="DUE_SOON">Sắp đến hạn (≤ 15 ngày)</option>
            <option value="OVERDUE">Quá hạn kiểm định</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Hiển thị: <span className="font-bold text-slate-900">{filtered.length}</span> nông cụ
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Tên Nông Cụ (CCDC)</th>
                <th className="py-3 px-4">Mã Serial / Định Danh</th>
                <th className="py-3 px-4">Thiết Bị &amp; Hãng</th>
                <th className="py-3 px-4">Xã Viên Phụ Trách</th>
                <th className="py-3 px-4">Nhà Màng / Vùng Trồng</th>
                <th className="py-3 px-4 text-center">Số Lượng</th>
                <th className="py-3 px-4">Hạn Kiểm Định KCS</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-center">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Đang tải danh sách nông cụ ngoài bảng TK 005...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Chưa có nông cụ lâu bền nào khớp với điều kiện tìm kiếm
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <Wrench className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{item.material_name}</span>
                      </div>
                      {item.material_code && (
                        <div className="text-[10.5px] font-mono text-slate-400 mt-0.5">{item.material_code}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-950">
                      <Link
                        to={`/tools/${encodeURIComponent(item.serial_number || item.id)}`}
                        className="hover:underline text-emerald-700"
                        title="Mở trang hồ sơ & bảo trì nông cụ"
                      >
                        {item.serial_number || item.id}
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      {item.device_type || item.brand ? (
                        <div>
                          <div className="font-semibold text-slate-900">{item.brand || 'Chính hãng'}</div>
                          <div className="text-[10.5px] text-slate-500">{item.device_type || 'Thiết bị đo'}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Nông cụ thường</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{item.member_name || 'Hộ xã viên'}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.farm_plot_name || 'Vùng trồng chính'}</td>
                    <td className="py-3 px-4 text-center font-bold font-mono">{item.quantity}</td>
                    <td className="py-3 px-4">{getCalibrationBadge(item)}</td>
                    <td className="py-3 px-4">{getStatusBadge(item.status)}</td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <Link
                          to={`/tools/${encodeURIComponent(item.serial_number || item.id)}`}
                          className="p-1 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors"
                          title="Xem chi tiết & sửa thông tin nông cụ"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => onOpenQrModal(item)}
                          className="p-1 hover:bg-emerald-50 text-emerald-700 rounded-lg transition-colors cursor-pointer"
                          title="Xem và In Tem QR Nhãn Tài Sản Nông Cụ"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>

                        {(item.next_calibration_date || item.device_type) && (
                          <button
                            type="button"
                            onClick={() => onOpenRecalibrate(item)}
                            className="p-1 hover:bg-amber-50 text-amber-700 rounded-lg transition-colors cursor-pointer"
                            title="Cập nhật kết quả kiểm định & gia hạn hiệu chuẩn KCS OCOP"
                          >
                            <Award className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {item.status === 'IN_USE' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenReplace(item)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] rounded-lg transition-colors cursor-pointer"
                              title="Đổi mới 1:1 khi nông cụ bị hỏng kỹ thuật"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Đổi 1:1</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(item.id, 'MAINTENANCE')}
                              className="p-1 hover:bg-amber-50 text-amber-700 rounded-lg transition-colors cursor-pointer"
                              title="Chuyển sang bảo dưỡng định kỳ"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Xác nhận thu hồi hỏng nông cụ ${item.material_name}?`)) {
                                  onUpdateStatus(item.id, 'DAMAGED_RETURNED');
                                }
                              }}
                              className="p-1 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors cursor-pointer"
                              title="Báo hỏng & thu hồi về kho"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Xác nhận báo mất nông cụ ${item.material_name}?`)) {
                                  onUpdateStatus(item.id, 'LOST');
                                }
                              }}
                              className="p-1 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors cursor-pointer"
                              title="Báo mất nông cụ"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {item.status === 'MAINTENANCE' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(item.id, 'IN_USE')}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] rounded-lg transition-colors cursor-pointer"
                            title="Hoàn tất bảo dưỡng, đưa lại sử dụng"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Bảo dưỡng xong</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};
