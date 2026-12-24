import React, { useState, useEffect, useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { Breadcrumb } from './Breadcrumb';
import { useAuthStore } from '@/stores/authStore';
import { ChangePasswordModal } from '@/features/auth/components/ChangePasswordModal';
import { apiClient, refreshAuthSession } from '@/services/apiClient';
import { tokenStorage } from '@/services/tokenStorage';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // Matches SANCTUM_EXPIRATION=30 minutes
const REFRESH_INTERVAL_MS = 20 * 60 * 1000; // Proactive silent token refresh while active

export const AppLayout: React.FC = () => {
  const { user, logout } = useAuthStore();
  const mustChangePassword = Boolean(user?.must_change_password);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());
  const lastRefreshRef = useRef<number>(Date.now());

  useEffect(() => {
    const touchActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const activityEvents = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    activityEvents.forEach((evt) => window.addEventListener(evt, touchActivity, { passive: true }));

    const timer = window.setInterval(async () => {
      const now = Date.now();
      if (now - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
        try {
          await apiClient.post('/auth/logout');
        } catch {
          // Ignore backend error if token already expired
        }
        logout();
        window.location.href = '/auth/login?reason=session_expired';
        return;
      }

      if (now - lastRefreshRef.current >= REFRESH_INTERVAL_MS && tokenStorage.hasSession()) {
        lastRefreshRef.current = now;
        await refreshAuthSession();
      }
    }, 60 * 1000);

    return () => {
      activityEvents.forEach((evt) => window.removeEventListener(evt, touchActivity));
      window.clearInterval(timer);
    };
  }, [logout]);

  return (
    <div className="min-h-screen bg-[#f5f6f8] flex flex-col font-sans">
      <Header onToggleSidebar={() => setMobileSidebarOpen((prev) => !prev)} />
      <div className="flex flex-1">
        <Sidebar
          isOpen={mobileSidebarOpen}
          onClose={() => setMobileSidebarOpen(false)}
        />
        <main className="flex-1 px-4 sm:px-6 py-5 max-w-[1400px] w-full min-w-0 mx-auto">
          <Breadcrumb />
          <div className="mt-3">
            {mustChangePassword ? (
              <div className="bg-white rounded-2xl border border-amber-200 p-8 text-center max-w-xl mx-auto mt-10 shadow-xs">
                <h2 className="text-base font-black text-slate-900">Yêu cầu đổi mật khẩu lần đầu</h2>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  Tài khoản của bạn đang sử dụng mật khẩu tạm hoặc cần đổi mật khẩu bắt buộc trước khi truy cập các phân hệ nghiệp vụ HTX-OCOP.
                </p>
              </div>
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>

      <ChangePasswordModal
        isOpen={mustChangePassword}
        onClose={() => {}}
        forceRequired
      />
    </div>
  );
};
