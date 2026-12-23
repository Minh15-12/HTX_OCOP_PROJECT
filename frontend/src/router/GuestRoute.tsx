import React from 'react';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { useAuthStore, resolveSafeRedirectPath } from '@/stores/authStore';

export const GuestRoute: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  if (isAuthenticated) {
    const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const targetPath = resolveSafeRedirectPath(searchParams.get('redirect'), fromState);
    return <Navigate to={targetPath} replace />;
  }

  return <Outlet />;
};
