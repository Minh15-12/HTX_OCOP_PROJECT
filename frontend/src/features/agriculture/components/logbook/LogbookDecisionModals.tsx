import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';

interface LogbookDecisionModalsProps {
  rejectionModalLog: FarmingLog | null;
  rejectionReason: string;
  isRejecting: boolean;
  onChangeRejectionReason: (val: string) => void;
  onCloseRejectionModal: () => void;
  onConfirmReject: () => void;
  unverifyModalLog: FarmingLog | null;
  unverifyReason: string;
  isUnverifying: boolean;
  onChangeUnverifyReason: (val: string) => void;
  onCloseUnverifyModal: () => void;
  onConfirmUnverify: () => void;
}

export const LogbookDecisionModals: React.FC<LogbookDecisionModalsProps> = ({
  rejectionModalLog,
  rejectionReason,
  isRejecting,
  onChangeRejectionReason,
  onCloseRejectionModal,
  onConfirmReject,
  unverifyModalLog,
  unverifyReason,
  isUnverifying,
  onChangeUnverifyReason,
  onCloseUnverifyModal,
  onConfirmUnverify,
}) => {
  return (
    <>
      {rejectionModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs animate-fade-in text-xs">
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-rose-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Từ Chối Nhật Ký &amp; Yêu Cầu Giải Trình
              </h4>
              <button
                type="button"
                onClick={onCloseRejectionModal}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-slate-600 font-medium leading-relaxed">
                Bạn đang từ chối phê duyệt nhật ký{' '}
                <strong className="text-slate-900 font-mono">{rejectionModalLog.log_code || rejectionModalLog.id}</strong> (
                {rejectionModalLog.activity_type} - {rejectionModalLog.activity_date}).
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Lý do từ chối / Nội dung sai lệch cần giải trình (*):
                </label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => onChangeRejectionReason(e.target.value)}
                  placeholder="Ví dụ: Ghi lùi ngày quá 48h không có biên bản sự cố, hoặc tọa độ GPS nằm ngoài ranh giới thửa..."
                  rows={3}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onCloseRejectionModal}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-bold text-slate-600 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={onConfirmReject}
                disabled={isRejecting || !rejectionReason.trim()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {isRejecting ? 'Đang xử lý...' : 'Xác nhận từ chối'}
              </button>
            </div>
          </div>
        </div>
      )}

      {unverifyModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs animate-fade-in text-xs">
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-amber-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Xác Nhận Thu Hồi Thẩm Định Nhật Ký
              </h4>
              <button
                type="button"
                onClick={onCloseUnverifyModal}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-slate-600 font-medium leading-relaxed">
                Bạn đang thu hồi trạng thái thẩm định của nhật ký{' '}
                <strong className="text-slate-900 font-mono">{unverifyModalLog.log_code || unverifyModalLog.id}</strong> để mở khóa chỉnh sửa lại.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Lý do thu hồi thẩm định (*):
                </label>
                <textarea
                  value={unverifyReason}
                  onChange={(e) => onChangeUnverifyReason(e.target.value)}
                  placeholder="Ví dụ: Cần cập nhật lại định lượng vật tư thực tế hoặc bổ sung ảnh đối chứng..."
                  rows={3}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onCloseUnverifyModal}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-bold text-slate-600 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={onConfirmUnverify}
                disabled={isUnverifying || !unverifyReason.trim()}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold transition disabled:opacity-50 cursor-pointer"
              >
                {isUnverifying ? 'Đang xử lý...' : 'Xác nhận thu hồi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
