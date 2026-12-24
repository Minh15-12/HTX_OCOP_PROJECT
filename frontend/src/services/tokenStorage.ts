import { User } from '@/types/auth';
import { Cooperative } from '@/types/tenant';

const LEGACY_TOKEN_KEY = 'htx_ocop_token';
const SESSION_ACTIVE_KEY = 'htx_ocop_session_active';
const USER_KEY = 'htx_ocop_user';
const COOP_KEY = 'htx_ocop_cooperative';

// In-memory only (never written to localStorage/sessionStorage — OWASP ASVS V3.4).
// Browser authentication relies on the backend HttpOnly + SameSite cookie.
let inMemoryToken: string | null = null;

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

const getSafeLocalStorage = (): Storage | null =>
  typeof localStorage !== 'undefined' ? localStorage : null;

const getSafeSessionStorage = (): Storage | null =>
  typeof sessionStorage !== 'undefined' ? sessionStorage : null;

const getAuthStorage = (remember: boolean): Storage | null =>
  remember ? getSafeLocalStorage() : (getSafeSessionStorage() ?? getSafeLocalStorage());

const readFromEitherStorage = (key: string): string | null =>
  getSafeLocalStorage()?.getItem(key) ?? getSafeSessionStorage()?.getItem(key) ?? null;

const removeFromBothStorages = (key: string): void => {
  getSafeLocalStorage()?.removeItem(key);
  getSafeSessionStorage()?.removeItem(key);
};

// Purge any legacy plaintext token left in Web Storage from older builds
removeFromBothStorages(LEGACY_TOKEN_KEY);

export const tokenStorage = {
  isPersistentSession(): boolean {
    return getSafeLocalStorage()?.getItem(SESSION_ACTIVE_KEY) === '1';
  },

  hasSession(): boolean {
    return inMemoryToken !== null || readFromEitherStorage(SESSION_ACTIVE_KEY) === '1';
  },

  getToken(): string | null {
    return inMemoryToken;
  },

  setToken(token: string, remember?: boolean): void {
    inMemoryToken = token || null;
    const sess = getSafeSessionStorage();
    const usePersistent = remember ?? (sess === null || sess.getItem(SESSION_ACTIVE_KEY) === null);
    removeFromBothStorages(LEGACY_TOKEN_KEY);
    removeFromBothStorages(SESSION_ACTIVE_KEY);
    getAuthStorage(usePersistent)?.setItem(SESSION_ACTIVE_KEY, '1');
  },

  removeToken(): void {
    inMemoryToken = null;
    removeFromBothStorages(LEGACY_TOKEN_KEY);
    removeFromBothStorages(SESSION_ACTIVE_KEY);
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
      remember ?? (sess === null || (sess.getItem(SESSION_ACTIVE_KEY) === null && sess.getItem(USER_KEY) === null));
    removeFromBothStorages(USER_KEY);
    getAuthStorage(usePersistent)?.setItem(USER_KEY, JSON.stringify(user));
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
      remember ?? (sess === null || (sess.getItem(SESSION_ACTIVE_KEY) === null && sess.getItem(COOP_KEY) === null));
    removeFromBothStorages(COOP_KEY);
    getAuthStorage(usePersistent)?.setItem(COOP_KEY, JSON.stringify(cooperative));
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
    const ls = getSafeLocalStorage();
    if (typeof window === 'undefined' || !ls) return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < ls.length; i += 1) {
        const key = ls.key(i);
        if (!key) continue;
        if (SESSION_CACHE_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}:`))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => ls.removeItem(key));
    } catch {
      // Ignore storage cleanup errors cleanly
    }
  },

  clearAll(): void {
    inMemoryToken = null;
    removeFromBothStorages(LEGACY_TOKEN_KEY);
    removeFromBothStorages(SESSION_ACTIVE_KEY);
    removeFromBothStorages(USER_KEY);
    removeFromBothStorages(COOP_KEY);
    this.clearTenantCaches();
  },
};
