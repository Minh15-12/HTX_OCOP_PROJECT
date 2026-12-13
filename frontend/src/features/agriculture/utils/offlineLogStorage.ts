import { FarmingLogPayload, AgrochemicalIngredient, TankMixRule, CatalogVersion, IcsPolicyConfig } from '@/types/agriculture';
import { batchSyncFarmingLogs } from '@/services/farmingLogApi';
import { tokenStorage } from '@/services/tokenStorage';

const DB_NAME = 'htx_ocop_offline_db';
const DB_VERSION = 2;
const STORE_NAME = 'farming_logs_queue';
const STORE_AGROCHEM_CATALOG = 'agrochem_catalog_cache';
const STORE_ICS_POLICY = 'ics_policy_cache';
const LEGACY_STORAGE_KEY = 'htx_ocop_offline_log_queue';
const FALLBACK_CATALOG_KEY = 'htx_ocop_agrochem_catalog_cache_v2';
const FALLBACK_POLICY_KEY = 'htx_ocop_ics_policy_cache_v2';

export interface CachedAgrochemCatalog {
  key: 'active';
  cooperative_id?: string | null;
  version?: CatalogVersion | null;
  ingredients: AgrochemicalIngredient[];
  rules: TankMixRule[];
  updated_at: string;
}

type TenantTaggedPayload = FarmingLogPayload & { offline_cooperative_id?: string | null };

function currentCooperativeId(): string | null {
  return tokenStorage.getCooperative()?.id ?? null;
}

// Chỉ hiển thị/đồng bộ các bản ghi offline thuộc HTX đang đăng nhập (bản ghi cũ chưa gắn tenant được giữ lại để không mất dữ liệu)
function belongsToCurrentTenant(item: TenantTaggedPayload): boolean {
  const tag = item.offline_cooperative_id;
  return !tag || tag === currentCooperativeId();
}

let memoryMirror: FarmingLogPayload[] = [];
let initializedFromDb = false;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'client_uuid' });
      }
      if (!db.objectStoreNames.contains(STORE_AGROCHEM_CATALOG)) {
        db.createObjectStore(STORE_AGROCHEM_CATALOG, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_ICS_POLICY)) {
        db.createObjectStore(STORE_ICS_POLICY, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withOfflineDb<T>(operation: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openOfflineDb();
  try {
    return await operation(db);
  } finally {
    db.close();
  }
}

async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return;
    const legacyItems: FarmingLogPayload[] = JSON.parse(raw);
    if (Array.isArray(legacyItems) && legacyItems.length > 0 && hasIndexedDb()) {
      await withOfflineDb(async (db) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of legacyItems) {
          const normalized: FarmingLogPayload = {
            ...item,
            client_uuid: item.client_uuid || `client-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
          };
          store.put(normalized);
        }
        await new Promise<void>((res, rej) => {
          tx.oncomplete = () => res();
          tx.onerror = () => rej(tx.error);
        });
      });
    }
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage migration issues safely
  }
}

export async function getOfflineQueueAsync(): Promise<FarmingLogPayload[]> {
  if (!hasIndexedDb()) {
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      memoryMirror = raw ? JSON.parse(raw) : [];
    } catch {
      memoryMirror = [];
    }
    initializedFromDb = true;
    return [...memoryMirror];
  }

  await migrateLegacyLocalStorage();
  try {
    const items = await withOfflineDb(
      (db) =>
        new Promise<FarmingLogPayload[]>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = () =>
            resolve(Array.isArray(req.result) ? (req.result as TenantTaggedPayload[]).filter(belongsToCurrentTenant) : []);
          req.onerror = () => reject(req.error);
        })
    );
    memoryMirror = items;
    initializedFromDb = true;
    return [...items];
  } catch {
    return [...memoryMirror];
  }
}

export function getOfflineQueue(): FarmingLogPayload[] {
  if (!initializedFromDb && hasIndexedDb()) {
    void getOfflineQueueAsync();
  }
  return [...memoryMirror];
}

export async function saveOfflineLogAsync(payload: FarmingLogPayload): Promise<FarmingLogPayload> {
  const item: TenantTaggedPayload = {
    ...payload,
    client_uuid: payload.client_uuid || `client-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    offline_cooperative_id: currentCooperativeId(),
  };

  memoryMirror = [...memoryMirror.filter((x) => x.client_uuid !== item.client_uuid), item];

  if (!hasIndexedDb()) {
    try {
      localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(memoryMirror));
    } catch {}
    return item;
  }

  try {
    await withOfflineDb(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(item);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    );
  } catch (err) {
    console.error('Không thể lưu bản ghi vào IndexedDB:', err);
  }

  return item;
}

export function saveOfflineLog(payload: FarmingLogPayload): void {
  void saveOfflineLogAsync(payload);
}

export async function removeOfflineItem(clientUuid: string): Promise<void> {
  memoryMirror = memoryMirror.filter((item) => item.client_uuid !== clientUuid);
  if (!hasIndexedDb()) {
    try {
      localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(memoryMirror));
    } catch {}
    return;
  }
  try {
    await withOfflineDb(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(clientUuid);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    );
  } catch {}
}

export async function clearOfflineQueue(): Promise<void> {
  memoryMirror = [];
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {}
  if (!hasIndexedDb()) return;
  try {
    await withOfflineDb(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    );
  } catch {}
}

export async function syncOfflineQueue(
  onSuccess?: (count: number) => void,
  onError?: (err: any) => void
): Promise<number> {
  const queue = await getOfflineQueueAsync();
  if (queue.length === 0) return 0;

  try {
    const results = await batchSyncFarmingLogs(
      queue.map((q) => {
        const copy = { ...(q as TenantTaggedPayload) };
        delete copy.offline_cooperative_id;
        return copy as FarmingLogPayload;
      })
    );
    if (Array.isArray(results) && results.length > 0) {
      let syncedCount = 0;
      for (const r of results) {
        if (r?.status === 'SUCCESS' && r?.client_uuid) {
          await removeOfflineItem(r.client_uuid);
          syncedCount++;
        }
      }
      if (onSuccess) onSuccess(syncedCount);
      return syncedCount;
    }

    // Không xóa hàng đợi khi server không trả kết quả từng bản ghi: tránh mất dữ liệu nhật ký chưa đồng bộ
    return 0;
  } catch (err) {
    if (onError) onError(err);
    throw err;
  }
}

export async function saveAgrochemCatalogCache(cache: Omit<CachedAgrochemCatalog, 'key'>): Promise<void> {
  const record: CachedAgrochemCatalog = {
    key: 'active',
    ...cache,
  };
  try {
    localStorage.setItem(FALLBACK_CATALOG_KEY, JSON.stringify(record));
  } catch {}
  if (!hasIndexedDb()) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AGROCHEM_CATALOG, 'readwrite');
      tx.objectStore(STORE_AGROCHEM_CATALOG).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function getAgrochemCatalogCache(): Promise<CachedAgrochemCatalog | null> {
  if (hasIndexedDb()) {
    try {
      const db = await openOfflineDb();
      const res = await new Promise<CachedAgrochemCatalog | null>((resolve, reject) => {
        const tx = db.transaction(STORE_AGROCHEM_CATALOG, 'readonly');
        const req = tx.objectStore(STORE_AGROCHEM_CATALOG).get('active');
        req.onsuccess = () => resolve((req.result as CachedAgrochemCatalog) || null);
        req.onerror = () => reject(req.error);
      });
      if (res) return res;
    } catch {}
  }

  try {
    const raw = localStorage.getItem(FALLBACK_CATALOG_KEY);
    return raw ? (JSON.parse(raw) as CachedAgrochemCatalog) : null;
  } catch {
    return null;
  }
}

export async function saveIcsPolicyCache(policy: IcsPolicyConfig): Promise<void> {
  const record = { key: 'active', policy, updated_at: new Date().toISOString() };
  try {
    localStorage.setItem(FALLBACK_POLICY_KEY, JSON.stringify(record));
  } catch {}
  if (!hasIndexedDb()) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ICS_POLICY, 'readwrite');
      tx.objectStore(STORE_ICS_POLICY).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function getIcsPolicyCache(): Promise<IcsPolicyConfig | null> {
  if (hasIndexedDb()) {
    try {
      const db = await openOfflineDb();
      const res = await new Promise<{ policy?: IcsPolicyConfig } | null>((resolve, reject) => {
        const tx = db.transaction(STORE_ICS_POLICY, 'readonly');
        const req = tx.objectStore(STORE_ICS_POLICY).get('active');
        req.onsuccess = () => resolve((req.result as { policy?: IcsPolicyConfig }) || null);
        req.onerror = () => reject(req.error);
      });
      if (res?.policy) return res.policy;
    } catch {}
  }

  try {
    const raw = localStorage.getItem(FALLBACK_POLICY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.policy ?? null;
  } catch {
    return null;
  }
}
