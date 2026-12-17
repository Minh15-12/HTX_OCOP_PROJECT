import React, { useState } from 'react';
import { X, FilePlus2, AlertTriangle, Loader2, ShieldAlert } from 'lucide-react';
import type { FarmingLog, FarmingLogAmendment } from '@/types/agriculture';
import { createFarmingLogAmendment } from '@/services/farmingLogApi';
import { useToast } from '@/components/ui/ToastNotification';

interface LogAmendmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: FarmingLog | null;
  onSuccess: () => void;
}

export const LogAmendmentModal: React.FC<LogAmendmentModalProps> = ({
  isOpen,
  onClose,
  log,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [amendmentType, setAmendmentType] =
    useState<FarmingLogAmendment['amendment_type']>('MATERIAL_CORRECTION');
  const [reason, setReason] = useState('');
  const [correctedIngredient, setCorrectedIngredient] = useState('');
  const [correctedMaterialName, setCorrectedMaterialName] = useState('');
  const [correctedPhi, setCorrectedPhi] = useState<string>('');
  const [correctedNote, setCorrectedNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recallResult, setRecallResult] = useState<FarmingLogAmendment | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !log) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (reason.trim().length < 5) {
      setErrorMsg('Vui lòng nhập nguyên nhân đính chính tối thiểu 5 ký tự.');
      return;
    }

    const corrected_fields: Record<string, any> = {};
    if (correctedIngredient.trim()) corrected_fields.active_ingredient = correctedIngredient.trim();
    if (correctedMaterialName.trim()) corrected_fields.material_name = correctedMaterialName.trim();
    if (correctedPhi !== '') corrected_fields.phi_days = parseInt(correctedPhi, 10) || 0;
    if (correctedNote.trim()) corrected_fields.description = correctedNote.trim();

    if (Object.keys(corrected_fields).length === 0) {
      setErrorMsg('Vui lòng nhập ít nhất 1 thông tin đính chính (Hoạt chất, Vật tư, PHI, hoặc Ghi chú).');
      return;
    }

    try {
      setSubmitting(true);
      const amendment = await createFarmingLogAmendment(log.id, {
        amendment_type: amendmentType,
        reason: reason.trim(),
        corrected_fields,
        approve_immediately: true,
      });

      if (amendment.phi_impact_detected) {
        setRecallResult(amendment);
        showToast('Đính chính đã lưu và PHÁT HIỆN ẢNH HƯỞNG PHI tới lô đã thu hoạch!', 'error');
        onSuccess();
      } else {
        showToast('Đã ghi nhận Bút toán Đính chính bất biến thành công!', 'success');
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể lập bút toán đính chính.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-amber-300" />
              <span>Lập Bút Toán Đính Chính Bất Biến (Amendment)</span>
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Dữ liệu gốc giữ nguyên bất biến; hệ thống tự động rà soát ảnh hưởng PHI lên các Lô đã thu hoạch.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {recallResult ? (
            <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-500 text-rose-950 space-y-2.5">
              <div className="font-black text-rose-800 flex items-center gap-2 text-sm">
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                <span>CẢNH BÁO TRUY HỒI LÔ (PHI BREACH DETECTED)</span>
              </div>
              <p className="font-semibold leading-relaxed">
                Thông tin đính chính làm thời gian cách ly PHI kéo dài vượt qua ngày thu hoạch thực tế!
              </p>
              <div className="p-2.5 rounded-xl bg-white border border-rose-200 font-mono text-[11px] break-all">
                Số lượng Lô bị ảnh hưởng cần kiểm tra thu hồi ({recallResult.triggered_recall_lot_ids?.length || 0}):{' '}
                {(recallResult.triggered_recall_lot_ids || []).join(', ') || 'Đã gắn cờ cảnh báo trên sổ thu hoạch'}
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-rose-700 text-white font-black cursor-pointer"
                >
                  Đã hiểu &amp; Chuyển tổ KCS thu hồi
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {errorMsg && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Phân loại Đính chính</label>
                <select
                  value={amendmentType}
                  onChange={(e) => setAmendmentType(e.target.value as FarmingLogAmendment['amendment_type'])}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  <option value="MATERIAL_CORRECTION">Đính chính Tên thuốc / Hoạt chất thực tế</option>
                  <option value="PHI_CORRECTION">Điều chỉnh Số ngày cách ly (PHI)</option>
                  <option value="DOSAGE_CORRECTION">Đính chính Liều lượng sử dụng</option>
                  <option value="LATE_VOID_DISCLOSURE">Khai báo bổ sung nhật ký sai sau đóng băng</option>
                  <option value="TYPO_NOTE">Đính chính lỗi chính tả / Ghi chú</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Hoạt chất đúng</label>
                  <input
                    type="text"
                    value={correctedIngredient}
                    onChange={(e) => setCorrectedIngredient(e.target.value)}
                    placeholder="VD: Mancozeb"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">PHI đúng (Ngày)</label>
                  <input
                    type="number"
                    min="0"
                    value={correctedPhi}
                    onChange={(e) => setCorrectedPhi(e.target.value)}
                    placeholder="VD: 14"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tên thuốc đúng (nếu có)</label>
                <input
                  type="text"
                  value={correctedMaterialName}
                  onChange={(e) => setCorrectedMaterialName(e.target.value)}
                  placeholder="VD: Dithane 80WP"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Nội dung ghi chú bổ sung</label>
                <input
                  type="text"
                  value={correctedNote}
                  onChange={(e) => setCorrectedNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-800 mb-1">Nguyên nhân lập bút toán đính chính *</label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="VD: Kiểm tra bao bì tồn kho sau thu hoạch phát hiện dùng thuốc gốc Mancozeb..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer">
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
                  <span>Ký Ghi Bút Toán Đính Chính</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
