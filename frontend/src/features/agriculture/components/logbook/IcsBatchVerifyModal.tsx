import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  CheckCheck,
  ShieldCheck,
  MapPin,
  Loader2,
  AlertTriangle,
  Eye,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { FarmingLog, IcsPolicyConfig } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { batchVerifyFarmingLogs, rejectFarmingLog } from '@/services/farmingLogApi';
import { fetchIcsPolicy } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import {
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from '../field/fieldActivityConfig';
import { FarmingLogContentSnapshot } from './FarmingLogContentSnapshot';

interface IcsBatchVerifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  greenPendingLogs: FarmingLog[];
  currentUserId?: string;
  onSuccess: () => void;
}

const BATCH_REJECT_CHIPS = [
  'Ảnh chụp hiện trường bị mờ hoặc không khớp công việc thực tế',
  'Nội dung ghi chép thiếu thông tin, cần nông dân bổ sung lại',
  'Sai ngày thực hiện hoặc sai thửa đất canh tác',
];

export const IcsBatchVerifyModal: React.FC<IcsBatchVerifyModalProps> = ({
  isOpen,
  onClose,
  greenPendingLogs,
  currentUserId,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [policy, setPolicy] = useState<IcsPolicyConfig | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [spotCheckedIds, setSpotCheckedIds] = useState<string[]>([]);
  const [rejectedInSessionIds, setRejectedInSessionIds] = useState<string[]>([]);
  const [expandedInspectId, setExpandedInspectId] = useState<string | null>(null);
  const [rejectingRowId, setRejectingRowId] = useState<string | null>(null);
  const [rowRejectReason, setRowRejectReason] = useState('');
  const [isRejectingRow, setIsRejectingRow] = useState(false);
  const [notes, setNotes] = useState('Đã trực tiếp mở kiểm tra mẫu đối chiếu Luồng Xanh hợp chuẩn VietGAP.');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasUserModifiedRef = useRef(false);

  const eligibleLogs = useMemo(() => {
    const maxBatch = policy?.batch_verify_max_size || 30;
    return greenPendingLogs
      .filter((l) => (!currentUserId || l.performed_by !== currentUserId) && !rejectedInSessionIds.includes(l.id))
      .slice(0, maxBatch);
  }, [greenPendingLogs, currentUserId, policy?.batch_verify_max_size, rejectedInSessionIds]);

  useEffect(() => {
    if (!isOpen) {
      hasUserModifiedRef.current = false;
      setSpotCheckedIds([]);
      setRejectedInSessionIds([]);
      setExpandedInspectId(null);
      setRejectingRowId(null);
      setRowRejectReason('');
      return;
    }
    setErrorMsg(null);
    void fetchIcsPolicy().then(setPolicy).catch(() => {});
  }, [isOpen]);

  // Human-in-the-loop: KHÔNG tự đánh dấu spotCheckedIds khi mở modal.
  useEffect(() => {
    if (!isOpen || hasUserModifiedRef.current) return;
    const allIds = eligibleLogs.map((l) => l.id);
    setSelectedIds(allIds);
    setSpotCheckedIds([]);
    setExpandedInspectId(null);
  }, [isOpen, eligibleLogs]);

  if (!isOpen) return null;

  const spotPercent = policy?.batch_spot_check_percent || 15;
  const requiredSpotCount =
    selectedIds.length > 0 ? Math.max(1, Math.ceil((selectedIds.length * spotPercent) / 100)) : 0;
  const validSpotCount = spotCheckedIds.filter((id) => selectedIds.includes(id)).length;
  const spotReady = validSpotCount >= requiredSpotCount && selectedIds.length > 0;

  const confirmSpotChecked = (id: string) => {
    hasUserModifiedRef.current = true;
    setSpotCheckedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setExpandedInspectId(null);
    setRejectingRowId(null);
    setRowRejectReason('');
  };

  const uncheckSpotChecked = (id: string) => {
    hasUserModifiedRef.current = true;
    setSpotCheckedIds((prev) => prev.filter((x) => x !== id));
  };

  const toggleSelect = (id: string) => {
    hasUserModifiedRef.current = true;
    setSelectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (!next.includes(id)) {
        setSpotCheckedIds((s) => s.filter((x) => x !== id));
        if (expandedInspectId === id) setExpandedInspectId(null);
      }
      return next;
    });
  };

  const handleRejectSingleFromBatch = async (log: FarmingLog) => {
    if (rowRejectReason.trim().length < 5) {
      setErrorMsg('Vui lòng chọn chip hoặc nhập lý do từ chối tối thiểu 5 ký tự để gửi về máy nông dân.');
      return;
    }
    setErrorMsg(null);
    try {
      setIsRejectingRow(true);
      await rejectFarmingLog(log.id, { rejection_reason: rowRejectReason.trim() });
      showToast(`Đã từ chối phiếu ${log.plot_code || ''} và gửi về máy nông dân sửa lại.`, 'success');
      hasUserModifiedRef.current = true;
      setRejectedInSessionIds((prev) => [...prev, log.id]);
      setSelectedIds((prev) => prev.filter((id) => id !== log.id));
      setSpotCheckedIds((prev) => prev.filter((id) => id !== log.id));
      setExpandedInspectId(null);
      setRejectingRowId(null);
      setRowRejectReason('');
      onSuccess();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể từ chối phiếu nhật ký này.');
    } finally {
      setIsRejectingRow(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    if (!spotReady) {
      setErrorMsg(
        `Bạn cần mở xem & xác nhận kiểm mẫu trực tiếp ít nhất ${requiredSpotCount} bản ghi (${spotPercent}%) trước khi ký duyệt lô.`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await batchVerifyFarmingLogs({
        log_ids: selectedIds,
        spot_checked_ids: spotCheckedIds.filter((id) => selectedIds.includes(id)),
        notes: notes.trim() || undefined,
      });
      showToast(`Đã ký duyệt hàng loạt ${res.verified_count} nhật ký Luồng Xanh thành công!`, 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể thực hiện duyệt hàng loạt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-emerald-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 bg-emerald-800 text-white flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <CheckCheck className="w-5 h-5 text-emerald-300" />
              <span>Duyệt Nhanh Có Kiểm Soát (Luồng Xanh)</span>
            </h3>
            <p className="text-[11px] text-emerald-100 mt-0.5 leading-relaxed">
              Thuật toán chỉ lọc sẵn các phiếu ít rủi ro (đạt tiêu chí cơ bản, trừ phiếu do chính bạn ghi) —{' '}
              <strong className="text-white">
                Kỹ sư bắt buộc mở xem trực tiếp nội dung &amp; ảnh mẫu đối chiếu (và có thể từ chối ngay nếu phát hiện sai sót)
              </strong>{' '}
              trước khi ký duyệt lô.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-emerald-900 cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div
            className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${
              spotReady ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'
            }`}
          >
            <div className="flex items-start gap-2 text-slate-900 font-bold">
              <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${spotReady ? 'text-emerald-700' : 'text-amber-700'}`} />
              <span>
                Quy chế lấy mẫu đối chiếu thực tế ({spotPercent}%): Bấm{' '}
                <strong className="underline">Xem &amp; Kiểm mẫu</strong> để đọc nội dung + ảnh ít nhất{' '}
                <strong className="underline">{requiredSpotCount}</strong> / {selectedIds.length} bản ghi được chọn
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg font-black shrink-0 ${
                spotReady ? 'bg-emerald-700 text-white' : 'bg-amber-200 text-amber-950 border border-amber-400'
              }`}
            >
              Đã đối chiếu mẫu: {validSpotCount} / {requiredSpotCount}
            </span>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {eligibleLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-500 font-medium bg-slate-50 rounded-2xl border border-slate-200">
              Không còn nhật ký Luồng Xanh hợp lệ trong lô này (hoặc các nhật ký đều do chính bạn tạo nên không thể tự duyệt theo quy tắc SoD).
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
              {eligibleLogs.map((log) => {
                const isSelected = selectedIds.includes(log.id);
                const isSpot = spotCheckedIds.includes(log.id);
                const isExpanded = expandedInspectId === log.id;
                const isRejectOpen = rejectingRowId === log.id;
                const actMeta = ACTIVITY_TYPES_META[log.activity_type];
                const friendlyAct = getActivityFriendlyLabel(log.activity_type, actMeta?.label || log.activity_type);
                const actIcon = getActivityIcon(log.activity_type);
                const photoCount = Array.isArray(log.attachment_reference) ? log.attachment_reference.filter(Boolean).length : 0;

                return (
                  <div
                    key={log.id}
                    className={`rounded-2xl border transition overflow-hidden ${
                      isSpot
                        ? 'bg-emerald-50/70 border-emerald-400'
                        : isExpanded
                        ? 'bg-white border-sky-400 ring-2 ring-sky-100'
                        : isSelected
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50 border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="p-3 flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[230px]">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(log.id)}
                          className="mt-1 w-4 h-4 accent-emerald-700"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-emerald-800">{log.plot_code}</span>
                            <span>&bull; {formatVietnamDate(log.activity_date)}</span>
                            <span className="text-slate-500 font-medium">&bull; {log.performer_name || 'Xã viên'}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10.5px] font-bold">
                              {actIcon} {friendlyAct}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-slate-700 mt-1 break-words whitespace-normal">
                            {log.description || 'Không có ghi chú bổ sung'}
                          </p>
                          {(log.material_name || (log.items && log.items.length > 0)) && (
                            <p className="text-[10.5px] text-slate-500 mt-0.5 break-words">
                              Vật tư:{' '}
                              <strong className="text-slate-700">
                                {log.items && log.items.length > 0
                                  ? log.items.map((it) => it.material_name || it.item_name || 'Vật tư').join(', ')
                                  : log.material_name}
                              </strong>
                            </p>
                          )}
                        </div>
                      </label>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {photoCount > 0 && (
                          <button
                            type="button"
                            disabled={!isSelected}
                            onClick={() => setExpandedInspectId(isExpanded ? null : log.id)}
                            className="relative group rounded-lg overflow-hidden border border-slate-200 cursor-pointer disabled:opacity-40"
                            title="Bấm để mở xem phiếu & phóng to ảnh"
                          >
                            <img src={log.attachment_reference![0]} alt="Ảnh minh chứng" className="w-10 h-10 object-cover" />
                            {photoCount > 1 && (
                              <span className="absolute bottom-0 right-0 px-1 bg-slate-900/80 text-white text-[9px] font-black">
                                +{photoCount - 1}
                              </span>
                            )}
                          </button>
                        )}
                        {log.gps_latitude && (
                          <span className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {log.gps_distance_to_edge_meters ?? 0}m
                          </span>
                        )}

                        {isSpot ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setExpandedInspectId(isExpanded ? null : log.id)}
                              className="px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-emerald-700 text-white border border-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đã kiểm mẫu</span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => uncheckSpotChecked(log.id)}
                              title="Bỏ đánh dấu kiểm mẫu"
                              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-500 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isSelected}
                            onClick={() => {
                              setExpandedInspectId(isExpanded ? null : log.id);
                              setRejectingRowId(null);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                              isExpanded
                                ? 'bg-sky-700 text-white border-sky-700'
                                : 'bg-white hover:bg-sky-50 text-sky-900 border-sky-300'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isExpanded ? 'Đang xem mẫu' : 'Xem & Kiểm mẫu'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Khung mở rộng trực tiếp Phiếu Nhật Ký Chuẩn 4 phần + Nút Xác nhận hoặc Từ chối ngay tại chỗ */}
                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                        <FarmingLogContentSnapshot log={log} compact idPrefix={`batch-${log.id}`} />

                        {isRejectOpen && (
                          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 space-y-2">
                            <div className="font-black text-rose-900 text-[11px]">
                              Từ chối phiếu này (loại khỏi lô &amp; gửi về máy nông dân sửa lại):
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {BATCH_REJECT_CHIPS.map((chip) => (
                                <button
                                  key={chip}
                                  type="button"
                                  onClick={() => setRowRejectReason(chip)}
                                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition cursor-pointer ${
                                    rowRejectReason === chip
                                      ? 'bg-rose-700 text-white border-rose-700'
                                      : 'bg-white hover:bg-rose-100 text-slate-700 border-rose-200'
                                  }`}
                                >
                                  {chip}
                                </button>
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={rowRejectReason}
                                onChange={(e) => setRowRejectReason(e.target.value)}
                                placeholder="Nhập lý do từ chối cụ thể gửi về nông dân..."
                                className="flex-1 min-w-[200px] rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                disabled={isRejectingRow}
                                onClick={() => handleRejectSingleFromBatch(log)}
                                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                {isRejectingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                <span>Gửi trả về nông dân</span>
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                          <span className="text-[11px] text-slate-600 font-semibold">
                            Nếu phát hiện ảnh mờ / nội dung sai, bấm Từ chối ngay tại đây:
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setExpandedInspectId(null)}
                              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-[11px] cursor-pointer"
                            >
                              Thu gọn
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingRowId(isRejectOpen ? null : log.id);
                                setRowRejectReason('');
                              }}
                              className="px-3 py-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{isRejectOpen ? 'Đóng từ chối' : 'Từ chối phiếu này'}</span>
                            </button>
                            {isSpot ? (
                              <button
                                type="button"
                                onClick={() => uncheckSpotChecked(log.id)}
                                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                              >
                                Bỏ xác nhận kiểm mẫu
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => confirmSpotChecked(log.id)}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-[11px] inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Xác nhận đã đọc &amp; khớp thực tế</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Biên bản ghi chú duyệt lô ICS</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
            />
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-slate-600">
            {!spotReady && selectedIds.length > 0 ? (
              <span className="text-amber-800 font-bold">
                ⚠ Cần mở xem &amp; xác nhận kiểm mẫu thêm {Math.max(0, requiredSpotCount - validSpotCount)} phiếu nữa để mở khóa nút Ký Duyệt Lô.
              </span>
            ) : selectedIds.length > 0 ? (
              <span className="text-emerald-800 font-bold">
                ✓ Đã đạt tỷ lệ kiểm mẫu đối chiếu thực tế ({validSpotCount}/{requiredSpotCount}).
              </span>
            ) : (
              <span className="text-slate-500">Chưa chọn bản ghi nào để duyệt lô.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmitting || !spotReady}
              onClick={handleConfirm}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
              <span>Ký Duyệt Lô ({selectedIds.length} bản ghi)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
