import React, { useState } from 'react';
import {
  X,
  Calendar,
  MapPin,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  CheckCircle,
  Clock,
  Camera,
  Layers,
  FileText,
  User,
  Package,
  Sparkles,
  Droplets,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock,
  Ban,
  FilePlus2,
  History,
  ZoomIn,
  Search,
  Bug,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import {
  formatFarmerUnitLabel,
  formatVietnamDate,
  getActivityFriendlyLabel,
} from './field/fieldActivityConfig';
import { FieldPhotoLightbox } from './field/FieldPhotoLightbox';

interface FarmingLogDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: FarmingLog | null;
  onEdit?: (log: FarmingLog) => void;
  onDelete?: (log: FarmingLog) => void;
  onVerify?: (log: FarmingLog) => void;
  onReject?: (log: FarmingLog) => void;
  onCorrectOrVoid?: (log: FarmingLog) => void;
  onAmend?: (log: FarmingLog) => void;
}

export const FarmingLogDetailModal: React.FC<FarmingLogDetailModalProps> = ({
  isOpen,
  onClose,
  log,
  onEdit,
  onDelete,
  onVerify,
  onReject,
  onCorrectOrVoid,
  onAmend,
}) => {
  const { activeCooperative } = useTenantContextStore();
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  if (!isOpen || !log) return null;

  const actMeta = ACTIVITY_TYPES_META[log.activity_type] || {
    label: log.activity_type,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const friendlyActLabel = getActivityFriendlyLabel(log.activity_type, actMeta.label);
  const photoList = Array.isArray(log.attachment_reference) ? log.attachment_reference.filter(Boolean) : [];

  const hasGps = log.gps_latitude && log.gps_longitude;
  const googleMapsUrl = hasGps
    ? `https://www.google.com/maps?q=${log.gps_latitude},${log.gps_longitude}`
    : null;

  const isQuarantine = Boolean(log.phi_days && log.phi_days > 0);
  const statusUpper = (log.status || 'SUBMITTED').toUpperCase();
  const isVoided = statusUpper === 'VOIDED';
  const riskTier = log.ics_risk_tier || 'GREEN';
  const hasDuplicatePhoto = Array.isArray(log.attachments) && log.attachments.some((a) => a.is_duplicate_hash);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in text-[13px]">
      <div className="relative w-full max-w-3xl max-h-[92vh] bg-white rounded-3xl shadow-2xl border border-slate-100 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 via-white to-slate-50 flex items-start justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-black text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                {log.log_code || log.id}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${actMeta.badgeClass}`}
              >
                {friendlyActLabel}
              </span>

              {/* ICS Risk Tier */}
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border ${
                  riskTier === 'RED'
                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                    : riskTier === 'YELLOW'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {riskTier === 'RED' ? '🔴 Luồng Đỏ' : riskTier === 'YELLOW' ? '🟡 Luồng Vàng' : '🟢 Luồng Xanh'}
              </span>

              {/* ICS Status */}
              {isVoided ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-slate-200 text-slate-800 border border-slate-300">
                  <Ban className="w-3.5 h-3.5 text-slate-700" /> Đã hủy mềm (VOIDED)
                </span>
              ) : statusUpper === 'VERIFIED' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Đã thẩm định ICS
                </span>
              ) : statusUpper === 'REJECTED' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-100 text-rose-900 border border-rose-300">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-700" /> Bị từ chối thẩm định
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  <Clock className="w-3.5 h-3.5 text-amber-700" /> Chờ thẩm định ICS
                </span>
              )}

              {log.is_backdated && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700" /> Ghi lùi ngày (&gt;48h)
                </span>
              )}

              {isQuarantine ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-300">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600" /> Cách ly {log.phi_days} ngày
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> An toàn (0 ngày)
                </span>
              )}
            </div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">
              Chi Tiết Nhật Ký Canh Tác Điện Tử
            </h2>
            <p className="text-xs text-slate-500">
              Quy chuẩn 10 trường TCVN 12850:2019 &amp; VietGAP TCVN 11892-1:2017 • {activeCooperative?.legal_name || 'Hợp tác xã'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Section 1: Thông tin cơ bản & Thửa đất */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-emerald-600" />
              1. Thửa Đất & Mùa Vụ Canh Tác
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Mã thửa đất (Plot Code):</span>
                <span className="font-mono font-bold text-slate-900 text-sm bg-white px-2 py-0.5 rounded border border-slate-200 inline-block mt-0.5">
                  {log.plot_code}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Tên thửa đất:</span>
                <span className="font-semibold text-slate-800">
                  {log.plot_name || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Ngày thực hiện hoạt động:</span>
                <span className="font-bold text-slate-900 flex items-center gap-1 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  {log.activity_date}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Mùa vụ liên kết:</span>
                <span className="font-medium text-slate-700">
                  {log.crop_season_name || '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Section 2: Vật tư & Phối trộn Tank-Mix */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-4 h-4 text-emerald-600" />
                2. Vật Tư Nông Nghiệp &amp; Danh Mục Phối Trộn (Tank-Mix)
              </h4>
              {log.items && log.items.length > 1 && (
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black bg-purple-100 text-purple-900 border border-purple-200">
                  Phối trộn Tank-Mix ({log.items.length} món)
                </span>
              )}
            </div>

            {log.items && log.items.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10.5px] font-bold text-slate-500 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Tên thuốc / Chế phẩm</th>
                      <th className="py-2 px-3">Hoạt chất / Chủng loại</th>
                      <th className="py-2 px-3">Liều lượng</th>
                      <th className="py-2 px-3">Số lô (Batch)</th>
                      <th className="py-2 px-3">Cách ly PHI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {log.items.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3 font-mono font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-slate-900 break-words whitespace-normal">
                          {it.material_name || it.item_name}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {it.active_ingredient || 'Vi sinh / Hữu cơ'}
                          {it.resistance_group && (
                            <span className="ml-1 text-[10px] font-mono text-purple-700">[{it.resistance_group}]</span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-800">
                          {it.dosage_per_ha
                            ? `${it.dosage_per_ha}/ha`
                            : `${it.quantity_applied || ''} ${formatFarmerUnitLabel(it.unit)}`}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-600">{it.material_lot_number || 'N/A'}</td>
                        <td className="py-2 px-3">
                          {it.phi_days && it.phi_days > 0 ? (
                            <span className="text-amber-800 font-bold">{it.phi_days} ngày</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">0 ngày</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : log.material_name ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <span className="text-slate-400 block text-[11px]">Tên vật tư / chế phẩm sinh học:</span>
                  <span className="font-bold text-emerald-900 text-sm">{log.material_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Mã số SKU vật tư:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {log.material_sku || 'Chưa gắn SKU'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Số lô sản xuất vật tư:</span>
                  <span className="font-mono font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 inline-block">
                    {log.material_batch_number || log.material_lot_number || 'Chưa có số lô'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Khối lượng / Thể tích đã bón:</span>
                  <span className="font-black text-slate-900 text-sm">
                    {log.quantity_applied ? `${log.quantity_applied} ${formatFarmerUnitLabel(log.unit)}` : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Đơn vị tính:</span>
                  <span className="font-medium text-slate-700">{formatFarmerUnitLabel(log.unit || 'Lít')}</span>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 italic bg-white p-3 rounded-xl border border-slate-200">
                Hoạt động không sử dụng vật tư hóa chất / phân bón (chăm sóc cơ giới, tỉa cành hoặc làm đất).
              </div>
            )}
          </div>

          {/* Section 2.1: Thông tin Tưới / Bón phân / Thăm vườn / Thả thiên địch bổ sung từ ngoài đồng */}
          {(log.fertigation_method || log.water_volume_liters || log.pest_target || log.biocontrol_agent_name) && (
            <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-200/80 space-y-2.5 text-xs">
              <h4 className="text-xs font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-emerald-700" />
                Thông Tin Tác Nghiệp Ghi Nhận Ngoài Đồng
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {log.fertigation_method && (
                  <div className="bg-white p-2.5 rounded-xl border border-emerald-100">
                    <span className="text-slate-400 block text-[10.5px]">Cách bón / Cách tưới:</span>
                    <span className="font-bold text-slate-900">
                      {log.fertigation_method === 'DRENCH'
                        ? 'Bón gốc / Tưới gốc'
                        : log.fertigation_method === 'DRIP_EMITTER'
                        ? 'Tưới nhỏ giọt'
                        : 'Phun qua lá / Phun mưa'}
                    </span>
                  </div>
                )}
                {log.water_volume_liters && (
                  <div className="bg-white p-2.5 rounded-xl border border-emerald-100">
                    <span className="text-slate-400 block text-[10.5px]">Lượng nước tưới / pha bình:</span>
                    <span className="font-mono font-black text-sky-900">{log.water_volume_liters} Lít</span>
                  </div>
                )}
                {log.pest_target && (
                  <div className="bg-white p-2.5 rounded-xl border border-purple-200 sm:col-span-2 flex flex-wrap items-center gap-2">
                    <Search className="w-4 h-4 text-purple-700 shrink-0" />
                    <span>
                      <strong>Kết quả thăm vườn:</strong> {log.pest_target}
                      {log.pest_density ? ` — Mức độ: ${log.pest_density}` : ''}
                    </span>
                  </div>
                )}
                {log.biocontrol_agent_name && (
                  <div className="bg-white p-2.5 rounded-xl border border-teal-200 sm:col-span-2 flex flex-wrap items-center gap-2">
                    <Bug className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>
                      <strong>Thiên địch đã thả:</strong> {log.biocontrol_agent_name}
                      {log.biocontrol_release_rate ? ` (${log.biocontrol_release_rate})` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section 2.2: Tưới phân nhỏ giọt Fertigation Công nghệ cao */}
          {(log.ec_solution || log.tank_composition) && (
            <div className="bg-teal-50/60 p-4 rounded-2xl border border-teal-200/80 space-y-3">
              <h4 className="text-xs font-black text-teal-900 uppercase tracking-wider flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-teal-700" />
                Thông Số Châm Phân Fertigation Nhà Màng
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-teal-100">
                  <span className="text-slate-400 block text-[10.5px]">EC Cấp dung dịch:</span>
                  <span className="font-mono font-black text-teal-900 text-sm">{log.ec_solution} mS/cm</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-teal-100">
                  <span className="text-slate-400 block text-[10.5px]">EC Thoát rễ:</span>
                  <span className="font-mono font-black text-teal-900 text-sm">{log.ec_drain || '-'} mS/cm</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-teal-100">
                  <span className="text-slate-400 block text-[10.5px]">pH Dung dịch:</span>
                  <span className="font-mono font-black text-teal-900 text-sm">{log.ph_solution || '6.0'}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-teal-100">
                  <span className="text-slate-400 block text-[10.5px]">Lượng nước tưới:</span>
                  <span className="font-mono font-black text-teal-900 text-sm">{log.water_volume_liters ? `${log.water_volume_liters} L` : '-'}</span>
                </div>
              </div>
              {log.tank_composition && (
                <div className="space-y-1.5 text-xs bg-white p-3 rounded-xl border border-teal-100">
                  {log.tank_composition.tank_a && (
                    <div>
                      <strong className="text-teal-900 font-bold">Thùng A (Canxi/Sắt):</strong>{' '}
                      <span className="text-slate-700">
                        {typeof log.tank_composition.tank_a === 'string'
                          ? log.tank_composition.tank_a
                          : Array.isArray(log.tank_composition.tank_a)
                          ? log.tank_composition.tank_a.map((i: any) => `${i.name || ''} (${i.kg || i.amount || ''}kg)`).join(', ')
                          : JSON.stringify(log.tank_composition.tank_a)}
                      </span>
                    </div>
                  )}
                  {log.tank_composition.tank_b && (
                    <div>
                      <strong className="text-teal-900 font-bold">Thùng B (Kali/Lân/Magie/Vi lượng):</strong>{' '}
                      <span className="text-slate-700">
                        {typeof log.tank_composition.tank_b === 'string'
                          ? log.tank_composition.tank_b
                          : Array.isArray(log.tank_composition.tank_b)
                          ? log.tank_composition.tank_b.map((i: any) => `${i.name || ''} (${i.kg || i.amount || ''}kg)`).join(', ')
                          : JSON.stringify(log.tank_composition.tank_b)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Section 3: Khóa an toàn PHI */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              3. Giám Sát Thời Gian Cách Ly An Toàn (PHI Guard)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Số ngày cách ly quy định (PHI):</span>
                <span className="font-bold text-slate-900 text-sm">
                  {log.phi_days ? `${log.phi_days} ngày` : '0 ngày (An toàn thu hoạch)'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Ngày an toàn cho phép thu hoạch:</span>
                <span className="font-extrabold text-emerald-800 text-sm">
                  {log.safe_harvest_date || log.activity_date}
                </span>
              </div>
              {isQuarantine && (
                <div className="sm:col-span-2 p-3 bg-amber-50 rounded-xl border border-amber-300 text-amber-900 text-xs">
                  <strong>Khóa tự động:</strong> Lệnh thu hoạch trên thửa đất <code>{log.plot_code}</code> sẽ bị chặn tự động bởi hệ thống cho đến sau ngày{' '}
                  <strong className="underline text-amber-950">{log.safe_harvest_date}</strong> nhằm đảm bảo an toàn thực phẩm.
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Tọa độ GPS & Minh chứng hình ảnh */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" />
              4. Vị Trí Hiện Trường &amp; Kiểm Tra Geofencing Thửa Đất
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px] mb-1">Tọa độ GPS tại thời điểm ghi nhận:</span>
                {hasGps ? (
                  <div className="space-y-2">
                    <span className="font-mono text-xs font-bold text-slate-800 bg-white px-2.5 py-1 rounded-lg border border-slate-200 block">
                      📍 {log.gps_latitude?.toFixed(5)}° N, {log.gps_longitude?.toFixed(5)}° E
                    </span>
                    {log.is_gps_verified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Nằm trong ranh giới thửa đất (Hợp lệ)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Vị trí cách mép thửa {log.gps_distance_to_edge_meters || 0}m (Dung sai 50m)
                      </span>
                    )}
                    {googleMapsUrl && (
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 underline decoration-emerald-400"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Mở vị trí trên bản đồ Google Maps
                      </a>
                    )}
                  </div>
                ) : (
                  <span className="text-slate-400 italic">Chưa gắn tọa độ GPS</span>
                )}
              </div>

              <div>
                <span className="text-slate-400 block text-[11px] mb-1">
                  Ảnh minh chứng hiện trường ({photoList.length} ảnh — chạm để phóng to):
                </span>
                {photoList.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {photoList.map((src, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setLightboxIdx(idx)}
                        aria-label={`Phóng to ảnh minh chứng ${idx + 1}`}
                        className="relative w-24 h-24 rounded-xl overflow-hidden border border-slate-300 hover:border-emerald-500 bg-white group cursor-zoom-in"
                      >
                        <img
                          src={src}
                          alt={`Minh chứng nhật ký ${idx + 1}`}
                          className="w-full h-full object-cover transition group-hover:scale-105"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[9.5px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                          <ZoomIn className="w-2.5 h-2.5" />
                          <span>Phóng to</span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-400 italic">Không có ảnh đính kèm</span>
                )}
              </div>
            </div>
          </div>

          {/* Section 5: Mô tả & Người thực hiện */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-4 h-4 text-emerald-600" />
              5. Trách Nhiệm Kỹ Thuật &amp; Ghi Chú Chi Tiết
            </h4>
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Người thực hiện / Cán bộ kỹ thuật:</span>
                <span className="font-bold text-slate-900 text-sm">
                  {log.performer_name || log.performed_by || 'Xã viên / Kỹ thuật viên'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Nội dung mô tả chi tiết:</span>
                <p className="bg-white p-3 rounded-xl border border-slate-200 text-slate-800 leading-relaxed font-medium">
                  {log.description || 'Không có ghi chú bổ sung.'}
                </p>
              </div>
            </div>
          </div>

          {/* Section 6: Tiền Kiểm Tương Kỵ, 8 Tiêu Chí ICS, Lịch Sử Sửa Đổi & Chuỗi Băm SHA-256 */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-600" />
              6. Thẩm Định Hợp Chuẩn ICS, Lịch Sử Giải Trình &amp; Chuỗi Băm SHA-256
            </h4>

            {hasDuplicatePhoto && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2">
                <Camera className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Cảnh báo ảnh trùng lặp (SHA-256 Duplicate Photo):</strong> Ảnh minh chứng của nhật ký này trùng mã băm với nhật ký đã nộp trước đó. Cán bộ ICS cần xác minh chụp mới tại hiện trường.
                </div>
              </div>
            )}

            {log.compatibility_status && log.compatibility_status !== 'SAFE' && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  log.compatibility_status === 'PROHIBITED' || log.compatibility_status === 'CRITICAL_CONFLICT'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    Kiểm tra Tank-Mix: {log.compatibility_status}
                    {log.requires_kcs_lab ? ' • BẮT BUỘC KIỂM NGHIỆM DƯ LƯỢNG (KCS LAB)' : ''}
                  </span>
                </div>
                {Array.isArray(log.compatibility_warnings) &&
                  log.compatibility_warnings.map((w, idx) => (
                    <div key={idx} className="text-[11px] bg-white/80 p-2 rounded-lg border border-black/10">
                      <span className="font-bold">[{w.rule_code}] {w.pair?.join(' + ')}:</span> {w.reason}
                    </div>
                  ))}
                {log.conflict_acknowledgement_note && (
                  <p className="text-[11px] italic font-medium">
                    Xác nhận hiện trường: {log.conflict_acknowledgement_note}
                  </p>
                )}
              </div>
            )}

            {log.precheck_results && Array.isArray(log.precheck_results.checks) && log.precheck_results.checks.length > 0 && (
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-extrabold text-slate-700">
                    Bảng 8 tiêu chí tiền kiểm tự động (ICS Score: {log.precheck_results.score}/100)
                  </span>
                  <span className="font-bold text-slate-500">Luồng: {log.precheck_results.ics_risk_tier}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {log.precheck_results.checks.map((ck) => (
                    <div
                      key={ck.code}
                      className={`p-2 rounded-lg border text-[11px] flex items-start justify-between gap-2 ${
                        ck.status === 'FAIL'
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : ck.status === 'WARN'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div>
                        <span className="font-bold block">{ck.label}</span>
                        <span className="text-[10px] opacity-90">{ck.detail}</span>
                      </div>
                      <span className="font-black text-[10px] shrink-0">{ck.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Trạng thái thẩm định:</span>
                <span className="font-bold text-slate-900">
                  {isVoided
                    ? 'Đã hủy mềm (VOIDED — Không tính vào tồn kho/PHI)'
                    : statusUpper === 'VERIFIED'
                    ? 'Đã thẩm định hợp chuẩn VietGAP'
                    : statusUpper === 'REJECTED'
                    ? 'Bị từ chối thẩm định / Cần giải trình'
                    : 'Chờ Tổ trưởng Kỹ thuật ICS phê duyệt'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Người thẩm định:</span>
                <span className="font-semibold text-slate-800">
                  {log.verifier_name || (statusUpper === 'VERIFIED' ? 'Tổ trưởng Kỹ thuật ICS' : 'Chưa thẩm định')}
                </span>
              </div>
              {isVoided && (
                <div className="sm:col-span-2 p-3 bg-slate-200/70 rounded-xl border border-slate-300 text-slate-900 text-xs">
                  <strong className="font-bold flex items-center gap-1">
                    <Ban className="w-3.5 h-3.5 text-slate-700" /> Lý do hủy mềm (VOID):
                  </strong>
                  <p className="mt-1 font-medium">{log.void_reason || 'Không ghi nhận'}</p>
                  {(log.voided_by_name || log.voided_at) && (
                    <span className="block text-[10.5px] text-slate-600 mt-1">
                      Hủy bởi: {log.voided_by_name || 'Cán bộ HTX'} {log.voided_at ? `• ${log.voided_at}` : ''}
                    </span>
                  )}
                </div>
              )}
              {log.rejection_reason && (
                <div className="sm:col-span-2 p-3 bg-rose-50 rounded-xl border border-rose-200 text-rose-900 text-xs">
                  <strong className="text-rose-950 font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> Lý do từ chối giải trình:
                  </strong>
                  <p className="mt-1 font-medium">{log.rejection_reason}</p>
                </div>
              )}
              {Array.isArray(log.revisions) && log.revisions.length > 0 && (
                <div className="sm:col-span-2 bg-white p-3 rounded-xl border border-indigo-200 space-y-2">
                  <strong className="text-indigo-950 font-bold flex items-center gap-1 text-xs">
                    <History className="w-3.5 h-3.5 text-indigo-600" /> Lịch sử sửa đổi ({log.revisions.length} phiên bản)
                  </strong>
                  <div className="space-y-1.5">
                    {log.revisions.map((rev) => (
                      <div key={rev.id} className="p-2 rounded-lg bg-indigo-50/60 border border-indigo-100 text-[11px]">
                        <div className="flex justify-between font-bold text-indigo-900">
                          <span>Phiên bản v{rev.version_no} • {rev.corrector_name || 'Xã viên'}</span>
                          <span className="font-mono text-[10px]">{rev.created_at?.slice(0, 10)}</span>
                        </div>
                        <p className="text-slate-700 mt-0.5">{rev.correction_reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {Array.isArray(log.amendments) && log.amendments.length > 0 && (
                <div className="sm:col-span-2 bg-white p-3 rounded-xl border border-purple-200 space-y-2">
                  <strong className="text-purple-950 font-bold flex items-center gap-1 text-xs">
                    <FilePlus2 className="w-3.5 h-3.5 text-purple-600" /> Bút toán đính chính bổ sung bất biến ({log.amendments.length})
                  </strong>
                  <div className="space-y-1.5">
                    {log.amendments.map((am) => (
                      <div key={am.id} className="p-2 rounded-lg bg-purple-50/60 border border-purple-100 text-[11px] space-y-1">
                        <div className="flex justify-between font-bold text-purple-950">
                          <span>{am.amendment_type} • {am.creator_name || 'ICS'}</span>
                          {am.phi_impact_detected && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 text-[10px]">
                              Cảnh báo PHI • {am.triggered_recall_lot_ids?.length || 0} lô
                            </span>
                          )}
                        </div>
                        <p className="text-slate-700">{am.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {log.hash_sha256 && (
                <div className="sm:col-span-2 bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                  <span className="text-slate-400 block text-[10.5px]">Mã băm SHA-256 bảo chứng toàn vẹn (Tamper-evident Hash):</span>
                  <code className="font-mono text-[11px] text-emerald-800 break-all select-all block bg-slate-50 p-1.5 rounded border border-slate-200">
                    {log.hash_sha256}
                  </code>
                  {log.prev_hash && (
                    <div className="text-[10px] text-slate-400 font-mono mt-1">
                      Mắt xích trước: {log.prev_hash.substring(0, 16)}...
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer with ICS Actions */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {onVerify && !isVoided && statusUpper !== 'VERIFIED' && (
              <button
                type="button"
                onClick={() => {
                  onVerify(log);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Phê chuẩn VietGAP</span>
              </button>
            )}
            {onReject && !isVoided && statusUpper !== 'REJECTED' && (
              <button
                type="button"
                onClick={() => {
                  onReject(log);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-bold text-xs transition active:scale-95 cursor-pointer"
              >
                <XCircle className="w-4 h-4 text-rose-600" />
                <span>Từ chối thẩm định</span>
              </button>
            )}
            {onCorrectOrVoid && !isVoided && (statusUpper === 'REJECTED' || statusUpper === 'SUBMITTED') && (
              <button
                type="button"
                onClick={() => {
                  onCorrectOrVoid(log);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs transition active:scale-95 cursor-pointer"
              >
                <History className="w-4 h-4 text-amber-700" />
                <span>Sửa &amp; Giải trình / Hủy (VOID)</span>
              </button>
            )}
            {onAmend && statusUpper === 'VERIFIED' && (
              <button
                type="button"
                onClick={() => {
                  onAmend(log);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 font-bold text-xs transition active:scale-95 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4 text-indigo-700" />
                <span>Đính chính bất biến (Amendment)</span>
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-sm transition active:scale-95 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>

      <FieldPhotoLightbox
        photos={photoList}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        title={`Ảnh minh chứng • ${log.log_code || log.plot_code || 'Nhật ký canh tác'}`}
      />
    </div>
  );
};
