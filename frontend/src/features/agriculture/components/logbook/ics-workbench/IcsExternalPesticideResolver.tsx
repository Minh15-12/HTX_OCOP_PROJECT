import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Link2,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AgrochemicalIngredient, FarmingLog, FarmingLogItem } from '@/types/agriculture';
import {
  fetchCatalogIngredients,
  promoteIngredientToCoopDictionary,
} from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import {
  COMPATIBILITY_TAG_OPTIONS,
  FORMULATION_OPTIONS,
} from '../../../constants/agrochemicalTaxonomy';

interface ExternalCheckState {
  labelVerified: boolean;
  sourceVerified: boolean;
  requireKcsSampling: boolean;
}

interface IcsExternalPesticideResolverProps {
  log: FarmingLog;
  canReview: boolean;
  isSeasonReadOnly: boolean;
  externalState: ExternalCheckState;
  onChangeExternalState: (next: ExternalCheckState) => void;
  onResolved: () => void;
}

type CategoryOption = 'CHEMICAL' | 'BIO' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT';

const CATEGORY_OPTIONS: Array<{ value: CategoryOption; label: string }> = [
  { value: 'CHEMICAL', label: 'Hóa học' },
  { value: 'BIO', label: 'Sinh học / Vi sinh' },
  { value: 'MINERAL', label: 'Khoáng (Đồng/Lưu huỳnh/Dầu)' },
  { value: 'FERTILIZER', label: 'Phân bón lá' },
  { value: 'ADJUVANT', label: 'Phụ gia / Bám dính' },
];

function inferFormulationFromName(name?: string | null): string {
  if (!name) return '';
  const m = String(name).match(/\b(WP|WG|WDG|SC|SL|EC|EW|OD|DC|SG|GR)\b/i);
  if (!m) return '';
  const code = m[1].toUpperCase();
  return code === 'WDG' ? 'WG' : code;
}

export const IcsExternalPesticideResolver: React.FC<IcsExternalPesticideResolverProps> = ({
  log,
  canReview,
  isSeasonReadOnly,
  externalState,
  onChangeExternalState,
  onResolved,
}) => {
  const { showToast } = useToast();
  const items = Array.isArray(log.items) ? log.items : [];
  const unknownItems = items.filter(
    (it) => it.is_unknown_material || (it.is_external_purchase && !it.ingredient_id)
  );
  const hasExternalPurchase = Boolean(log.is_external_purchase) || items.some((it) => it.is_external_purchase);

  const [mode, setMode] = useState<'NEW' | 'MAP'>('NEW');
  const [canonicalDrafts, setCanonicalDrafts] = useState<Record<string, string>>({});
  const [phiDrafts, setPhiDrafts] = useState<Record<string, number>>({});
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, CategoryOption>>({});
  const [formulationDrafts, setFormulationDrafts] = useState<Record<string, string>>({});
  const [resistanceDrafts, setResistanceDrafts] = useState<Record<string, string>>({});
  const [tagsDrafts, setTagsDrafts] = useState<Record<string, string[]>>({});
  const [expandedTechByItem, setExpandedTechByItem] = useState<Record<string, boolean>>({});
  const [createMaterialFlag, setCreateMaterialFlag] = useState<boolean>(false);
  const [selectedExistingIngByItem, setSelectedExistingIngByItem] = useState<Record<string, string>>({});
  const [ingSearch, setIngSearch] = useState('');
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);

  useEffect(() => {
    const nextNames: Record<string, string> = {};
    const nextPhis: Record<string, number> = {};
    const nextCategories: Record<string, CategoryOption> = {};
    const nextFormulations: Record<string, string> = {};
    const nextResistance: Record<string, string> = {};
    const nextTags: Record<string, string[]> = {};
    const nextExpanded: Record<string, boolean> = {};

    for (const it of unknownItems) {
      const k = it.id || it.material_name;
      nextNames[k] = (it.active_ingredient || it.material_name || '').trim();
      nextPhis[k] = Number(it.phi_days || 7);
      nextCategories[k] = 'CHEMICAL';
      nextFormulations[k] = inferFormulationFromName(it.material_name);
      nextResistance[k] = (it.resistance_group || '').trim();
      nextTags[k] = Array.isArray(it.compatibility_tags_snapshot) ? [...it.compatibility_tags_snapshot] : [];
      nextExpanded[k] = false;
    }

    setCanonicalDrafts(nextNames);
    setPhiDrafts(nextPhis);
    setCategoryDrafts(nextCategories);
    setFormulationDrafts(nextFormulations);
    setResistanceDrafts(nextResistance);
    setTagsDrafts(nextTags);
    setExpandedTechByItem(nextExpanded);
    setSelectedExistingIngByItem({});
    setIngSearch('');
  }, [log.id]);

  const shouldLoadCatalog = canReview && !isSeasonReadOnly && unknownItems.length > 0;
  const { data: allowedIngredients = [] } = useQuery<AgrochemicalIngredient[]>({
    queryKey: ['agrochemical-allowed-ingredients'],
    queryFn: () => fetchCatalogIngredients({ regulatory_status: 'ALLOWED' }),
    enabled: shouldLoadCatalog,
    staleTime: 300_000,
  });

  const filteredIngredients = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    const list = q
      ? allowedIngredients.filter(
          (ing) =>
            ing.canonical_name.toLowerCase().includes(q) ||
            (Array.isArray(ing.aliases) && ing.aliases.some((a: string) => String(a).toLowerCase().includes(q)))
        )
      : allowedIngredients;
    return list.slice(0, 60);
  }, [allowedIngredients, ingSearch]);

  if (!canReview || isSeasonReadOnly || (!hasExternalPurchase && unknownItems.length === 0)) {
    return null;
  }

  const toggleTag = (key: string, tagCode: string) => {
    setTagsDrafts((prev) => {
      const cur = prev[key] || [];
      const next = cur.includes(tagCode) ? cur.filter((t) => t !== tagCode) : [...cur, tagCode];
      return { ...prev, [key]: next };
    });
  };

  const handlePromoteNew = async (it: FarmingLogItem) => {
    const key = it.id || it.material_name;
    const canonical = (canonicalDrafts[key] || it.active_ingredient || it.material_name || '').trim();
    const phi = Math.max(0, Number(phiDrafts[key] ?? it.phi_days ?? 7) || 0);
    const category = categoryDrafts[key] || 'CHEMICAL';
    const formulation = (formulationDrafts[key] || '').trim() || undefined;
    const resistanceGroup = (resistanceDrafts[key] || it.resistance_group || '').trim() || undefined;
    const compatibilityTags = tagsDrafts[key] || [];

    if (!canonical) {
      showToast('Vui lòng nhập tên hoạt chất chuẩn trước khi lưu.', 'warning');
      return;
    }

    try {
      setSubmittingKey(key);
      const res = await promoteIngredientToCoopDictionary({
        canonical_name: canonical,
        aliases: [it.material_name],
        regulatory_status: 'ALLOWED',
        category,
        formulation,
        resistance_group: resistanceGroup,
        compatibility_tags: compatibilityTags,
        default_phi_days: phi,
        farming_log_item_id: it.id,
        create_material: createMaterialFlag,
        material_name: createMaterialFlag ? it.material_name : undefined,
        material_unit: createMaterialFlag ? it.unit || 'Gói' : undefined,
      });

      const recalcTier = res?.resolved_farming_log?.ics_risk_tier;
      showToast(
        recalcTier
          ? `Đã chuẩn hóa "${it.material_name}" (PHI ${phi} ngày${formulation ? ` • ${formulation}` : ''}) và cập nhật lại Tank-Mix/PHI.`
          : `Đã chuẩn hóa "${it.material_name}" vào Từ điển HTX!`,
        'success'
      );
      onResolved();
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể chuẩn hóa thuốc mới.', 'error');
    } finally {
      setSubmittingKey(null);
    }
  };

  const handleMapExisting = async (it: FarmingLogItem) => {
    const key = it.id || it.material_name;
    const targetId = selectedExistingIngByItem[key];
    if (!targetId) {
      showToast('Vui lòng chọn hoạt chất hợp chuẩn trong Từ điển HTX để ánh xạ.', 'warning');
      return;
    }

    try {
      setSubmittingKey(key);
      await promoteIngredientToCoopDictionary({
        existing_ingredient_id: targetId,
        aliases: [it.material_name],
        farming_log_item_id: it.id,
        create_material: createMaterialFlag,
        material_name: createMaterialFlag ? it.material_name : undefined,
        material_unit: createMaterialFlag ? it.unit || 'Gói' : undefined,
      });

      showToast(`Đã ánh xạ "${it.material_name}" vào Từ điển HTX và chạy lại kiểm tra Tank-Mix/PHI!`, 'success');
      onResolved();
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Không thể ánh xạ hoạt chất.', 'error');
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <div className="space-y-2">
      {/* 1. Xử lý thuốc lạ chưa chuẩn hóa (Tạo mới hoặc Ánh xạ vào hoạt chất sẵn có) */}
      {unknownItems.length > 0 && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-black text-amber-950 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>Xử lý thuốc mua ngoài chưa chuẩn hóa ({unknownItems.length})</span>
            </span>
            <div className="inline-flex rounded-lg bg-amber-100 p-0.5 border border-amber-200">
              <button
                type="button"
                onClick={() => setMode('NEW')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition ${
                  mode === 'NEW' ? 'bg-white text-amber-950 shadow-2xs' : 'text-amber-800'
                }`}
              >
                + Chuẩn hóa mới
              </button>
              <button
                type="button"
                onClick={() => setMode('MAP')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition inline-flex items-center gap-1 ${
                  mode === 'MAP' ? 'bg-white text-amber-950 shadow-2xs' : 'text-amber-800'
                }`}
              >
                <Link2 className="w-2.5 h-2.5" />
                Gắn hoạt chất có sẵn
              </button>
            </div>
          </div>

          {mode === 'MAP' && (
            <input
              type="text"
              value={ingSearch}
              onChange={(e) => setIngSearch(e.target.value)}
              placeholder="Tìm nhanh hoạt chất (vd: Mancozeb, Azadirachtin...)"
              className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10.5px] focus:outline-none focus:border-amber-500"
            />
          )}

          {unknownItems.map((it, i) => {
            const key = it.id || it.material_name;
            const isBusy = submittingKey === key;
            const selectedTags = tagsDrafts[key] || [];
            const isTechOpen = Boolean(expandedTechByItem[key]);
            const curFormulation = formulationDrafts[key] || '';

            return (
              <div key={key || i} className="bg-white p-2 rounded-lg border border-amber-200 space-y-1.5">
                <div className="font-black text-slate-900 break-words whitespace-normal">
                  {it.material_name}
                  {it.resistance_group ? (
                    <span className="ml-1.5 text-[10px] font-bold text-slate-500">({it.resistance_group})</span>
                  ) : null}
                </div>

                {mode === 'NEW' ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={canonicalDrafts[key] ?? ''}
                        onChange={(e) => setCanonicalDrafts((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder="Tên hoạt chất chuẩn..."
                        className="flex-1 min-w-[140px] rounded border border-slate-300 px-2 py-1 text-[10.5px]"
                      />
                      <label className="inline-flex items-center gap-1 font-bold text-[10px] text-slate-700">
                        PHI:
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={phiDrafts[key] ?? 7}
                          onChange={(e) =>
                            setPhiDrafts((p) => ({ ...p, [key]: parseInt(e.target.value, 10) || 0 }))
                          }
                          className="w-12 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-center"
                        />
                        ngày
                      </label>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePromoteNew(it)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-black text-[10px] cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        <span>{isBusy ? 'Đang xử lý...' : 'Chuẩn hóa & Kiểm tra lại'}</span>
                      </button>
                    </div>

                    {/* Nút mở rộng Thông số kỹ thuật Tank-Mix & W-A-L-E-S */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTechByItem((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer transition"
                    >
                      <span className="inline-flex items-center gap-1">
                        <FlaskConical className="w-3 h-3 text-emerald-700 shrink-0" />
                        <span>
                          Thông số kỹ thuật Tank-Mix &amp; W-A-L-E-S
                          {curFormulation || selectedTags.length > 0
                            ? ` (${[curFormulation ? `Dạng ${curFormulation}` : '', selectedTags.length > 0 ? `${selectedTags.length} nhãn tương kỵ` : ''].filter(Boolean).join(' • ')})`
                            : ' (Dạng thuốc, Nhóm, Nhãn tương kỵ)'}
                        </span>
                      </span>
                      {isTechOpen ? <ChevronUp className="w-3 h-3 shrink-0" /> : <ChevronDown className="w-3 h-3 shrink-0" />}
                    </button>

                    {isTechOpen && (
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-[10px]">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                          <div>
                            <label className="block font-bold text-slate-600 mb-0.5">Nhóm chế phẩm</label>
                            <select
                              value={categoryDrafts[key] || 'CHEMICAL'}
                              onChange={(e) =>
                                setCategoryDrafts((p) => ({
                                  ...p,
                                  [key]: e.target.value as CategoryOption,
                                }))
                              }
                              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[10.5px] font-semibold"
                            >
                              {CATEGORY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block font-bold text-slate-600 mb-0.5">Dạng thuốc (W-A-L-E-S)</label>
                            <select
                              value={curFormulation}
                              onChange={(e) =>
                                setFormulationDrafts((p) => ({ ...p, [key]: e.target.value }))
                              }
                              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[10.5px] font-semibold"
                            >
                              <option value="">-- Chưa chọn --</option>
                              {FORMULATION_OPTIONS.map((opt) => (
                                <option key={opt.code} value={opt.code}>
                                  {opt.code} — {opt.label.split('—')[1]?.trim() || opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block font-bold text-slate-600 mb-0.5">Mã kháng (IRAC/FRAC)</label>
                            <input
                              type="text"
                              value={resistanceDrafts[key] ?? ''}
                              onChange={(e) =>
                                setResistanceDrafts((p) => ({ ...p, [key]: e.target.value }))
                              }
                              placeholder="VD: IRAC 5, FRAC 11..."
                              className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-[10.5px] font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="font-bold text-slate-600 mb-1">
                            Nhãn đặc tính tương kỵ ({selectedTags.length} đã chọn — giúp máy tự bắt tương kỵ ngay):
                          </div>
                          <div className="flex flex-wrap gap-1 max-h-[115px] overflow-y-auto custom-form-scrollbar pr-0.5">
                            {COMPATIBILITY_TAG_OPTIONS.map((tag) => {
                              const active = selectedTags.includes(tag.code);
                              return (
                                <button
                                  key={tag.code}
                                  type="button"
                                  title={tag.hint}
                                  onClick={() => toggleTag(key, tag.code)}
                                  className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold cursor-pointer transition ${
                                    active
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:border-emerald-300'
                                  }`}
                                >
                                  {active ? '✓ ' : '+ '}
                                  {tag.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={selectedExistingIngByItem[key] || ''}
                      onChange={(e) =>
                        setSelectedExistingIngByItem((p) => ({ ...p, [key]: e.target.value }))
                      }
                      className="flex-1 min-w-[160px] rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px]"
                    >
                      <option value="">-- Chọn hoạt chất trong Từ điển HTX --</option>
                      {filteredIngredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.canonical_name} (PHI {ing.default_phi_days}n
                          {ing.resistance_group ? ` • ${ing.resistance_group}` : ''})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isBusy || !selectedExistingIngByItem[key]}
                      onClick={() => handleMapExisting(it)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-black text-[10px] cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
                      <span>{isBusy ? 'Đang gắn...' : 'Ánh xạ & Kiểm tra lại'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={createMaterialFlag}
              onChange={(e) => setCreateMaterialFlag(e.target.checked)}
              className="rounded border-amber-400 text-amber-600"
            />
            <span>Đồng thời lưu tên thương mại này vào Danh mục Vật tư kho HTX (tồn kho 0)</span>
          </label>
        </div>
      )}

      {/* 2. Checklist đối soát vật tư mua ngoài sau khi đã rõ hoạt chất */}
      {hasExternalPurchase && (
        <div className="p-2.5 rounded-xl bg-sky-50/90 border border-sky-200 space-y-1.5 text-[10.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-sky-950 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>Đối soát thuốc tự mua ngoài (VietGAP)</span>
            </span>
            {unknownItems.length === 0 && (!externalState.labelVerified || !externalState.sourceVerified) && (
              <button
                type="button"
                onClick={() =>
                  onChangeExternalState({
                    ...externalState,
                    labelVerified: true,
                    sourceVerified: true,
                  })
                }
                className="px-2 py-0.5 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-black text-[9.5px] cursor-pointer inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Xác nhận đủ 2 mục</span>
              </button>
            )}
          </div>

          <label className="flex items-start gap-1.5 text-slate-800 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={externalState.labelVerified}
              onChange={(e) => onChangeExternalState({ ...externalState, labelVerified: e.target.checked })}
              className="mt-0.5 rounded border-sky-400 text-sky-700"
            />
            <span>Đã soi ảnh nhãn bao bì, hoạt chất, nồng độ &amp; hạn sử dụng rõ nét</span>
          </label>

          <label className="flex items-start gap-1.5 text-slate-800 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={externalState.sourceVerified}
              onChange={(e) => onChangeExternalState({ ...externalState, sourceVerified: e.target.checked })}
              className="mt-0.5 rounded border-sky-400 text-sky-700"
            />
            <span>Đã đối chiếu đại lý BVTV hợp pháp (không thuộc danh mục cấm TT 75/2025)</span>
          </label>

          <label className="flex items-start gap-1.5 text-amber-900 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={externalState.requireKcsSampling}
              onChange={(e) => onChangeExternalState({ ...externalState, requireKcsSampling: e.target.checked })}
              className="mt-0.5 rounded border-amber-400 text-amber-600"
            />
            <span>Ghi chú ưu tiên lấy mẫu kiểm định dư lượng KCS trước thu hoạch</span>
          </label>
        </div>
      )}
    </div>
  );
};
