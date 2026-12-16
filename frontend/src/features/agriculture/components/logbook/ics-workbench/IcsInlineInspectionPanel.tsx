import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Eye,
  FilePlus2,
  History,
  Lock,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import {
  formatRevisionFieldLabel,
  formatRevisionValue,
  formatVietnamDate,
} from '../../field/fieldActivityConfig';
import { FarmingLogContentSnapshot } from '../FarmingLogContentSnapshot';
import { IcsFailedChecksDiffCol } from './IcsFailedChecksDiffCol';
import { IcsEvidenceAndDecisionCol } from './IcsEvidenceAndDecisionCol';

interface IcsInlineInspectionPanelProps {
  log: FarmingLog;
  currentUserId?: string;
  isSeasonReadOnly: boolean;
  canReview: boolean;
  onApprove: (log: FarmingLog, notes?: string, dismissedChecks?: string[]) => Promise<void>;
  onReject: (log: FarmingLog, reason: string) => Promise<void>;
  onSelectPhoto: (url: string) => void;
  onOpenDetailModal: (log: FarmingLog) => void;
  onOpenEditModal: (log: FarmingLog) => void;
  onOpenDeleteModal: (log: FarmingLog) => void;
  onUnverifyLog: (log: FarmingLog) => void;
  onCorrectOrVoidLog: (log: FarmingLog) => void;
  onOpenAmendmentModal: (log: FarmingLog) => void;
  onRefresh: () => void;
  focusRejectSignal?: number;
  zoomTriggerSignal?: number;
  approveTriggerSignal?: number;
}

export const IcsInlineInspectionPanel: React.FC<IcsInlineInspectionPanelProps> = ({
  log,
  currentUserId,
  isSeasonReadOnly,
  canReview,
  onApprove,
  onReject,
  onSelectPhoto,
  onOpenDetailModal,
  onOpenEditModal,
  onOpenDeleteModal,
  onUnverifyLog,
  onCorrectOrVoidLog,
  onOpenAmendmentModal,
  onRefresh,
  focusRejectSignal,
  zoomTriggerSignal,
  approveTriggerSignal,
}) => {
  const [dismissedChecks, setDismissedChecks] = useState<string[]>([]);

  useEffect(() => {
    setDismissedChecks(log.ics_review_metadata?.dismissed_checks || []);
  }, [log.id]);

  const toggleDismissCheck = (code: string) => {
    setDismissedChecks((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const statusUpper = (log.status || 'SUBMITTED').toUpperCase();
  const isVoided = statusUpper === 'VOIDED';

  return (
    <div className="p-4 bg-gradient-to-b from-slate-50 to-white border-t border-b border-emerald-200 space-y-3 animate-fade-in">
      {/* 3-Zone Horizontal Inspection Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* VÙNG 1: ĐIỂM CHƯA PASS & ĐỐI CHIẾU THỊ GIÁC */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <IcsFailedChecksDiffCol
            log={log}
            dismissedChecks={dismissedChecks}
            onToggleDismissCheck={toggleDismissCheck}
            onSelectPhoto={onSelectPhoto}
            canReview={canReview && !isSeasonReadOnly}
          />
        </div>

        {/* VÙNG 2: NỘI DUNG NHẬT KÝ ĐẦY ĐỦ 1:1 NGOÀI ĐỒNG + LỊCH SỬ BẤT BIẾN */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
          <div className="text-[11px] font-black uppercase tracking-wider text-slate-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-emerald-700" />
              <span>2. Nội dung xã viên ghi ngoài đồng</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenDetailModal(log)}
              className="text-[10.5px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer normal-case"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Xem toàn bộ phiếu</span>
            </button>
          </div>

          <FarmingLogContentSnapshot
            log={log}
            compact
            showHeader={false}
            hidePhotos
            idPrefix={`inline-${log.id}`}
            onSelectPhotoExternal={onSelectPhoto}
          />

          {/* Trạng thái đã xử lý / Lý do từ chối / Lịch sử sửa / Đính chính / SHA-256 */}
          {(statusUpper !== 'SUBMITTED' ||
            (log.revisions && log.revisions.length > 0) ||
            (log.amendments && log.amendments.length > 0) ||
            log.hash_sha256) && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
              {statusUpper === 'VERIFIED' && (
                <div className="text-emerald-900 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Đã thẩm định bởi {log.verifier_name || 'Kỹ sư ICS'} ({formatVietnamDate(log.verified_at)})
                  </span>
                </div>
              )}

              {statusUpper === 'REJECTED' && log.rejection_reason && (
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 break-words whitespace-normal">
                  <strong>Lý do từ chối:</strong> {log.rejection_reason}
                </div>
              )}

              {isVoided && (
                <div className="p-2 rounded-lg bg-slate-200/70 border border-slate-300 text-slate-800 break-words whitespace-normal">
                  <strong>Đã hủy mềm (VOID):</strong> {log.void_reason || 'Không ghi nhận'}
                </div>
              )}

              {log.revisions && log.revisions.length > 0 && (
                <div className="space-y-1">
                  <div className="font-black text-indigo-900 flex items-center gap-1">
                    <History className="w-3.5 h-3.5" />
                    <span>Lịch sử sửa giải trình ({log.revisions.length})</span>
                  </div>
                  {log.revisions.slice(0, 2).map((rev) => (
                    <div key={rev.id} className="p-1.5 rounded bg-white border border-indigo-100 text-[10.5px]">
                      <div className="font-bold text-indigo-900">
                        v{rev.version_no}: {rev.correction_reason}
                      </div>
                      {Object.entries(rev.diff_summary || {})
                        .slice(0, 3)
                        .map(([field, diff]) => (
                          <div key={field} className="text-slate-600 break-words">
                            <strong>{formatRevisionFieldLabel(field)}:</strong>{' '}
                            <span className="line-through text-rose-600">
                              {formatRevisionValue(field, diff.before)}
                            </span>{' '}
                            &rarr;{' '}
                            <span className="text-emerald-700 font-bold">
                              {formatRevisionValue(field, diff.after)}
                            </span>
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              )}

              {log.amendments && log.amendments.length > 0 && (
                <div className="text-purple-900 font-bold flex items-center gap-1">
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Có {log.amendments.length} bút toán đính chính bất biến (xem chi tiết).</span>
                </div>
              )}

              {log.hash_sha256 && (
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-800">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span className="truncate" title={log.hash_sha256}>
                    SHA-256: {log.hash_sha256}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Thao tác quản trị vòng đời bổ sung */}
          {!isSeasonReadOnly && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 text-[10.5px]">
              {!isVoided && (statusUpper === 'REJECTED' || statusUpper === 'SUBMITTED') && (
                <>
                  <button
                    type="button"
                    onClick={() => onCorrectOrVoidLog(log)}
                    className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3 h-3" />
                    <span>Sửa &amp; Giải trình / Void</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenEditModal(log)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Sửa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDeleteModal(log)}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Xóa</span>
                  </button>
                </>
              )}

              {statusUpper === 'VERIFIED' && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAmendmentModal(log)}
                    className="px-2.5 py-1 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FilePlus2 className="w-3 h-3" />
                    <span>Lập Bút toán Đính chính</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnverifyLog(log)}
                    className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Thu hồi thẩm định</span>
                  </button>
                </>
              )}

              {isVoided && (
                <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
                  <Ban className="w-3.5 h-3.5" /> Bản ghi đã hủy mềm bảo toàn kiểm toán
                </span>
              )}
            </div>
          )}
        </div>

        {/* VÙNG 3: ẢNH CHỨNG CỨ CỠ LỚN & QUYẾT ĐỊNH */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <IcsEvidenceAndDecisionCol
            log={log}
            currentUserId={currentUserId}
            isSeasonReadOnly={isSeasonReadOnly}
            canReview={canReview}
            dismissedChecks={dismissedChecks}
            onApprove={onApprove}
            onReject={onReject}
            onRefresh={onRefresh}
            focusRejectSignal={focusRejectSignal}
            zoomTriggerSignal={zoomTriggerSignal}
            approveTriggerSignal={approveTriggerSignal}
          />
        </div>
      </div>
    </div>
  );
};
