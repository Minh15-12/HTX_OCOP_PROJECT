import React, { useState } from 'react';
import { ShieldAlert, Split, AlertTriangle, FlaskConical, X, CheckCircle2 } from 'lucide-react';
import type { CompatibilityWarning, FarmingLogItem } from '@/types/agriculture';

interface TankMixConflictModalProps {
  isOpen: boolean;
  initialBranch?: 'SPLIT' | 'INCIDENT';
  onClose: () => void;
  warnings: CompatibilityWarning[];
  tankMixItems: FarmingLogItem[];
  maxPhiDays: number;
  onRemoveConflictingItem: (itemName: string) => void;
  onConfirmIncident: (note: string) => Promise<void>;
  isSubmitting?: boolean;
}

export const TankMixConflictModal: React.FC<TankMixConflictModalProps> = ({
  isOpen,
  initialBranch = 'SPLIT',
  onClose,
  warnings,
  tankMixItems,
  maxPhiDays,
  onRemoveConflictingItem,
  onConfirmIncident,
  isSubmitting = false,
}) => {
  const [branch, setBranch] = useState<'SPLIT' | 'INCIDENT'>(initialBranch);
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setBranch(initialBranch);
      setLocalError(null);
    }
  }, [isOpen, initialBranch]);

  if (!isOpen) return null;

  const criticalWarnings = warnings.filter((w) => w.severity === 'CRITICAL_CONFLICT' || w.severity === 'PROHIBITED');

  const handleConfirmIncident = async () => {
    setLocalError(null);
    if (note.trim().length < 10) {
      setLocalError('Vui lòng ghi rõ nguyên nhân hoặc hiện trạng (tối thiểu 10 ký tự) để tổ KCS lập hồ sơ lấy mẫu.');
      return;
    }
    await onConfirmIncident(note.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border-2 border-rose-500 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 bg-rose-700 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-amber-200 shrink-0" />
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide">
                Cảnh báo Tương kỵ Nghiêm trọng (Mức Đỏ)
              </h3>
              <p className="text-[11px] text-rose-100">
                Chọn đúng trạng thái thực tế tại ruộng để không ghi sai sổ Nhật ký VietGAP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-rose-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-800">
          <div className="space-y-2">
            {criticalWarnings.map((w, idx) => (
              <div key={idx} className="p-3 rounded-2xl bg-rose-50 border border-rose-200 space-y-1">
                <div className="font-black text-rose-900 flex items-center gap-1.5 break-words">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{w.pair?.join(' × ') || w.rule_code}</span>
                </div>
                <p className="text-rose-800 font-semibold leading-relaxed break-words">{w.reason}</p>
                {w.recommendation && (
                  <p className="text-[11px] text-slate-700 bg-white/80 px-2.5 py-1.5 rounded-xl border border-rose-100 break-words">
                    <strong>Khuyến nghị:</strong> {w.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setBranch('SPLIT')}
              className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                branch === 'SPLIT'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-xs mb-1">
                <Split className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Chưa pha / Tách bình riêng</span>
              </div>
              <p className="text-[11px] opacity-85 leading-snug">
                Khuyên dùng: Loại bỏ thành phần xung đột để phun thành 2 lần tách biệt, an toàn cho cây.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setBranch('INCIDENT')}
              className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                branch === 'INCIDENT'
                  ? 'border-rose-600 bg-rose-50 text-rose-950 shadow-xs'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-xs mb-1">
                <FlaskConical className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Đã lỡ pha &amp; phun mất rồi</span>
              </div>
              <p className="text-[11px] opacity-85 leading-snug">
                Ghi nhận sự cố trung thực theo rule VietGAP, giữ nguyên MAX PHI ({maxPhiDays} ngày) và gắn cờ xét nghiệm KCS.
              </p>
            </button>
          </div>

          {branch === 'SPLIT' ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="font-bold text-emerald-900">
                Chọn thuốc/chế phẩm cần tạm gỡ ra khỏi bình phun hiện tại để tách bình:
              </div>
              <div className="flex flex-wrap gap-2">
                {tankMixItems.map((it, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={tankMixItems.length <= 1}
                    onClick={() => {
                      onRemoveConflictingItem(it.material_name);
                      onClose();
                    }}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-emerald-300 hover:border-rose-400 text-xs font-bold text-slate-800 hover:text-rose-800 transition cursor-pointer disabled:opacity-40"
                  >
                    Tạm bỏ: {it.material_name || `Thành phần #${idx + 1}`}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2.5">
              <div className="font-bold text-rose-950">
                Giải trình sự cố thực địa (Kỹ sư ICS &amp; KCS sẽ dùng thông tin này để kiểm mẫu):
              </div>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Đã lỡ pha chung bình 200L lúc 08:30 sáng và phun cho luống 1-3 trước khi phát hiện cảnh báo..."
                className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
              {localError && <p className="text-xs font-bold text-rose-700">{localError}</p>}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmIncident}
                  className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'Đang gửi sự cố...' : 'Xác nhận Đã Phun & Mở Test KCS'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
