import { User } from '@/types/auth';
import { Cooperative } from '@/types/tenant';

const TOKEN_KEY = 'htx_ocop_token';
const USER_KEY = 'htx_ocop_user';
const COOP_KEY = 'htx_ocop_cooperative';

const SESSION_CACHE_PREFIXES = [
  'htx_ocop_members_db',
  'htx_ocop_capital_txs_db',
  'htx_ocop_system_settings',
  'htx_ocop_actionable_tasks',
  'htx_ocop_crop_seasons_db',
  'htx_ocop_farm_plots_db',
  'htx_ocop_products_db',
  'htx_selected_crop_season',
  'htx_ocop_agrochem_catalog_cache_v2',
  'htx_ocop_ics_policy_cache_v2',
  'htx_auth_refresh_lock',
];

const getSafeSessionStorage = (): Storage | null =>
  typeof sessionStorage !== 'undefined' ? sessionStorage : null;

const getAuthStorage = (remember: boolean): Storage =>
  remember ? localStorage : (getSafeSessionStorage() ?? localStorage);

const readFromEitherStorage = (key: string): string | null =>
  localStorage.getItem(key) ?? getSafeSessionStorage()?.getItem(key) ?? null;

const removeFromBothStorages = (key: string): void => {
  localStorage.removeItem(key);
  getSafeSessionStorage()?.removeItem(key);
};

export const tokenStorage = {
  isPersistentSession(): boolean {
    return localStorage.getItem(TOKEN_KEY) !== null;
  },

  getToken(): string | null {
    return readFromEitherStorage(TOKEN_KEY);
  },

  setToken(token: string, remember?: boolean): void {
    const sess = getSafeSessionStorage();
    const usePersistent = remember ?? (sess === null || sess.getItem(TOKEN_KEY) === null);
    removeFromBothStorages(TOKEN_KEY);
    getAuthStorage(usePersistent).setItem(TOKEN_KEY, token);
  },

  removeToken(): void {
    removeFromBothStorages(TOKEN_KEY);
  },

  getUser(): User | null {
    const data = readFromEitherStorage(USER_KEY);
    if (!data) return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  },

  setUser(user: User, remember?: boolean): void {
    const sess = getSafeSessionStorage();
    const usePersistent =
      remember ?? (sess === null || (sess.getItem(TOKEN_KEY) === null && sess.getItem(USER_KEY) === null));
    removeFromBothStorages(USER_KEY);
    getAuthStorage(usePersistent).setItem(USER_KEY, JSON.stringify(user));
  },

  removeUser(): void {
    removeFromBothStorages(USER_KEY);
  },

  getCooperative(): Cooperative | null {
    const data = readFromEitherStorage(COOP_KEY);
    if (!data) return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  },

  setCooperative(cooperative: Cooperative, remember?: boolean): void {
    const sess = getSafeSessionStorage();
    const usePersistent =
      remember ?? (sess === null || (sess.getItem(TOKEN_KEY) === null && sess.getItem(COOP_KEY) === null));
    removeFromBothStorages(COOP_KEY);
    getAuthStorage(usePersistent).setItem(COOP_KEY, JSON.stringify(cooperative));
  },

  removeCooperative(): void {
    removeFromBothStorages(COOP_KEY);
  },

  getTenantSuffix(overrideCoopId?: string | null): string {
    if (overrideCoopId && overrideCoopId.trim()) {
      return overrideCoopId.trim();
    }
    const coop = this.getCooperative();
    if (coop?.id) return coop.id;
    const user = this.getUser();
    if (user?.cooperative_id) return user.cooperative_id;
    return 'default';
  },

  getTenantScopedKey(baseKey: string, overrideCoopId?: string | null): string {
    return `${baseKey}:${this.getTenantSuffix(overrideCoopId)}`;
  },

  clearTenantCaches(): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (SESSION_CACHE_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}:`))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => localStorage.removeItem(key));
    } catch {
      // Ignore storage cleanup errors cleanly
    }
  },

  clearAll(): void {
    removeFromBothStorages(TOKEN_KEY);
    removeFromBothStorages(USER_KEY);
    removeFromBothStorages(COOP_KEY);
    this.clearTenantCaches();
  },
};
