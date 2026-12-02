import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Sprout,
  Clock,
  ShieldCheck,
  TrendingUp,
  Award,
  CalendarDays,
  CheckCircle2,
  Ban,
  Edit,
} from 'lucide-react';
import type { CropItem } from '@/types/agriculture';
import { fetchCropDetail } from '@/services/cropApi';

interface CropDetailDrawerProps {
  crop: CropItem | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (crop: CropItem) => void;
}

const seasonStatusLabel: Record<string, { label: string; cls: string }> = {
  PLANNED: { label: 'Chưa bắt đầu', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  ACTIVE: { label: 'Đang diễn ra', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  HARVESTING: { label: 'Đang thu hoạch', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  COMPLETED: { label: 'Đã kết thúc', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const CropDetailDrawer: React.FC<CropDetailDrawerProps> = ({
  crop,
  isOpen,
  onClose,
  onEdit,
}) => {
  const { data: detail, isLoading } = useQuery<CropItem>({
    queryKey: ['cropDetail', crop?.id],
    queryFn: () => fetchCropDetail(crop!.id),
    enabled: isOpen && !!crop?.id,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !crop) return null;

  const data = detail || crop;
  const yieldPerSqm = ((data.standard_yield_ton_ha ?? 70) / 10).toFixed(1);

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-xs animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="fixed inset-y-0 right-0 z-50 w-full max-w-lg bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-slide-in-right"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-emerald-50 to-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-100 text-emerald-800 shrink-0">
              <Sprout className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200">
                  {data.crop_code}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                    data.status === 'ACTIVE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {data.status === 'ACTIVE' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> Đang canh tác
                    </>
                  ) : (
                    <>
                      <Ban className="w-3 h-3" /> Ngưng sử dụng
                    </>
                  )}
                </span>
              </div>
              <h2 className="text-lg font-black text-slate-900 mt-1">{data.name}</h2>
              {data.scientific_name && (
                <p className="text-xs font-serif italic text-slate-500">{data.scientific_name}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs custom-scrollbar">
          {/* Thông số tham chiếu mùa vụ */}
          <div>
            <h3 className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] mb-2.5">
              Thông số tham chiếu lập kế hoạch &amp; rải vụ
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  Chu kỳ sinh trưởng
                </div>
                <div className="text-base font-black text-slate-900 mt-1 font-mono">
                  {data.growth_duration_days ?? 120} ngày
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Thu bói sau: <strong>{data.days_to_first_harvest ?? 75} ngày</strong>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                  Năng suất chuẩn
                </div>
                <div className="text-base font-black text-slate-900 mt-1 font-mono">
                  {data.standard_yield_ton_ha ?? 70} tấn/ha
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Định mức giao khoán: <strong>{yieldPerSqm} kg/m²</strong>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
                <div className="text-emerald-800 flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Cách ly PHI mặc định
                </div>
                <div className="text-base font-black text-emerald-900 mt-1 font-mono">
                  {data.default_phi_days ?? 7} ngày
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500 flex items-center gap-1.5">
                  <Sprout className="w-3.5 h-3.5 text-teal-600" />
                  Mật độ trồng chuẩn
                </div>
                <div className="text-base font-black text-slate-900 mt-1 font-mono">
                  {data.planting_density_per_sqm ? `${data.planting_density_per_sqm} cây/m²` : 'Chưa thiết lập'}
                </div>
              </div>
            </div>
          </div>

          {/* Quy cách & Xuất xứ */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Nhóm ngành hàng:</span>
              <span className="font-bold text-slate-800">{data.category}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Xuất xứ hạt giống:</span>
              <span className="font-bold text-slate-800 text-right">{data.origin || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-500" /> Quy cách KCS / OCOP:
              </span>
              <span className="font-bold text-amber-800 text-right">
                {data.quality_standard || 'Chưa cấu hình'}
              </span>
            </div>
            {data.description && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-slate-500 mb-1">Mô tả đặc tính:</div>
                <p className="text-slate-700 leading-relaxed whitespace-normal break-words">
                  {data.description}
                </p>
              </div>
            )}
          </div>

          {/* Danh sách mùa vụ đang/đã trồng giống này */}
          <div>
            <h3 className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] mb-2.5 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-emerald-700" />
              Mùa vụ đang áp dụng giống này ({data.related_seasons?.length ?? data.seasons_count ?? 0})
            </h3>
            {isLoading ? (
              <div className="p-4 text-center text-slate-400 bg-slate-50 rounded-xl">
                Đang tải lịch sử mùa vụ...
              </div>
            ) : !data.related_seasons || data.related_seasons.length === 0 ? (
              <div className="p-4 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Chưa có mùa vụ nào trong HTX ghi nhận sử dụng giống cây này.
              </div>
            ) : (
              <div className="space-y-2">
                {data.related_seasons.map((s) => {
                  const st = seasonStatusLabel[s.status] || {
                    label: s.status,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{s.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {s.unit_code ? `[${s.unit_code}] ` : ''}
                          {s.start_date?.slice(0, 10) || '—'} → {s.expected_end_date?.slice(0, 10) || '—'}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(data);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer"
          >
            <Edit className="w-3.5 h-3.5" />
            Chỉnh sửa thông số giống
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </>
  );
};
