import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MapPin,
  Camera,
  ShieldAlert,
  Sparkles,
  History,
  Loader2,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { getFarmingLogById, rejectFarmingLog } from '@/services/farmingLogApi';
import { promoteIngredientToCoopDictionary } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';

interface IcsRapidReviewSplitViewProps {
  logs: FarmingLog[];
  isSeasonReadOnly: boolean;
  onVerifyLog: (log: FarmingLog) => Promise<void> | void;
  onSelectPhoto: (url: string) => void;
  onRefresh: () => void;
}

const REJECT_REASON_CHIPS = [
  'Thiếu hoặc mờ ảnh chụp vỏ chai/nhãn thuốc thực tế',
  'GPS thực địa lệch xa ranh giới thửa đất ngoài quy chuẩn',
  'Nghi vấn dùng lại ảnh cũ (Trùng mã băm SHA-256)',
  'Sai đơn vị / liều lượng hoặc tên hoạt chất so với xuất kho',
];

const TIER_PRIORITY: Record<string, number> = { RED: 0, YELLOW: 1, GREEN: 2 };

export const IcsRapidReviewSplitView: React.FC<IcsRapidReviewSplitViewProps> = ({
  logs,
  isSeasonReadOnly,
  onVerifyLog,
  onSelectPhoto,
  onRefresh,
}) => {
  const { showToast } = useToast();

  const queueLogs = useMemo(() => {
    return [...logs]
      .filter((l) => (l.status || 'SUBMITTED') === 'SUBMITTED')
      .sort(
        (a, b) =>
          (TIER_PRIORITY[a.ics_risk_tier || 'YELLOW'] ?? 1) -
          (TIER_PRIORITY[b.ics_risk_tier || 'YELLOW'] ?? 1)
      );
  }, [logs]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [detailLog, setDetailLog] = useState<FarmingLog | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [rejectDraft, setRejectDraft] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [promotingItemId, setPromotingItemId] = useState<string | null>(null);
  const [promotePhi, setPromotePhi] = useState<number>(7);

  useEffect(() => {
    if (queueLogs.length === 0) {
      setSelectedId('');
      setDetailLog(null);
      return;
    }
    if (!selectedId || !queueLogs.some((l) => l.id === selectedId)) {
      setSelectedId(queueLogs[0].id);
    }
  }, [queueLogs, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoadingDetail(true);
    setRejectDraft('');
    void getFarmingLogById(selectedId)
      .then((res) => {
        if (active && res) setDetailLog(res);
      })
      .catch(() => {
        const fallback = queueLogs.find((l) => l.id === selectedId) || null;
        if (active) setDetailLog(fallback);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const currentLog = detailLog || queueLogs.find((l) => l.id === selectedId) || null;

  const advanceNext = () => {
    const idx = queueLogs.findIndex((l) => l.id === selectedId);
    const next = queueLogs[idx + 1] || queueLogs[0];
    if (next && next.id !== selectedId) {
      setSelectedId(next.id);
    }
  };

  const handleQuickApprove = async () => {
    if (!currentLog) return;
    try {
      setSubmittingAction(true);
      await onVerifyLog(currentLog);
      advanceNext();
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleQuickReject = async () => {
    if (!currentLog) return;
    if (rejectDraft.trim().length < 5) {
      showToast('Vui lòng chọn chip lý do hoặc nhập lý do từ chối tối thiểu 5 ký tự.', 'warning');
      return;
    }
    try {
      setSubmittingAction(true);
      await rejectFarmingLog(currentLog.id, { rejection_reason: rejectDraft.trim() });
      showToast('Đã từ chối nhật ký và yêu cầu xã viên giải trình.', 'success');
      setRejectDraft('');
      onRefresh();
      advanceNext();
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Lỗi từ chối nhật ký.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePromoteUnknown = async (itemId: string | undefined, matName: string, activeIng?: string) => {
    try {
      setPromotingItemId(itemId || matName);
      await promoteIngredientToCoopDictionary({
        canonical_name: activeIng?.trim() || matName,
        aliases: [matName],
        regulatory_status: 'ALLOWED',
        default_phi_days: promotePhi,
        farming_log_item_id: itemId,
        create_material: true,
        material_name: matName,
      });
      showToast(`Đã chuẩn hóa "${matName}" vào Từ điển HTX (PHI ${promotePhi} ngày)!`, 'success');
      if (currentLog) {
        const refreshed = await getFarmingLogById(currentLog.id);
        if (refreshed) setDetailLog(refreshed);
      }
      onRefresh();
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể chuẩn hóa thuốc mới.', 'error');
    } finally {
      setPromotingItemId(null);
    }
  };

  if (queueLogs.length === 0) {
    return (
      <div className="p-10 text-center rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 space-y-2">
        <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
        <h4 className="text-sm font-black">Hết nhật ký chờ hậu kiểm!</h4>
        <p className="text-xs text-emerald-700">Toàn bộ nhật ký trong phạm vi lọc hiện tại đã được xử lý.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Queue (35%) */}
      <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between text-xs font-black">
          <span>Hàng đợi Hậu kiểm ({queueLogs.length})</span>
          <span className="text-[10px] font-normal text-slate-300">Đỏ → Vàng → Xanh</span>
        </div>
        <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
          {queueLogs.map((item) => {
            const tier = item.ics_risk_tier || 'YELLOW';
            const isActive = currentLog?.id === item.id;
            const actLabel = ACTIVITY_TYPES_META[item.activity_type]?.label || item.activity_type;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full p-3.5 text-left transition cursor-pointer ${
                  isActive ? 'bg-emerald-50 border-l-4 border-l-emerald-700' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-xs font-black text-slate-900">
                    {item.plot_code} &bull; {item.activity_date}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      tier === 'RED'
                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                        : tier === 'GREEN'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}
                  >
                    {tier}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-800 break-words">{actLabel}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between gap-1">
                  <span>{item.performer_name || 'Xã viên'}</span>
                  {item.precheck_results && (
                    <span className="font-mono font-bold text-slate-700">{item.precheck_results.score}đ</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Rapid Inspector (65%) */}
      <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
        {loadingDetail && !detailLog ? (
          <div className="p-10 flex items-center justify-center gap-2 text-slate-500 font-bold">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Đang tải chứng cứ &amp; kết quả 8 điểm Pre-check...</span>
          </div>
        ) : currentLog ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-sm font-black text-slate-900">{currentLog.plot_code}</span>
                  <span className="text-slate-400">&bull;</span>
                  <span className="font-bold text-emerald-800">
                    {ACTIVITY_TYPES_META[currentLog.activity_type]?.label || currentLog.activity_type}
                  </span>
                  {currentLog.revision_count ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800">
                      Sửa lại v{currentLog.revision_count}
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Ngày thực hiện: <strong>{currentLog.activity_date}</strong> &bull; Người nộp:{' '}
                  <strong>{currentLog.performer_name || 'Xã viên'}</strong>
                </p>
              </div>
              {currentLog.precheck_results && (
                <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-mono font-black text-xs">
                  Pre-check: {currentLog.precheck_results.score}/100 ({currentLog.ics_risk_tier})
                </div>
              )}
            </div>

            {/* 8-Point Pre-Check Matrix */}
            {currentLog.precheck_results?.checks && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentLog.precheck_results.checks.map((chk) => (
                  <div
                    key={chk.code}
                    className={`p-2.5 rounded-xl border text-[11px] ${
                      chk.status === 'FAIL'
                        ? 'bg-rose-50 border-rose-300 text-rose-950'
                        : chk.status === 'WARN'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <div className="font-black flex items-center justify-between gap-1">
                      <span>{chk.label}</span>
                      <span className="font-mono text-[10px]">{chk.status}</span>
                    </div>
                    <p className="mt-0.5 opacity-90 break-words">{chk.detail}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Duplicate Photo SHA-256 Warning & Photos + GPS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="space-y-2">
                <div className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-emerald-600" />
                  <span>Ảnh hiện trường ({currentLog.attachment_reference?.length || 0})</span>
                </div>
                {currentLog.attachments?.some((a) => a.is_duplicate_hash) && (
                  <div className="p-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[11px]">
                    ⛔ CẢNH BÁO TRÙNG MÃ BĂM SHA-256! Ảnh này giống hệt ảnh của nhật ký khác trong HTX.
                  </div>
                )}
                {currentLog.attachment_reference && currentLog.attachment_reference.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {currentLog.attachment_reference.map((src, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onSelectPhoto(src)}
                        className="w-24 h-24 rounded-xl overflow-hidden border border-slate-300 hover:scale-105 transition cursor-pointer"
                      >
                        <img src={src} alt={`Minh chứng ${i + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-400 italic">Không đính kèm hình ảnh</span>
                )}
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  <span>Geofencing GPS &amp; PHI</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1 text-[11px]">
                  <div>
                    Tọa độ:{' '}
                    <span className="font-mono font-bold">
                      {currentLog.gps_latitude
                        ? `${currentLog.gps_latitude.toFixed(5)}, ${currentLog.gps_longitude?.toFixed(5)}`
                        : 'Chưa gắn GPS'}
                    </span>
                  </div>
                  <div>
                    Cách mép thửa:{' '}
                    <strong className={currentLog.is_gps_verified === false ? 'text-rose-700' : 'text-emerald-700'}>
                      {currentLog.gps_distance_to_edge_meters ?? 0} m
                    </strong>
                  </div>
                  <div>
                    PHI: <strong>{currentLog.phi_days || 0} ngày</strong> (An toàn: {currentLog.safe_harvest_date})
                  </div>
                </div>
              </div>
            </div>

            {/* Unknown Material Promotion Section */}
            {currentLog.items &&
              currentLog.items.some((it) => it.is_unknown_material || (it.is_external_purchase && !it.ingredient_id)) && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2">
                  <div className="font-black text-amber-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-700" />
                    <span>Phát hiện thuốc mới / tự mua ngoài danh mục chuẩn HTX:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] font-bold text-amber-900">PHI chuẩn (ngày):</label>
                    <input
                      type="number"
                      min="0"
                      max="90"
                      value={promotePhi}
                      onChange={(e) => setPromotePhi(parseInt(e.target.value, 10) || 0)}
                      className="w-16 rounded-lg border border-amber-300 bg-white px-2 py-1 font-mono font-bold text-xs"
                    />
                  </div>
                  {currentLog.items
                    .filter((it) => it.is_unknown_material || (it.is_external_purchase && !it.ingredient_id))
                    .map((it, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-xl bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <strong className="text-slate-900">{it.material_name}</strong>
                          <span className="text-slate-500 ml-1.5">({it.active_ingredient || 'Chưa rõ hoạt chất'})</span>
                        </div>
                        <button
                          type="button"
                          disabled={promotingItemId === (it.id || it.material_name)}
                          onClick={() => handlePromoteUnknown(it.id, it.material_name, it.active_ingredient)}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          {promotingItemId === (it.id || it.material_name)
                            ? 'Đang chuẩn hóa...'
                            : 'Chuẩn hóa vào Từ điển HTX'}
                        </button>
                      </div>
                    ))}
                </div>
              )}

            {/* Revision History Diff */}
            {currentLog.revisions && currentLog.revisions.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="font-black text-indigo-950 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-indigo-700" />
                  <span>Lịch sử giải trình sửa sai ({currentLog.revisions.length} lần)</span>
                </div>
                {currentLog.revisions.map((rev) => (
                  <div key={rev.id} className="p-2.5 rounded-xl bg-white border border-indigo-100 space-y-1 text-[11px]">
                    <div className="font-bold text-indigo-900">
                      Phiên bản v{rev.version_no} &bull; Lý do sửa: {rev.correction_reason}
                    </div>
                    {Object.entries(rev.diff_summary || {}).map(([field, diff]) => (
                      <div key={field} className="text-slate-600 font-mono text-[10.5px] break-words">
                        <strong>{field}:</strong> <span className="line-through text-rose-600">{JSON.stringify(diff.before)}</span>{' '}
                        → <span className="text-emerald-700 font-bold">{JSON.stringify(diff.after)}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* 1-Click Reject & Approve Actions */}
            {!isSeasonReadOnly && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Chọn nhanh lý do từ chối (nếu có sai sót):
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {REJECT_REASON_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setRejectDraft(chip)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                          rejectDraft === chip
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={rejectDraft}
                    onChange={(e) => setRejectDraft(e.target.value)}
                    placeholder="Hoặc nhập lý do từ chối chi tiết gửi về điện thoại xã viên..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={submittingAction}
                    onClick={handleQuickReject}
                    className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span>Từ chối &amp; Yêu cầu giải trình</span>
                  </button>

                  <button
                    type="button"
                    disabled={submittingAction}
                    onClick={handleQuickApprove}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Phê chuẩn &amp; Chuyển tiếp</span>
                  </button>
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
};
