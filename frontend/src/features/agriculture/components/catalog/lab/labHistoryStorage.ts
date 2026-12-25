import type { CompatibilitySeverity } from '@/types/agriculture';
import type { SimulatorRow } from './labPresets';

export interface LabHistoryEntry {
  id: string;
  testedAt: string; // ISO string
  overallSeverity: CompatibilitySeverity;
  maxPhiDays: number;
  safeHarvestDate: string;
  plotId: string;
  plotLabel: string;
  activityDate: string;
  tankCapacityLiters: number;
  tankCount: number;
  warningsCount: number;
  rows: SimulatorRow[];
}

const MAX_HISTORY_ENTRIES = 10;

function buildStorageKey(cooperativeId?: string | null, userId?: string | null): string {
  const coopKey = (cooperativeId || 'default-coop').trim();
  const userKey = (userId || 'default-user').trim();
  return `htx_tank_mix_lab_history::${coopKey}::${userKey}`;
}

export function buildSimulationSignature(entry: {
  plotId: string;
  activityDate: string;
  tankCapacityLiters: number;
  tankCount: number;
  rows: SimulatorRow[];
}): string {
  const normalizedRows = entry.rows
    .map((r) => `${r.source}|${r.material_id}|${(r.material_name || r.active_ingredient).trim().toLowerCase()}|${r.quantity_applied}|${r.unit}`)
    .sort()
    .join(';');
  return `${entry.plotId}|${entry.activityDate}|${entry.tankCapacityLiters}|${entry.tankCount}|${normalizedRows}`;
}

export function loadLabHistory(cooperativeId?: string | null, userId?: string | null): LabHistoryEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(buildStorageKey(cooperativeId, userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function saveLabHistoryEntry(
  entry: Omit<LabHistoryEntry, 'id' | 'testedAt'>,
  cooperativeId?: string | null,
  userId?: string | null
): LabHistoryEntry[] {
  const existing = loadLabHistory(cooperativeId, userId);
  const newSig = buildSimulationSignature(entry);

  // Deduplicate identical formula already in history so top entry stays fresh
  const filtered = existing.filter((item) => buildSimulationSignature(item) !== newSig);

  const created: LabHistoryEntry = {
    ...entry,
    id: `lab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    testedAt: new Date().toISOString(),
  };

  const next = [created, ...filtered].slice(0, MAX_HISTORY_ENTRIES);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(buildStorageKey(cooperativeId, userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return next;
}

export function clearLabHistory(cooperativeId?: string | null, userId?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(buildStorageKey(cooperativeId, userId));
  } catch {
    // Ignore
  }
}
