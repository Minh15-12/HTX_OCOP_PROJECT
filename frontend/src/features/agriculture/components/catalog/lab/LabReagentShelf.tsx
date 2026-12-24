import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Check,
  Trash2,
  ShieldAlert,
  Package,
  FlaskConical,
  PenLine,
  Beaker,
} from 'lucide-react';
import type { AgrochemicalIngredient } from '@/types/agriculture';
import {
  type SimulatorRow,
  createRowFromIngredient,
  getReagentVisualStyle,
  inferWalesCode,
  WALES_META,
} from './labPresets';

export interface WarehouseSprayMaterial {
  id: string;
  name: string;
  sku?: string;
  activeIngredient?: string;
  phiDays?: number;
  usageUnit?: string;
  category?: string;
  rawCategory?: string;
  isBiocontrolAgent?: boolean;
}

interface LabReagentShelfProps {
  ingredients: AgrochemicalIngredient[];
  warehouseMaterials: WarehouseSprayMaterial[];
  rows: SimulatorRow[];
  tankCount: number;
  maxSlots?: number;
  onAddRow: (row: SimulatorRow) => void;
  onUpdateRow: (id: string, patch: Partial<SimulatorRow>) => void;
  onRemoveRow: (id: string) => void;
}

const MiniBottleIcon: React.FC<{ liquidHex: string; capHex: string; banned?: boolean }> = ({
  liquidHex,
  capHex,
  banned,
}) => (
  <svg viewBox="0 0 28 36" className="w-7 h-9 shrink-0" aria-hidden="true">
    {/* Cap */}
    <rect x="9" y="1.5" width="10" height="4.5" rx="1.2" fill={capHex} />
    {/* Neck */}
    <rect x="10.5" y="6" width="7" height="3.5" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
    {/* Glass body */}
    <path
      d="M8.5 9.5 L19.5 9.5 L23 14.5 L23 31.5 C23 33.2 21.6 34.5 20 34.5 L8 34.5 C6.4 34.5 5 33.2 5 31.5 L5 14.5 Z"
      fill="#ffffff"
      stroke={banned ? '#dc2626' : '#94a3b8'}
      strokeWidth="1.2"
    />
    {/* Liquid inside bottle */}
    <path
      d="M6.2 19 L21.8 19 L21.8 31.3 C21.8 32.4 20.9 33.3 19.8 33.3 L8.2 33.3 C7.1 33.3 6.2 32.4 6.2 31.3 Z"
      fill={liquidHex}
      fillOpacity={banned ? 0.85 : 0.78}
    />
    {/* Label strip */}
    <rect x="7.5" y="21.5" width="13" height="6.5" rx="1" fill="#ffffff" fillOpacity="0.88" />
    {banned ? (
      <path d="M11 23 L17 26.5 M17 23 L11 26.5" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" />
    ) : (
      <>
        <line x1="9.5" y1="24" x2="18.5" y2="24" stroke="#64748b" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="9.5" y1="26.2" x2="15.5" y2="26.2" stroke="#94a3b8" strokeWidth="1" strokeLinecap="round" />
      </>
    )}
    {/* Glass reflection */}
    <line x1="8" y1="13" x2="8" y2="30" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const LabReagentShelf: React.FC<LabReagentShelfProps> = ({
  ingredients,
  warehouseMaterials,
  rows,
  tankCount,
  maxSlots = 4,
  onAddRow,
  onUpdateRow,
  onRemoveRow,
}) => {
  const [sourceTab, setSourceTab] = useState<'CATALOG' | 'WAREHOUSE' | 'CUSTOM'>('CATALOG');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'BIO' | 'CHEMICAL' | 'MINERAL' | 'BANNED'>('ALL');
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState<number>(25);
  const [customUnit, setCustomUnit] = useState<string>('ml');

  const isFull = rows.length >= maxSlots;

  const selectedNamesLower = useMemo(
    () =>
      new Set(
        rows.map((r) => (r.active_ingredient || r.material_name).trim().toLowerCase()).filter(Boolean)
      ),
    [rows]
  );

  const selectedMaterialIds = useMemo(
    () => new Set(rows.map((r) => r.material_id).filter(Boolean)),
    [rows]
  );

  const filteredIngredients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients
      .filter((ing) => {
        if (categoryFilter === 'BANNED') {
          if (ing.regulatory_status !== 'BANNED') return false;
        } else if (categoryFilter !== 'ALL') {
          if (ing.regulatory_status === 'BANNED') return false;
          if (categoryFilter === 'MINERAL') {
            if (!['MINERAL', 'FERTILIZER'].includes(String(ing.category || '').toUpperCase())) return false;
          } else if (String(ing.category || '').toUpperCase() !== categoryFilter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          ing.canonical_name.toLowerCase().includes(q) ||
          (ing.formulation || '').toLowerCase().includes(q) ||
          (ing.resistance_group || '').toLowerCase().includes(q) ||
          (ing.aliases || []).some((a) => a.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        // Allowed items first unless filtering specifically for BANNED
        const aBanned = a.regulatory_status === 'BANNED' ? 1 : 0;
        const bBanned = b.regulatory_status === 'BANNED' ? 1 : 0;
        if (aBanned !== bBanned) return aBanned - bBanned;
        return a.canonical_name.localeCompare(b.canonical_name);
      });
  }, [ingredients, searchQuery, categoryFilter]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return warehouseMaterials.filter((m) => {
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.activeIngredient || '').toLowerCase().includes(q) ||
        (m.sku || '').toLowerCase().includes(q)
      );
    });
  }, [warehouseMaterials, searchQuery]);

  const handleToggleIngredient = (ing: AgrochemicalIngredient) => {
    const existing = rows.find(
      (r) =>
        r.source === 'CATALOG' &&
        r.active_ingredient.trim().toLowerCase() === ing.canonical_name.trim().toLowerCase()
    );
    if (existing) {
      onRemoveRow(existing.id);
      return;
    }
    if (isFull) return;
    onAddRow(createRowFromIngredient(ing));
  };

  const handleToggleWarehouse = (mat: WarehouseSprayMaterial) => {
    const existing = rows.find((r) => r.material_id && r.material_id === mat.id);
    if (existing) {
      onRemoveRow(existing.id);
      return;
    }
    if (isFull) return;
    const matchedIng = ingredients.find(
      (i) =>
        mat.activeIngredient &&
        (i.canonical_name.toLowerCase() === mat.activeIngredient.toLowerCase() ||
          (i.aliases || []).some((a) => a.toLowerCase() === mat.activeIngredient?.toLowerCase()))
    );
    onAddRow({
      id: `wh-${mat.id}-${Math.random().toString(36).slice(2, 7)}`,
      source: 'WAREHOUSE',
      material_id: mat.id,
      material_name: mat.name,
      active_ingredient: mat.activeIngredient || matchedIng?.canonical_name || mat.name,
      phi_days: mat.phiDays ?? matchedIng?.default_phi_days ?? 0,
      quantity_applied: 30,
      unit: mat.usageUnit || 'ml',
      formulation: matchedIng?.formulation || null,
      category: matchedIng?.category || 'CHEMICAL',
      regulatory_status: matchedIng?.regulatory_status || 'ALLOWED',
      compatibility_tags: matchedIng?.compatibility_tags || [],
      resistance_group: matchedIng?.resistance_group || null,
    });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customName.trim();
    if (!cleaned || isFull) return;
    onAddRow({
      id: `custom-${Date.now()}`,
      source: 'CUSTOM',
      material_id: '',
      material_name: cleaned,
      active_ingredient: cleaned,
      phi_days: 0,
      quantity_applied: Math.max(1, customQty || 25),
      unit: customUnit,
      category: 'CHEMICAL',
      regulatory_status: 'ALLOWED',
    });
    setCustomName('');
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Tủ hóa chất Header + Source Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-black text-slate-900 text-xs">
            <FlaskConical className="w-4 h-4 text-emerald-700" />
            <span>Tủ Hóa Chất &amp; Lọ Thuốc</span>
          </div>
          <span className="text-[10.5px] font-bold text-slate-500">
            Bấm lọ thuốc để đổ vào cốc ({rows.length}/{maxSlots})
          </span>
        </div>

        {/* Source Segmented Tabs */}
        <div className="p-2 bg-slate-50/60 border-b border-slate-200 grid grid-cols-3 gap-1">
          {[
            { id: 'CATALOG' as const, label: 'Kho Tri thức', icon: FlaskConical, count: ingredients.length },
            { id: 'WAREHOUSE' as const, label: 'Kho HTX', icon: Package, count: warehouseMaterials.length },
            { id: 'CUSTOM' as const, label: 'Thuốc ngoài', icon: PenLine, count: null },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = sourceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceTab(tab.id)}
                className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span className={`font-mono text-[10px] ${active ? 'text-emerald-300' : 'text-slate-400'}`}>
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Filter */}
        {sourceTab !== 'CUSTOM' && (
          <div className="p-2.5 space-y-2 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  sourceTab === 'CATALOG'
                    ? 'Tìm hoạt chất, tên thương mại (VD: Trichoderma, Đồng, Lưu huỳnh)...'
                    : 'Tìm vật tư có sẵn trong kho HTX...'
                }
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-emerald-500 focus:outline-none text-[11.5px] font-medium text-slate-800"
              />
            </div>

            {sourceTab === 'CATALOG' && (
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'ALL' as const, label: 'Tất cả' },
                  { id: 'BIO' as const, label: 'Sinh học' },
                  { id: 'CHEMICAL' as const, label: 'Hóa học' },
                  { id: 'MINERAL' as const, label: 'Khoáng / Phân' },
                  { id: 'BANNED' as const, label: '🚫 Danh mục Cấm' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCategoryFilter(f.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold transition cursor-pointer border ${
                      categoryFilter === f.id
                        ? f.id === 'BANNED'
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Shelf Body */}
        <div className="p-2.5">
          {sourceTab === 'CATALOG' && (
            <div className="max-h-[300px] overflow-y-auto custom-form-scrollbar pr-1 space-y-1.5">
              {filteredIngredients.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-[11.5px]">
                  Không tìm thấy hoạt chất nào khớp bộ lọc hiện tại.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredIngredients.map((ing) => {
                    const isSelected = selectedNamesLower.has(ing.canonical_name.trim().toLowerCase());
                    const visual = getReagentVisualStyle(ing.category, ing.regulatory_status);
                    const wales = inferWalesCode(ing.formulation, ing.compatibility_tags);
                    const isBanned = ing.regulatory_status === 'BANNED';
                    const disabled = !isSelected && isFull;

                    return (
                      <button
                        key={ing.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleToggleIngredient(ing)}
                        className={`text-left p-2 rounded-xl border transition flex items-start gap-2 relative cursor-pointer active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelected
                            ? isBanned
                              ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-200'
                              : 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200'
                            : `${visual.bottleBg} ${visual.bottleBorder} hover:border-slate-400 hover:bg-white`
                        }`}
                      >
                        <MiniBottleIcon
                          liquidHex={visual.liquidHex}
                          capHex={visual.capHex}
                          banned={isBanned}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-black text-[11.5px] text-slate-900 leading-tight break-words whitespace-normal">
                              {ing.canonical_name}
                            </span>
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                isSelected
                                  ? isBanned
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-emerald-600 text-white'
                                  : 'bg-white/90 border border-slate-300 text-slate-400'
                              }`}
                            >
                              {isSelected ? <Check className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
                            {isBanned ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-black">
                                CẤM LƯU HÀNH
                              </span>
                            ) : (
                              <>
                                <span className={`px-1.5 py-0.5 rounded border ${WALES_META[wales].badgeBg} font-mono`}>
                                  {wales}
                                  {ing.formulation ? `·${ing.formulation}` : ''}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-mono">
                                  PHI {ing.default_phi_days}d
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {sourceTab === 'WAREHOUSE' && (
            <div className="max-h-[300px] overflow-y-auto custom-form-scrollbar pr-1 space-y-1.5">
              {filteredMaterials.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-[11.5px]">
                  Chưa có vật tư BVTV / phân bón lá nào khớp tìm kiếm trong Kho HTX.
                </div>
              ) : (
                filteredMaterials.map((mat) => {
                  const isSelected = selectedMaterialIds.has(mat.id);
                  const disabled = !isSelected && isFull;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleToggleWarehouse(mat)}
                      className={`w-full text-left p-2.5 rounded-xl border transition flex items-center gap-2.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200'
                          : 'bg-white border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30'
                      }`}
                    >
                      <MiniBottleIcon liquidHex="#15803d" capHex="#14532d" />
                      <div className="min-w-0 flex-1">
                        <div className="font-black text-[11.5px] text-slate-900 break-words whitespace-normal">
                          {mat.name}
                        </div>
                        <div className="text-[10.5px] text-slate-600 flex flex-wrap items-center gap-1.5 mt-0.5">
                          {mat.activeIngredient && <span>Hoạt chất: {mat.activeIngredient}</span>}
                          {mat.phiDays != null && (
                            <span className="font-mono font-bold text-emerald-800">• PHI {mat.phiDays}d</span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10.5px] font-black shrink-0 ${
                          isSelected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isSelected ? 'Đã đổ ✓' : '+ Đổ'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {sourceTab === 'CUSTOM' && (
            <form onSubmit={handleAddCustom} className="space-y-2.5 py-1">
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Nhập tên thương mại hoặc hoạt chất mua ngoài để phòng thí nghiệm kiểm tra nhanh xem có dính{' '}
                <strong>thuốc cấm theo Thông tư</strong> hoặc xung đột với các lọ khác không.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Tên thuốc / Hoạt chất cần kiểm thử
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="VD: Chlorpyrifos, Mancozeb 80WP, Neem Oil..."
                  className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-xs font-semibold text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Liều dự kiến / bình</label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={customQty}
                      onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
                      className="w-2/3 rounded-xl border border-slate-300 px-2.5 py-2 font-mono font-bold"
                    />
                    <select
                      value={customUnit}
                      onChange={(e) => setCustomUnit(e.target.value)}
                      className="w-1/3 rounded-xl border border-slate-300 px-2 py-2 font-bold bg-white"
                    >
                      <option value="ml">ml</option>
                      <option value="g">g</option>
                      <option value="Lít">Lít</option>
                      <option value="Kg">Kg</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={!customName.trim() || isFull}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs cursor-pointer disabled:opacity-40"
                >
                  + Đổ vào cốc
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Khay đang đặt trên bàn pha (Chỉnh liều lượng từng lọ) */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
        <div className="px-3.5 py-2 bg-slate-900 text-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-black text-[11.5px]">
            <Beaker className="w-3.5 h-3.5 text-emerald-400" />
            <span>Khay thuốc trong Cốc pha ({rows.length}/{maxSlots})</span>
          </div>
          {tankCount > 1 && (
            <span className="text-[10.5px] font-mono text-emerald-300">× {tankCount} bình</span>
          )}
        </div>

        <div className="p-2.5 space-y-2">
          {rows.length === 0 ? (
            <div className="py-5 px-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center text-[11.5px] text-slate-500">
              Cốc đang chỉ có nước sạch. Bấm chọn 1–4 lọ hóa chất ở tủ bên trên hoặc bấm <strong>Kịch bản mẫu</strong> để pha thử.
            </div>
          ) : (
            rows.map((row, idx) => {
              const isBanned = row.regulatory_status === 'BANNED';
              const wales = inferWalesCode(row.formulation, row.compatibility_tags);
              const visual = getReagentVisualStyle(row.category, row.regulatory_status);
              const totalForPlot = (row.quantity_applied || 0) * Math.max(1, tankCount);

              return (
                <div
                  key={row.id}
                  className={`p-2.5 rounded-xl border flex flex-wrap items-center gap-2 ${
                    isBanned ? 'bg-rose-50/90 border-rose-300' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-lg font-mono font-black text-[11px] text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: visual.liquidHex }}
                  >
                    #{idx + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="font-black text-[11.5px] text-slate-900 break-words whitespace-normal">
                      {row.material_name || row.active_ingredient}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[10px]">
                      <span className={`px-1.5 py-0.5 rounded border font-mono font-bold ${WALES_META[wales].badgeBg}`}>
                        W-A-L-E-S: {wales}
                      </span>
                      {row.formulation && (
                        <span className="font-mono font-bold text-slate-500">{row.formulation}</span>
                      )}
                      {isBanned && (
                        <span className="inline-flex items-center gap-0.5 text-rose-700 font-black">
                          <ShieldAlert className="w-3 h-3" /> CẤM
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dose input */}
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      min={1}
                      value={row.quantity_applied}
                      onChange={(e) =>
                        onUpdateRow(row.id, { quantity_applied: Math.max(1, Number(e.target.value) || 0) })
                      }
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono font-bold text-[11px] text-slate-900"
                      title="Liều lượng cho 1 bình phun"
                      aria-label={`Liều lượng cho ${row.material_name}`}
                    />
                    <select
                      value={row.unit}
                      onChange={(e) => onUpdateRow(row.id, { unit: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-1.5 py-1 font-bold text-[11px] text-slate-800"
                      aria-label={`Đơn vị cho ${row.material_name}`}
                    >
                      <option value="ml">ml</option>
                      <option value="g">g</option>
                      <option value="Lít">Lít</option>
                      <option value="Kg">Kg</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onRemoveRow(row.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer"
                      title="Lấy lọ này ra khỏi cốc"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {tankCount > 1 && (
                    <div className="w-full text-[10px] font-mono text-slate-500 pl-8">
                      Tổng cho {tankCount} bình: <strong className="text-slate-800">{totalForPlot} {row.unit}</strong>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
