import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgrochemicalIngredient,
  FarmingLogItem,
  TankMixCheckResult,
  TankMixRule,
} from '@/types/agriculture';
import { checkTankMixCompatibility } from '@/services/farmingLogApi';
import { fetchCatalogIngredients, fetchCompatibilityRules } from '@/services/agrochemicalApi';
import { getAgrochemCatalogCache, saveAgrochemCatalogCache } from '../utils/offlineLogStorage';
import { evaluateTankMixOffline } from '../utils/offlineCompatibilityChecker';
import { useAuthStore } from '@/stores/authStore';

interface UseTankMixCompatibilityProps {
  enabled: boolean;
  plotId?: string;
  activityDate?: string;
  activityType?: string;
  items: FarmingLogItem[];
}

export function useTankMixCompatibility({
  enabled,
  plotId,
  activityDate,
  activityType = 'SPRAYING',
  items,
}: UseTankMixCompatibilityProps) {
  const { user } = useAuthStore();
  const [catalogIngredients, setCatalogIngredients] = useState<AgrochemicalIngredient[]>([]);
  const [cachedRules, setCachedRules] = useState<TankMixRule[]>([]);
  const [compatResult, setCompatResult] = useState<TankMixCheckResult | null>(null);
  const [isCheckingCompat, setIsCheckingCompat] = useState(false);

  const reqSeqRef = useRef(0);

  // Hydrate versioned catalog + rules on mount / date change and persist to IndexedDB v2
  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        if (navigator.onLine) {
          const [ingredients, rules] = await Promise.all([
            fetchCatalogIngredients({ date: activityDate || undefined }),
            fetchCompatibilityRules(),
          ]);
          if (!active) return;
          setCatalogIngredients(ingredients);
          setCachedRules(rules);
          void saveAgrochemCatalogCache({
            cooperative_id: user?.cooperative_id || null,
            ingredients,
            rules,
            updated_at: new Date().toISOString(),
          });
          return;
        }
      } catch {
        // Fallback smoothly to IndexedDB cache
      }

      const cached = await getAgrochemCatalogCache();
      if (active && cached) {
        setCatalogIngredients(cached.ingredients || []);
        setCachedRules(cached.rules || []);
      }
    };

    void loadCatalog();
    return () => {
      active = false;
    };
  }, [activityDate, user?.cooperative_id]);

  const validItems = useMemo(
    () =>
      items.filter(
        (it) =>
          (it.material_id && it.material_id.trim() !== '') ||
          (it.material_name && it.material_name.trim() !== '') ||
          (it.active_ingredient && it.active_ingredient.trim() !== '')
      ),
    [items]
  );

  // Debounced live compatibility check (online authoritative endpoint + offline IDB fallback)
  useEffect(() => {
    const isBiocontrolPlotCheck = activityType === 'BIOCONTROL' && Boolean(plotId);
    if (!enabled || (validItems.length === 0 && !isBiocontrolPlotCheck)) {
      reqSeqRef.current += 1;
      setIsCheckingCompat(false);
      setCompatResult(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    const timer = window.setTimeout(async () => {
      setIsCheckingCompat(true);
      try {
        if (navigator.onLine) {
          const serverRes = await checkTankMixCompatibility({
            plot_id: plotId || undefined,
            activity_date: activityDate || undefined,
            activity_type: activityType,
            items: validItems,
          });
          if (reqSeqRef.current === seq) {
            setCompatResult(serverRes);
          }
          return;
        }
      } catch {
        // Offline / transient network issue -> compute from cached catalog
      } finally {
        if (reqSeqRef.current === seq) {
          setIsCheckingCompat(false);
        }
      }

      if (reqSeqRef.current === seq) {
        if (validItems.length === 0) {
          setCompatResult({
            overall_severity: 'SAFE',
            max_phi_days: 0,
            requires_kcs_lab: false,
            has_unknown_material: false,
            requires_jar_test: false,
            warnings: [],
            wales_order: [],
            resolved_items: [],
          });
        } else {
          const offlineRes = evaluateTankMixOffline(validItems, catalogIngredients, cachedRules);
          setCompatResult(offlineRes);
        }
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [enabled, plotId, activityDate, activityType, validItems, catalogIngredients, cachedRules]);

  return {
    catalogIngredients,
    cachedRules,
    compatResult,
    isCheckingCompat,
    setCompatResult,
  };
}
