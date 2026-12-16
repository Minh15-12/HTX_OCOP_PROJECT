import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  UserX,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type { FarmingLog, PrecheckCriterion } from '@/types/agriculture';
import { promoteIngredientToCoopDictionary } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FieldPhotoLightbox } from '../../field/FieldPhotoLightbox';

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
  const [promotingItemId, setPromotingItemId] = useState<string | null>(null);
  const [promotePhi, setPromotePhi] = useState<number>(7);

  const photos = useMemo(() => {
    const attUrls = (log.attachments || []).map((a) => a.url).filter((u): u is string => Boolean(u));
    if (attUrls.length > 0) return attUrls;
    return Array.isArray(log.attachment_reference) ? log.attachment_reference.filter(Boolean) : [];
  }, [log.attachments, log.attachment_reference]);

  useEffect(() => {
    setActivePhotoIdx(0);
    setLightboxIdx(null);
    setRejectDraft('');
    setRedApproveReason('');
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
  const remainingFailChecks = checks.filter((c) => c.status === 'FAIL' && !dismissedChecks.includes(c.code));
  const needsRedOverrideNote =
    (log.ics_risk_tier === 'RED' && remainingFailChecks.length > 0) ||
    log.compatibility_status === 'CRITICAL_CONFLICT';

  const contextRejectChips = useMemo(() => buildContextRejectChips(checks), [checks]);

  const handleApproveClick = async () => {
    if (!canReview || isSeasonReadOnly || isSelfCreated || submitting) return;

    let finalNote = '';
    if (needsRedOverrideNote) {
      if (redApproveReason.trim().length < 5) {
        showToast(
          'Phiếu vẫn còn lỗi Luồng Đỏ chưa bác bỏ: Vui lòng chọn hoặc nhập lý do duyệt ngoại lệ (≥5 ký tự).',
          'warning'
        );
        return;
      }
      finalNote = `[Duyệt ngoại lệ Luồng Đỏ] ${redApproveReason.trim()}`;
    } else if (dismissedChecks.length > 0) {
      finalNote = `[Bác bỏ cảnh báo giả: ${dismissedChecks.join(', ')}] Đã kiểm tra thực tế đạt chuẩn VietGAP`;
    }

    try {
      setSubmitting(true);
      await onApprove(log, finalNote || undefined, dismissedChecks);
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
      onRefresh();
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể chuẩn hóa thuốc mới.', 'error');
    } finally {
      setPromotingItemId(null);
    }
  };

  const unknownItems = (log.items || []).filter(
    (it) => it.is_unknown_material || (it.is_external_purchase && !it.ingredient_id)
  );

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

      {/* Chuẩn hóa thuốc mới mua ngoài */}
      {canReview && unknownItems.length > 0 && !isSeasonReadOnly && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 space-y-1.5 text-[11px]">
          <div className="font-black text-amber-950 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-700" />
              <span>Chuẩn hóa thuốc mới vào Từ điển HTX</span>
            </span>
            <label className="inline-flex items-center gap-1 font-bold text-[10px]">
              PHI:
              <input
                type="number"
                min={0}
                max={90}
                value={promotePhi}
                onChange={(e) => setPromotePhi(parseInt(e.target.value, 10) || 0)}
                className="w-12 rounded border border-amber-300 bg-white px-1.5 py-0.5 font-mono"
              />
              ngày
            </label>
          </div>
          {unknownItems.map((it, i) => (
            <div key={i} className="flex items-center justify-between gap-2 bg-white p-1.5 rounded-lg border border-amber-200">
              <span className="font-bold text-slate-800 truncate">{it.material_name}</span>
              <button
                type="button"
                disabled={promotingItemId === (it.id || it.material_name)}
                onClick={() => handlePromoteUnknown(it.id, it.material_name, it.active_ingredient)}
                className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-black text-[10px] shrink-0 cursor-pointer disabled:opacity-50"
              >
                {promotingItemId === (it.id || it.material_name) ? 'Đang lưu...' : '+ Chuẩn hóa'}
              </button>
            </div>
          ))}
        </div>
      )}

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
