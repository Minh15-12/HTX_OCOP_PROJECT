import React from 'react';
import { AlertTriangle, ShieldAlert, CheckCircle2, X } from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import {
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from '../field/fieldActivityConfig';
import { FarmingLogContentSnapshot } from './FarmingLogContentSnapshot';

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
  redVerifyModalLog?: FarmingLog | null;
  redVerifyReason?: string;
  isRedVerifying?: boolean;
  onChangeRedVerifyReason?: (val: string) => void;
  onCloseRedVerifyModal?: () => void;
  onConfirmRedVerify?: () => void;
}

const REJECT_REASON_CHIPS = [
  'Thiếu hoặc mờ ảnh chụp vỏ chai/nhãn thuốc thực tế',
  'GPS thực địa lệch xa ranh giới thửa đất ngoài quy chuẩn',
  'Nghi vấn dùng lại ảnh cũ (Trùng mã băm SHA-256)',
  'Sai đơn vị / liều lượng hoặc tên hoạt chất so với xuất kho',
];

const RED_VERIFY_CHIPS = [
  'Đã kiểm tra thực địa & xác nhận sai số GPS do sóng yếu trong nhà màng',
  'Đã gọi xác minh trực tiếp với xã viên & ghi nhận mở lấy mẫu KCS',
  'Đã đối chiếu sổ xuất kho, chứng cứ thực tế hợp lệ',
];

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
  redVerifyModalLog,
  redVerifyReason = '',
  isRedVerifying = false,
  onChangeRedVerifyReason,
  onCloseRedVerifyModal,
  onConfirmRedVerify,
}) => {
  return (
    <>
      {rejectionModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs animate-fade-in text-xs">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-rose-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Từ Chối Nhật Ký &amp; Gửi Về Nông Dân Sửa
              </h4>
              <button
                type="button"
                onClick={onCloseRejectionModal}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                <div>
                  Thửa <strong className="font-mono text-slate-900">{rejectionModalLog.plot_code || '—'}</strong> &bull;{' '}
                  <strong>{formatVietnamDate(rejectionModalLog.activity_date)}</strong> &bull;{' '}
                  <strong className="text-emerald-900">
                    {getActivityIcon(rejectionModalLog.activity_type)}{' '}
                    {getActivityFriendlyLabel(
                      rejectionModalLog.activity_type,
                      ACTIVITY_TYPES_META[rejectionModalLog.activity_type]?.label
                    )}
                  </strong>
                </div>
                {rejectionModalLog.performer_name && (
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Người ghi: <strong>{rejectionModalLog.performer_name}</strong> (sẽ nhận thông báo sửa lại trên máy)
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-slate-600">Chọn nhanh lý do phổ biến:</span>
                <div className="flex flex-wrap gap-1.5">
                  {REJECT_REASON_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => onChangeRejectionReason(chip)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        rejectionReason === chip
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Lý do từ chối / Nội dung cần nông dân sửa (*):
                </label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => onChangeRejectionReason(e.target.value)}
                  placeholder="Ví dụ: Ảnh chụp nhãn thuốc bị mờ, vui lòng chụp lại rõ tên thuốc & liều lượng..."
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

      {/* Modal Chặn duyệt mù 1 bấm Luồng Đỏ khi bấm từ Bảng */}
      {redVerifyModalLog && onConfirmRedVerify && onCloseRedVerifyModal && onChangeRedVerifyReason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs animate-fade-in text-xs">
          <div className="relative w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl shadow-2xl border-2 border-rose-300 flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-rose-700 text-white flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Xác Nhận Duyệt Ngoại Lệ Phiếu Luồng Đỏ</span>
                </h4>
                <p className="text-[11px] text-rose-100 mt-0.5">
                  Phiếu này có cảnh báo rủi ro cao — không cho phép duyệt 1 bấm. Vui lòng đọc kỹ nội dung &amp; nhập lý do xác minh.
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseRedVerifyModal}
                className="p-1.5 rounded-full hover:bg-rose-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <FarmingLogContentSnapshot log={redVerifyModalLog} compact showHeader idPrefix="red-verify-modal" />

              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-2">
                <div className="font-black text-rose-900 text-[11.5px]">
                  Lý do xác nhận duyệt ngoại lệ (* bắt buộc tối thiểu 8 ký tự):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RED_VERIFY_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => onChangeRedVerifyReason(chip)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition cursor-pointer ${
                        redVerifyReason === chip
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-300'
                      }`}
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
                <textarea
                  value={redVerifyReason}
                  onChange={(e) => onChangeRedVerifyReason(e.target.value)}
                  rows={2}
                  placeholder="Ghi rõ cơ sở xác minh thực địa cho phép phê chuẩn phiếu Luồng Đỏ này..."
                  className="w-full p-2.5 rounded-xl border border-rose-300 bg-white text-xs font-medium"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCloseRedVerifyModal}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-700 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isRedVerifying || redVerifyReason.trim().length < 8}
                onClick={onConfirmRedVerify}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isRedVerifying ? 'Đang phê chuẩn...' : 'Xác nhận Duyệt Ngoại Lệ'}</span>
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
                Bạn đang thu hồi trạng thái thẩm định của nhật ký thửa{' '}
                <strong className="text-slate-900 font-mono">{unverifyModalLog.plot_code || unverifyModalLog.id}</strong> (
                {formatVietnamDate(unverifyModalLog.activity_date)}) để mở khóa chỉnh sửa lại.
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
