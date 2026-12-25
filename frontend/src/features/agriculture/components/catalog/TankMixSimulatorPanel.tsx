import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FlaskConical,
  RotateCcw,
  MapPin,
  Calendar,
  Droplets,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import type {
  AgrochemicalIngredient,
  CatalogVersion,
  TankMixCheckResult,
  TankMixRecipe,
  TankMixRule,
} from '@/types/agriculture';
import { inventoryApi } from '@/services/inventoryApi';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { checkTankMixCompatibility, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import {
  archiveTankMixRecipe,
  createTankMixRecipe,
  fetchTankMixRecipes,
  restoreTankMixRecipe,
} from '@/services/agrochemicalApi';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/components/ui/ToastNotification';
import { getVietnamDateString } from '@/utils/formatters';
import {
  type LabPresetScenario,
  type SimulatorRow,
  buildDynamicLabPresets,
  resolveBeakerPhenomenon,
} from './lab/labPresets';
import {
  type LabHistoryEntry,
  clearLabHistory,
  loadLabHistory,
  saveLabHistoryEntry,
} from './lab/labHistoryStorage';
import {
  type MixingGuideExportPayload,
  exportMixingGuideExcel,
  exportMixingGuidePdf,
  printMixingGuide,
} from './lab/labMixingGuideExport';
import { LabReagentShelf } from './lab/LabReagentShelf';
import { LabReactionBeaker } from './lab/LabReactionBeaker';
import { LabAnalysisReport } from './lab/LabAnalysisReport';
import { LabRecentHistoryBar } from './lab/LabRecentHistoryBar';
import { LabCoopRecipesPanel } from './lab/LabCoopRecipesPanel';
import { SaveLabRecipeModal } from './lab/SaveLabRecipeModal';

interface TankMixSimulatorPanelProps {
  ingredients: AgrochemicalIngredient[];
  rules?: TankMixRule[];
  activeVersion?: CatalogVersion | null;
  canManageCoop?: boolean;
  onExportPayloadChange?: (payload: MixingGuideExportPayload | null) => void;
}

const TANK_CAPACITY_PRESETS = [16, 20, 200];

export const TankMixSimulatorPanel: React.FC<TankMixSimulatorPanelProps> = ({
  ingredients,
  activeVersion,
  canManageCoop = false,
  onExportPayloadChange,
}) => {
  const queryClient = useQueryClient();
  const { activeCooperative } = useTenantContextStore();
  const { user } = useAuthStore();
  const { showToast } = useToast();

  const [rows, setRows] = useState<SimulatorRow[]>([]);
  const [selectedPlotId, setSelectedPlotId] = useState<string>('');
  const [activityDate, setActivityDate] = useState<string>(getVietnamDateString());
  const [tankCapacityLiters, setTankCapacityLiters] = useState<number>(20);
  const [tankCount, setTankCount] = useState<number>(1);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [result, setResult] = useState<TankMixCheckResult | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSaveRecipeOpen, setIsSaveRecipeOpen] = useState(false);
  const [isSavingRecipe, setIsSavingRecipe] = useState(false);
  const [saveRecipeError, setSaveRecipeError] = useState<string | null>(null);
  const [busyRecipeId, setBusyRecipeId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyEntries, setHistoryEntries] = useState<LabHistoryEntry[]>([]);

  const reqSeqRef = useRef(0);
  const coopId = activeCooperative?.id || user?.cooperative_id || null;
  const userId = user?.id || null;

  useEffect(() => {
    setHistoryEntries(loadLabHistory(coopId, userId));
  }, [coopId, userId]);

  const {
    data: coopRecipes = [],
    isLoading: recipesLoading,
    error: recipesError,
    refetch: refetchRecipes,
  } = useQuery<TankMixRecipe[]>({
    queryKey: ['tank-mix-recipes', coopId],
    queryFn: () => fetchTankMixRecipes(),
    staleTime: 60_000,
  });

  const { data: materials = [] } = useQuery({
    queryKey: ['materials', 'for-simulator'],
    queryFn: () => inventoryApi.getMaterials(),
    staleTime: 120_000,
  });

  const { data: plots = [] } = useQuery({
    queryKey: ['farmPlots', 'for-simulator'],
    queryFn: () => fetchAllPlots(),
    staleTime: 120_000,
  });

  const sprayMaterials = useMemo(
    () =>
      materials.filter((m) => {
        if (m.isBiocontrolAgent) return false;
        const cat = String(m.rawCategory || m.category || '').toUpperCase();
        return cat.includes('PEST') || cat.includes('BVTV') || cat.includes('THUỐC') || cat.includes('FERT');
      }),
    [materials]
  );

  // Build real 1-click experiment presets dynamically from loaded DB ingredients
  const labPresets = useMemo(() => buildDynamicLabPresets(ingredients), [ingredients]);

  const validItems = useMemo(
    () => rows.filter((r) => r.material_name.trim() || r.active_ingredient.trim()),
    [rows]
  );

  const runSimulation = useCallback(
    async (targetRows: SimulatorRow[]) => {
      const items = targetRows.filter((r) => r.material_name.trim() || r.active_ingredient.trim());
      if (items.length === 0) {
        reqSeqRef.current += 1;
        setResult(null);
        setErrorMsg(null);
        setIsChecking(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      setErrorMsg(null);
      setIsChecking(true);

      try {
        const checkRes = await checkTankMixCompatibility({
          plot_id: selectedPlotId || undefined,
          activity_date: activityDate,
          activity_type: 'SPRAYING',
          items: items.map((it) => ({
            material_id: it.material_id || undefined,
            material_name: it.material_name || it.active_ingredient,
            active_ingredient: it.active_ingredient || undefined,
            quantity_applied: Math.max(0.01, (it.quantity_applied || 25) * Math.max(1, tankCount)),
            dose_per_tank: Math.max(0.01, it.quantity_applied || 25),
            tank_capacity_liters: tankCapacityLiters,
            tank_count: tankCount,
            unit: it.unit || 'ml',
            phi_days: it.phi_days || 0,
          })),
        });
        if (reqSeqRef.current === seq) {
          setResult(checkRes);
          const phi = Math.max(
            items.reduce((m, r) => Math.max(m, Number(r.phi_days) || 0), 0),
            checkRes.max_phi_days || 0
          );
          const safeDate = calculateSafeHarvestDate(activityDate, phi);
          const matchedPlot = Array.isArray(plots) ? plots.find((p: any) => p.id === selectedPlotId) : null;
          const pLabel = matchedPlot
            ? `${matchedPlot.plot_code}${matchedPlot.unit_name ? ` — ${matchedPlot.unit_name}` : ''}`
            : '';
          const updatedHistory = saveLabHistoryEntry(
            {
              overallSeverity: checkRes.overall_severity,
              maxPhiDays: phi,
              safeHarvestDate: safeDate,
              plotId: selectedPlotId,
              plotLabel: pLabel,
              activityDate,
              tankCapacityLiters,
              tankCount,
              warningsCount: checkRes.warnings?.length ?? 0,
              rows: items,
            },
            coopId,
            userId
          );
          setHistoryEntries(updatedHistory);
        }
      } catch (err: any) {
        if (reqSeqRef.current === seq) {
          setErrorMsg(
            err?.response?.data?.message || err?.message || 'Không thể chạy mô phỏng kiểm tra tương kỵ.'
          );
        }
      } finally {
        if (reqSeqRef.current === seq) {
          setIsChecking(false);
        }
      }
    },
    [selectedPlotId, activityDate, tankCount, tankCapacityLiters, plots, coopId, userId]
  );

  // Live debounced auto-simulation whenever bottles or bench context change
  useEffect(() => {
    if (validItems.length === 0) {
      reqSeqRef.current += 1;
      setResult(null);
      setErrorMsg(null);
      setIsChecking(false);
      return;
    }

    const timer = window.setTimeout(() => {
      void runSimulation(rows);
    }, 320);

    return () => window.clearTimeout(timer);
  }, [rows, validItems.length, runSimulation]);

  const handleAddRow = (row: SimulatorRow) => {
    setActivePresetId(null);
    setRows((prev) => (prev.length >= 4 ? prev : [...prev, row]));
  };

  const handleUpdateRow = (id: string, patch: Partial<SimulatorRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleRemoveRow = (id: string) => {
    setActivePresetId(null);
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleApplyPreset = (preset: LabPresetScenario) => {
    setActivePresetId(preset.id);
    // Clone rows with fresh ids so React updates cleanly
    const freshRows = preset.rows.map((r, i) => ({
      ...r,
      id: `${preset.id}-${i}-${Date.now()}`,
    }));
    setRows(freshRows);
  };

  const handleReset = () => {
    reqSeqRef.current += 1;
    setRows([]);
    setActivePresetId(null);
    setResult(null);
    setErrorMsg(null);
    setIsChecking(false);
  };

  const handleRemoveProhibitedItems = () => {
    const bannedNames = new Set(
      (result?.resolved_items || [])
        .filter((it) => Boolean(it.banned_match) || Boolean(it.is_restricted_material))
        .map((it) => it.material_name.toLowerCase())
    );

    setActivePresetId(null);
    setRows((prev) =>
      prev.filter((r) => {
        if (r.regulatory_status === 'BANNED') return false;
        const nameLower = (r.material_name || r.active_ingredient).toLowerCase();
        return !bannedNames.has(nameLower);
      })
    );
  };

  const selectedPlot = useMemo(() => {
    if (!selectedPlotId || !Array.isArray(plots)) return null;
    return plots.find((p: any) => p.id === selectedPlotId) || null;
  }, [plots, selectedPlotId]);

  const selectedPlotLabel = selectedPlot
    ? `${selectedPlot.plot_code}${selectedPlot.unit_name ? ` — ${selectedPlot.unit_name}` : ''}`
    : undefined;

  const effectiveMaxPhi = Math.max(
    rows.reduce((m, r) => Math.max(m, Number(r.phi_days) || 0), 0),
    result?.max_phi_days || 0
  );
  const safeHarvestDate = calculateSafeHarvestDate(activityDate, effectiveMaxPhi);
  const phenomenon = resolveBeakerPhenomenon(result, isChecking, validItems.length);

  const exportPayload: MixingGuideExportPayload | null = useMemo(() => {
    if (!result || validItems.length === 0) return null;
    return {
      cooperativeName: activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp',
      preparedBy: user?.full_name || user?.username || 'Kỹ sư nông nghiệp HTX',
      activityDate,
      plotLabel: selectedPlotLabel,
      tankCapacityLiters,
      tankCount,
      effectiveMaxPhi,
      safeHarvestDate,
      rows: validItems,
      result,
    };
  }, [
    result,
    validItems,
    activeCooperative?.legal_name,
    user?.full_name,
    user?.username,
    activityDate,
    selectedPlotLabel,
    tankCapacityLiters,
    tankCount,
    effectiveMaxPhi,
    safeHarvestDate,
  ]);

  useEffect(() => {
    onExportPayloadChange?.(exportPayload);
    return () => {
      onExportPayloadChange?.(null);
    };
  }, [exportPayload, onExportPayloadChange]);

  const handlePrintGuide = () => {
    if (!exportPayload) return;
    printMixingGuide(exportPayload);
  };

  const handleExportPdfGuide = async () => {
    if (!exportPayload) return;
    try {
      setIsExportingPdf(true);
      await exportMixingGuidePdf(exportPayload);
      showToast('Đã tải tệp PDF Phiếu Hướng dẫn Pha bình!', 'success');
    } catch {
      showToast('Mở chế độ Xem trước & In PDF của trình duyệt.', 'warning');
      printMixingGuide(exportPayload);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcelGuide = async () => {
    if (!exportPayload) return;
    try {
      await exportMixingGuideExcel(exportPayload);
      showToast('Đã xuất tệp Excel Phiếu Hướng dẫn Pha bình!', 'success');
    } catch {
      showToast('Không thể xuất tệp Excel Phiếu Hướng dẫn Pha bình.', 'error');
    }
  };

  const handleRestoreHistory = (entry: LabHistoryEntry) => {
    setActivePresetId(null);
    setSelectedPlotId(entry.plotId || '');
    setActivityDate(entry.activityDate || getVietnamDateString());
    setTankCapacityLiters(entry.tankCapacityLiters || 20);
    setTankCount(entry.tankCount || 1);
    setRows(
      entry.rows.map((r, i) => ({
        ...r,
        id: `hist-${i}-${Date.now()}`,
      }))
    );
    showToast('Đã nạp lại công thức thí nghiệm vào cốc pha!', 'info');
  };

  const handleClearHistory = () => {
    clearLabHistory(coopId, userId);
    setHistoryEntries([]);
    showToast('Đã xóa lịch sử thí nghiệm tạm trên trình duyệt.', 'info');
  };

  const handleSaveStandardRecipe = async (form: {
    name: string;
    target_pest?: string;
    crop_name?: string;
    notes?: string;
  }) => {
    if (validItems.length === 0) return;
    try {
      setIsSavingRecipe(true);
      setSaveRecipeError(null);
      const saved = await createTankMixRecipe({
        ...form,
        tank_capacity_liters: tankCapacityLiters,
        items: validItems.map((it) => ({
          source: it.source,
          material_id: it.material_id || null,
          material_name: it.material_name || it.active_ingredient,
          active_ingredient: it.active_ingredient || it.material_name,
          quantity_applied: Math.max(0.01, it.quantity_applied || 25),
          unit: it.unit || 'ml',
          phi_days: it.phi_days || 0,
          formulation: it.formulation || null,
          category: it.category || null,
          resistance_group: it.resistance_group || null,
          compatibility_tags: it.compatibility_tags || [],
        })),
      });
      setIsSaveRecipeOpen(false);
      showToast(`Đã lưu Công thức Chuẩn HTX (${saved.recipe_code}) vào Sổ tay dùng chung!`, 'success');
      await queryClient.invalidateQueries({ queryKey: ['tank-mix-recipes'] });
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể lưu Công thức Chuẩn HTX.';
      setSaveRecipeError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSavingRecipe(false);
    }
  };

  const handleLoadRecipeIntoBeaker = (recipe: TankMixRecipe) => {
    setActivePresetId(null);
    setTankCapacityLiters(Math.max(1, Number(recipe.tank_capacity_liters) || 20));
    setTankCount(1);
    setRows(
      (recipe.items || []).slice(0, 4).map((it, i) => ({
        id: `rcp-${recipe.id}-${i}-${Date.now()}`,
        source: it.source || (it.material_id ? 'WAREHOUSE' : 'CATALOG'),
        material_id: it.material_id || '',
        material_name: it.material_name || it.active_ingredient,
        active_ingredient: it.active_ingredient || it.material_name,
        phi_days: it.phi_days ?? 0,
        quantity_applied: it.quantity_applied ?? 25,
        unit: it.unit || 'ml',
        formulation: it.formulation || null,
        category: it.category || null,
        regulatory_status: 'ALLOWED',
        compatibility_tags: it.compatibility_tags || [],
        resistance_group: it.resistance_group || null,
      }))
    );
    showToast(`Đã nạp công thức chuẩn ${recipe.recipe_code} vào cốc thí nghiệm!`, 'info');
  };

  const handleArchiveRecipe = async (recipe: TankMixRecipe) => {
    if (!canManageCoop) return;
    try {
      setBusyRecipeId(recipe.id);
      await archiveTankMixRecipe(recipe.id);
      showToast(`Đã thu hồi / lưu trữ công thức ${recipe.recipe_code}.`, 'info');
      await queryClient.invalidateQueries({ queryKey: ['tank-mix-recipes'] });
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể thu hồi công thức.', 'error');
    } finally {
      setBusyRecipeId(null);
    }
  };

  const handleRestoreRecipe = async (recipe: TankMixRecipe) => {
    if (!canManageCoop) return;
    try {
      setBusyRecipeId(recipe.id);
      await restoreTankMixRecipe(recipe.id);
      showToast(`Đã khôi phục công thức ${recipe.recipe_code} sang trạng thái Đang áp dụng!`, 'success');
      await queryClient.invalidateQueries({ queryKey: ['tank-mix-recipes'] });
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể khôi phục công thức.', 'error');
    } finally {
      setBusyRecipeId(null);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Laboratory Console Header + 1-Click Live Experiment Presets */}
      <div className="rounded-2xl bg-slate-900 text-slate-100 border border-slate-800 p-4 space-y-3.5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
                <FlaskConical className="w-4 h-4" />
              </span>
              <h3 className="text-sm font-black text-white tracking-tight">
                Phòng Thí Nghiệm Phối Trộn Bình Phun (Tank-Mix Virtual Lab)
              </h3>
              {activeVersion && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10.5px] font-mono font-bold text-emerald-300">
                  <BookOpen className="w-3 h-3" />
                  <span>{activeVersion.version_code}</span>
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-slate-300 leading-relaxed max-w-3xl">
              Chọn các lọ hóa chất trên tủ để đổ vào cốc thủy tinh và quan sát trực quan phản ứng{' '}
              <strong className="text-white">kết tủa, cháy lá, diệt vi sinh, thuốc cấm</strong>, kèm mô phỏng thứ tự pha{' '}
              <strong className="text-sky-300">W-A-L-E-S</strong> và ngày hái an toàn <strong className="text-emerald-300">PHI</strong>.{' '}
              <span className="text-slate-400">(Môi trường thử nghiệm — không ghi vào Nhật ký)</span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11.5px] transition cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rửa cốc / Làm mới</span>
          </button>
        </div>

        {/* 1-Click Live Experiment Scenarios (Dynamically bound to real DB ingredients) */}
        {labPresets.length > 0 && (
          <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-black uppercase tracking-wider text-slate-400 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Thí nghiệm mẫu nhanh:</span>
            </span>
            {labPresets.map((preset) => {
              const isSelected = activePresetId === preset.id;
              const toneClass =
                preset.tone === 'emerald'
                  ? isSelected
                    ? 'bg-emerald-600 text-white border-emerald-400'
                    : 'bg-emerald-950/70 text-emerald-200 border-emerald-700/60 hover:bg-emerald-900/70'
                  : preset.tone === 'amber'
                  ? isSelected
                    ? 'bg-amber-600 text-white border-amber-400'
                    : 'bg-amber-950/70 text-amber-200 border-amber-700/60 hover:bg-amber-900/70'
                  : preset.tone === 'red'
                  ? isSelected
                    ? 'bg-red-700 text-white border-red-400'
                    : 'bg-red-950/70 text-red-200 border-red-700/60 hover:bg-red-900/70'
                  : isSelected
                  ? 'bg-rose-600 text-white border-rose-400'
                  : 'bg-rose-950/70 text-rose-200 border-rose-700/60 hover:bg-rose-900/70';

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  title={preset.description}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition cursor-pointer active:scale-[0.98] ${toneClass}`}
                >
                  <span>{preset.label}</span>
                  <span className="text-[9.5px] opacity-80 font-mono">({preset.shortTag})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Lab Bench Context Strip: Plot + Spray Date + Tank Volume */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
        <div className="lg:col-span-5">
          <label className="font-bold text-slate-700 mb-1 flex items-center gap-1 text-[11px]">
            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Thửa đất dự kiến phun (kiểm tra thiên địch 21 ngày &amp; định mức/ha)</span>
          </label>
          <select
            value={selectedPlotId}
            onChange={(e) => setSelectedPlotId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 text-xs"
          >
            <option value="">-- Chỉ kiểm tra tương kỵ hóa lý / sinh học trong cốc --</option>
            {(Array.isArray(plots) ? plots : []).map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.plot_code} {p.unit_name ? `— ${p.unit_name}` : ''}
                {p.area ? ` (${p.area < 100 ? `${p.area} ha` : `${p.area} m²`})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label className="font-bold text-slate-700 mb-1 flex items-center gap-1 text-[11px]">
            <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Ngày dự kiến phun</span>
          </label>
          <input
            type="date"
            value={activityDate}
            onChange={(e) => setActivityDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono font-bold text-slate-800 text-xs"
          />
        </div>

        <div className="lg:col-span-4">
          <div className="flex items-center justify-between mb-1">
            <label className="font-bold text-slate-700 flex items-center gap-1 text-[11px]">
              <Droplets className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Cỡ bình (L) × Số bình</span>
            </label>
            <div className="flex items-center gap-1">
              {TANK_CAPACITY_PRESETS.map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setTankCapacityLiters(cap)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer transition ${
                    tankCapacityLiters === cap
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {cap}L
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={5}
              max={2000}
              value={tankCapacityLiters}
              onChange={(e) => setTankCapacityLiters(Math.max(1, Number(e.target.value) || 20))}
              className="w-1/2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono font-bold text-slate-800 text-xs"
              title="Dung tích mỗi bình phun (Lít)"
            />
            <span className="font-bold text-slate-400">×</span>
            <input
              type="number"
              min={1}
              max={200}
              value={tankCount}
              onChange={(e) => setTankCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-1/2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono font-bold text-slate-800 text-xs"
              title="Tổng số bình phun cho thửa"
            />
          </div>
        </div>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold text-xs">
          {errorMsg}
        </div>
      )}

      {/* Main Asymmetric Laboratory Workbench (5:7 split) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-5">
          <LabReagentShelf
            ingredients={ingredients}
            warehouseMaterials={sprayMaterials}
            rows={rows}
            tankCount={tankCount}
            maxSlots={4}
            onAddRow={handleAddRow}
            onUpdateRow={handleUpdateRow}
            onRemoveRow={handleRemoveRow}
          />
        </div>
        <div className="xl:col-span-7">
          <LabReactionBeaker
            rows={rows}
            result={result}
            phenomenon={phenomenon}
            isChecking={isChecking}
            tankCapacityLiters={tankCapacityLiters}
            tankCount={tankCount}
            onRunSimulation={() => void runSimulation(rows)}
          />
        </div>
      </div>

      {/* Live Analytical Readout & Reaction Details */}
      <LabAnalysisReport
        rows={rows}
        result={result}
        isChecking={isChecking}
        effectiveMaxPhi={effectiveMaxPhi}
        safeHarvestDate={safeHarvestDate}
        tankCapacityLiters={tankCapacityLiters}
        tankCount={tankCount}
        selectedPlotLabel={selectedPlotLabel}
        isExportingPdf={isExportingPdf}
        canManageCoop={canManageCoop}
        onRemoveProhibitedItems={handleRemoveProhibitedItems}
        onOpenSaveRecipe={() => {
          setSaveRecipeError(null);
          setIsSaveRecipeOpen(true);
        }}
        onPrintGuide={handlePrintGuide}
        onExportPdfGuide={() => void handleExportPdfGuide()}
        onExportExcelGuide={() => void handleExportExcelGuide()}
      />

      {/* Gói 2: Sổ tay Công thức Phối trộn Chuẩn của HTX (Lưu PostgreSQL dùng chung) */}
      <LabCoopRecipesPanel
        recipes={coopRecipes}
        isLoading={recipesLoading}
        error={recipesError}
        canManageCoop={canManageCoop}
        busyRecipeId={busyRecipeId}
        onLoadIntoBeaker={handleLoadRecipeIntoBeaker}
        onArchiveRecipe={(r) => void handleArchiveRecipe(r)}
        onRestoreRecipe={(r) => void handleRestoreRecipe(r)}
        onRetry={() => void refetchRecipes()}
      />

      {/* Lịch sử 10 lần thử nghiệm gần đây (cục bộ theo tài khoản/HTX) */}
      <LabRecentHistoryBar
        entries={historyEntries}
        onRestore={handleRestoreHistory}
        onClear={handleClearHistory}
      />

      {/* Modal lưu công thức chuẩn HTX */}
      <SaveLabRecipeModal
        isOpen={isSaveRecipeOpen}
        rows={validItems}
        result={result}
        tankCapacityLiters={tankCapacityLiters}
        effectiveMaxPhi={effectiveMaxPhi}
        isSubmitting={isSavingRecipe}
        errorMsg={saveRecipeError}
        onClose={() => setIsSaveRecipeOpen(false)}
        onSubmit={handleSaveStandardRecipe}
      />
    </div>
  );
};
