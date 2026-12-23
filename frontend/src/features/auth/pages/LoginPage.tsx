import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, User, AlertCircle, ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/stores/authStore';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { apiClient } from '@/services/apiClient';
import { useToast } from '@/components/ui/ToastNotification';

export const resolveSafeRedirectPath = (
  queryRedirect: string | null,
  fromState?: { pathname?: string; search?: string } | null
): string => {
  const candidate =
    queryRedirect ||
    (fromState?.pathname ? `${fromState.pathname}${fromState.search || ''}` : '');

  if (
    !candidate ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.startsWith('/\\') ||
    candidate.startsWith('/auth/') ||
    candidate === '/login'
  ) {
    return '/dashboard';
  }
  return candidate;
};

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
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reason = searchParams.get('reason');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      // Call Backend API
      const res: any = await apiClient.post('/auth/login', {
        username: username.trim(),
        password: password.trim(),
      });

      const loginData = res.data || res;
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
