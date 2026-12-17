import React from 'react';
import {
  FileText,
  MapPin,
  Calendar,
  Building,
  CheckCircle2,
  ShieldCheck,
  Printer,
  Download,
  FileSpreadsheet,
  Sparkles,
  Info,
  Scale,
  Award,
  Layers,
  Leaf,
  AlertCircle
} from 'lucide-react';
import type { CropSeason } from '@/services/cropSeasonApi';
import type { FarmPlot } from '@/types/agriculture';
import { useTenantContextStore } from '@/stores/tenantContextStore';

interface LogbookCoverTabProps {
  season?: CropSeason;
  plots: FarmPlot[];
  selectedPlotId: string;
  onSelectPlot: (plotId: string) => void;
  onPrintCover: () => void;
  onDownloadCoverPdf?: () => void;
  onExportCoverExcel?: () => void;
  isExportingCoverPdf?: boolean;
}

export const LogbookCoverTab: React.FC<LogbookCoverTabProps> = ({
  season,
  plots,
  selectedPlotId,
  onSelectPlot,
  onPrintCover,
  onDownloadCoverPdf,
  onExportCoverExcel,
  isExportingCoverPdf = false,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const currentPlot = plots.find((p) => p.id === selectedPlotId) || plots[0];
  const isFrozen = season?.logbook_status === 'FROZEN_ARCHIVED';
  const coopName = activeCooperative?.legal_name || activeCooperative?.display_name || activeCooperative?.short_name || 'Chưa cập nhật hồ sơ HTX';
  const pucCode = (season as any)?.unit_code || currentPlot?.unit_code || 'Chưa cấp mã PUC';
  const firstAssignment = currentPlot?.assignments?.[0];

  return (
    <div id="printable-logbook-cover" className="space-y-6">
      {/* Banner Trạng thái Sổ Mùa Vụ */}
      <div className={`p-5 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
        isFrozen
          ? 'bg-amber-50/80 border-amber-200 text-amber-900'
          : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
            isFrozen ? 'bg-amber-500 text-white shadow-amber-200' : 'bg-emerald-600 text-white shadow-emerald-200'
          } shadow-md`}>
            {isFrozen ? <ShieldCheck className="w-6 h-6" /> : <Award className="w-6 h-6" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-lg">
                {isFrozen ? 'Sổ Nhật Ký Đã Khóa Đóng Băng (Lưu Trữ Quốc Gia)' : 'Sổ Nhật Ký Canh Tác Điện Tử Đang Hoạt Động'}
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                isFrozen ? 'bg-amber-200 text-amber-800' : 'bg-emerald-200 text-emerald-800'
              }`}>
                {isFrozen ? 'CHỈ ĐỌC (FROZEN)' : 'VIETGAP CHUẨN'}
              </span>
            </div>
            <p className="text-sm opacity-90 mt-0.5">
              Căn cứ pháp lý: VietGAP TCVN 11892-1:2017, TCVN 12850:2019, Thông tư 17/2021/TT-BNNPTNT &amp; Luật Đất đai 2024.
            </p>
          </div>
        </div>

        <div className="no-print print:hidden flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          <button
            type="button"
            onClick={onPrintCover}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold rounded-xl shadow-sm transition hover:bg-slate-50 text-xs cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            In trực tiếp
          </button>
          {onDownloadCoverPdf && (
            <button
              type="button"
              disabled={isExportingCoverPdf}
              onClick={onDownloadCoverPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold rounded-xl shadow-sm transition text-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isExportingCoverPdf ? 'Đang xuất PDF...' : 'Tải PDF (.pdf)'}
            </button>
          )}
          {onExportCoverExcel && (
            <button
              type="button"
              onClick={onExportCoverExcel}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-800 font-semibold rounded-xl shadow-sm transition text-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Xuất Excel (.xlsx)
            </button>
          )}
        </div>
      </div>

      {/* Selector Chọn Thửa Đất Canh Tác */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-700 font-semibold text-sm shrink-0 whitespace-nowrap">
            <Layers className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Lô / Thửa canh tác đang xem ({plots.length}):</span>
          </div>
          {plots.length > 8 && (
            <select
              aria-label="Chọn nhanh lô thửa canh tác"
              value={currentPlot?.id || ''}
              onChange={(e) => onSelectPlot(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-xs"
            >
              {plots.map((plot) => (
                <option key={plot.id} value={plot.id}>
                  Thửa {plot.plot_code}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 max-h-36 overflow-y-auto pr-1">
          {plots.map((plot) => (
            <button
              key={plot.id}
              type="button"
              onClick={() => onSelectPlot(plot.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap ${
                currentPlot?.id === plot.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              Thửa {plot.plot_code}
            </button>
          ))}
        </div>
      </div>

      {/* Grid 4 Thẻ Thông Tin Chuẩn Bìa Sổ Phụ Lục F */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Thẻ 1: Thông tin Chủ thể & Mã Vùng Trồng PUC */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-800">1. Đơn Vị Sản Xuất &amp; Mã Vùng Trồng</h4>
              <p className="text-xs text-slate-500">Chủ thể pháp lý chịu trách nhiệm an toàn thực phẩm</p>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Hợp tác xã quản lý:</span>
              <span className="font-semibold text-slate-800 text-right">{coopName}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Mã Vùng Trồng (Mã PUC):</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs border border-emerald-200">
                  {pucCode}
                </span>
              </div>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Hộ thành viên / Xã viên:</span>
              <span className="font-semibold text-slate-800 text-right">
                {firstAssignment?.member_name
                  ? `${firstAssignment.member_name}${firstAssignment.member_code ? ` (${firstAssignment.member_code})` : ''}`
                  : 'Chưa phân công thửa'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Mã định danh HTX:</span>
              <span className="font-mono text-slate-700">{activeCooperative?.tax_code || (activeCooperative as any)?.cooperative_code || '—'}</span>
            </div>
            <div className="flex justify-between gap-2 py-1">
              <span className="text-slate-500 shrink-0">Địa chỉ vùng trồng:</span>
              <span className="text-slate-700 text-right">{activeCooperative?.address || currentPlot?.unit_name || '—'}</span>
            </div>
          </div>
        </div>

        {/* Thẻ 2: Thông tin Đất đai & Nhà màng Công nghệ cao */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-800">2. Hồ Sơ Đất Đai & Cơ Sở Canh Tác</h4>
              <p className="text-xs text-slate-500">Căn cứ Điều 33 Luật Đất đai 2024</p>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Mã thửa nội bộ HTX:</span>
              <span className="font-bold text-slate-800 text-right">{currentPlot?.plot_code ? `Thửa ${currentPlot.plot_code}` : '—'}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Mã định danh CSDL Đất đai 2024:</span>
              <span className="font-mono font-medium text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-xs">
                {currentPlot?.national_cadastral_code || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Đơn vị / Vùng sản xuất:</span>
              <span className="font-medium text-slate-700 text-right">{currentPlot?.unit_name || activeCooperative?.address || '—'}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Diện tích canh tác thực tế:</span>
              <span className="font-semibold text-slate-800 text-right">
                {currentPlot?.area
                  ? `${Math.round(Number(currentPlot.area) * 10000).toLocaleString('vi-VN')} m² (${Number(currentPlot.area).toLocaleString('vi-VN')} ha)`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Mô hình / Hình thức canh tác:</span>
              <span className="font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs text-right">
                {'Chưa cập nhật'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1">
              <span className="text-slate-500 shrink-0">Nguồn nước / Cán bộ kỹ thuật:</span>
              <span className="font-semibold text-slate-800 text-right">
                {'—'}
              </span>
            </div>
          </div>
        </div>

        {/* Thẻ 3: Hồ sơ Giống & Tiêu chuẩn Cây giống Xuất vườn */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Leaf className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-800">3. Giống Cây Trồng &amp; Cây Con Xuất Vườn</h4>
              <p className="text-xs text-slate-500">Kiểm tra nghiệm thu cây giống trước khi trồng</p>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Tên giống cây trồng:</span>
              <span className="font-bold text-slate-800 text-right">{season?.crop || '—'}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Hãng cung cấp giống / Vườn ươm:</span>
              <span className="font-medium text-slate-700 text-right">{season?.seed_supplier || 'Chưa cập nhật'}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Ngày bắt đầu / Xuống giống:</span>
              <span className="text-slate-700 text-right">{season?.start_date || '—'}</span>
            </div>

            {/* Kiểm tra nghiệm thu cây giống */}
            <div className="mt-2 pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-2">Hồ sơ nghiệm thu cây con xuất vườn:</p>
              {Array.isArray(season?.seedling_standard_checklist) && season.seedling_standard_checklist.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {season.seedling_standard_checklist.map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-1.5 text-slate-600 bg-slate-50 p-1.5 rounded">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                      <span>{typeof item === 'string' ? item : item?.label || item?.name || JSON.stringify(item)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">Chưa ghi nhận tiêu chuẩn cây con chi tiết cho mùa vụ này.</p>
              )}
            </div>
          </div>
        </div>

        {/* Thẻ 4: Kế hoạch Sản lượng, Trần PUC Quota & Bao Tiêu */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-800">4. Kế Hoạch Sản Lượng &amp; Đơn Vị Thu Mua</h4>
              <p className="text-xs text-slate-500">Giám sát trần sản lượng tránh trà trộn ngoài vùng</p>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Thời gian mùa vụ:</span>
              <span className="font-medium text-slate-800 text-right">
                {season?.start_date || '—'} → {season?.expected_end_date || '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Giai đoạn sinh trưởng hiện tại:</span>
              <span className="font-medium text-slate-700 text-right">{season?.current_growth_stage || '—'}</span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Trần sản lượng PUC Quota:</span>
              <div className="text-right">
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-xs border border-indigo-200">
                  {season?.puc_quota_kg ? `${Number(season.puc_quota_kg).toLocaleString('vi-VN')} kg` : 'Chưa thiết lập'}
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">Khóa cân nếu vượt quá trần</p>
              </div>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-slate-50">
              <span className="text-slate-500 shrink-0">Đơn vị bao tiêu thu mua:</span>
              <span className="font-semibold text-slate-800 text-right">
                {season?.buyer_contract_info?.buyer_name || season?.buyer_contract_info?.partner_name || 'Chưa cập nhật'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1">
              <span className="text-slate-500 shrink-0">Mã cơ sở đóng gói (Mã PHC):</span>
              <span className="font-mono text-slate-700 text-right">
                {season?.buyer_contract_info?.packing_house_code || season?.buyer_contract_info?.phc_code || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
