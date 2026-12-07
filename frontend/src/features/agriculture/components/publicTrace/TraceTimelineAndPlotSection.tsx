import React from 'react';
import {
  ShieldCheck,
  Award,
  MapPin,
  Calendar,
  Layers,
  Sprout,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Droplets,
  Bug,
  ShieldAlert,
  Scale,
  Leaf,
  User,
  FileCheck as FileCheckIcon,
} from 'lucide-react';
import type { PublicTraceabilityData } from '@/types/agriculture';

const getActivityBadge = (type: string) => {
  const t = (type || '').toUpperCase();
  if (t.includes('FERTILIZ') || t.includes('IRRIGAT') || t.includes('TUOI')) {
    return {
      label: 'Tưới & Dinh Dưỡng EC/pH',
      icon: <Droplets className="w-3.5 h-3.5" />,
      badgeClass: 'bg-blue-100 text-blue-900 border-blue-200',
      nodeColor: 'bg-blue-600',
    };
  }
  if (t.includes('IPM') || t.includes('SCOUT') || t.includes('DIEU_TRA')) {
    return {
      label: 'Giám Sát Dịch Hại IPM',
      icon: <Bug className="w-3.5 h-3.5" />,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
      nodeColor: 'bg-amber-600',
    };
  }
  if (t.includes('BIO') || t.includes('SWIRSKII') || t.includes('THIEN_DICH')) {
    return {
      label: 'Thiên Địch Sinh Học',
      icon: <Leaf className="w-3.5 h-3.5" />,
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      nodeColor: 'bg-emerald-600',
    };
  }
  if (t.includes('SPRAY') || t.includes('THUOC') || t.includes('RADIANT')) {
    return {
      label: 'Thuốc Sinh Học & An Toàn PHI',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
      badgeClass: 'bg-purple-100 text-purple-900 border-purple-200',
      nodeColor: 'bg-purple-600',
    };
  }
  if (t.includes('HARVEST') || t.includes('THU_HOACH')) {
    return {
      label: 'Thu Hoạch & KCS Cổng Vườn',
      icon: <Scale className="w-3.5 h-3.5" />,
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-200',
      nodeColor: 'bg-rose-600',
    };
  }
  if (t.includes('LAND') || t.includes('PLOW') || t.includes('DAT') || t.includes('GIA_THE')) {
    return {
      label: 'Làm Đất & Giá Thể Xơ Dừa',
      icon: <Layers className="w-3.5 h-3.5" />,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
      nodeColor: 'bg-amber-700',
    };
  }
  return {
    label: 'Kỹ Thuật Chăm Sóc',
    icon: <Sprout className="w-3.5 h-3.5" />,
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    nodeColor: 'bg-teal-600',
  };
};

interface TraceTimelineAndPlotSectionProps {
  trace: PublicTraceabilityData;
  showHashDetails: boolean;
  onToggleHashDetails: () => void;
}

export const TraceTimelineAndPlotSection: React.FC<TraceTimelineAndPlotSectionProps> = ({
  trace,
  showHashDetails,
  onToggleHashDetails,
}) => {
  return (
    <>
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <FileCheckIcon className="w-5 h-5 text-emerald-600" />
              Hành Trình Canh Tác Chi Tiết Chuẩn VietGAP &amp; TCVN 12850:2019
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dữ liệu thời gian thực được xác thực từ nhật ký hiện trường của {trace.cooperative.name || 'HTX'} (
              {trace.farming_journey.length} công đoạn kỹ thuật).
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-auto">
            100% MINH BẠCH
          </span>
        </div>

        {trace.farming_journey.length > 0 ? (
          <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-emerald-200">
            {trace.farming_journey.map((step) => {
              const badge = getActivityBadge(step.activity_type);
              return (
                <div key={step.stage_number} className="relative group">
                  <div
                    className={`absolute -left-6 sm:-left-8 top-0.5 w-6 h-6 sm:w-7 sm:h-7 rounded-full ${badge.nodeColor} text-white flex items-center justify-center text-xs font-black shadow-sm ring-4 ring-white`}
                  >
                    {step.stage_number}
                  </div>

                  <div className="bg-slate-50 hover:bg-emerald-50/40 p-4 rounded-2xl border border-slate-200 transition space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-slate-200/60 pb-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.badgeClass}`}
                        >
                          {badge.icon}
                          {badge.label}
                        </span>
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">{step.stage_name}</h3>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/70 px-2.5 py-0.5 rounded-full self-start sm:self-auto flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-emerald-700" />
                        {step.date}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{step.description}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-white p-2.5 rounded-xl border border-slate-200/70">
                      {((step.ec_solution !== null && step.ec_solution !== undefined) ||
                        (step.ph_solution !== null && step.ph_solution !== undefined)) && (
                        <div className="col-span-full flex flex-wrap items-center gap-2 text-blue-900 font-semibold bg-blue-50/70 px-2.5 py-1.5 rounded-lg border border-blue-200">
                          <Droplets className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>
                            Dinh dưỡng: EC đạt <strong>{step.ec_solution} mS/cm</strong>
                          </span>
                          <span>•</span>
                          <span>
                            pH đạt <strong>{step.ph_solution}</strong>
                          </span>
                          <span>•</span>
                          <span className="text-slate-600 font-normal">Hệ thống que ghim bù áp Israel</span>
                        </div>
                      )}

                      {step.pest_target && (
                        <div className="col-span-full flex flex-wrap items-center gap-2 text-amber-900 font-semibold bg-amber-50/70 px-2.5 py-1.5 rounded-lg border border-amber-200">
                          <Bug className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>
                            Dịch hại giám sát: <strong>{step.pest_target}</strong>
                          </span>
                          {step.pest_density && (
                            <>
                              <span>•</span>
                              <span>
                                Mật độ: <strong>{step.pest_density}</strong>
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      {step.biocontrol_agent_name && (
                        <div className="col-span-full flex flex-wrap items-center gap-2 text-emerald-900 font-semibold bg-emerald-50/70 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                          <Leaf className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            Thiên địch: <strong>{step.biocontrol_agent_name}</strong>
                          </span>
                          {step.biocontrol_release_rate && (
                            <>
                              <span>•</span>
                              <span>
                                Liều lượng: <strong>{step.biocontrol_release_rate}</strong>
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      {step.active_ingredient && (
                        <div className="col-span-full flex flex-wrap items-center gap-2 text-purple-900 font-semibold bg-purple-50/70 px-2.5 py-1.5 rounded-lg border border-purple-200">
                          <ShieldAlert className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span>
                            Hoạt chất: <strong>{step.active_ingredient}</strong>
                          </span>
                          {step.resistance_group && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-purple-700">[{step.resistance_group}]</span>
                            </>
                          )}
                          {step.phi_days && (
                            <>
                              <span>•</span>
                              <span className="text-purple-800">
                                Cách ly PHI: <strong>{step.phi_days} ngày</strong>
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      {step.materials_used && (
                        <div className="sm:col-span-2 text-slate-600">
                          <strong className="text-slate-800">Vật tư:</strong> {step.materials_used}
                          {step.quantity_applied && (
                            <span className="text-slate-500 font-medium">
                              {' '}
                              ({step.quantity_applied} {step.unit || 'kg'})
                            </span>
                          )}
                          {step.material_batch_number && (
                            <span className="font-mono text-[10px] text-slate-500 ml-1.5 bg-slate-100 px-1.5 py-0.5 rounded">
                              Lô: {step.material_batch_number}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10.5px] text-slate-500">
                      <div className="flex items-center gap-1 font-medium text-slate-700">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>
                          Người thực hiện: <strong>{step.performer_name || 'Kỹ sư Nông nghiệp HTX'}</strong>
                        </span>
                      </div>
                      {step.location_gps && (
                        <div className="font-mono text-emerald-800 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-emerald-600" />
                          <span>{step.location_gps}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
            Chưa có nhật ký canh tác nào được ghi nhận cho lô hàng này.
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600" />
            Vùng Trồng &amp; Định Vị Thửa Đất (Luật Đất Đai 2024)
          </h2>
          {trace.plot.greenhouse_type && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {trace.plot.greenhouse_type}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2.5 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
              <span className="text-slate-400 uppercase font-bold text-[10px] block">
                Vùng sản xuất &amp; Mã số vùng trồng (PUC):
              </span>
              <p className="font-bold text-slate-900 text-sm">
                {trace.plot.production_unit_name || trace.plot.plot_name || '—'}
              </p>
              <p className="text-[11px] font-mono font-bold text-emerald-700">
                Mã PUC: {trace.plot.puc_code || trace.product.puc_code || '—'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-slate-400 uppercase font-bold text-[10px] block">Thửa đất Sổ đỏ:</span>
                <p className="font-bold text-slate-800">
                  {trace.plot.land_sheet_number || trace.plot.land_parcel_number
                    ? `Tờ ${trace.plot.land_sheet_number || '—'} • Thửa ${trace.plot.land_parcel_number || '—'}`
                    : trace.plot.plot_code || '—'}
                </p>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-slate-400 uppercase font-bold text-[10px] block">Mã Đất đai QG:</span>
                <p className="font-mono font-bold text-slate-800">{trace.plot.national_cadastral_code || '—'}</p>
              </div>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <span className="text-slate-400 uppercase font-bold text-[10px] block">Quy mô &amp; Canh tác:</span>
              <p className="font-medium text-slate-700 mt-0.5">
                {trace.plot.substrate_bag_count ? `${trace.plot.substrate_bag_count} túi giá thể • ` : ''}
                {trace.plot.planting_density_per_sqm ? `Mật độ ${trace.plot.planting_density_per_sqm} cây/m² • ` : ''}
                {trace.plot.soil_type || (trace.plot.area_sqm ? `Diện tích ${trace.plot.area_sqm} m²` : '—')}
              </p>
            </div>

            {trace.plot.assigned_member && (
              <div className="flex items-center gap-1.5 text-slate-600 pt-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Xã viên trực tiếp phụ trách: <strong>{trace.plot.assigned_member}</strong>
                </span>
              </div>
            )}
          </div>

          <div className="bg-emerald-950 text-white rounded-2xl p-4 flex flex-col justify-between shadow-inner relative overflow-hidden">
            <div className="relative z-10">
              <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">
                Tọa độ vệ tinh GPS WGS-84
              </span>
              <p className="text-sm font-mono font-black mt-1 text-emerald-100">
                {trace.plot.gps_coordinates || 'Chưa cập nhật tọa độ GPS'}
              </p>
              {trace.cooperative.province && (
                <p className="text-[11px] text-emerald-300/80 mt-1">
                  Địa bàn vùng trồng: {trace.cooperative.province}
                </p>
              )}
            </div>
            {trace.plot.gps_latitude != null && trace.plot.gps_longitude != null && (
              <a
                href={`https://www.google.com/maps?q=${trace.plot.gps_latitude},${trace.plot.gps_longitude}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition w-fit"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Xem trên Google Maps
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-600" />
          Chứng Nhận Chất Lượng &amp; Pháp Lý
        </h2>

        {trace.certifications.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {trace.certifications.map((cert) => (
              <div
                key={`${cert.badge_label}-${cert.code || cert.name}`}
                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-1"
              >
                <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full inline-block">
                  {cert.badge_label}
                </span>
                <h4 className="text-xs font-extrabold text-slate-800 leading-snug pt-1">{cert.name}</h4>
                <p className="text-[10.5px] font-mono text-slate-500">Mã: {cert.code || '—'}</p>
                <p className="text-[10.5px] text-slate-400">Hiệu lực đến: {cert.valid_until || '—'}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
            Chưa ghi nhận chứng nhận chất lượng đính kèm cho lô hàng này.
          </div>
        )}
      </div>

      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-md space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-white">Bảo Chứng Số Toàn Vẹn SHA-256 (Hash Chain)</h3>
          </div>
          <button
            onClick={onToggleHashDetails}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1 transition"
          >
            <span>{showHashDetails ? 'Thu gọn' : 'Chi tiết mã băm'}</span>
            {showHashDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Mỗi công đoạn canh tác và kiểm nghiệm lô hàng được băm mã SHA-256 chống sửa đổi hồi tố, đảm bảo tính minh bạch dữ liệu của{' '}
          {trace.cooperative.name || 'Hợp tác xã'}.
        </p>

        <div className="p-3 bg-black/40 rounded-xl font-mono text-[11px] text-emerald-300 break-all border border-emerald-900/40">
          {trace.integrity_hash}
        </div>

        {showHashDetails && (
          <div className="pt-2 text-[11px] text-slate-400 space-y-1 border-t border-slate-800">
            <p>• Thuật toán: SHA-256 trên payload truy xuất nguồn gốc của lô hàng</p>
            <p>• Ngày thu hoạch: {trace.product.harvest_date || '—'}</p>
          </div>
        )}
      </div>
    </>
  );
};
