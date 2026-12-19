import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  UserX,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type { FarmingLog, PrecheckCriterion } from '@/types/agriculture';
import { resolveFarmingLogPhotoUrls } from '@/services/farmingLogApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FieldPhotoLightbox } from '../../field/FieldPhotoLightbox';
import { IcsExternalPesticideResolver } from './IcsExternalPesticideResolver';

interface IcsEvidenceAndDecisionColProps {
  log: FarmingLog;
  currentUserId?: string;
  isSeasonReadOnly: boolean;
  canReview: boolean;
  dismissedChecks: string[];
  onApprove: (log: FarmingLog, notes?: string, dismissedChecks?: string[]) => Promise<void>;
  onReject: (log: FarmingLog, reason: string) => Promise<void>;
  onRefresh: () => void;
  focusRejectSignal?: number;
  zoomTriggerSignal?: number;
  approveTriggerSignal?: number;
}

const RED_EXCEPTION_CHIPS = [
  'Đã kiểm tra thực địa & xác nhận sai số GPS do sóng yếu nhà màng',
  'Đã gọi xác minh trực tiếp với xã viên & ghi nhận lấy mẫu KCS',
  'Đã đối chiếu sổ xuất kho, chứng cứ thực tế hợp lệ',
];

function buildContextRejectChips(checks: PrecheckCriterion[]): string[] {
  const chips: string[] = [];
  const failedCodes = new Set(
    checks.filter((c) => c.status === 'FAIL' || c.status === 'WARN').map((c) => c.code)
  );

  if (failedCodes.has('photo_evidence')) {
    chips.push('Ảnh chụp hiện trường bị trùng / mờ hoặc thiếu nhãn bao bì — đề nghị chụp mới tại vườn');
  }
  if (failedCodes.has('gps_boundary')) {
    chips.push('Tọa độ GPS bấm nhật ký lệch xa ranh giới thửa đất — đề nghị xác nhận lại vị trí thực tế');
  }
  if (failedCodes.has('dosage_sanity') || failedCodes.has('stock_quota_reconciliation')) {
    chips.push('Sai đơn vị / liều lượng pha bình hoặc vượt mức phiếu xuất kho — kiểm tra lại sổ kho');
  }
  if (failedCodes.has('material_identity')) {
    chips.push('Thuốc/vật tư mua ngoài thiếu ảnh rõ tên hoạt chất & hạn dùng trên bao bì');
  }
  if (failedCodes.has('timestamp_grace')) {
    chips.push('Nhật ký ghi lùi quá hạn quy chế HTX mà chưa có giải trình lý do');
  }

  if (chips.length === 0) {
    chips.push('Ảnh chụp hiện trường chưa rõ đối tượng/công việc, đề nghị chụp bổ sung');
    chips.push('Nội dung ghi chép còn thiếu thông tin kỹ thuật, cần xã viên bổ sung');
  }

  return chips.slice(0, 4);
}

export const IcsEvidenceAndDecisionCol: React.FC<IcsEvidenceAndDecisionColProps> = ({
  log,
  currentUserId,
  isSeasonReadOnly,
  canReview,
  dismissedChecks,
  onApprove,
  onReject,
  onRefresh,
  focusRejectSignal = 0,
  zoomTriggerSignal = 0,
  approveTriggerSignal = 0,
}) => {
  const { showToast } = useToast();
  const rejectInputRef = useRef<HTMLInputElement | null>(null);

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [rejectDraft, setRejectDraft] = useState('');
  const [redApproveReason, setRedApproveReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [externalCheckState, setExternalCheckState] = useState({
    labelVerified: false,
    sourceVerified: false,
    requireKcsSampling: Boolean(log.requires_kcs_lab),
  });

  const photos = useMemo(
    () => resolveFarmingLogPhotoUrls(log),
    [log.attachments, log.attachment_reference]
  );

  useEffect(() => {
    setActivePhotoIdx(0);
    setLightboxIdx(null);
    setRejectDraft('');
    setRedApproveReason('');
    setExternalCheckState({
      labelVerified: false,
      sourceVerified: false,
      requireKcsSampling: Boolean(log.requires_kcs_lab),
    });
  }, [log.id]);

  useEffect(() => {
    if (focusRejectSignal > 0) {
      rejectInputRef.current?.focus();
    }
  }, [focusRejectSignal]);

  useEffect(() => {
    if (zoomTriggerSignal > 0 && photos.length > 0) {
      setLightboxIdx((prev) => (prev === null ? activePhotoIdx : null));
    }
  }, [zoomTriggerSignal, photos.length, activePhotoIdx]);

  const statusUpper = (log.status || 'SUBMITTED').toUpperCase();
  const isSelfCreated = Boolean(currentUserId && log.performed_by && log.performed_by === currentUserId);
  const checks = log.precheck_results?.checks || [];
  const failChecks = checks.filter((c) => c.status === 'FAIL');
  const dismissedFailChecks = failChecks.filter((c) => dismissedChecks.includes(c.code));
  const needsRedOverrideNote =
    (log.ics_risk_tier === 'RED' && failChecks.length > 0) ||
    dismissedFailChecks.length > 0 ||
    log.compatibility_status === 'CRITICAL_CONFLICT';

  const contextRejectChips = useMemo(() => buildContextRejectChips(checks), [checks]);

  const unknownItems = (log.items || []).filter(
    (it) => it.is_unknown_material || (it.is_external_purchase && !it.ingredient_id)
  );
  const hasExternalPurchase =
    Boolean(log.is_external_purchase) || (log.items || []).some((it) => it.is_external_purchase);

  const handleApproveClick = async () => {
    if (!canReview || isSeasonReadOnly || isSelfCreated || submitting) return;

    if (unknownItems.length > 0 && !dismissedChecks.includes('material_identity')) {
      showToast(
        'Phiếu có thuốc mua ngoài chưa chuẩn hóa: hãy Chuẩn hóa/Gắn hoạt chất ở trên hoặc bấm Từ chối nếu thiếu thông tin.',
        'warning'
      );
      return;
    }

    if (
      hasExternalPurchase &&
      (!externalCheckState.labelVerified || !externalCheckState.sourceVerified) &&
      !dismissedChecks.includes('material_identity')
    ) {
      showToast(
        'Vui lòng tick xác nhận đã soi ảnh nhãn bao bì & nguồn thuốc mua ngoài trước khi Phê chuẩn.',
        'warning'
      );
      return;
    }

    const effectiveDismissed = [...dismissedChecks];
    if (
      hasExternalPurchase &&
      externalCheckState.labelVerified &&
      externalCheckState.sourceVerified &&
      !effectiveDismissed.includes('material_identity')
    ) {
      effectiveDismissed.push('material_identity');
    }

    const noteParts: string[] = [];
    if (needsRedOverrideNote) {
      if (redApproveReason.trim().length < 5) {
        showToast(
          dismissedFailChecks.length > 0
            ? 'Đã bác bỏ lỗi mức Đỏ (FAIL): Vui lòng nhập lý do xác minh cụ thể (≥5 ký tự) trước khi Phê chuẩn.'
            : 'Phiếu Luồng Đỏ có lỗi FAIL: Vui lòng chọn hoặc nhập lý do duyệt ngoại lệ (≥5 ký tự).',
          'warning'
        );
        return;
      }
      if (effectiveDismissed.length > 0) {
        noteParts.push(`[Bác bỏ cảnh báo: ${effectiveDismissed.join(', ')}]`);
      }
      noteParts.push(`[Duyệt ngoại lệ Luồng Đỏ] ${redApproveReason.trim()}`);
    }
    if (hasExternalPurchase && externalCheckState.labelVerified && externalCheckState.sourceVerified) {
      noteParts.push(
        externalCheckState.requireKcsSampling
          ? '[Đã đối soát thuốc mua ngoài] Nhãn bao bì & nguồn đại lý hợp lệ • Đề nghị lấy mẫu KCS sau phun'
          : '[Đã đối soát thuốc mua ngoài] Nhãn bao bì & nguồn đại lý hợp lệ'
      );
    } else if (effectiveDismissed.length > 0 && !needsRedOverrideNote) {
      noteParts.push(`[Bác bỏ cảnh báo giả: ${effectiveDismissed.join(', ')}] Đã kiểm tra thực tế đạt chuẩn VietGAP`);
    }

    const finalNote = noteParts.join(' | ');

    try {
      setSubmitting(true);
      await onApprove(log, finalNote || undefined, effectiveDismissed);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (approveTriggerSignal > 0 && statusUpper === 'SUBMITTED') {
      void handleApproveClick();
    }
  }, [approveTriggerSignal]);

  const handleRejectClick = async () => {
    if (!canReview || isSeasonReadOnly || submitting) return;
    if (rejectDraft.trim().length < 5) {
      showToast('Vui lòng chọn chip lý do hoặc nhập lý do từ chối tối thiểu 5 ký tự.', 'warning');
      rejectInputRef.current?.focus();
      return;
    }
    try {
      setSubmitting(true);
      await onReject(log, rejectDraft.trim());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Vùng 3 */}
      <div className="text-[11px] font-black uppercase tracking-wider text-slate-800 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5">
          <Camera className="w-4 h-4 text-emerald-700" />
          <span>3. Ảnh chứng cứ &amp; Quyết định</span>
        </span>
        {photos.length > 0 && (
          <span className="text-[10px] font-semibold text-slate-500 normal-case">
            {activePhotoIdx + 1}/{photos.length} ảnh (Z để zoom)
          </span>
        )}
      </div>

      {/* Khung ảnh lớn 220px đọc rõ nhãn vỏ chai ngay tại chỗ */}
      {photos.length > 0 ? (
        <div className="space-y-2">
          <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-900 h-[215px]">
            <img
              src={photos[activePhotoIdx] || photos[0]}
              alt={`Ảnh chứng cứ ${activePhotoIdx + 1}`}
              onClick={() => setLightboxIdx(activePhotoIdx)}
              className="w-full h-full object-contain cursor-zoom-in"
            />
            <button
              type="button"
              onClick={() => setLightboxIdx(activePhotoIdx)}
              className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer backdrop-blur-xs"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span>Phóng to</span>
            </button>
          </div>
          {photos.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {photos.map((src, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition ${
                    idx === activePhotoIdx ? 'border-emerald-600 ring-2 ring-emerald-200' : 'border-slate-200 opacity-75'
                  }`}
                >
                  <img src={src} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="h-[110px] rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400 text-[11px] gap-1">
          <Camera className="w-5 h-5" />
          <span>Không đính kèm ảnh hiện trường</span>
        </div>
      )}

      {/* Xử lý & đối soát thuốc mua ngoài HTX */}
      <IcsExternalPesticideResolver
        log={log}
        canReview={canReview}
        isSeasonReadOnly={isSeasonReadOnly}
        externalState={externalCheckState}
        onChangeExternalState={setExternalCheckState}
        onResolved={onRefresh}
      />

      {/* Khu vực Phê chuẩn / Từ chối */}
      {!isSeasonReadOnly && canReview && statusUpper !== 'VOIDED' && statusUpper !== 'VERIFIED' && (
        <div className="pt-2 border-t border-slate-200 space-y-2.5">
          {isSelfCreated && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] font-bold flex items-start gap-1.5">
              <UserX className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Phân tách trách nhiệm (SoD): Bạn là người ghi nhật ký này nên không thể tự phê chuẩn.
              </span>
            </div>
          )}

          {needsRedOverrideNote && !isSelfCreated && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 space-y-1.5 text-[10.5px]">
              <div className="font-black text-rose-900 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>Lý do duyệt ngoại lệ Luồng Đỏ (nếu vẫn Phê chuẩn):</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {RED_EXCEPTION_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRedApproveReason(chip)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer text-left ${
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
                placeholder="Ghi lý do xác nhận duyệt ngoại lệ..."
                className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-[11px]"
              />
            </div>
          )}

          {/* Smart Context-Aware Reject Chips */}
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-bold text-slate-600">
              Chọn nhanh lý do trả về xã viên (tạo theo lỗi chưa pass):
            </div>
            <div className="flex flex-wrap gap-1">
              {contextRejectChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setRejectDraft(chip)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border text-left transition cursor-pointer ${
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
              ref={rejectInputRef}
              type="text"
              value={rejectDraft}
              onChange={(e) => setRejectDraft(e.target.value)}
              placeholder="Hoặc nhập lý do từ chối cụ thể (phím R)..."
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={handleRejectClick}
              className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
              <span>Từ chối</span>
            </button>

            <button
              type="button"
              disabled={submitting || isSelfCreated}
              onClick={handleApproveClick}
              className="px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-[11px] shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Phê chuẩn phiếu này và tự mở dòng chờ kế tiếp (Phím A)"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>Phê chuẩn &amp; Tiếp</span>
            </button>
          </div>
        </div>
      )}

      <FieldPhotoLightbox
        photos={photos}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        title={`Ảnh minh chứng — Thửa ${log.plot_code || ''}`}
      />
    </div>
  );
};
