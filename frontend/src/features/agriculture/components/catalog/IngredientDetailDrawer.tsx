import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Edit3,
  FlaskConical,
  Link2,
  Loader2,
  Package,
  Save,
  ShieldAlert,
  Sprout,
  X,
} from 'lucide-react';
import type { AgrochemicalIngredient, TankMixRule } from '@/types/agriculture';
import {
  deactivateCooperativeIngredient,
  updateCooperativeIngredient,
  type WarehouseCatalogAuditData,
} from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import {
  COMPATIBILITY_TAG_OPTIONS,
  FORMULATION_OPTIONS,
} from '../../constants/agrochemicalTaxonomy';

interface IngredientDetailDrawerProps {
  ingredient: AgrochemicalIngredient | null;
  rules: TankMixRule[];
  linkedMaterials: WarehouseCatalogAuditData['linked_materials_by_ingredient'][string];
  canManageCoop: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export const IngredientDetailDrawer: React.FC<IngredientDetailDrawerProps> = ({
  ingredient,
  rules,
  linkedMaterials,
  canManageCoop,
  onClose,
  onUpdated,
}) => {
  const { showToast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [canonicalName, setCanonicalName] = useState('');
  const [aliasesRaw, setAliasesRaw] = useState('');
  const [regulatoryStatus, setRegulatoryStatus] = useState<'ALLOWED' | 'RESTRICTED'>('ALLOWED');
  const [category, setCategory] = useState<'CHEMICAL' | 'BIO' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT'>('CHEMICAL');
  const [resistanceGroup, setResistanceGroup] = useState('');
  const [formulation, setFormulation] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [defaultPhiDays, setDefaultPhiDays] = useState('7');
  const [doseMin, setDoseMin] = useState('');
  const [doseMax, setDoseMax] = useState('');
  const [doseUnit, setDoseUnit] = useState('');
  const [cropScopesRaw, setCropScopesRaw] = useState('');
  const [safetyNotes, setSafetyNotes] = useState('');

  useEffect(() => {
    if (!ingredient) return;
    setIsEditing(false);
    setErrorMsg(null);
    setCanonicalName(ingredient.canonical_name || '');
    setAliasesRaw((ingredient.aliases || []).join(', '));
    setRegulatoryStatus(ingredient.regulatory_status === 'RESTRICTED' ? 'RESTRICTED' : 'ALLOWED');
    setCategory((ingredient.category as any) || 'CHEMICAL');
    setResistanceGroup(ingredient.resistance_group || '');
    setFormulation(ingredient.formulation || '');
    setSelectedTags(Array.isArray(ingredient.compatibility_tags) ? ingredient.compatibility_tags : []);
    setDefaultPhiDays(String(ingredient.default_phi_days ?? 0));
    setDoseMin(ingredient.recommended_dose_min != null ? String(ingredient.recommended_dose_min) : '');
    setDoseMax(ingredient.recommended_dose_max != null ? String(ingredient.recommended_dose_max) : '');
    setDoseUnit(ingredient.dose_unit || '');
    setCropScopesRaw(Array.isArray(ingredient.crop_scopes) ? ingredient.crop_scopes.join(', ') : '');
    setSafetyNotes(ingredient.safety_notes || '');
  }, [ingredient]);

  const relatedRules = useMemo(() => {
    if (!ingredient) return [];
    const tags = new Set((ingredient.compatibility_tags || []).map((t) => t.toUpperCase()));
    const formUpper = (ingredient.formulation || '').toUpperCase();
    const nameUpper = (ingredient.canonical_name || '').toUpperCase();
    return rules.filter((r) => {
      const l = (r.left_key || '').toUpperCase();
      const ri = (r.right_key || '').toUpperCase();
      if (r.match_type === 'TAG_PAIR' || r.match_type === 'TEMPORAL_WINDOW') {
        return tags.has(l) || tags.has(ri);
      }
      if (r.match_type === 'FORMULATION_PAIR') {
        return formUpper !== '' && (l === formUpper || ri === formUpper);
      }
      return nameUpper.includes(l) || nameUpper.includes(ri);
    });
  }, [ingredient, rules]);

  if (!ingredient) return null;

  const isCoopOwned = Boolean(ingredient.cooperative_id);
  const tagMap = new Map(COMPATIBILITY_TAG_OPTIONS.map((t) => [t.code, t]));
  const mrl: any = ingredient.mrl_limits && typeof ingredient.mrl_limits === 'object' ? ingredient.mrl_limits : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoopOwned || !canManageCoop) return;
    setErrorMsg(null);
    try {
      setSaving(true);
      await updateCooperativeIngredient(ingredient.id, {
        canonical_name: canonicalName.trim(),
        aliases: aliasesRaw.split(',').map((s) => s.trim()).filter(Boolean),
        regulatory_status: regulatoryStatus,
        category,
        resistance_group: resistanceGroup.trim() || null,
        formulation: formulation || null,
        compatibility_tags: selectedTags,
        default_phi_days: Math.max(0, Number(defaultPhiDays) || 0),
        recommended_dose_min: doseMin !== '' ? Number(doseMin) : null,
        recommended_dose_max: doseMax !== '' ? Number(doseMax) : null,
        dose_unit: doseUnit.trim() || null,
        crop_scopes: cropScopesRaw.split(',').map((s) => s.trim()).filter(Boolean),
        safety_notes: safetyNotes.trim() || null,
      });
      showToast(`Đã cập nhật hoạt chất "${canonicalName.trim()}" trong Từ điển HTX!`, 'success');
      setIsEditing(false);
      onUpdated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể cập nhật hoạt chất.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!isCoopOwned || !canManageCoop) return;
    if (
      !confirm(
        `Ngừng kích hoạt mềm "${ingredient.canonical_name}" khỏi Từ điển riêng HTX? Dữ liệu nhật ký lịch sử vẫn được giữ nguyên (không xóa cứng).`
      )
    ) {
      return;
    }
    try {
      setDeactivating(true);
      await deactivateCooperativeIngredient(ingredient.id);
      showToast(`Đã ngừng kích hoạt "${ingredient.canonical_name}" khỏi Từ điển HTX.`, 'info');
      onUpdated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể ngừng kích hoạt hoạt chất.');
    } finally {
      setDeactivating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs text-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black border ${
                  ingredient.regulatory_status === 'BANNED'
                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                    : ingredient.regulatory_status === 'RESTRICTED'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                }`}
              >
                {ingredient.regulatory_status === 'BANNED' ? (
                  <ShieldAlert className="w-3 h-3" />
                ) : (
                  <CheckCircle2 className="w-3 h-3" />
                )}
                {ingredient.regulatory_status}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-white border border-slate-300 text-slate-700">
                {isCoopOwned ? 'Từ điển riêng HTX' : 'Danh mục Pháp lý Quốc gia'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold bg-slate-200/70 text-slate-800">
                {ingredient.category}
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-1.5 break-words whitespace-normal">
              {ingredient.canonical_name}
            </h3>
            {ingredient.aliases && ingredient.aliases.length > 0 && (
              <p className="text-[11px] text-slate-500 mt-0.5 break-words whitespace-normal">
                Biệt dược / Đồng nghĩa: {ingredient.aliases.join(', ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="break-words whitespace-normal">{errorMsg}</span>
            </div>
          )}

          {isEditing && isCoopOwned ? (
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tên hoạt chất chuẩn (*)</label>
                  <input
                    type="text"
                    required
                    value={canonicalName}
                    onChange={(e) => setCanonicalName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Biệt dược (phẩy ngăn cách)</label>
                  <input
                    type="text"
                    value={aliasesRaw}
                    onChange={(e) => setAliasesRaw(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Trạng thái pháp quy</label>
                  <select
                    value={regulatoryStatus}
                    onChange={(e) => setRegulatoryStatus(e.target.value as 'ALLOWED' | 'RESTRICTED')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold bg-white"
                  >
                    <option value="ALLOWED">ALLOWED (Được phép)</option>
                    <option value="RESTRICTED">RESTRICTED (Hạn chế)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nhóm chế phẩm</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold bg-white"
                  >
                    <option value="CHEMICAL">CHEMICAL</option>
                    <option value="BIO">BIO</option>
                    <option value="MINERAL">MINERAL</option>
                    <option value="FERTILIZER">FERTILIZER</option>
                    <option value="ADJUVANT">ADJUVANT</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mã nhóm kháng (IRAC/FRAC)</label>
                  <input
                    type="text"
                    value={resistanceGroup}
                    onChange={(e) => setResistanceGroup(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Dạng thuốc</label>
                  <select
                    value={formulation}
                    onChange={(e) => setFormulation(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono bg-white"
                  >
                    <option value="">-- Không rõ --</option>
                    {FORMULATION_OPTIONS.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PHI mặc định (ngày)</label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    required
                    value={defaultPhiDays}
                    onChange={(e) => setDefaultPhiDays(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Đơn vị định mức</label>
                  <input
                    type="text"
                    value={doseUnit}
                    onChange={(e) => setDoseUnit(e.target.value)}
                    placeholder="ml/ha, g/ha..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Định mức Min / Max</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={doseMin}
                      onChange={(e) => setDoseMin(e.target.value)}
                      placeholder="Min"
                      className="w-1/2 rounded-xl border border-slate-300 px-3 py-2"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={doseMax}
                      onChange={(e) => setDoseMax(e.target.value)}
                      placeholder="Max"
                      className="w-1/2 rounded-xl border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phạm vi cây trồng (phẩy ngăn cách)</label>
                  <input
                    type="text"
                    value={cropScopesRaw}
                    onChange={(e) => setCropScopesRaw(e.target.value)}
                    placeholder="Ớt chuông, Cà chua..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Thẻ tương tác Tank-Mix chuẩn ({selectedTags.length} đã chọn)
                  </label>
                  <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 max-h-36 overflow-y-auto">
                    {COMPATIBILITY_TAG_OPTIONS.map((tag) => {
                      const active = selectedTags.includes(tag.code);
                      return (
                        <button
                          key={tag.code}
                          type="button"
                          onClick={() =>
                            setSelectedTags((prev) =>
                              prev.includes(tag.code) ? prev.filter((c) => c !== tag.code) : [...prev, tag.code]
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                          }`}
                        >
                          {tag.label} ({tag.code})
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Ghi chú an toàn &amp; hướng dẫn kỹ thuật</label>
                  <textarea
                    rows={3}
                    value={safetyNotes}
                    onChange={(e) => setSafetyNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy sửa
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Thông số kỹ thuật cốt lõi */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Cách ly PHI</span>
                  <strong className="text-sm font-black text-rose-700">{ingredient.default_phi_days} ngày</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Nhóm kháng</span>
                  <strong className="text-sm font-mono font-black text-indigo-800">
                    {ingredient.resistance_group || '—'}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Dạng thuốc</span>
                  <strong className="text-sm font-mono font-black text-slate-800">
                    {ingredient.formulation || '—'}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Định mức/ha</span>
                  <strong className="text-xs font-bold text-slate-900 break-words whitespace-normal">
                    {ingredient.recommended_dose_min != null || ingredient.recommended_dose_max != null
                      ? `${ingredient.recommended_dose_min ?? ''}–${ingredient.recommended_dose_max ?? ''} ${ingredient.dose_unit || ''}`.trim()
                      : 'Theo nhãn NSX'}
                  </strong>
                </div>
              </div>

              {/* Ngưỡng dư lượng tối đa MRL */}
              <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-2">
                <div className="font-black text-blue-950 flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-blue-700" />
                  <span>Ngưỡng Dư Lượng Tối Đa (MRL — TT 50/2016/TT-BYT &amp; Xuất khẩu)</span>
                </div>
                {mrl ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(mrl).map(([k, v]) => (
                      <div key={k} className="px-3 py-2 rounded-xl bg-white border border-blue-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-600">
                          {k === 'vn_tt50_mg_kg' || k === 'VN_TT50'
                            ? 'Chuẩn VN (TT 50/2016/TT-BYT)'
                            : k === 'eu_mg_kg' || k === 'EU_MRL'
                            ? 'Chuẩn EU (Xuất khẩu)'
                            : k === 'CAPSICUM_SWEET'
                            ? 'Ớt chuông ngọt (MRL)'
                            : k === 'CODEX' || k === 'codex_mg_kg'
                            ? 'Chuẩn Codex quốc tế'
                            : k === 'crop_note'
                            ? 'Ghi chú áp dụng'
                            : k}
                        </span>
                        <span className="font-mono font-black text-blue-950 text-right break-words whitespace-normal">
                          {typeof v === 'number' ? (v === 0 ? 'Miễn MRL' : `${v} mg/kg`) : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    Chưa khai báo giới hạn MRL chi tiết cho hoạt chất này (áp dụng quy định hiện hành của TT 50/2016/TT-BYT).
                  </p>
                )}
              </div>

              {/* Phạm vi cây trồng & Thẻ tương kỵ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                  <div className="font-black text-emerald-950 flex items-center gap-1.5">
                    <Sprout className="w-4 h-4 text-emerald-700" />
                    <span>Phạm vi cây trồng đăng ký</span>
                  </div>
                  {Array.isArray(ingredient.crop_scopes) && ingredient.crop_scopes.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {ingredient.crop_scopes.map((c) => (
                        <span
                          key={c}
                          className="px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-900 font-bold text-[11px]"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">Chưa giới hạn theo cây trồng cụ thể.</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-black text-slate-900">Thẻ phân loại tương kỵ Tank-Mix</div>
                  {ingredient.compatibility_tags && ingredient.compatibility_tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {ingredient.compatibility_tags.map((code) => {
                        const meta = tagMap.get(code.toUpperCase());
                        return (
                          <span
                            key={code}
                            title={meta?.hint}
                            className="px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold text-[10.5px]"
                          >
                            {meta ? `${meta.label} (${code})` : code}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">Chưa gắn thẻ phân loại tương kỵ.</p>
                  )}
                </div>
              </div>

              {/* Ghi chú an toàn */}
              {ingredient.safety_notes && (
                <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-1">
                  <div className="font-black text-amber-950">Hướng dẫn kỹ thuật &amp; Lưu ý an toàn</div>
                  <p className="text-slate-700 leading-relaxed break-words whitespace-normal">
                    {ingredient.safety_notes}
                  </p>
                </div>
              )}

              {/* Vật tư trong Kho HTX đang liên kết */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
                <div className="font-black text-slate-900 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-700" />
                  <span>Vật tư trong Kho HTX đang liên kết ({linkedMaterials.length})</span>
                </div>
                {linkedMaterials.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Chưa có mã SKU nào trong Kho Vật tư HTX gắn trực tiếp với hoạt chất này.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {linkedMaterials.map((m) => (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-[10.5px] font-bold text-emerald-800 mr-1.5">{m.sku}</span>
                          <strong className="text-slate-900 break-words whitespace-normal">{m.name}</strong>
                        </div>
                        <span className="text-[10.5px] font-mono text-slate-600 shrink-0">
                          {m.unit} {m.usage_unit ? `→ ${m.usage_unit}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Các quy tắc tương kỵ Tank-Mix liên quan */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
                <div className="font-black text-slate-900 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-rose-700" />
                  <span>Các quy tắc tương kỵ Tank-Mix áp dụng ({relatedRules.length})</span>
                </div>
                {relatedRules.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Chưa ghi nhận quy tắc xung đột nào liên quan trực tiếp đến hoạt chất/thẻ này.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {relatedRules.map((r) => (
                      <div
                        key={r.id}
                        className={`p-2.5 rounded-xl border space-y-0.5 ${
                          r.severity === 'CRITICAL_CONFLICT'
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-amber-50/70 border-amber-200'
                        }`}
                      >
                        <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white border border-slate-200">
                            {r.rule_code}
                          </span>
                          <span>
                            {r.left_key} ↔ {r.right_key}
                            {r.window_days ? ` (cách ≥ ${r.window_days} ngày)` : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700 break-words whitespace-normal">{r.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          {isCoopOwned && canManageCoop && !isEditing ? (
            <>
              <button
                type="button"
                disabled={deactivating}
                onClick={handleDeactivate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold cursor-pointer disabled:opacity-50"
              >
                {deactivating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                <span>Ngừng kích hoạt (Lưu trữ mềm)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Chỉnh sửa Từ điển HTX</span>
              </button>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {!isCoopOwned
                  ? 'Danh mục Pháp lý Quốc gia ở chế độ chỉ đọc để bảo toàn chứng từ kiểm toán.'
                  : ''}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
