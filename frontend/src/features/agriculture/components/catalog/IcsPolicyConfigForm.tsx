import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  fetchIcsPolicy,
  recalculatePendingIcs,
  updateIcsPolicy,
} from '@/services/agrochemicalApi';
import type { IcsPolicyConfig } from '@/types/agriculture';
import { useToast } from '@/components/ui/ToastNotification';
import { IcsPolicyAuditHistoryPanel } from './IcsPolicyAuditHistoryPanel';

interface IcsPolicyConfigFormProps {
  canEdit: boolean;
  compact?: boolean;
  onSavedAndRecalculated?: () => void;
}

const DEFAULT_FORM: IcsPolicyConfig = {
  gps_tolerance_meters: 50,
  gps_red_escalation_meters: 150,
  backdate_grace_hours: 48,
  backdate_red_escalation_hours: 144,
  biocontrol_protection_days: 21,
  dose_warn_ratio_alert: 1.2,
  dose_upper_ratio_alert: 2.0,
  dose_lower_ratio_alert: 0.2,
  phash_hamming_warn_threshold: 5,
  burst_log_count_threshold: 5,
  burst_log_window_minutes: 10,
  force_spraying_yellow_lane: true,
  batch_verify_max_size: 30,
  batch_spot_check_percent: 15,
};

function ThreeZoneScaleBar({
  greenLabel,
  yellowLabel,
  redLabel,
  greenPct,
  yellowPct,
}: {
  greenLabel: string;
  yellowLabel: string;
  redLabel: string;
  greenPct: number;
  yellowPct: number;
}) {
  const g = Math.max(10, Math.min(75, greenPct));
  const y = Math.max(10, Math.min(85 - g, yellowPct));
  const r = Math.max(10, 100 - g - y);
  return (
    <div className="space-y-1">
      <div className="h-2.5 w-full rounded-full overflow-hidden flex border border-slate-200">
        <div className="bg-emerald-500 h-full transition-all" style={{ width: `${g}%` }} title={greenLabel} />
        <div className="bg-amber-400 h-full transition-all" style={{ width: `${y}%` }} title={yellowLabel} />
        <div className="bg-rose-500 h-full transition-all" style={{ width: `${r}%` }} title={redLabel} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
        <span className="text-emerald-700">🟢 {greenLabel}</span>
        <span className="text-amber-700">🟡 {yellowLabel}</span>
        <span className="text-rose-700">🔴 {redLabel}</span>
      </div>
    </div>
  );
}

export const IcsPolicyConfigForm: React.FC<IcsPolicyConfigFormProps> = ({
  canEdit,
  compact = false,
  onSavedAndRecalculated,
}) => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const {
    data: policy,
    isLoading,
    error,
    refetch,
  } = useQuery<IcsPolicyConfig>({
    queryKey: ['ics-policy'],
    queryFn: fetchIcsPolicy,
  });

  const [form, setForm] = useState<IcsPolicyConfig>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (policy) {
      setForm({ ...DEFAULT_FORM, ...policy });
      setValidationError(null);
    }
  }, [policy]);

  const bounds = policy?.bounds || {};
  const fpStats = policy?.false_positive_stats || {};

  const updateNum = (key: keyof IcsPolicyConfig, val: string) => {
    const parsed = Number(val);
    setValidationError(null);
    setForm((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const validateClient = (): string | null => {
    if (form.gps_red_escalation_meters < form.gps_tolerance_meters) {
      return `Ngưỡng GPS Luồng Đỏ (${form.gps_red_escalation_meters}m) phải lớn hơn hoặc bằng ngưỡng Luồng Xanh (${form.gps_tolerance_meters}m).`;
    }
    if (form.backdate_red_escalation_hours < form.backdate_grace_hours) {
      return `Ngưỡng ghi trễ Luồng Đỏ (${form.backdate_red_escalation_hours}h) phải lớn hơn hoặc bằng khung ân hạn (${form.backdate_grace_hours}h).`;
    }
    if (form.dose_upper_ratio_alert <= form.dose_warn_ratio_alert) {
      return `Hệ số vượt liều Luồng Đỏ (${form.dose_upper_ratio_alert}×) phải lớn hơn hệ số Luồng Vàng (${form.dose_warn_ratio_alert}×).`;
    }
    return null;
  };

  const handleSave = async (alsoRecalculate: boolean) => {
    if (!canEdit) return;
    const errMsg = validateClient();
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }

    try {
      setSaving(true);
      setValidationError(null);
      const saved = await updateIcsPolicy({
        gps_tolerance_meters: form.gps_tolerance_meters,
        gps_red_escalation_meters: form.gps_red_escalation_meters,
        backdate_grace_hours: form.backdate_grace_hours,
        backdate_red_escalation_hours: form.backdate_red_escalation_hours,
        biocontrol_protection_days: form.biocontrol_protection_days,
        dose_warn_ratio_alert: form.dose_warn_ratio_alert,
        dose_upper_ratio_alert: form.dose_upper_ratio_alert,
        dose_lower_ratio_alert: form.dose_lower_ratio_alert,
        phash_hamming_warn_threshold: form.phash_hamming_warn_threshold,
        burst_log_count_threshold: form.burst_log_count_threshold,
        burst_log_window_minutes: form.burst_log_window_minutes,
        force_spraying_yellow_lane: form.force_spraying_yellow_lane,
      });
      queryClient.setQueryData(['ics-policy'], saved);

      if (alsoRecalculate) {
        setRecalculating(true);
        const rec = await recalculatePendingIcs();
        showToast(
          `Đã lưu quy chế ICS và chấm lại ${rec.recalculated_count} phiếu chờ (Đỏ: ${rec.tier_counts.RED}, Vàng: ${rec.tier_counts.YELLOW}, Xanh: ${rec.tier_counts.GREEN})!`,
          'success'
        );
      } else {
        showToast('Đã lưu quy chế ngưỡng phân luồng ICS thành công!', 'success');
      }

      queryClient.invalidateQueries({ queryKey: ['ics-policy-history'] });
      queryClient.invalidateQueries({ queryKey: ['farming-logs'] });
      queryClient.invalidateQueries({ queryKey: ['farmingLogsPendingSummary'] });
      onSavedAndRecalculated?.();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể lưu cấu hình ngưỡng ICS.';
      setValidationError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
      setRecalculating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Không thể tải cấu hình ngưỡng ICS của HTX.</span>
        </span>
        <button
          type="button"
          onClick={() => refetch()}
          className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 font-bold cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className={`space-y-4 text-xs ${compact ? '' : 'max-w-4xl'}`}>
      {!canEdit && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Bạn đang ở chế độ <strong>Chỉ xem</strong>. Chỉ Quản trị viên / Ban Giám đốc / Cán bộ kỹ thuật HTX mới có quyền sửa ngưỡng phân luồng.
          </span>
        </div>
      )}

      {validationError && (
        <div role="alert" className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {/* 1. Ngưỡng GPS Ranh Giới Thửa Đất */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-black text-slate-900 flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
            <span>1. Ngưỡng Sai Số GPS Thực Địa (Nhà màng / Đồi dốc)</span>
          </div>
          {fpStats.gps_boundary ? (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
              Gợi ý: Kỹ sư đã bác bỏ cờ GPS {fpStats.gps_boundary} lần
            </span>
          ) : null}
        </div>

        <ThreeZoneScaleBar
          greenLabel={`Xanh ≤ ${form.gps_tolerance_meters}m`}
          yellowLabel={`Vàng ${form.gps_tolerance_meters + 1}–${form.gps_red_escalation_meters}m`}
          redLabel={`Đỏ > ${form.gps_red_escalation_meters}m`}
          greenPct={(form.gps_tolerance_meters / Math.max(250, form.gps_red_escalation_meters * 1.3)) * 100}
          yellowPct={
            ((form.gps_red_escalation_meters - form.gps_tolerance_meters) /
              Math.max(250, form.gps_red_escalation_meters * 1.3)) *
            100
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">
              Chuẩn GPS hợp lệ Xanh (m) [{bounds.gps_tolerance_meters?.min ?? 10}–{bounds.gps_tolerance_meters?.max ?? 300}]
            </span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.gps_tolerance_meters?.min ?? 10}
              max={bounds.gps_tolerance_meters?.max ?? 300}
              value={form.gps_tolerance_meters}
              onChange={(e) => updateNum('gps_tolerance_meters', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">
              Ngưỡng lệch nghiêm trọng lên Đỏ (m) [{bounds.gps_red_escalation_meters?.min ?? 30}–
              {bounds.gps_red_escalation_meters?.max ?? 1000}]
            </span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.gps_red_escalation_meters?.min ?? 30}
              max={bounds.gps_red_escalation_meters?.max ?? 1000}
              value={form.gps_red_escalation_meters}
              onChange={(e) => updateNum('gps_red_escalation_meters', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
        </div>
      </div>

      {/* 2. Ngưỡng Thời Hạn Ghi Nhật Ký */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-black text-slate-900">2. Thời Hạn Ghi Nhật Ký Sau Ngày Canh Tác</div>
          {fpStats.timestamp_grace ? (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
              Bác bỏ cờ trễ hạn: {fpStats.timestamp_grace} lần
            </span>
          ) : null}
        </div>

        <ThreeZoneScaleBar
          greenLabel={`Xanh ≤ ${form.backdate_grace_hours}h`}
          yellowLabel={`Vàng ${form.backdate_grace_hours}–${form.backdate_red_escalation_hours}h`}
          redLabel={`Đỏ > ${form.backdate_red_escalation_hours}h`}
          greenPct={(form.backdate_grace_hours / Math.max(200, form.backdate_red_escalation_hours * 1.25)) * 100}
          yellowPct={
            ((form.backdate_red_escalation_hours - form.backdate_grace_hours) /
              Math.max(200, form.backdate_red_escalation_hours * 1.25)) *
            100
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">
              Khung ân hạn đúng giờ (giờ) [{bounds.backdate_grace_hours?.min ?? 6}–{bounds.backdate_grace_hours?.max ?? 120}]
            </span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.backdate_grace_hours?.min ?? 6}
              max={bounds.backdate_grace_hours?.max ?? 120}
              value={form.backdate_grace_hours}
              onChange={(e) => updateNum('backdate_grace_hours', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">
              Ngưỡng ghi lùi sâu lên Đỏ (giờ) [{bounds.backdate_red_escalation_hours?.min ?? 24}–
              {bounds.backdate_red_escalation_hours?.max ?? 336}]
            </span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.backdate_red_escalation_hours?.min ?? 24}
              max={bounds.backdate_red_escalation_hours?.max ?? 336}
              value={form.backdate_red_escalation_hours}
              onChange={(e) => updateNum('backdate_red_escalation_hours', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
        </div>
      </div>

      {/* 3. Ngưỡng Định Mức Liều Lượng, Kho & Chống Trùng Ảnh */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
        <div className="font-black text-slate-900">3. Định Mức Liều Lượng, Kho, Thiên Địch &amp; Trùng Ảnh</div>

        <ThreeZoneScaleBar
          greenLabel={`Xanh ${form.dose_lower_ratio_alert}× – ${form.dose_warn_ratio_alert}×`}
          yellowLabel={`Vàng <${form.dose_lower_ratio_alert}× hoặc ${form.dose_warn_ratio_alert}–${form.dose_upper_ratio_alert}×`}
          redLabel={`Đỏ > ${form.dose_upper_ratio_alert}×`}
          greenPct={45}
          yellowPct={30}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Cảnh báo phun loãng (×)</span>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              min={bounds.dose_lower_ratio_alert?.min ?? 0.05}
              max={bounds.dose_lower_ratio_alert?.max ?? 0.6}
              value={form.dose_lower_ratio_alert}
              onChange={(e) => updateNum('dose_lower_ratio_alert', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Vượt liều/kho Vàng (×)</span>
            <input
              type="number"
              step="0.05"
              disabled={!canEdit}
              min={bounds.dose_warn_ratio_alert?.min ?? 1.05}
              max={bounds.dose_warn_ratio_alert?.max ?? 1.8}
              value={form.dose_warn_ratio_alert}
              onChange={(e) => updateNum('dose_warn_ratio_alert', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Vượt liều/kho Đỏ (×)</span>
            <input
              type="number"
              step="0.1"
              disabled={!canEdit}
              min={bounds.dose_upper_ratio_alert?.min ?? 1.3}
              max={bounds.dose_upper_ratio_alert?.max ?? 3.5}
              value={form.dose_upper_ratio_alert}
              onChange={(e) => updateNum('dose_upper_ratio_alert', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Bảo vệ thiên địch (ngày)</span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.biocontrol_protection_days?.min ?? 5}
              max={bounds.biocontrol_protection_days?.max ?? 45}
              value={form.biocontrol_protection_days}
              onChange={(e) => updateNum('biocontrol_protection_days', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Độ nhạy trùng ảnh dHash (bit)</span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.phash_hamming_warn_threshold?.min ?? 2}
              max={bounds.phash_hamming_warn_threshold?.max ?? 12}
              value={form.phash_hamming_warn_threshold}
              onChange={(e) => updateNum('phash_hamming_warn_threshold', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Gửi dồn dập (phiếu / {form.burst_log_window_minutes}p)</span>
            <input
              type="number"
              disabled={!canEdit}
              min={bounds.burst_log_count_threshold?.min ?? 3}
              max={bounds.burst_log_count_threshold?.max ?? 20}
              value={form.burst_log_count_threshold}
              onChange={(e) => updateNum('burst_log_count_threshold', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold text-slate-900 disabled:bg-slate-100"
            />
          </label>
        </div>

        <label className="flex items-center gap-2.5 pt-2 border-t border-slate-100 cursor-pointer">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={form.force_spraying_yellow_lane}
            onChange={(e) => setForm((prev) => ({ ...prev, force_spraying_yellow_lane: e.target.checked }))}
            className="w-4 h-4 accent-emerald-700"
          />
          <span className="font-bold text-slate-800">
            Luôn đưa mọi phiếu Phun thuốc BVTV tối thiểu vào Luồng Vàng để Kỹ sư rà soát kỹ
          </span>
        </label>
      </div>

      {/* 4. Chốt chặn pháp quy khóa cứng */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px] text-slate-700">
        <div className="font-black text-slate-900 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-slate-600" />
          <span>Chốt Chặn Pháp Quy Khóa Cứng (Không thể tắt)</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 inline mr-1" />
            Chặn hoạt chất cấm (TT75/2025 &amp; phiên bản hiệu lực)
          </span>
          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 inline mr-1" />
            Khóa thu hoạch khi còn cách ly PHI
          </span>
          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 inline mr-1" />
            Kỹ sư kiểm duyệt trực tiếp từng phiếu 100%
          </span>
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            disabled={saving || recalculating}
            onClick={() => {
              setForm(DEFAULT_FORM);
              setValidationError(null);
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Khôi phục mặc định</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving || recalculating}
              onClick={() => handleSave(false)}
              className="px-4 py-2 rounded-xl border border-emerald-700 bg-white hover:bg-emerald-50 text-emerald-800 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving && !recalculating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Lưu ngưỡng</span>
            </button>
            <button
              type="button"
              disabled={saving || recalculating}
              onClick={() => handleSave(true)}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {recalculating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Lưu &amp; Chấm lại phiếu chờ</span>
              <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
            </button>
          </div>
        </div>
      )}

      <IcsPolicyAuditHistoryPanel defaultExpanded={!compact} />
    </div>
  );
};
