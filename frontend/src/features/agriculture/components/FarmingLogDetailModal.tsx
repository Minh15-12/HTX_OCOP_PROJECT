import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldAlert,
  CheckCircle,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock,
  Ban,
  FilePlus2,
  History,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import {
  formatRevisionFieldLabel,
  formatRevisionValue,
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from './field/fieldActivityConfig';
import { FarmingLogContentSnapshot } from './logbook/FarmingLogContentSnapshot';

interface FarmingLogDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: FarmingLog | null;
  onEdit?: (log: FarmingLog) => void;
  onDelete?: (log: FarmingLog) => void;
  onVerify?: (log: FarmingLog, customNotes?: string) => Promise<void> | void;
  onReject?: (log: FarmingLog) => void;
  onCorrectOrVoid?: (log: FarmingLog) => void;
  onAmend?: (log: FarmingLog) => void;
}

const RED_EXCEPTION_APPROVE_CHIPS = [
  'Đã kiểm tra thực địa & xác nhận sai số GPS do sóng yếu trong nhà màng',
  'Đã gọi xác minh trực tiếp với xã viên & ghi nhận mở lấy mẫu KCS',
  'Đã đối chiếu sổ xuất kho, chứng cứ thực tế hợp lệ',
];

function getAnchorForDetailCode(code: string): string {
  switch (code) {
    case 'photo_evidence':
      return 'detail-section-photos';
    case 'gps_boundary':
      return 'detail-section-gps';
    case 'timestamp_grace':
      return 'detail-section-description';
    default:
      return 'detail-section-materials';
  }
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
  const [showAllChecks, setShowAllChecks] = useState(false);
  const [redApproveOpen, setRedApproveOpen] = useState(false);
  const [redApproveReason, setRedApproveReason] = useState('');
  const [redApproveErr, setRedApproveErr] = useState<string | null>(null);

  useEffect(() => {
    setShowAllChecks(false);
    setRedApproveOpen(false);
    setRedApproveReason('');
    setRedApproveErr(null);
  }, [log?.id, isOpen]);

  if (!isOpen || !log) return null;

  const actMeta = ACTIVITY_TYPES_META[log.activity_type] || {
    label: log.activity_type,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const friendlyActLabel = getActivityFriendlyLabel(log.activity_type, actMeta.label);
  const actIcon = getActivityIcon(log.activity_type);

  const statusUpper = (log.status || 'SUBMITTED').toUpperCase();
  const isVoided = statusUpper === 'VOIDED';
  const riskTier = log.ics_risk_tier || 'GREEN';
  const isRedTier = riskTier === 'RED';
  const checks = log.precheck_results?.checks || [];
  const flaggedChecks = checks.filter((c) => c.status === 'FAIL' || c.status === 'WARN');

  const scrollToDetailSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleClickVerify = async () => {
    if (!onVerify) return;
    if (isRedTier) {
      if (!redApproveOpen) {
        setRedApproveOpen(true);
        setRedApproveErr(null);
        return;
      }
      if (redApproveReason.trim().length < 8) {
        setRedApproveErr('Phiếu Luồng Đỏ bắt buộc nhập lý do xác nhận duyệt ngoại lệ (tối thiểu 8 ký tự).');
        return;
      }
      await onVerify(log, `[Duyệt ngoại lệ Luồng Đỏ] ${redApproveReason.trim()}`);
      onClose();
      return;
    }
    await onVerify(log);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in text-[13px]">
      <div className="relative w-full max-w-3xl max-h-[92vh] bg-white rounded-3xl shadow-2xl border border-slate-100 flex flex-col overflow-hidden">
        {/* Header đồng bộ 9 hoạt động ngoài đồng */}
        <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 via-white to-slate-50 flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-black text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                {log.log_code || log.plot_code || 'Nhật ký'}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${actMeta.badgeClass}`}
              >
                <span>{actIcon}</span>
                <span>{friendlyActLabel}</span>
              </span>
              {isVoided ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-200 text-slate-800 border border-slate-300 line-through">
                  <Ban className="w-3 h-3" /> Đã hủy (VOIDED)
                </span>
              ) : statusUpper === 'VERIFIED' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-300">
                  <CheckCircle className="w-3 h-3 text-emerald-600" /> Đã thẩm định VietGAP
                </span>
              ) : statusUpper === 'REJECTED' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-50 text-rose-800 border border-rose-300">
                  <AlertTriangle className="w-3 h-3 text-rose-600" /> Bị từ chối / Cần sửa
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-300">
                  <Clock className="w-3 h-3 text-amber-600" /> Chờ thẩm định ICS
                </span>
              )}
              {!isVoided && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-black border ${
                    riskTier === 'RED'
                      ? 'bg-rose-100 text-rose-900 border-rose-300'
                      : riskTier === 'YELLOW'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {riskTier === 'RED' ? 'Luồng Đỏ' : riskTier === 'YELLOW' ? 'Luồng Vàng' : 'Luồng Xanh'}
                </span>
              )}
            </div>
            <h3 className="text-base font-black text-slate-900">
              Phiếu Nhật Ký Canh Tác Ngoài Đồng — Thửa {log.plot_code || '—'}
            </h3>
            <p className="text-[11px] text-slate-500">
              {activeCooperative?.legal_name || activeCooperative?.short_name || 'Hợp tác xã'} • Chuẩn VietGAP TCVN 11892-1:2017 &amp; TCVN 12850:2019
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onEdit && statusUpper !== 'VERIFIED' && !isVoided && (
              <button
                type="button"
                onClick={() => onEdit(log)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Chỉnh sửa
              </button>
            )}
            {onDelete && statusUpper !== 'VERIFIED' && !isVoided && (
              <button
                type="button"
                onClick={() => onDelete(log)}
                className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
              >
                Xóa
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
              aria-label="Đóng chi tiết nhật ký"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: Thống nhất 1:1 với Phiếu Nhật Ký Chuẩn Ngoài Đồng + Dải gợi ý sàng lọc gọn */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Dải gợi ý sàng lọc gọn (giống hệt Soát Nhanh 2 Cột) */}
          {checks.length > 0 && (
            <div
              className={`p-3 rounded-2xl border space-y-2 text-xs ${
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
                      <span>Gợi ý sàng lọc tự động — Cần kỹ sư soi trực tiếp {flaggedChecks.length} điểm:</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Sàng lọc tự động: Đạt tiêu chí cơ bản — Kỹ sư đọc trực tiếp nội dung phiếu bên dưới.</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllChecks((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold underline cursor-pointer shrink-0"
                >
                  <span>{showAllChecks ? 'Thu gọn tiêu chí' : `Xem đủ ${checks.length} tiêu chí`}</span>
                  {showAllChecks ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {flaggedChecks.length > 0 && (
                <div className="space-y-1.5">
                  {flaggedChecks.map((chk) => (
                    <button
                      key={chk.code}
                      type="button"
                      onClick={() => scrollToDetailSection(getAnchorForDetailCode(chk.code))}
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

              {showAllChecks && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-current/15">
                  {checks.map((ck) => (
                    <div
                      key={ck.code}
                      className={`p-2 rounded-xl border text-[11px] bg-white/90 ${
                        ck.status === 'FAIL'
                          ? 'border-rose-300 text-rose-950'
                          : ck.status === 'WARN'
                          ? 'border-amber-300 text-amber-950'
                          : 'border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <div className="font-black flex items-center justify-between gap-1">
                        <span>{ck.label}</span>
                        <span className="font-mono text-[10px]">{ck.status}</span>
                      </div>
                      <p className="mt-0.5 opacity-90 break-words whitespace-normal">{ck.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PHIẾU NHẬT KÝ CHUẨN 4 PHẦN 1:1 GIỐNG NGOÀI ĐỒNG */}
          <FarmingLogContentSnapshot log={log} showHeader idPrefix="detail-section" />

          {/* Hồ sơ Kiểm toán ICS, Lịch sử sửa đổi, Đính chính & SHA-256 */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3 text-xs">
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-600" />
              Hồ Sơ Thẩm Định ICS, Lịch Sử Giải Trình &amp; Chuỗi Băm SHA-256
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-slate-400 block text-[11px]">Trạng thái thẩm định:</span>
                <span className="font-bold text-slate-900">
                  {isVoided
                    ? 'Đã hủy mềm (VOIDED — Không tính vào tồn kho/PHI)'
                    : statusUpper === 'VERIFIED'
                    ? 'Đã thẩm định hợp chuẩn VietGAP'
                    : statusUpper === 'REJECTED'
                    ? 'Bị từ chối thẩm định / Đã gửi về nông dân sửa'
                    : 'Chờ Kỹ sư ICS trực tiếp kiểm duyệt'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Người thẩm định:</span>
                <span className="font-semibold text-slate-800">
                  {log.verifier_name || (statusUpper === 'VERIFIED' ? 'Tổ trưởng Kỹ thuật ICS' : 'Chưa thẩm định')}
                </span>
              </div>

              {isVoided && (
                <div className="sm:col-span-2 p-3 bg-slate-200/70 rounded-xl border border-slate-300 text-slate-900">
                  <strong className="font-bold flex items-center gap-1">
                    <Ban className="w-3.5 h-3.5 text-slate-700" /> Lý do hủy mềm (VOID):
                  </strong>
                  <p className="mt-1 font-medium break-words whitespace-normal">{log.void_reason || 'Không ghi nhận'}</p>
                  {(log.voided_by_name || log.voided_at) && (
                    <span className="block text-[10.5px] text-slate-600 mt-1">
                      Hủy bởi: {log.voided_by_name || 'Cán bộ HTX'} {log.voided_at ? `• ${log.voided_at}` : ''}
                    </span>
                  )}
                </div>
              )}

              {log.rejection_reason && (
                <div className="sm:col-span-2 p-3 bg-rose-50 rounded-xl border border-rose-200 text-rose-900">
                  <strong className="font-bold">Lý do từ chối / Yêu cầu giải trình:</strong>
                  <p className="mt-1 font-medium break-words whitespace-normal">{log.rejection_reason}</p>
                </div>
              )}

              {Array.isArray(log.revisions) && log.revisions.length > 0 && (
                <div className="sm:col-span-2 p-3 bg-indigo-50/70 rounded-xl border border-indigo-200 space-y-2">
                  <div className="font-black text-indigo-950 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Lịch sử chỉnh sửa &amp; giải trình ({log.revisions.length} phiên bản)</span>
                  </div>
                  {log.revisions.map((rev) => (
                    <div key={rev.id} className="p-2.5 rounded-lg bg-white border border-indigo-100 space-y-1 text-[11px]">
                      <div className="font-bold text-indigo-900">
                        Phiên bản v{rev.version_no} • {rev.corrector_name || 'Xã viên'} • Lý do: {rev.correction_reason}
                      </div>
                      {Object.entries(rev.diff_summary || {}).map(([field, diff]) => (
                        <div key={field} className="text-slate-600 break-words whitespace-normal">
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

              {Array.isArray(log.amendments) && log.amendments.length > 0 && (
                <div className="sm:col-span-2 p-3 bg-purple-50/80 rounded-xl border border-purple-200 space-y-2">
                  <div className="font-black text-purple-950 flex items-center gap-1.5">
                    <FilePlus2 className="w-3.5 h-3.5 text-purple-700" />
                    <span>Bút toán đính chính bổ sung bất biến ({log.amendments.length})</span>
                  </div>
                  {log.amendments.map((am) => (
                    <div key={am.id} className="p-2.5 rounded-lg bg-white border border-purple-100 space-y-1 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-1 font-bold text-purple-900">
                        <span>Loại: {am.amendment_type}</span>
                        {am.phi_impact_detected && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-black">
                            ⚠ Ảnh hưởng PHI ({am.triggered_recall_lot_ids?.length || 0} lô cần kiểm tra)
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 break-words whitespace-normal">Lý do: {am.reason}</p>
                      <div className="text-[10px] text-slate-500">
                        Lập bởi: {am.creator_name || 'Cán bộ ICS'} • Ngày: {formatVietnamDate(am.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {log.hash_sha256 && (
                <div className="sm:col-span-2">
                  <span className="text-slate-400 block text-[10.5px]">Mã băm SHA-256 bảo chứng toàn vẹn:</span>
                  <code className="font-mono text-[11px] text-emerald-800 break-all select-all block bg-white p-1.5 rounded border border-slate-200">
                    {log.hash_sha256}
                  </code>
                </div>
              )}
            </div>
          </div>

          {/* Chốt xác nhận duyệt ngoại lệ nếu là Luồng Đỏ */}
          {redApproveOpen && isRedTier && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-400 space-y-2 text-xs">
              <div className="font-black text-rose-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Xác nhận duyệt ngoại lệ Luồng Đỏ (bắt buộc nhập lý do):</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RED_EXCEPTION_APPROVE_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setRedApproveReason(chip);
                      setRedApproveErr(null);
                    }}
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
                onChange={(e) => {
                  setRedApproveReason(e.target.value);
                  setRedApproveErr(null);
                }}
                placeholder="Nhập lý do xác minh thực tế cho phép duyệt phiếu Luồng Đỏ này..."
                className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-medium"
              />
              {redApproveErr && <p className="text-rose-700 font-bold text-[11px]">{redApproveErr}</p>}
            </div>
          )}
        </div>

        {/* Footer with ICS Actions */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {onVerify && !isVoided && statusUpper !== 'VERIFIED' && (
              <button
                type="button"
                onClick={handleClickVerify}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isRedTier && redApproveOpen
                    ? 'Xác nhận Duyệt ngoại lệ Luồng Đỏ'
                    : isRedTier
                    ? 'Phê chuẩn VietGAP (Luồng Đỏ)'
                    : 'Phê chuẩn VietGAP'}
                </span>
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
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-sm transition active:scale-95 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
