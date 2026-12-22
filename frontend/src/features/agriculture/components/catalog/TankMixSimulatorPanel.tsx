import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Plus, Play, RotateCcw, Trash2, MapPin, Calendar, ArrowRight, ShieldAlert, Droplets } from 'lucide-react';
import type { AgrochemicalIngredient, CatalogVersion, TankMixCheckResult } from '@/types/agriculture';
import { inventoryApi } from '@/services/inventoryApi';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { checkTankMixCompatibility, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { getVietnamDateString } from '@/utils/formatters';
import { FieldTankMixSafetyPanel } from '../field/FieldTankMixSafetyPanel';

interface SimulatorRow {
  source: 'WAREHOUSE' | 'CATALOG' | 'CUSTOM';
  material_id: string;
  material_name: string;
  active_ingredient: string;
  phi_days: number;
  quantity_applied: number;
  unit: string;
}

const createEmptyRow = (): SimulatorRow => ({
  source: 'CATALOG',
  material_id: '',
  material_name: '',
  active_ingredient: '',
  phi_days: 0,
  quantity_applied: 200,
  unit: 'ml',
});

interface TankMixSimulatorPanelProps {
  ingredients: AgrochemicalIngredient[];
  activeVersion?: CatalogVersion | null;
}

export const TankMixSimulatorPanel: React.FC<TankMixSimulatorPanelProps> = ({ ingredients, activeVersion }) => {
  const navigate = useNavigate();
  const [rows, setRows] = useState<SimulatorRow[]>([createEmptyRow(), createEmptyRow()]);
  const [selectedPlotId, setSelectedPlotId] = useState<string>('');
  const [activityDate, setActivityDate] = useState<string>(getVietnamDateString());
  const [tankCapacityLiters, setTankCapacityLiters] = useState<number>(20);
  const [tankCount, setTankCount] = useState<number>(1);
  const [result, setResult] = useState<TankMixCheckResult | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const updateRow = (idx: number, patch: Partial<SimulatorRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const validItems = rows.filter((r) => r.material_name.trim() || r.active_ingredient.trim());
    if (validItems.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 loại thuốc hoặc hoạt chất để chạy mô phỏng phối trộn.');
      return;
    }

    try {
      setIsChecking(true);
      const checkRes = await checkTankMixCompatibility({
        plot_id: selectedPlotId || undefined,
        activity_date: activityDate,
        activity_type: 'SPRAYING',
        items: validItems.map((it) => ({
          material_id: it.material_id || undefined,
          material_name: it.material_name || it.active_ingredient,
          active_ingredient: it.active_ingredient || undefined,
          quantity_applied: Math.max(0.01, (it.quantity_applied || 200) * Math.max(1, tankCount)),
          unit: it.unit || 'ml',
          phi_days: it.phi_days || 0,
        })),
      });
      setResult(checkRes);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể chạy mô phỏng kiểm tra tương kỵ.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleReset = () => {
    setRows([createEmptyRow(), createEmptyRow()]);
    setResult(null);
    setErrorMsg(null);
  };

  const effectiveMaxPhi = Math.max(
    rows.reduce((m, r) => Math.max(m, Number(r.phi_days) || 0), 0),
    result?.max_phi_days || 0
  );
  const safeHarvestDate = calculateSafeHarvestDate(activityDate, effectiveMaxPhi);

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-sm font-black text-indigo-950 flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-indigo-700" />
            <span>Mô phỏng Phối trộn Bình phun (Tank-Mix Simulator — Không ghi vào Nhật ký)</span>
          </h3>
          <p className="text-[11.5px] text-indigo-900/90 leading-relaxed max-w-3xl">
            Công cụ tra cứu nhanh giúp kỹ sư và xã viên kiểm tra trước <strong>thuốc cấm theo Thông tư hiện hành</strong>,{' '}
            <strong>tương kỵ hóa lý / sinh học</strong>, <strong>cửa sổ bảo vệ thiên địch 21 ngày trên thửa</strong>,{' '}
            <strong>thứ tự đổ thuốc W-A-L-E-S</strong> và <strong>ngày cách ly an toàn PHI</strong> trước khi mua hoặc pha thuốc.
          </p>
          {activeVersion && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-indigo-200 text-[11px] font-bold text-indigo-900 mt-1">
              <span>Thông tư đang hiệu lực:</span>
              <span className="font-mono font-black">{activeVersion.version_code}</span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-800 font-bold hover:bg-indigo-100 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Làm mới</span>
        </button>
      </div>

      <form onSubmit={handleRunSimulation} className="space-y-4">
        {/* Ngữ cảnh thửa đất, ngày dự kiến phun & dung tích bình */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-700" />
              <span>Thửa đất dự kiến phun (kiểm tra lịch sử 21 ngày &amp; định mức/ha)</span>
            </label>
            <select
              value={selectedPlotId}
              onChange={(e) => setSelectedPlotId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800"
            >
              <option value="">-- Chỉ kiểm tra tương kỵ hóa lý giữa các thuốc --</option>
              {(Array.isArray(plots) ? plots : []).map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.plot_code} {p.unit_name ? `— ${p.unit_name}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>Ngày dự kiến phun</span>
            </label>
            <input
              type="date"
              value={activityDate}
              onChange={(e) => setActivityDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono font-bold text-slate-800"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-blue-600" />
              <span>Bình (L) × Số bình</span>
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={5}
                max={2000}
                value={tankCapacityLiters}
                onChange={(e) => setTankCapacityLiters(Math.max(1, Number(e.target.value) || 20))}
                className="w-1/2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono font-bold text-slate-800"
                title="Dung tích mỗi bình phun (Lít)"
              />
              <span className="font-bold text-slate-400">×</span>
              <input
                type="number"
                min={1}
                max={200}
                value={tankCount}
                onChange={(e) => setTankCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-1/2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono font-bold text-slate-800"
                title="Tổng số bình phun cho thửa"
              />
            </div>
          </div>
        </div>

        {/* Các dòng thuốc dự kiến pha chung */}
        <div className="space-y-2.5">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
            >
              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Thuốc #{idx + 1} — Nguồn tra cứu
                </label>
                <select
                  value={row.source}
                  onChange={(e) =>
                    updateRow(idx, {
                      source: e.target.value as SimulatorRow['source'],
                      material_id: '',
                      material_name: '',
                      active_ingredient: '',
                      phi_days: 0,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-bold bg-slate-50"
                >
                  <option value="CATALOG">Từ Kho Tri thức BVTV</option>
                  <option value="WAREHOUSE">Từ Kho Vật tư HTX</option>
                  <option value="CUSTOM">Gõ tay tên thuốc ngoài</option>
                </select>
              </div>

              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {row.source === 'WAREHOUSE'
                    ? 'Chọn vật tư trong Kho HTX'
                    : row.source === 'CATALOG'
                    ? 'Chọn hoạt chất trong Danh mục'
                    : 'Nhập tên thuốc / hoạt chất muốn thử'}
                </label>

                {row.source === 'WAREHOUSE' ? (
                  <select
                    value={row.material_id}
                    onChange={(e) => {
                      const mat = sprayMaterials.find((m) => m.id === e.target.value);
                      if (!mat) {
                        updateRow(idx, { material_id: '', material_name: '', active_ingredient: '', phi_days: 0 });
                        return;
                      }
                      updateRow(idx, {
                        material_id: mat.id,
                        material_name: mat.name,
                        active_ingredient: mat.activeIngredient || '',
                        phi_days: mat.phiDays ?? 0,
                        unit: mat.usageUnit || 'ml',
                      });
                    }}
                    className="w-full rounded-xl border border-emerald-300 bg-emerald-50/30 px-3 py-2 font-bold"
                  >
                    <option value="">-- Chọn vật tư Kho HTX --</option>
                    {sprayMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.activeIngredient ? `(${m.activeIngredient})` : ''}
                      </option>
                    ))}
                  </select>
                ) : row.source === 'CATALOG' ? (
                  <select
                    value={row.active_ingredient}
                    onChange={(e) => {
                      const ing = ingredients.find((i) => i.canonical_name === e.target.value);
                      if (!ing) {
                        updateRow(idx, { material_name: '', active_ingredient: '', phi_days: 0 });
                        return;
                      }
                      updateRow(idx, {
                        material_id: '',
                        material_name: ing.canonical_name,
                        active_ingredient: ing.canonical_name,
                        phi_days: ing.default_phi_days,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  >
                    <option value="">-- Chọn hoạt chất --</option>
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.canonical_name}>
                        {ing.regulatory_status === 'BANNED' ? '🚫 [CẤM] ' : ''}
                        {ing.canonical_name} — PHI {ing.default_phi_days}d
                        {ing.formulation ? ` • ${ing.formulation}` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={row.material_name}
                    onChange={(e) =>
                      updateRow(idx, { material_name: e.target.value, active_ingredient: e.target.value })
                    }
                    placeholder="VD: Chlorpyrifos, Mancozeb, Neem Oil..."
                    className="w-full rounded-xl border border-amber-300 bg-amber-50/30 px-3 py-2 font-semibold"
                  />
                )}
                {row.source === 'CATALOG' &&
                  ingredients.find((i) => i.canonical_name === row.active_ingredient)?.regulatory_status === 'BANNED' && (
                    <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 text-[10.5px] font-black">
                      <ShieldAlert className="w-3 h-3" />
                      Hoạt chất thuộc Danh mục CẤM — không được phép sử dụng!
                    </span>
                  )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Liều / bình {tankCount > 1 ? `(Tổng: ${(row.quantity_applied || 0) * tankCount})` : ''}
                </label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min={1}
                    value={row.quantity_applied}
                    onChange={(e) => updateRow(idx, { quantity_applied: Number(e.target.value) || 0 })}
                    className="w-2/3 rounded-xl border border-slate-300 px-2 py-2 font-mono font-bold"
                  />
                  <select
                    value={row.unit}
                    onChange={(e) => updateRow(idx, { unit: e.target.value })}
                    className="w-1/3 rounded-xl border border-slate-300 px-1 py-2 font-bold bg-white"
                  >
                    <option value="ml">ml</option>
                    <option value="g">g</option>
                    <option value="Lít">Lít</option>
                    <option value="Kg">Kg</option>
                  </select>
                </div>
              </div>

              <div className="md:col-span-1 flex justify-end">
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Xóa dòng này"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {rows.length < 4 ? (
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm thuốc vào mô phỏng (tối đa 4)</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="submit"
            disabled={isChecking}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black cursor-pointer disabled:opacity-50 shadow-xs"
          >
            <Play className="w-4 h-4" />
            <span>{isChecking ? 'Đang mô phỏng...' : 'Chạy Kiểm Tra Tương Kỵ Ngay'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold">
            {errorMsg}
          </div>
        )}
      </form>

      {/* Kết quả Đèn Giao Thông & Thứ tự W-A-L-E-S */}
      <FieldTankMixSafetyPanel
        compatibilityResult={result}
        isCheckingCompatibility={isChecking}
        effectiveMaxPhi={effectiveMaxPhi}
        safeHarvestDate={safeHarvestDate}
        itemCount={rows.filter((r) => r.material_name.trim() || r.active_ingredient.trim()).length}
      />

      {result && result.overall_severity !== 'PROHIBITED' && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-emerald-950">
            <strong className="block">
              Công thức đã kiểm tra ({result.overall_severity}) — PHI {effectiveMaxPhi} ngày
              {result.catalog_version?.version_code ? ` • Thông tư ${result.catalog_version.version_code}` : ''}
            </strong>
            <span className="text-[11px] text-emerald-800">
              Tổng dung dịch dự kiến: {tankCapacityLiters * tankCount} Lít ({tankCount} bình × {tankCapacityLiters} L).
              Bạn có thể chuyển sang màn hình Tác nghiệp Ngoài đồng để ghi nhận nhật ký phun chính thức.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/agriculture/field-entry')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
          >
            <span>Chuyển sang Ghi Nhật ký Phun</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
