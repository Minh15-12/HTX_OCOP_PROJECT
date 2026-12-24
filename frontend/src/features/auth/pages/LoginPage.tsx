import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, User, AlertCircle, ArrowRight, ShieldCheck, KeyRound } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuthStore, resolveSafeRedirectPath } from '@/stores/authStore';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { apiClient } from '@/services/apiClient';
import { useToast } from '@/components/ui/ToastNotification';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { setAuth } = useAuthStore();
  const { setCooperative } = useTenantContextStore();
  const { showToast } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [requires2fa, setRequires2fa] = useState(false);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reason = searchParams.get('reason');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    if (requires2fa) {
      if (!useRecoveryCode && !totpCode.trim()) {
        setErrorMsg('Vui lòng nhập mã xác thực 6 chữ số từ ứng dụng Authenticator.');
        return;
      }
      if (useRecoveryCode && !recoveryCode.trim()) {
        setErrorMsg('Vui lòng nhập mã khôi phục 2FA.');
        return;
      }
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const payload: Record<string, unknown> = {
        username: username.trim(),
        password: password.trim(),
        remember: rememberMe,
      };
      if (requires2fa) {
        if (useRecoveryCode) {
          payload.recovery_code = recoveryCode.trim();
        } else {
          payload.totp_code = totpCode.trim();
        }
      }

      // Call Backend API (sets HttpOnly + SameSite cookie automatically)
      const res: any = await apiClient.post('/auth/login', payload);

      const loginData = res.data || res;
      if (loginData?.requires_2fa) {
        setRequires2fa(true);
        showToast('Tài khoản đã bật 2FA. Vui lòng nhập mã xác thực 6 chữ số.', 'info');
        return;
      }

      if (loginData?.token && loginData?.user) {
        setAuth(loginData.user, loginData.token, rememberMe);
        const resolvedCoop = loginData.cooperative || loginData.user?.cooperative;
        if (resolvedCoop) {
          setCooperative(resolvedCoop);
        } else if (loginData.user?.cooperative_id) {
          setCooperative({
            id: loginData.user.cooperative_id,
            cooperative_code: loginData.user.cooperative_code || 'HTX',
            legal_name: loginData.user.cooperative_name || 'Hợp tác xã',
            status: 'ACTIVE',
          });
        }
        showToast('Đăng nhập thành công! Chào mừng trở lại.', 'success');
        const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
        const targetPath = resolveSafeRedirectPath(searchParams.get('redirect'), fromState);
        navigate(targetPath, { replace: true });
        return;
      }
      showToast('Tài khoản hoặc mật khẩu không chính xác.', 'error');
    } catch (err: any) {
      const msg =
        err?.message ||
        err?.response?.data?.message ||
        'Không thể kết nối đến máy chủ xác thực Backend. Vui lòng kiểm tra lại dịch vụ.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-800">Đăng nhập hệ thống</h2>
        <p className="text-xs text-slate-500 mt-1">
          Nhập tài khoản cán bộ Hợp tác xã hoặc Hội đồng đánh giá OCOP
        </p>
      </div>

      {reason === 'session_expired' && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Phiên làm việc của bạn đã hết hạn. Vui lòng đăng nhập lại.</span>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2 animate-fade-in">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Tên đăng nhập / Email"
          requiredAsterisk
          placeholder="admin_htx hoặc user@htx.vn"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          leftIcon={<User className="w-4 h-4" />}
          autoFocus
        />

        <Input
          label="Mật khẩu"
          requiredAsterisk
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          leftIcon={<Lock className="w-4 h-4" />}
        />

        {requires2fa && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-800 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Xác thực 2 lớp (2FA)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUseRecoveryCode((prev) => !prev);
                  setErrorMsg(null);
                }}
                className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                {useRecoveryCode ? 'Dùng mã 6 số Authenticator' : 'Dùng mã khôi phục'}
              </button>
            </div>

            {!useRecoveryCode ? (
              <Input
                label="Mã xác thực 6 chữ số (TOTP)"
                requiredAsterisk
                placeholder="123456"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                leftIcon={<KeyRound className="w-4 h-4" />}
                autoFocus
              />
            ) : (
              <Input
                label="Mã khôi phục 1 lần"
                requiredAsterisk
                placeholder="XXXX-XXXX"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                leftIcon={<KeyRound className="w-4 h-4" />}
                autoFocus
              />
            )}
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-slate-500 mt-1">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300 text-cop-600 focus:ring-cop-500"
            />
            <span>Ghi nhớ phiên đăng nhập</span>
          </label>
          <Link
            to="/auth/forgot-password"
            className="text-cop-600 font-semibold hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-2"
          isLoading={isLoading}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Đăng nhập ngay
        </Button>
      </form>
    </div>
  );
};
