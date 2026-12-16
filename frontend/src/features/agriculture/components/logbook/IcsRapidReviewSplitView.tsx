import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  History,
  Loader2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { getFarmingLogById, rejectFarmingLog } from '@/services/farmingLogApi';
import { promoteIngredientToCoopDictionary } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import {
  formatRevisionFieldLabel,
  formatRevisionValue,
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from '../field/fieldActivityConfig';
import { FarmingLogContentSnapshot } from './FarmingLogContentSnapshot';

interface IcsRapidReviewSplitViewProps {
  logs: FarmingLog[];
  isSeasonReadOnly: boolean;
  onVerifyLog: (log: FarmingLog, customNotes?: string) => Promise<void> | void;
  onSelectPhoto: (url: string) => void;
  onRefresh: () => void;
}

const REJECT_REASON_CHIPS = [
  'Thiếu hoặc mờ ảnh chụp vỏ chai/nhãn thuốc thực tế',
  'GPS thực địa lệch xa ranh giới thửa đất ngoài quy chuẩn',
  'Nghi vấn dùng lại ảnh cũ (Trùng mã băm SHA-256)',
  'Sai đơn vị / liều lượng hoặc tên hoạt chất so với xuất kho',
];

const RED_EXCEPTION_APPROVE_CHIPS = [
  'Đã kiểm tra thực địa & xác nhận sai số GPS do sóng yếu trong nhà màng',
  'Đã gọi xác minh trực tiếp với xã viên & ghi nhận mở lấy mẫu KCS',
  'Đã đối chiếu sổ xuất kho, chứng cứ thực tế hợp lệ',
];

const TIER_PRIORITY: Record<string, number> = { RED: 0, YELLOW: 1, GREEN: 2 };

function getAnchorForPrecheckCode(code: string): string {
  switch (code) {
    case 'photo_evidence':
      return 'ics-section-photos';
    case 'gps_boundary':
      return 'ics-section-gps';
    case 'timestamp_grace':
      return 'ics-section-description';
    default:
      return 'ics-section-materials';
  }
}

export const IcsRapidReviewSplitView: React.FC<IcsRapidReviewSplitViewProps> = ({
  logs,
  isSeasonReadOnly,
  onVerifyLog,
  onSelectPhoto,
  onRefresh,
}) => {
  const { showToast } = useToast();

  const [laneTab, setLaneTab] = useState<'ALL' | 'RED' | 'YELLOW' | 'GREEN'>('ALL');

  const allPendingLogs = useMemo(() => {
    return [...logs]
      .filter((l) => (l.status || 'SUBMITTED') === 'SUBMITTED')
      .sort(
        (a, b) =>
          (TIER_PRIORITY[a.ics_risk_tier || 'YELLOW'] ?? 1) -
          (TIER_PRIORITY[b.ics_risk_tier || 'YELLOW'] ?? 1)
      );
  }, [logs]);

  const laneCounts = useMemo(() => {
    return {
      ALL: allPendingLogs.length,
      RED: allPendingLogs.filter((l) => l.ics_risk_tier === 'RED').length,
      YELLOW: allPendingLogs.filter((l) => (l.ics_risk_tier || 'YELLOW') === 'YELLOW').length,
      GREEN: allPendingLogs.filter((l) => l.ics_risk_tier === 'GREEN').length,
    };
  }, [allPendingLogs]);

  const queueLogs = useMemo(() => {
    if (laneTab === 'ALL') return allPendingLogs;
    return allPendingLogs.filter((l) => (l.ics_risk_tier || 'YELLOW') === laneTab);
  }, [allPendingLogs, laneTab]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [detailLog, setDetailLog] = useState<FarmingLog | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showAllChecks, setShowAllChecks] = useState(false);
  const [rejectDraft, setRejectDraft] = useState('');
  const [redApproveReason, setRedApproveReason] = useState('');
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
    setRedApproveReason('');
    setShowAllChecks(false);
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

  const currentLog =
    (detailLog?.id === selectedId ? detailLog : null) ||
    queueLogs.find((l) => l.id === selectedId) ||
    null;
  const checks = currentLog?.precheck_results?.checks || [];
  const flaggedChecks = checks.filter((c) => c.status === 'FAIL' || c.status === 'WARN');
  const isRedTier = currentLog?.ics_risk_tier === 'RED';

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const advanceNext = () => {
    const idx = queueLogs.findIndex((l) => l.id === selectedId);
    const next = queueLogs[idx + 1] || queueLogs[0];
    if (next && next.id !== selectedId) {
      setSelectedId(next.id);
    }
  };

  const handleQuickApprove = async () => {
    if (!currentLog) return;
    if (isRedTier && redApproveReason.trim().length < 5) {
      showToast(
        'Phiếu đang có cảnh báo Luồng Đỏ: Vui lòng ghi hoặc chọn lý do xác nhận duyệt ngoại lệ (tối thiểu 5 ký tự) trước khi phê chuẩn!',
        'warning'
      );
      return;
    }
    try {
      setSubmittingAction(true);
      const notes = isRedTier ? `[Duyệt ngoại lệ Luồng Đỏ] ${redApproveReason.trim()}` : undefined;
      await onVerifyLog(currentLog, notes);
      setRedApproveReason('');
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
      showToast('Đã từ chối nhật ký và gửi thông báo về máy xã viên.', 'success');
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

  const currentIndex = queueLogs.findIndex((l) => l.id === selectedId);
  const goPrev = () => {
    if (currentIndex > 0) setSelectedId(queueLogs[currentIndex - 1].id);
  };
  const goNext = () => {
    if (currentIndex >= 0 && currentIndex < queueLogs.length - 1) setSelectedId(queueLogs[currentIndex + 1].id);
  };

  if (allPendingLogs.length === 0) {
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
        <div className="px-4 py-3 bg-slate-900 text-white space-y-2">
          <div className="flex items-center justify-between text-xs font-black">
            <span>Hàng đợi Hậu kiểm ({queueLogs.length}/{allPendingLogs.length})</span>
            <span className="text-[10px] font-normal text-slate-300">Kiểm 100% Đỏ → Vàng → Xanh</span>
          </div>
          <div className="grid grid-cols-4 gap-1 text-[10.5px] font-black">
            {(
              [
                { key: 'ALL', label: `Tất cả (${laneCounts.ALL})`, activeCls: 'bg-white text-slate-900' },
                { key: 'RED', label: `Đỏ (${laneCounts.RED})`, activeCls: 'bg-rose-600 text-white' },
                { key: 'YELLOW', label: `Vàng (${laneCounts.YELLOW})`, activeCls: 'bg-amber-500 text-slate-950' },
                { key: 'GREEN', label: `Xanh (${laneCounts.GREEN})`, activeCls: 'bg-emerald-600 text-white' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setLaneTab(t.key)}
                className={`px-1.5 py-1 rounded-lg transition cursor-pointer ${
                  laneTab === t.key ? t.activeCls : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-100 max-h-[700px] overflow-y-auto">
          {queueLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 font-medium">
              Không có phiếu chờ ở luồng này. Chọn &quot;Tất cả&quot; để tiếp tục kiểm duyệt.
            </div>
          ) : (
            queueLogs.map((item) => {
              const tier = item.ics_risk_tier || 'YELLOW';
              const isActive = currentLog?.id === item.id;
              const actLabel = getActivityFriendlyLabel(
                item.activity_type,
                ACTIVITY_TYPES_META[item.activity_type]?.label || item.activity_type
              );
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
                      {item.plot_code} &bull; {formatVietnamDate(item.activity_date)}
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
                  <div className="text-xs font-bold text-slate-800 break-words flex items-center gap-1">
                    <span>{getActivityIcon(item.activity_type)}</span>
                    <span>{actLabel}</span>
                  </div>
                  {item.description && (
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{item.description}</p>
                  )}
                  <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between gap-1">
                    <span>👤 {item.performer_name || 'Xã viên'}</span>
                    {item.precheck_results?.summary_flags && item.precheck_results.summary_flags.length > 0 ? (
                      <span className="text-[10px] font-bold text-rose-700">
                        {item.precheck_results.summary_flags.length} điểm cần soi
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-700">Đạt kỹ thuật • Chờ đọc duyệt</span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Rapid Inspector (65%) — Luôn hiển thị ĐẦY ĐỦ 100% Phiếu Chuẩn 4 phần cho mọi luồng (Đỏ / Vàng / Xanh) */}
      <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
        {loadingDetail && !detailLog ? (
          <div className="p-10 flex items-center justify-center gap-2 text-slate-500 font-bold">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Đang tải đầy đủ nội dung nhật ký &amp; chứng cứ thực địa...</span>
          </div>
        ) : currentLog ? (
          <>
            {/* Header phiếu + Điều hướng tiến độ kiểm duyệt từng phiếu */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-black text-[11px]">
                  Phiếu {currentIndex >= 0 ? currentIndex + 1 : 1} / {queueLogs.length}
                </span>
                <button
                  type="button"
                  disabled={currentIndex <= 0}
                  onClick={goPrev}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px] inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  disabled={currentIndex < 0 || currentIndex >= queueLogs.length - 1}
                  onClick={goNext}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px] inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                >
                  <span>Sau</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                {currentLog.revision_count ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800">
                    Sửa lại v{currentLog.revision_count}
                  </span>
                ) : null}
              </div>
              <span
                className={`px-3 py-1 rounded-xl font-black text-[11px] border ${
                  currentLog.ics_risk_tier === 'RED'
                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                    : currentLog.ics_risk_tier === 'GREEN'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}
              >
                {currentLog.ics_risk_tier === 'RED'
                  ? '🔴 Ưu tiên soi kỹ (Luồng Đỏ)'
                  : currentLog.ics_risk_tier === 'GREEN'
                  ? '🟢 Đạt chỉ số kỹ thuật • Chờ kỹ sư duyệt tay (Luồng Xanh)'
                  : '🟡 Cần rà soát kỹ (Luồng Vàng)'}
              </span>
            </div>

            {/* PHƯƠNG ÁN 1 — DẢI TÓM TẮT SÀNG LỌC GỌN (CHỈ HIỆN ĐIỂM BẤT THƯỜNG, BẤM ĐỂ NHẢY TỚI ĐÚNG CHỖ) */}
            <div
              className={`p-3 rounded-2xl border space-y-2 ${
                flaggedChecks.some((c) => c.status === 'FAIL')
                  ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                  : flaggedChecks.length > 0
                  ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                  : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-black flex items-center gap-1.5 text-[11.5px]">
                  {flaggedChecks.length > 0 ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        Gợi ý sàng lọc tự động — Cần kỹ sư soi trực tiếp {flaggedChecks.length} điểm:
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Sàng lọc kỹ thuật: Các chỉ số cơ bản đạt (GPS, ảnh không trùng, hạn nộp) — Kỹ sư vẫn cần đọc trực tiếp nội dung &amp; ảnh bên dưới trước khi bấm Phê chuẩn.
                      </span>
                    </>
                  )}
                </div>

                {checks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllChecks((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold underline cursor-pointer shrink-0"
                  >
                    <span>{showAllChecks ? 'Thu gọn 8 tiêu chí' : `Xem đủ ${checks.length} tiêu chí`}</span>
                    {showAllChecks ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {flaggedChecks.length > 0 && (
                <div className="space-y-1.5">
                  {flaggedChecks.map((chk) => (
                    <button
                      key={chk.code}
                      type="button"
                      onClick={() => scrollToSection(getAnchorForPrecheckCode(chk.code))}
                      title="Bấm để nhảy tới mục tương ứng bên dưới"
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-[11px] font-bold border transition flex items-start justify-between gap-2 cursor-pointer ${
                        chk.status === 'FAIL'
                          ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
                          : 'bg-amber-100/90 hover:bg-amber-200/80 text-amber-950 border-amber-300'
                      }`}
                    >
                      <span className="flex items-start gap-2 min-w-0 break-words">
                        <span
                          className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                            chk.status === 'FAIL' ? 'bg-white' : 'bg-amber-600'
                          }`}
                        />
                        <span>
                          <strong className="font-black">{chk.label}:</strong>{' '}
                          <span className="font-medium">{chk.detail}</span>
                        </span>
                      </span>
                      <span className="text-[10px] font-black shrink-0 underline opacity-90">Soi ngay &darr;</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Bảng đầy đủ 8 tiêu chí thu gọn mặc định */}
              {showAllChecks && checks.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-current/15">
                  {checks.map((chk) => (
                    <div
                      key={chk.code}
                      className={`p-2 rounded-xl border text-[11px] bg-white/90 ${
                        chk.status === 'FAIL'
                          ? 'border-rose-300 text-rose-950'
                          : chk.status === 'WARN'
                          ? 'border-amber-300 text-amber-950'
                          : 'border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <div className="font-black flex items-center justify-between gap-1">
                        <span>{chk.label}</span>
                        <span className="font-mono text-[10px]">{chk.status}</span>
                      </div>
                      <p className="mt-0.5 opacity-90 break-words whitespace-normal">{chk.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* NỘI DUNG THẬT ĐẦY ĐỦ 4 PHẦN GIỐNG HỆT NGOÀI ĐỒNG (KHÔNG RÚT GỌN DÙ LÀ LUỒNG XANH) */}
            <FarmingLogContentSnapshot log={currentLog} showHeader onSelectPhotoExternal={onSelectPhoto} />

            {/* Khối chuẩn hóa thuốc mới mua ngoài vào Từ điển HTX */}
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

            {/* Lịch sử giải trình sửa sai */}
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
                      <div key={field} className="text-slate-600 text-[11px] break-words whitespace-normal">
                        <strong className="text-slate-800">{formatRevisionFieldLabel(field)}:</strong>{' '}
                        <span className="line-through text-rose-600">{formatRevisionValue(field, diff.before)}</span>{' '}
                        &rarr;{' '}
                        <span className="text-emerald-700 font-bold">{formatRevisionValue(field, diff.after)}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Quyết định kiểm duyệt bằng tay của Kỹ sư */}
            {!isSeasonReadOnly && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                {/* Chốt kiểm soát ngoại lệ cho phiếu Luồng Đỏ */}
                {isRedTier && (
                  <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-300 space-y-2">
                    <div className="font-black text-rose-900 flex items-center gap-1.5 text-[11.5px]">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Xác nhận tay (nếu Kỹ sư vẫn quyết định Phê chuẩn phiếu Luồng Đỏ này):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {RED_EXCEPTION_APPROVE_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setRedApproveReason(chip)}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition cursor-pointer ${
                            redApproveReason === chip
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-300'
                          }`}
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={redApproveReason}
                      onChange={(e) => setRedApproveReason(e.target.value)}
                      placeholder="Ghi lý do xác nhận duyệt ngoại lệ (bắt buộc nếu chọn Phê chuẩn)..."
                      className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-medium"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Chọn nhanh lý do từ chối (gửi thẳng về máy xã viên sửa lại):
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
