import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { tokenStorage } from './tokenStorage';
import { parseApiError } from './errorAdapter';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const REFRESH_LOCK_KEY = 'htx_auth_refresh_lock';
const LAST_REFRESH_AT_KEY = 'htx_auth_last_refresh_at';
const REFRESH_COOLDOWN_MS = 15_000;
const REFRESH_LOCK_TTL_MS = 10_000;

let inFlightRefreshPromise: Promise<boolean> | null = null;
let isRedirectingToLogin = false;

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 15000,
});

export const createIdempotencyKey = (): string => uuidv4();

export async function refreshAuthSession(): Promise<boolean> {
  if (!tokenStorage.hasSession()) return false;
  if (inFlightRefreshPromise) return inFlightRefreshPromise;

  const lockId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  inFlightRefreshPromise = (async (): Promise<boolean> => {
    try {
      const now = Date.now();
      const lastRefreshAt = Number(localStorage.getItem(LAST_REFRESH_AT_KEY) || 0);
      if (lastRefreshAt > 0 && now - lastRefreshAt < REFRESH_COOLDOWN_MS) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth-user-updated'));
        }
        return true;
      }

      const existingLockRaw = localStorage.getItem(REFRESH_LOCK_KEY);
      if (existingLockRaw) {
        try {
          const parsed = JSON.parse(existingLockRaw) as { id?: string; expiresAt?: number };
          if (parsed?.expiresAt && parsed.expiresAt > now) {
            await new Promise((resolve) => setTimeout(resolve, 600));
            const updatedAt = Number(localStorage.getItem(LAST_REFRESH_AT_KEY) || 0);
            if (updatedAt >= now) {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('auth-user-updated'));
              }
              return true;
            }
          }
        } catch {
          localStorage.removeItem(REFRESH_LOCK_KEY);
        }
      }

      localStorage.setItem(
        REFRESH_LOCK_KEY,
        JSON.stringify({ id: lockId, expiresAt: Date.now() + REFRESH_LOCK_TTL_MS })
      );

      const res: any = await apiClient.post('/auth/refresh');
      const refreshed = res?.data || res;
      if (refreshed?.token && refreshed?.user) {
        tokenStorage.setToken(refreshed.token);
        tokenStorage.setUser(refreshed.user);
        localStorage.setItem(LAST_REFRESH_AT_KEY, String(Date.now()));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth-user-updated'));
        }
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      try {
        const currentLockRaw = localStorage.getItem(REFRESH_LOCK_KEY);
        if (currentLockRaw) {
          const parsed = JSON.parse(currentLockRaw) as { id?: string };
          if (parsed?.id === lockId) {
            localStorage.removeItem(REFRESH_LOCK_KEY);
          }
        }
      } catch {
        localStorage.removeItem(REFRESH_LOCK_KEY);
      }
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

// Request Interceptor
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    config.withCredentials = true;
    config.headers['X-Requested-With'] = 'XMLHttpRequest';

    // Prefer HttpOnly cookie on browser reload; only attach Authorization header when an in-memory token exists
    const token = tokenStorage.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      isRedirectingToLogin = false;
    } else if (tokenStorage.hasSession()) {
      isRedirectingToLogin = false;
    }

    const coop = tokenStorage.getCooperative();
    if (coop && coop.id) {
      config.headers['X-Cooperative-ID'] = coop.id;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor
apiClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    const reqUrl: string = error.config?.url || '';
    const isGuestAuthEndpoint =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/forgot-password') ||
      reqUrl.includes('/auth/reset-password');

    if (error.response?.status === 401 && !isGuestAuthEndpoint) {
      tokenStorage.clearAll();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth-user-updated'));
        window.dispatchEvent(new CustomEvent('tenant-context-updated', { detail: null }));
        if (!isRedirectingToLogin && !window.location.pathname.startsWith('/auth/')) {
          isRedirectingToLogin = true;
          const currentPath = `${window.location.pathname}${window.location.search}`;
          const safeRedirect =
            currentPath.startsWith('/') &&
            !currentPath.startsWith('//') &&
            !currentPath.startsWith('/auth/') &&
            currentPath !== '/login'
              ? `&redirect=${encodeURIComponent(currentPath)}`
              : '';
          window.location.href = `/auth/login?reason=session_expired${safeRedirect}`;
        }
      }
    }
    const formattedError = parseApiError(error);
    return Promise.reject(formattedError);
  }
);
