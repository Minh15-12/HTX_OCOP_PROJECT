import React, { useState } from 'react';
import { X, KeyRound, AlertTriangle, Copy, Check, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { UserItem } from '@/services/systemService';

interface Props {
  isOpen: boolean;
  user: UserItem | null;
  temporaryPassword: string | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmReset: (userId: string) => void;
}

export const AdminResetPasswordModal: React.FC<Props> = ({
  isOpen,
  user,
  temporaryPassword,
  isSubmitting,
  onClose,
  onConfirmReset,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !user) return null;

  const handleCopy = async () => {
    if (!temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in non-HTTPS contexts
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">Đặt lại mật khẩu tài khoản</h3>
              <p className="text-[11px] text-slate-500">
                {user.full_name} ({user.username})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {!temporaryPassword ? (
            <>
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div className="space-y-1 leading-relaxed">
                  <p className="font-bold">Lưu ý bảo mật khi đặt lại mật khẩu:</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    <li>Hệ thống sẽ tạo mật khẩu tạm ngẫu nhiên chỉ hiển thị <strong>duy nhất 1 lần</strong>.</li>
                    <li>Mọi phiên đăng nhập hiện tại của tài khoản <strong>{user.username}</strong> sẽ bị thu hồi ngay lập tức.</li>
                    <li>Người dùng bắt buộc phải đổi mật khẩu mới ở lần đăng nhập kế tiếp.</li>
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={isSubmitting}
                  onClick={() => onConfirmReset(user.id)}
                >
                  Xác nhận cấp mật khẩu tạm
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <div>
                  <p className="font-bold">Đã đặt lại mật khẩu thành công!</p>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    Hãy sao chép mật khẩu tạm dưới đây và gửi riêng cho <strong>{user.full_name}</strong>. Sau khi đóng hộp thoại này, mật khẩu tạm sẽ không thể xem lại.
                  </p>
                </div>
              </div>

              <div className="p-3.5 bg-slate-900 rounded-xl flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Mật khẩu tạm (dùng 1 lần)
                  </span>
                  <span className="font-mono text-base font-bold text-emerald-400 select-all">
                    {temporaryPassword}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <Button type="button" variant="primary" size="sm" onClick={onClose}>
                  Đã ghi nhận & Đóng
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
