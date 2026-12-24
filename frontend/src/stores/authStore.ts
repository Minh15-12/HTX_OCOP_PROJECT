import { useState, useEffect, useCallback } from 'react';
import { User } from '@/types/auth';
import { tokenStorage } from '@/services/tokenStorage';

/**
 * Business-decision / financial-approval abilities permanently denied to
 * SYSTEM_ADMIN under Separation of Duties (must match backend RoleModel).
 */
export const SYSTEM_ADMIN_FORBIDDEN_BUSINESS_PERMISSIONS = [
  'OCOP_DECISION.APPROVE',
  'OCOP_EVALUATION.SCORE',
  'OCOP_EVALUATION.LOCK',
  'FINANCE.TRANSACTION.APPROVE',
  'STOCK.APPROVE',
] as const;

export function resolveSafeRedirectPath(
  queryRedirect: string | null,
  fromState?: { pathname?: string; search?: string } | null
): string {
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
}

export function evaluateHasRole(user: User | null, roles: string[]): boolean {
  if (!user?.roles || !Array.isArray(user.roles)) {
    return false;
  }
  const userRoleCodes = user.roles
    .map((r: unknown) => (typeof r === 'string' ? r : (r as { code?: string })?.code))
    .filter((code): code is string => Boolean(code))
    .map((code) => code.toUpperCase());

  return roles.some((role) => userRoleCodes.includes(role.toUpperCase()));
}

export function evaluateHasPermission(user: User | null, permissions: string | string[]): boolean {
  if (!user) {
    return false;
  }
  const required = (Array.isArray(permissions) ? permissions : [permissions]).map((p) => p.toUpperCase());
  const granted = Array.isArray(user.permissions)
    ? user.permissions.map((p) => String(p).toUpperCase())
    : [];

  if (evaluateHasRole(user, ['SYSTEM_ADMIN'])) {
    const allowedTechnical = required.filter(
      (perm) => !(SYSTEM_ADMIN_FORBIDDEN_BUSINESS_PERMISSIONS as readonly string[]).includes(perm)
    );
    return allowedTechnical.length > 0;
  }

  return required.some((perm) => granted.includes(perm));
}

export function useAuthStore() {
  const [user, setUserState] = useState<User | null>(() => tokenStorage.getUser());
  const [token, setTokenState] = useState<string | null>(() => tokenStorage.getToken());
  const [hasSession, setHasSession] = useState<boolean>(() => tokenStorage.hasSession());
  const isAuthenticated = Boolean(hasSession && user);

  useEffect(() => {
    const handleSync = () => {
      setUserState(tokenStorage.getUser());
      setTokenState(tokenStorage.getToken());
      setHasSession(tokenStorage.hasSession());
    };
    window.addEventListener('auth-user-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('auth-user-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const setAuth = useCallback((newUser: User, newToken: string, remember = true) => {
    tokenStorage.setUser(newUser, remember);
    tokenStorage.setToken(newToken, remember);
    setUserState(newUser);
    setTokenState(newToken);
    setHasSession(true);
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
    setHasSession(false);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
    window.dispatchEvent(new CustomEvent('tenant-context-updated', { detail: null }));
  }, []);

  const hasRole = useCallback(
    (roles: string[]): boolean => evaluateHasRole(user, roles),
    [user]
  );

  const hasPermission = useCallback(
    (permissions: string | string[]): boolean => evaluateHasPermission(user, permissions),
    [user]
  );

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
