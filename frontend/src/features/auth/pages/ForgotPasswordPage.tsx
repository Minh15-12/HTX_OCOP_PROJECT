import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { authService } from '@/services/authService';

export const ForgotPasswordPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập hoặc email của tài khoản.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await authService.forgotPassword(identifier.trim());
      setSubmittedMessage(res.message);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể gửi yêu cầu khôi phục mật khẩu. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <Link
          to="/auth/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-cop-700 mb-3 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Quay lại đăng nhập</span>
        </Link>
        <h2 className="text-xl font-bold text-slate-800">Khôi phục mật khẩu</h2>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Nhập tên đăng nhập hoặc email tài khoản. Hệ thống sẽ gửi liên kết đặt lại qua email (nếu SMTP đã bật) hoặc chuyển yêu cầu tới Quản trị viên HTX.
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
          <span>{errorMsg}</span>
        </div>
      )}

      {submittedMessage ? (
        <div className="space-y-4">
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>Yêu cầu đã được tiếp nhận</span>
            </div>
            <p className="leading-relaxed text-emerald-800">{submittedMessage}</p>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-emerald-700 pt-1">
              <li>Nếu HTX đã cấu hình Email SMTP, hãy kiểm tra hộp thư (kể cả mục Spam) trong vòng 15 phút.</li>
              <li>Nếu dùng tài khoản nội bộ chưa gắn SMTP, hãy báo Quản trị viên / Chủ tịch HTX cấp mật khẩu tạm trong mục <strong>Quản trị người dùng</strong>.</li>
            </ul>
          </div>

          <Link
            to="/auth/login"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-cop-600 hover:bg-cop-700 text-white text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về trang đăng nhập</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Tên đăng nhập hoặc Email"
            requiredAsterisk
            placeholder="VD: nvhtx01 hoặc user@htxphuthinh.vn"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            leftIcon={<Mail className="w-4 h-4" />}
            autoFocus
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full mt-1"
            isLoading={isSubmitting}
            rightIcon={<Send className="w-4 h-4" />}
          >
            Gửi yêu cầu khôi phục
          </Button>
        </form>
      )}
    </div>
  );
};
