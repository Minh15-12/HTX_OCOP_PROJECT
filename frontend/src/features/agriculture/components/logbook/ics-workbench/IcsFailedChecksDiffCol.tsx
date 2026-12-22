import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  EyeOff,
  HelpCircle,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  ZoomIn,
} from 'lucide-react';
import type { FarmingLog, PrecheckCriterion } from '@/types/agriculture';
import { resolveFarmingLogPhotoUrls } from '@/services/farmingLogApi';
import { formatVietnamDate } from '../../field/fieldActivityConfig';
import { IcsPlotGeofenceMiniMap } from './IcsPlotGeofenceMiniMap';

interface IcsFailedChecksDiffColProps {
  log: FarmingLog;
  dismissedChecks: string[];
  onToggleDismissCheck: (code: string) => void;
  onSelectPhoto: (url: string) => void;
  canReview: boolean;
}

const STATUS_RANK: Record<PrecheckCriterion['status'], number> = {
  FAIL: 0,
  WARN: 1,
  UNVERIFIABLE: 2,
  PASS: 3,
};

function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

function computeTenFieldsStatus(log: FarmingLog): Array<{ key: string; label: string; ok: boolean }> {
  const actUpper = (log.activity_type || '').toUpperCase();
  const usesMaterial = ['SPRAYING', 'PHUN_THUOC', 'PEST_CONTROL', 'FERTILIZATION', 'FERTILIZING', 'PLANTING'].includes(
    actUpper
  );
  const items = Array.isArray(log.items) ? log.items : [];
  const hasMaterial = items.length > 0 || Boolean(log.material_id || log.material_name);
  const hasLot =
    Boolean(log.material_lot_number || log.material_batch_number) ||
    items.some((it) => Boolean(it.material_lot_number));
  const hasQty =
    (log.quantity_applied !== undefined && log.quantity_applied !== null && log.quantity_applied > 0) ||
    items.some((it) => Number(it.quantity_applied || 0) > 0);
  const hasGps = log.gps_latitude !== undefined && log.gps_latitude !== null && log.gps_longitude !== null;
  const resolvedPhotos = resolveFarmingLogPhotoUrls(log);
  const hasPhotos = resolvedPhotos.length > 0;

  return [
    { key: 'activity', label: 'Hoạt động', ok: Boolean(log.activity_type) },
    { key: 'date', label: 'Ngày làm', ok: Boolean(log.activity_date) },
    { key: 'plot', label: 'Thửa đất', ok: Boolean(log.plot_id || log.plot_code) },
    { key: 'season', label: 'Mùa vụ', ok: Boolean(log.crop_season_id) },
    { key: 'material', label: 'Vật tư/SKU', ok: !usesMaterial || hasMaterial },
    { key: 'lot', label: 'Lô vật tư', ok: !usesMaterial || hasLot },
    { key: 'qty', label: 'Liều lượng', ok: !usesMaterial || hasQty },
    { key: 'phi', label: 'PHI', ok: log.phi_days !== undefined && log.phi_days !== null },
    { key: 'gps', label: 'GPS', ok: hasGps },
    { key: 'photo', label: 'Ảnh', ok: hasPhotos },
  ];
}

export const IcsFailedChecksDiffCol: React.FC<IcsFailedChecksDiffColProps> = ({
  log,
  dismissedChecks,
  onToggleDismissCheck,
  onSelectPhoto,
  canReview,
}) => {
  const [showPassed, setShowPassed] = useState(false);
  const [showAllTenFields, setShowAllTenFields] = useState(false);

  const checks = log.precheck_results?.checks || [];
  const sortedActionable = checks
    .filter((c) => c.status !== 'PASS')
    .sort((a, b) => (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9));
  const passedChecks = checks.filter((c) => c.status === 'PASS');

  const confidence = log.precheck_results?.confidence_level || 'HIGH';
  const unverifiableCount = log.precheck_results?.unverifiable_count ?? 0;

  const tenFields = computeTenFieldsStatus(log);
  const missingFields = tenFields.filter((f) => !f.ok);

  const currentPhotoUrl = resolveFarmingLogPhotoUrls(log)[0] || null;

  const duplicateAtt = log.attachments?.find((a) => a.is_duplicate_hash || a.is_near_duplicate_phash);
  const duplicateSource = duplicateAtt?.duplicate_source;

  const renderCheckVisualWidget = (chk: PrecheckCriterion) => {
    const m = chk.metrics || {};

    // 1. Photo Duplicate Side-by-Side Diff
    if (chk.code === 'photo_evidence' && m.type === 'photo_duplicate') {
      const origUrl = duplicateSource?.preview_url || null;
      return (
        <div className="mt-2 pt-2 border-t border-current/15 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-current/25 bg-white/95 p-1.5 space-y-1">
              <div className="text-[9.5px] font-black uppercase text-slate-600">Ảnh phiếu hiện tại</div>
              {currentPhotoUrl ? (
                <button
                  type="button"
                  onClick={() => onSelectPhoto(currentPhotoUrl)}
                  className="relative w-full h-20 rounded-md overflow-hidden border border-slate-200 group cursor-zoom-in block"
                >
                  <img src={currentPhotoUrl} alt="Ảnh hiện tại" className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] font-bold inline-flex items-center gap-0.5">
                    <ZoomIn className="w-2.5 h-2.5" /> Zoom
                  </span>
                </button>
              ) : (
                <div className="h-20 rounded-md bg-slate-100 flex items-center justify-center text-[10px] text-slate-400">
                  Không có xem trước
                </div>
              )}
              <div className="text-[9.5px] text-slate-600 font-semibold">
                {log.plot_code} • {formatVietnamDate(log.activity_date)}
              </div>
            </div>

            <div className="rounded-lg border border-rose-300 bg-white/95 p-1.5 space-y-1">
              <div className="text-[9.5px] font-black uppercase text-rose-700">
                {m.match_type === 'DHASH'
                  ? `Ảnh gốc (${m.similarity_percent ?? 95}% giống)`
                  : 'Ảnh gốc (Trùng SHA-256)'}
              </div>
              {origUrl ? (
                <button
                  type="button"
                  onClick={() => onSelectPhoto(origUrl)}
                  className="relative w-full h-20 rounded-md overflow-hidden border border-rose-300 group cursor-zoom-in block"
                >
                  <img src={origUrl} alt="Ảnh gốc bị trùng" className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-rose-900/80 text-white text-[9px] font-bold inline-flex items-center gap-0.5">
                    <ZoomIn className="w-2.5 h-2.5" /> Zoom
                  </span>
                </button>
              ) : (
                <div className="h-20 rounded-md bg-rose-50 flex items-center justify-center text-[10px] text-rose-700 text-center px-1">
                  Phiếu gốc ID {(duplicateSource?.log_id || m.duplicate_of_log_id || '').slice(0, 8)}...
                </div>
              )}
              <div className="text-[9.5px] text-rose-800 font-bold">
                {duplicateSource?.plot_code ? `Thửa ${duplicateSource.plot_code}` : 'Nhật ký cũ'} •{' '}
                {formatVietnamDate(duplicateSource?.activity_date || m.original_activity_date)}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 2. GPS Boundary Gauge + Inline Plot Polygon MiniMap
    if (chk.code === 'gps_boundary' && m.type === 'gps') {
      const tol = Number(m.tolerance_m ?? 50);
      const red = Number(m.red_m ?? 150);
      const actual = m.actual_m !== null && m.actual_m !== undefined ? Number(m.actual_m) : null;
      const scaleMax = Math.max(red * 1.25, actual ? actual * 1.1 : red);
      const tolPct = Math.min(100, Math.round((tol / scaleMax) * 100));
      const redPct = Math.min(100, Math.round((red / scaleMax) * 100));
      const actualPct = actual !== null ? Math.min(98, Math.round((actual / scaleMax) * 100)) : null;

      return (
        <div className="mt-2 pt-2 border-t border-current/15 space-y-2">
          {actual !== null && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span>0m (Trong thửa)</span>
                <span className="text-emerald-700">Chuẩn ≤{tol}m</span>
                <span className="text-rose-700">Đỏ &gt;{red}m</span>
              </div>
              <div className="relative h-2.5 rounded-full overflow-hidden bg-rose-200 flex">
                <div className="h-full bg-emerald-500" style={{ width: `${tolPct}%` }} />
                <div className="h-full bg-amber-400" style={{ width: `${Math.max(0, redPct - tolPct)}%` }} />
                {actualPct !== null && (
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-slate-900 border-2 border-white shadow"
                    style={{ left: `${actualPct}%` }}
                    title={`Thực tế: ${actual}m`}
                  />
                )}
              </div>
            </div>
          )}
          <IcsPlotGeofenceMiniMap log={log} toleranceMeters={tol} isAlert={chk.status !== 'PASS'} />
        </div>
      );
    }

    // 3. 3-Point Submission Timeline (Activity Date -> Offline Capture -> Server Sync)
    if (chk.code === 'timestamp_grace' && m.type === 'timeline') {
      return (
        <div className="mt-2 pt-2 border-t border-current/15">
          <div className="grid grid-cols-3 gap-1.5 text-[10px]">
            <div className="rounded-lg bg-white/90 border border-current/20 p-1.5">
              <div className="text-slate-500 font-semibold">1. Ngày làm</div>
              <div className="font-mono font-black text-slate-900">{formatVietnamDate(m.activity_date)}</div>
            </div>
            <div className="rounded-lg bg-white/90 border border-current/20 p-1.5">
              <div className="text-slate-500 font-semibold">2. Lưu máy Offline</div>
              <div className="font-mono font-black text-slate-900">
                {m.client_captured_at ? formatDateTimeShort(m.client_captured_at) : 'Gửi trực tiếp'}
              </div>
            </div>
            <div className="rounded-lg bg-white/90 border border-current/20 p-1.5">
              <div className="text-slate-500 font-semibold">3. Về máy chủ</div>
              <div className="font-mono font-black text-slate-900">{formatDateTimeShort(m.submitted_at)}</div>
            </div>
          </div>
          <div className="text-[10px] font-bold mt-1 flex items-center gap-1 opacity-90">
            <Clock className="w-3 h-3 shrink-0" />
            <span>
              {m.is_offline_delayed_sync
                ? `Lưu ngoài đồng đúng hạn (trễ ${m.capture_delay_hours ?? 0}h), mất mạng nên đồng bộ sau ${m.delay_hours}h.`
                : `Nộp sau cuối ngày làm ${m.delay_hours ?? 0}h (Ngưỡng Vàng: ${m.grace_hours ?? 48}h • Đỏ: ${m.red_hours ?? 144}h).`}
            </span>
          </div>
        </div>
      );
    }

    // 4. Dosage Sanity Visual Bar
    if (chk.code === 'dosage_sanity' && m.type === 'dosage' && Array.isArray(m.items) && m.items.length > 0) {
      return (
        <div className="mt-2 pt-2 border-t border-current/15 space-y-1.5">
          {m.items.map((it: any, idx: number) => {
            const pct = Math.min(100, Math.round((Number(it.max_ratio || 0) / Number(m.upper_ratio || 2)) * 100));
            return (
              <div key={idx} className="rounded-lg bg-white/95 border border-current/20 p-2 space-y-1 text-[10px]">
                <div className="flex items-center justify-between gap-1 font-bold text-slate-900">
                  <span className="truncate">{it.material_name}</span>
                  <span className="font-mono shrink-0">
                    {it.implied_rate_per_ha} / {it.recommended_max} {it.dose_unit} ({it.max_ratio}×)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      Number(it.max_ratio) > Number(m.upper_ratio || 2)
                        ? 'bg-rose-600'
                        : Number(it.max_ratio) > Number(m.warn_ratio || 1.2)
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // 5. Stock Quota Comparison Bar
    if (chk.code === 'stock_quota_reconciliation' && m.type === 'stock_quota') {
      const issued = Number(m.issued_qty || 0);
      const logged = Number(m.logged_qty || 0);
      const ratio = Number(m.ratio || 0);
      const fillPct = issued > 0 ? Math.min(100, Math.round((logged / (issued * Number(m.upper_ratio || 2))) * 100)) : 0;

      return (
        <div className="mt-2 pt-2 border-t border-current/15">
          <div className="rounded-lg bg-white/95 border border-current/20 p-2 space-y-1 text-[10px]">
            <div className="flex items-center justify-between font-bold text-slate-900">
              <span>Đã dùng lũy kế / Xuất kho vụ:</span>
              <span className="font-mono">
                {logged.toLocaleString('vi-VN')} / {issued.toLocaleString('vi-VN')} {m.unit} ({ratio}×)
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  ratio > Number(m.upper_ratio || 2)
                    ? 'bg-rose-600'
                    : ratio > Number(m.warn_ratio || 1.2)
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${fillPct}%` }}
              />
            </div>
          </div>
        </div>
      );
    }

    // 6. Tank-Mix Conflict Pair Pill
    if (chk.code === 'banned_and_compatibility' && log.compatibility_warnings && log.compatibility_warnings.length > 0) {
      return (
        <div className="mt-2 pt-2 border-t border-current/15 space-y-1.5">
          {log.compatibility_warnings.slice(0, 3).map((w, idx) => (
            <div key={idx} className="rounded-lg bg-white/95 border border-rose-300 p-2 text-[10px] space-y-1">
              <div className="flex flex-wrap items-center gap-1 font-black text-rose-900">
                <span className="px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300">
                  {w.pair?.[0] || 'Vật tư 1'}
                </span>
                <span>⚡ KỴ</span>
                {w.pair?.[1] && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300">{w.pair[1]}</span>
                )}
              </div>
              <div className="text-slate-700 break-words whitespace-normal">{w.reason}</div>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-3">
      {/* Header Vùng 1 + Độ tin cậy gợi ý */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
          <Scale className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>1. Chẩn đoán điểm chưa Pass</span>
        </div>

        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
            confidence === 'HIGH'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : confidence === 'MEDIUM'
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : 'bg-slate-100 text-slate-700 border-slate-300'
          }`}
          title="Độ tin cậy dựa trên số tiêu chí máy có đủ dữ liệu kiểm chứng"
        >
          {confidence === 'HIGH'
            ? 'Độ tin cậy: Cao'
            : confidence === 'MEDIUM'
            ? `Độ tin cậy: TB (${unverifiableCount} mục thiếu dữ liệu)`
            : `Độ tin cậy: Thấp (${unverifiableCount} mục chưa kiểm)`}
        </span>
      </div>

      {/* Danh sách mục FAIL / WARN / UNVERIFIABLE */}
      {sortedActionable.length === 0 ? (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11.5px] space-y-1">
          <div className="font-black flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Tất cả tiêu chí tự động đều đạt</span>
          </div>
          <p className="text-[11px] text-emerald-800">
            Không phát hiện sai lệch kỹ thuật. Kỹ sư đối chiếu trực tiếp nội dung và ảnh bên phải trước khi bấm Phê chuẩn.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {sortedActionable.map((chk) => {
            const isDismissed = dismissedChecks.includes(chk.code);
            const isFail = chk.status === 'FAIL';
            const isWarn = chk.status === 'WARN';

            return (
              <div
                key={chk.code}
                className={`p-2.5 rounded-xl border text-[11px] transition ${
                  isDismissed
                    ? 'bg-slate-50 border-slate-300 text-slate-600 opacity-85'
                    : isFail
                    ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                    : isWarn
                    ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                    : 'bg-slate-50 border-slate-300 text-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    {isFail ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : isWarn ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <HelpCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-black flex items-center gap-1.5 flex-wrap">
                        <span className={isDismissed ? 'line-through' : ''}>{chk.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                            isDismissed
                              ? 'bg-slate-200 text-slate-700'
                              : isFail
                              ? 'bg-rose-600 text-white'
                              : isWarn
                              ? 'bg-amber-200 text-amber-950'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {isDismissed ? 'ĐÃ BÁC BỎ' : chk.status === 'UNVERIFIABLE' ? 'CHƯA ĐỦ DỮ LIỆU' : chk.status}
                        </span>
                      </div>
                      <p className="mt-0.5 opacity-95 break-words whitespace-normal">{chk.detail}</p>
                      {chk.code === 'phi_and_harvest_conflict' && chk.status === 'UNVERIFIABLE' && log.crop_season_id && (
                        <Link
                          to="/agriculture/seasons"
                          className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 hover:underline"
                        >
                          <span>Khai lịch dự kiến thu hoạch ở Kế hoạch mùa vụ</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {canReview &&
                    (isFail || isWarn) &&
                    !chk.is_policy_gate &&
                    chk.code !== 'policy_spraying_review' &&
                    (log.status || 'SUBMITTED') === 'SUBMITTED' && (
                      <button
                        type="button"
                        onClick={() => onToggleDismissCheck(chk.code)}
                        title={
                          isDismissed
                            ? 'Khôi phục cảnh báo này'
                            : 'Đánh dấu là báo động giả / ngoại lệ hợp lệ ngoài thực địa'
                        }
                        className={`shrink-0 px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                          isDismissed
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-white/90 border-current/25 text-slate-700 hover:bg-white'
                        }`}
                      >
                        {isDismissed ? <Undo2 className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{isDismissed ? 'Hoàn tác' : 'Báo động giả'}</span>
                      </button>
                    )}

                  {(chk.is_policy_gate || chk.code === 'policy_spraying_review') && (
                    <span
                      title="Quy chế bắt buộc rà soát thủ công của HTX — không trừ điểm kỹ thuật của xã viên"
                      className="shrink-0 px-2 py-0.5 rounded-md bg-amber-100/90 border border-amber-300 text-amber-900 text-[9.5px] font-black"
                    >
                      Quy chế bắt buộc
                    </span>
                  )}
                </div>

                {!isDismissed && renderCheckVisualWidget(chk)}
              </div>
            );
          })}
        </div>
      )}

      {/* Dải kiểm 10 trường chuẩn TCVN 12850:2019 & VietGAP */}
      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="font-black text-slate-700">
            Chuẩn 10 trường TCVN 12850:2019:{' '}
            <strong className={missingFields.length === 0 ? 'text-emerald-700' : 'text-amber-700'}>
              {tenFields.length - missingFields.length}/10 đủ
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setShowAllTenFields((v) => !v)}
            className="text-[10px] font-bold text-slate-600 underline cursor-pointer"
          >
            {showAllTenFields ? 'Thu gọn' : 'Chi tiết'}
          </button>
        </div>

        {(showAllTenFields || missingFields.length > 0) && (
          <div className="flex flex-wrap gap-1">
            {(showAllTenFields ? tenFields : missingFields).map((f) => (
              <span
                key={f.key}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                  f.ok
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-100 text-amber-950 border-amber-300'
                }`}
              >
                {f.ok ? '✓' : 'Thiếu:'} {f.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Thu gọn các tiêu chí đã PASS */}
      {passedChecks.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-2.5 py-2">
          <button
            type="button"
            onClick={() => setShowPassed((v) => !v)}
            className="w-full flex items-center justify-between text-[10.5px] font-bold text-emerald-800 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Đã đạt kỹ thuật ({passedChecks.length} tiêu chí)</span>
            </span>
            {showPassed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {showPassed && (
            <div className="mt-2 space-y-1 pt-2 border-t border-emerald-200/70">
              {passedChecks.map((chk) => (
                <div key={chk.code} className="text-[10.5px] text-emerald-950">
                  <strong className="font-bold">✓ {chk.label}:</strong>{' '}
                  <span className="opacity-85">{chk.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
