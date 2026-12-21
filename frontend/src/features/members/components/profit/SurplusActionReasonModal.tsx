import React, { useState, useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';

interface SurplusActionReasonModalProps {
  mode: 'reject' | 'cancel' | null;
  planCode?: string;
  financialYear?: number;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export const SurplusActionReasonModal: React.FC<SurplusActionReasonModalProps> = ({
  mode,
  planCode,
  financialYear,
  isPending,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode) {
      setReason('');
      setError(null);
    }
  }, [mode]);

  if (!mode) return null;

  const isReject = mode === 'reject';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setError('Vui lòng nhập lý do chi tiết tối thiểu 5 ký tự để lưu vết kiểm toán.');
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-fade-in">
        <div className={`px-5 py-4 border-b flex items-center justify-between ${isReject ? 'bg-amber-50 border-amber-100' : 'bg-rose-50 border-rose-100'}`}>
          <div className="flex items-center gap-2">
            <AlertTriangle className={`w-4 h-4 ${isReject ? 'text-amber-600' : 'text-rose-600'}`} />
            <h3 className="text-sm font-extrabold text-slate-900">
              {isReject ? 'Từ chối phê duyệt phương án' : 'Hủy phương án phân phối thặng dư'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            {isReject ? (
              <>
                Từ chối phương án <strong className="font-mono text-slate-900">{planCode}</strong> (năm {financialYear}) sẽ trả phương án về trạng thái <strong>Bị từ chối</strong> để Kế toán chỉnh sửa và trình duyệt lại.
              </>
            ) : (
              <>
                Hủy phương án <strong className="font-mono text-slate-900">{planCode}</strong> (năm {financialYear}) sẽ khóa vĩnh viễn bản nháp này ở trạng thái <strong>Đã hủy</strong> và cho phép bạn khởi tạo phương án mới cho năm {financialYear}.
              </>
            )}
          </p>

          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1.5">
              Lý do {isReject ? 'từ chối' : 'hủy phương án'} *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              placeholder={
                isReject
                  ? 'VD: Cần bổ sung phiếu thu tháng 12 và điều chỉnh tỷ lệ trích Quỹ chung lên 10%...'
                  : 'VD: Lập sai niên độ / cần thay đổi cơ sở đối chiếu từ Sổ quỹ sang Sổ cái...'
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={isPending}
              className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer disabled:opacity-50 ${
                isReject ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {isPending ? 'Đang xử lý...' : isReject ? 'Xác nhận từ chối' : 'Xác nhận hủy'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
