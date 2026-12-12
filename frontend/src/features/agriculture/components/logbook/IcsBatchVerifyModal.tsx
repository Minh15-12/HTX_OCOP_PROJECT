import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, CheckCheck, ShieldCheck, Camera, MapPin, Loader2, AlertTriangle } from 'lucide-react';
import type { FarmingLog, IcsPolicyConfig } from '@/types/agriculture';
import { batchVerifyFarmingLogs } from '@/services/farmingLogApi';
import { fetchIcsPolicy } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';

interface IcsBatchVerifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  greenPendingLogs: FarmingLog[];
  currentUserId?: string;
  onSuccess: () => void;
}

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
  const [notes, setNotes] = useState('Đã kiểm tra mẫu đối chiếu Luồng Xanh hợp chuẩn VietGAP.');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasUserModifiedRef = useRef(false);

  const eligibleLogs = useMemo(() => {
    const maxBatch = policy?.batch_verify_max_size || 30;
    return greenPendingLogs
      .filter((l) => !currentUserId || l.performed_by !== currentUserId)
      .slice(0, maxBatch);
  }, [greenPendingLogs, currentUserId, policy?.batch_verify_max_size]);

  useEffect(() => {
    if (!isOpen) {
      hasUserModifiedRef.current = false;
      return;
    }
    setErrorMsg(null);
    void fetchIcsPolicy().then(setPolicy).catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || hasUserModifiedRef.current) return;
    const allIds = eligibleLogs.map((l) => l.id);
    setSelectedIds(allIds);

    const pct = policy?.batch_spot_check_percent || 15;
    const required = Math.max(allIds.length > 0 ? 1 : 0, Math.ceil((allIds.length * pct) / 100));
    setSpotCheckedIds(allIds.slice(0, required));
  }, [isOpen, eligibleLogs, policy?.batch_spot_check_percent]);

  if (!isOpen) return null;

  const spotPercent = policy?.batch_spot_check_percent || 15;
  const requiredSpotCount =
    selectedIds.length > 0 ? Math.max(1, Math.ceil((selectedIds.length * spotPercent) / 100)) : 0;
  const validSpotCount = spotCheckedIds.filter((id) => selectedIds.includes(id)).length;
  const spotReady = validSpotCount >= requiredSpotCount && selectedIds.length > 0;

  const toggleSpotCheck = (id: string) => {
    hasUserModifiedRef.current = true;
    setSpotCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelect = (id: string) => {
    hasUserModifiedRef.current = true;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    if (!spotReady) {
      setErrorMsg(`Cần kiểm tra mẫu đối chiếu tối thiểu ${requiredSpotCount} bản ghi (${spotPercent}%) trước khi ký duyệt lô.`);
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
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-emerald-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 bg-emerald-800 text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <CheckCheck className="w-5 h-5 text-emerald-300" />
              <span>Duyệt Nhanh Có Kiểm Soát (Luồng Xanh)</span>
            </h3>
            <p className="text-[11px] text-emerald-100 mt-0.5">
              Chỉ bao gồm các bản ghi đạt 8/8 tiêu chí Pre-check (không bao gồm bản ghi do chính bạn ghi).
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-emerald-900 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-950 font-bold">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>
                Quy chế lấy mẫu đối chiếu ({spotPercent}%): Bắt buộc tích kiểm tra ít nhất{' '}
                <strong className="underline">{requiredSpotCount}</strong> / {selectedIds.length} bản ghi được chọn
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg font-black ${
                spotReady ? 'bg-emerald-700 text-white' : 'bg-amber-100 text-amber-900 border border-amber-300'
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
              Không có nhật ký Luồng Xanh hợp lệ (hoặc các nhật ký đều do chính bạn tạo nên không thể tự duyệt theo quy tắc phân tách trách nhiệm SoD).
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {eligibleLogs.map((log) => {
                const isSelected = selectedIds.includes(log.id);
                const isSpot = spotCheckedIds.includes(log.id);
                return (
                  <div
                    key={log.id}
                    className={`p-3 rounded-2xl border transition flex flex-wrap items-center justify-between gap-3 ${
                      isSpot
                        ? 'bg-emerald-50/70 border-emerald-400'
                        : isSelected
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50 border-slate-200 opacity-60'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[220px]">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(log.id)}
                        className="mt-1 w-4 h-4 accent-emerald-700"
                      />
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-emerald-800">{log.plot_code}</span>
                          <span>&bull; {log.activity_date}</span>
                          <span className="text-slate-500 font-medium">&bull; {log.performer_name}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 break-words">
                          {log.activity_type}: {log.description || 'Công việc canh tác định kỳ'}
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      {log.attachment_reference && log.attachment_reference.length > 0 && (
                        <img
                          src={log.attachment_reference[0]}
                          alt="Mẫu kiểm"
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                        />
                      )}
                      {log.gps_latitude && (
                        <span className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {log.gps_distance_to_edge_meters ?? 0}m
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={!isSelected}
                        onClick={() => toggleSpotCheck(log.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border transition cursor-pointer disabled:opacity-40 ${
                          isSpot
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                        }`}
                      >
                        <Camera className="w-3 h-3 inline mr-1" />
                        {isSpot ? 'Đã kiểm mẫu' : 'Chọn kiểm mẫu'}
                      </button>
                    </div>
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

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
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
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
            <span>Ký Duyệt Lô ({selectedIds.length} bản ghi)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
