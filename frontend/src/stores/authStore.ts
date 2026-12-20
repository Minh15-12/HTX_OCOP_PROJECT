import { useState, useEffect, useCallback } from 'react';
import { User } from '@/types/auth';
import { tokenStorage } from '@/services/tokenStorage';

export function useAuthStore() {
  const [user, setUserState] = useState<User | null>(() => tokenStorage.getUser());
  const [token, setTokenState] = useState<string | null>(() => tokenStorage.getToken());
  const isAuthenticated = Boolean(token && user);

  useEffect(() => {
    const handleSync = () => {
      setUserState(tokenStorage.getUser());
      setTokenState(tokenStorage.getToken());
    };
    window.addEventListener('auth-user-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('auth-user-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const setAuth = useCallback((newUser: User, newToken: string) => {
    tokenStorage.setUser(newUser);
    tokenStorage.setToken(newToken);
    setUserState(newUser);
    setTokenState(newToken);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
  }, []);

  const updateUser = useCallback((updatedUser: User) => {
    tokenStorage.setUser(updatedUser);
    setUserState(updatedUser);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
  }, []);

  const logout = useCallback(() => {
    tokenStorage.clearAll();
    setUserState(null);
    setTokenState(null);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
    window.dispatchEvent(new CustomEvent('tenant-context-updated', { detail: null }));
  }, []);

  const hasRole = useCallback((roles: string[]): boolean => {
    if (!user?.roles || !Array.isArray(user.roles)) {
      return false;
    }
    const userRoleCodes = user.roles
      .map((r: unknown) => (typeof r === 'string' ? r : (r as { code?: string })?.code))
      .filter((code): code is string => Boolean(code))
      .map((code) => code.toUpperCase());

    return roles.some((role) => userRoleCodes.includes(role.toUpperCase()));
  }, [user]);

  const hasPermission = useCallback((permissions: string | string[]): boolean => {
    if (!user) {
      return false;
    }
    if (hasRole(['SYSTEM_ADMIN'])) {
      return true;
    }
    const granted = Array.isArray(user.permissions)
      ? user.permissions.map((p) => String(p).toUpperCase())
      : [];
    const required = Array.isArray(permissions) ? permissions : [permissions];
    return required.some((perm) => granted.includes(perm.toUpperCase()));
  }, [user, hasRole]);

  return {
    user,
    token,
    isAuthenticated,
    setAuth,
    updateUser,
    logout,
    hasRole,
    hasPermission,
  };
}
