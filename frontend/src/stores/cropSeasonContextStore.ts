import { useState, useEffect, useCallback } from 'react';
import { tokenStorage } from '@/services/tokenStorage';

export interface CropSeasonOption {
  id: string;
  season_code: string;
  season_name: string;
  year: number;
  status: 'PLANNING' | 'ACTIVE' | 'HARVESTING' | 'COMPLETED';
}

const STORAGE_KEY = 'htx_selected_crop_season';
const EVENT_NAME = 'htx_crop_season_changed';

const getStorageKey = () => tokenStorage.getTenantScopedKey(STORAGE_KEY);

const readScopedSeasonId = (): string => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return localStorage.getItem(getStorageKey()) || '';
  } catch {
    return '';
  }
};

export function useCropSeasonContextStore() {
  const [selectedSeasonId, setSelectedSeasonIdState] = useState<string>(readScopedSeasonId);

  useEffect(() => {
    const handleSeasonChanged = (e: any) => {
      const newSeasonId = e?.detail?.seasonId;
      if (typeof newSeasonId === 'string') {
        setSelectedSeasonIdState(newSeasonId);
      } else {
        setSelectedSeasonIdState(readScopedSeasonId());
      }
    };

    window.addEventListener(EVENT_NAME, handleSeasonChanged);
    window.addEventListener('tenant-context-updated', handleSeasonChanged);
    return () => {
      window.removeEventListener(EVENT_NAME, handleSeasonChanged);
      window.removeEventListener('tenant-context-updated', handleSeasonChanged);
    };
  }, []);

  const setSelectedSeasonId = useCallback((seasonId: string) => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(getStorageKey(), seasonId);
    } catch {}
    setSelectedSeasonIdState(seasonId);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { seasonId } }));
  }, []);

  return {
    selectedSeasonId,
    setSelectedSeasonId,
  };
}
