import { FarmingLogPayload } from '@/types/agriculture';
import { batchSyncFarmingLogs } from '@/services/farmingLogApi';

const DB_NAME = 'htx_ocop_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'farming_logs_queue';
const LEGACY_STORAGE_KEY = 'htx_ocop_offline_log_queue';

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
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return;
    const legacyItems: FarmingLogPayload[] = JSON.parse(raw);
    if (Array.isArray(legacyItems) && legacyItems.length > 0 && hasIndexedDb()) {
      const db = await openOfflineDb();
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
    const db = await openOfflineDb();
    const items = await new Promise<FarmingLogPayload[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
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
  const item: FarmingLogPayload = {
    ...payload,
    client_uuid: payload.client_uuid || `client-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
  };

  memoryMirror = [...memoryMirror.filter((x) => x.client_uuid !== item.client_uuid), item];

  if (!hasIndexedDb()) {
    try {
      localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(memoryMirror));
    } catch {}
    return item;
  }

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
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
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(clientUuid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function clearOfflineQueue(): Promise<void> {
  memoryMirror = [];
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {}
  if (!hasIndexedDb()) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function syncOfflineQueue(
  onSuccess?: (count: number) => void,
  onError?: (err: any) => void
): Promise<number> {
  const queue = await getOfflineQueueAsync();
  if (queue.length === 0) return 0;

  try {
    const results = await batchSyncFarmingLogs(queue);
    await clearOfflineQueue();
    if (onSuccess) onSuccess(results.length);
    return results.length;
  } catch (err) {
    if (onError) onError(err);
    throw err;
  }
}
