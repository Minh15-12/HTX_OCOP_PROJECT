import React, { useEffect, useState } from 'react';
import { Lock, Save, ShieldCheck, Sliders, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { fetchIcsPolicy, updateIcsPolicy } from '@/services/agrochemicalApi';
import type { IcsPolicyConfig } from '@/types/agriculture';
import { useToast } from '@/components/ui/ToastNotification';
import { useAuthStore } from '@/stores/authStore';

interface NumericFieldMeta {
  key: keyof Pick<
    IcsPolicyConfig,
    | 'gps_tolerance_meters'
    | 'backdate_grace_hours'
    | 'biocontrol_protection_days'
    | 'dose_upper_ratio_alert'
    | 'dose_lower_ratio_alert'
    | 'burst_log_count_threshold'
    | 'burst_log_window_minutes'
    | 'batch_verify_max_size'
    | 'batch_spot_check_percent'
  >;
  label: string;
  unit: string;
  step: number;
  hint: string;
  fallbackMin: number;
  fallbackMax: number;
}

const POLICY_FIELDS: NumericFieldMeta[] = [
  {
    key: 'gps_tolerance_meters',
    label: 'Dung sai GPS ranh giới thửa đất',
    unit: 'mét',
    step: 5,
    hint: 'Vượt ngưỡng sẽ cảnh báo ngoài thửa & chuyển sang Luồng Vàng',
    fallbackMin: 10,
    fallbackMax: 200,
  },
  {
    key: 'backdate_grace_hours',
    label: 'Hạn ân hạn ghi nhật ký trễ',
    unit: 'giờ',
    step: 6,
    hint: 'Ghi trễ hơn số giờ này sẽ đánh dấu is_backdated',
    fallbackMin: 12,
    fallbackMax: 72,
  },
  {
    key: 'biocontrol_protection_days',
    label: 'Cửa sổ bảo vệ Thiên địch (Biocontrol)',
    unit: 'ngày',
    step: 1,
    hint: 'Chặn/cảnh báo khi phun hóa học lên thửa mới thả thiên địch',
    fallbackMin: 7,
    fallbackMax: 30,
  },
  {
    key: 'dose_upper_ratio_alert',
    label: 'Ngưỡng cảnh báo quá liều (x lần khuyến cáo)',
    unit: 'lần',
    step: 0.1,
    hint: 'Vượt tỷ lệ này so với max khuyến cáo -> Luồng Vàng / Đỏ',
    fallbackMin: 1.3,
    fallbackMax: 3.0,
  },
  {
    key: 'dose_lower_ratio_alert',
    label: 'Ngưỡng cảnh báo thiếu liều (x lần khuyến cáo)',
    unit: 'lần',
    step: 0.05,
    hint: 'Dưới tỷ lệ này -> cảnh báo nguy cơ lờn thuốc do pha loãng',
    fallbackMin: 0.1,
    fallbackMax: 0.5,
  },
  {
    key: 'burst_log_count_threshold',
    label: 'Ngưỡng phát hiện spam nhật ký hàng loạt',
    unit: 'bản ghi',
    step: 1,
    hint: 'Số nhật ký liên tiếp kích hoạt cờ bất thường tốc độ nhập',
    fallbackMin: 3,
    fallbackMax: 20,
  },
  {
    key: 'burst_log_window_minutes',
    label: 'Cửa sổ thời gian đếm nhập hàng loạt',
    unit: 'phút',
    step: 1,
    hint: 'Khoảng thời gian theo dõi burst_log_count_threshold',
    fallbackMin: 5,
    fallbackMax: 60,
  },
  {
    key: 'batch_verify_max_size',
    label: 'Giới hạn tối đa mỗi lô duyệt nhanh (Batch Verify)',
    unit: 'bản ghi/lần',
    step: 1,
    hint: 'Áp dụng độc quyền cho Luồng Xanh nhằm giữ kiểm soát thủ công',
    fallbackMin: 5,
    fallbackMax: 50,
  },
  {
    key: 'batch_spot_check_percent',
    label: 'Tỷ lệ bắt buộc rút mẫu ngẫu nhiên (Spot-Check)',
    unit: '%',
    step: 1,
    hint: 'Tỷ lệ ảnh/GPS tối thiểu cán bộ ICS phải mở đối chiếu trước khi duyệt lô',
    fallbackMin: 10,
    fallbackMax: 30,
  },
];

const LOCKED_LABELS: Record<string, string> = {
  banned_pesticide_check: 'Chặn tuyệt đối hoạt chất BANNED theo Danh mục Pháp quy hiệu lực',
  phi_guard_enforced: 'Khóa thu hoạch trước Ngày An toàn PHI (TCVN 11892-1:2017)',
  require_human_verification: 'Yêu cầu chữ ký người kiểm định ICS độc lập (SoD)',
  block_batch_verify_non_green: 'Cấm duyệt theo lô đối với Luồng Vàng (YELLOW) và Luồng Đỏ (RED)',
};

export const IcsPolicySettingsCard: React.FC = () => {
  const { showToast } = useToast();
  const { hasRole } = useAuthStore();
  const canEdit = hasRole(['SYSTEM_ADMIN', 'HTX_OWNER', 'HTX_DIRECTOR', 'AGRICULTURE_OFFICER']);

  const [policy, setPolicy] = useState<IcsPolicyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadPolicy = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await fetchIcsPolicy();
      setPolicy(data);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải cấu hình Quy chế Hậu kiểm ICS.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicy();
  }, []);

  const handleSave = async () => {
    if (!policy) return;
    try {
      setSaving(true);
      const updated = await updateIcsPolicy({
        gps_tolerance_meters: policy.gps_tolerance_meters,
        backdate_grace_hours: policy.backdate_grace_hours,
        biocontrol_protection_days: policy.biocontrol_protection_days,
        dose_upper_ratio_alert: policy.dose_upper_ratio_alert,
        dose_lower_ratio_alert: policy.dose_lower_ratio_alert,
        burst_log_count_threshold: policy.burst_log_count_threshold,
        burst_log_window_minutes: policy.burst_log_window_minutes,
        force_spraying_yellow_lane: policy.force_spraying_yellow_lane,
        batch_verify_max_size: policy.batch_verify_max_size,
        batch_spot_check_percent: policy.batch_spot_check_percent,
      });
      setPolicy(updated);
      showToast('Đã cập nhật Quy chế Hậu kiểm ICS cho Hợp tác xã thành công!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Lỗi lưu quy chế hậu kiểm ICS.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="h-6 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError || !policy) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-rose-800 text-xs font-semibold">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{loadError || 'Chưa có dữ liệu Quy chế ICS.'}</span>
        </div>
        <button
          type="button"
          onClick={loadPolicy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Thử lại
        </button>
      </div>
    );
  }

  const bounds = policy.bounds || {};
  const locked = policy.locked_invariants || {};

  return (
    <div className="space-y-6">
      {/* Editable COOP_POLICY Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Sliders className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-black text-slate-900">
                Tham Số Quy Chế Nội Bộ HTX (COOP_POLICY — Giới Hạn Trong Biên An Toàn)
              </h3>
              <p className="text-xs text-slate-500">
                Tùy biến ngưỡng dung sai phù hợp thực tế vùng trồng mà không phá vỡ ranh giới pháp luật VietGAP/OCOP.
              </p>
            </div>
          </div>

          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Đang lưu...' : 'Lưu Quy chế ICS'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {POLICY_FIELDS.map((field) => {
            const min = bounds[field.key]?.min ?? field.fallbackMin;
            const max = bounds[field.key]?.max ?? field.fallbackMax;
            const value = Number(policy[field.key] ?? min);

            return (
              <div key={field.key} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">{field.label}</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={min}
                      max={max}
                      step={field.step}
                      disabled={!canEdit}
                      value={value}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        if (!Number.isNaN(next)) {
                          setPolicy((prev) => (prev ? { ...prev, [field.key]: next } : prev));
                        }
                      }}
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right font-mono font-black text-emerald-800 disabled:bg-slate-100"
                    />
                    <span className="text-[11px] font-semibold text-slate-500">{field.unit}</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={field.step}
                  disabled={!canEdit}
                  value={Math.min(max, Math.max(min, value))}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setPolicy((prev) => (prev ? { ...prev, [field.key]: next } : prev));
                  }}
                  className="w-full accent-emerald-700 cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                  <span>{field.hint}</span>
                  <span className="font-mono shrink-0">[{min} – {max}]</span>
                </div>
              </div>
            );
          })}

          <label className="md:col-span-2 p-4 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <span className="font-bold text-amber-950 block">
                Bắt buộc đưa mọi nhật ký Phun thuốc BVTV (SPRAYING) vào tối thiểu Luồng Vàng
              </span>
              <span className="text-[11px] text-amber-800">
                Khi bật, nhật ký phun thuốc BVTV sẽ không được duyệt lô tự động (Luồng Xanh), bắt buộc cán bộ ICS rà soát trực tiếp.
              </span>
            </div>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={Boolean(policy.force_spraying_yellow_lane)}
              onChange={(e) =>
                setPolicy((prev) => (prev ? { ...prev, force_spraying_yellow_lane: e.target.checked } : prev))
              }
              className="h-4 w-4 rounded border-amber-400 text-emerald-700"
            />
          </label>
        </div>
      </div>

      {/* Read-Only Locked Legal & Architectural Invariants */}
      <div className="bg-slate-900 text-slate-100 rounded-2xl p-6 space-y-3 border border-slate-800">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-emerald-400" />
          <h4 className="text-sm font-black">
            Chốt Chặn Bất Biến Pháp Quy &amp; Kiến Trúc (LOCKED_INVARIANTS — Không Thể Tắt)
          </h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {Object.keys(LOCKED_LABELS).map((invKey) => (
            <div
              key={invKey}
              className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex items-start gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-100 block">{LOCKED_LABELS[invKey]}</span>
                <span className="font-mono text-[10px] text-emerald-400">
                  {invKey}: {locked[invKey] === false ? 'FALSE' : 'ENFORCED (TRUE)'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
