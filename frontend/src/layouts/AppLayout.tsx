import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { Breadcrumb } from './Breadcrumb';
import { useAuthStore } from '@/stores/authStore';
import { ChangePasswordModal } from '@/features/auth/components/ChangePasswordModal';

export const AppLayout: React.FC = () => {
  const { user } = useAuthStore();
  const mustChangePassword = Boolean(user?.must_change_password);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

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
            <Outlet />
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
