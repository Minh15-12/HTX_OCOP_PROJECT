import React, { useMemo, useState } from 'react';
import { X, FlaskConical, Loader2, AlertTriangle, Plus, Link2 } from 'lucide-react';
import type { AgrochemicalIngredient } from '@/types/agriculture';
import { promoteIngredientToCoopDictionary } from '@/services/agrochemicalApi';
import { useToast } from '@/components/ui/ToastNotification';
import {
  COMPATIBILITY_TAG_OPTIONS,
  FORMULATION_OPTIONS,
} from '../../constants/agrochemicalTaxonomy';

interface PromoteIngredientModalProps {
  isOpen: boolean;
  existingIngredients?: AgrochemicalIngredient[];
  onClose: () => void;
  onSuccess: () => void;
}

export const PromoteIngredientModal: React.FC<PromoteIngredientModalProps> = ({
  isOpen,
  existingIngredients = [],
  onClose,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'NEW' | 'MAP_ALIAS'>('NEW');
  const [existingIngredientId, setExistingIngredientId] = useState('');
  const [canonicalName, setCanonicalName] = useState('');
  const [aliasesRaw, setAliasesRaw] = useState('');
  const [regulatoryStatus, setRegulatoryStatus] = useState<'ALLOWED' | 'RESTRICTED'>('ALLOWED');
  const [category, setCategory] = useState<'CHEMICAL' | 'BIO' | 'MINERAL' | 'FERTILIZER' | 'ADJUVANT'>('CHEMICAL');
  const [resistanceGroup, setResistanceGroup] = useState('');
  const [formulation, setFormulation] = useState('SC');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [defaultPhiDays, setDefaultPhiDays] = useState('7');
  const [doseMin, setDoseMin] = useState('');
  const [doseMax, setDoseMax] = useState('');
  const [doseUnit, setDoseUnit] = useState('L/ha');
  const [safetyNotes, setSafetyNotes] = useState('');

  const [createMaterial, setCreateMaterial] = useState(false);
  const [materialSku, setMaterialSku] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [materialUnit, setMaterialUnit] = useState('Chai');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const allowedExisting = useMemo(
    () => existingIngredients.filter((i) => i.regulatory_status !== 'BANNED'),
    [existingIngredients]
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedAliases = aliasesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (mode === 'MAP_ALIAS') {
      if (!existingIngredientId) {
        setErrorMsg('Vui lòng chọn hoạt chất hợp chuẩn sẵn có để ánh xạ biệt dược.');
        return;
      }
      if (parsedAliases.length === 0) {
        setErrorMsg('Vui lòng nhập ít nhất 1 tên biệt dược / tên thương mại cần ánh xạ.');
        return;
      }
    } else if (!canonicalName.trim()) {
      setErrorMsg('Vui lòng nhập tên hoạt chất chuẩn (canonical_name).');
      return;
    }

    try {
      setIsSubmitting(true);
      if (mode === 'MAP_ALIAS') {
        await promoteIngredientToCoopDictionary({
          existing_ingredient_id: existingIngredientId,
          aliases: parsedAliases,
          create_material: createMaterial,
          material_sku: createMaterial && materialSku.trim() ? materialSku.trim().toUpperCase() : undefined,
          material_name: createMaterial && materialName.trim() ? materialName.trim() : undefined,
          material_unit: createMaterial && materialUnit.trim() ? materialUnit.trim() : undefined,
        });
      } else {
        await promoteIngredientToCoopDictionary({
          canonical_name: canonicalName.trim(),
          aliases: parsedAliases,
          regulatory_status: regulatoryStatus,
          category,
          resistance_group: resistanceGroup.trim() || undefined,
          formulation: formulation.trim() || undefined,
          compatibility_tags: selectedTags,
          default_phi_days: Math.max(0, Number(defaultPhiDays) || 0),
          recommended_dose_min: doseMin ? Number(doseMin) : null,
          recommended_dose_max: doseMax ? Number(doseMax) : null,
          dose_unit: doseUnit.trim() || undefined,
          safety_notes: safetyNotes.trim() || undefined,
          create_material: createMaterial,
          material_sku: createMaterial && materialSku.trim() ? materialSku.trim().toUpperCase() : undefined,
          material_name: createMaterial && materialName.trim() ? materialName.trim() : undefined,
          material_unit: createMaterial && materialUnit.trim() ? materialUnit.trim() : undefined,
        });
      }

      showToast(
        mode === 'MAP_ALIAS'
          ? 'Đã ánh xạ biệt dược mới vào hoạt chất chuẩn trong Từ điển HTX!'
          : createMaterial
          ? 'Đã chuẩn hóa hoạt chất vào Từ điển HTX và tạo Vật tư kho liên kết!'
          : 'Đã thêm/chuẩn hóa hoạt chất vào Từ điển HTX thành công!',
        'success'
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể lưu hoạt chất vào Từ điển HTX.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm text-xs">
      <div className="w-full max-w-2xl max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-emerald-700" />
            <div>
              <h3 className="text-base font-black text-slate-900">
                Thêm / Chuẩn Hóa Hoạt Chất Từ Điển Riêng HTX
              </h3>
              <p className="text-[11px] text-slate-500">
                Bổ sung nhanh thuốc thương mại mới ngoài thị trường vào danh mục HTX (gắn phạm vi tenant HTX hiện tại).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-3">
          {allowedExisting.length > 0 && (
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMode('NEW');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  mode === 'NEW' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm hoạt chất mới cho HTX</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('MAP_ALIAS');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  mode === 'MAP_ALIAS' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Gắn biệt dược mới vào hoạt chất sẵn có</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'MAP_ALIAS' ? (
            <div className="space-y-3 p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn hoạt chất hợp chuẩn sẵn có (*)</label>
                <select
                  required
                  value={existingIngredientId}
                  onChange={(e) => setExistingIngredientId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold"
                >
                  <option value="">-- Chọn hoạt chất trong Kho Tri thức --</option>
                  {allowedExisting.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.canonical_name} — PHI {ing.default_phi_days}d {ing.cooperative_id ? '(HTX)' : '(Quốc gia)'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tên thương mại / Biệt dược mới cần ánh xạ (phẩy ngăn cách) (*)
                </label>
                <input
                  type="text"
                  required
                  value={aliasesRaw}
                  onChange={(e) => setAliasesRaw(e.target.value)}
                  placeholder="VD: Radiant 60SC, Sâu tơ Xanh 60SC"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold"
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Hệ thống tự động tạo bản mở rộng riêng cho HTX mà không làm thay đổi dữ liệu Danh mục Pháp lý Quốc gia.
                </p>
              </div>
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tên hoạt chất chuẩn (*)</label>
              <input
                type="text"
                required
                value={canonicalName}
                onChange={(e) => setCanonicalName(e.target.value)}
                placeholder="VD: Dinotefuran"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Tên biệt dược / Đồng nghĩa (phẩy ngăn cách)</label>
              <input
                type="text"
                value={aliasesRaw}
                onChange={(e) => setAliasesRaw(e.target.value)}
                placeholder="VD: Oshin 20WP, Starkle"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Trạng thái pháp quy</label>
              <select
                value={regulatoryStatus}
                onChange={(e) => setRegulatoryStatus(e.target.value as 'ALLOWED' | 'RESTRICTED')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
              >
                <option value="ALLOWED">ALLOWED (Được phép lưu hành)</option>
                <option value="RESTRICTED">RESTRICTED (Hạn chế có điều kiện)</option>
              </select>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Danh mục CẤM (BANNED) chỉ cập nhật qua Phiên bản Thông tư của Quản trị Hệ thống.
              </p>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Nhóm chế phẩm</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
              >
                <option value="CHEMICAL">CHEMICAL (Hóa học BVTV)</option>
                <option value="BIO">BIO (Chế phẩm sinh học / Thiên địch)</option>
                <option value="MINERAL">MINERAL (Khoáng / Đồng / Lưu huỳnh)</option>
                <option value="FERTILIZER">FERTILIZER (Phân bón lá / Vi lượng)</option>
                <option value="ADJUVANT">ADJUVANT (Chất bám dính / Điều hòa)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mã nhóm kháng (IRAC / FRAC)</label>
              <input
                type="text"
                value={resistanceGroup}
                onChange={(e) => setResistanceGroup(e.target.value)}
                placeholder="VD: IRAC 4A"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Dạng thuốc (Formulation)</label>
              <select
                value={formulation}
                onChange={(e) => setFormulation(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono bg-white"
              >
                <option value="">-- Chọn dạng thuốc --</option>
                {FORMULATION_OPTIONS.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Thời gian cách ly mặc định (PHI - ngày) (*)</label>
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
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Thẻ tương tác Tank-Mix chuẩn hệ thống ({selectedTags.length} đã chọn)
              </label>
              <p className="text-[10.5px] text-slate-500 mb-1.5">
                Chọn đúng thẻ chuẩn để động cơ Tank-Mix tự động phát hiện tương kỵ hóa lý &amp; bảo vệ thiên địch.
              </p>
              <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 max-h-36 overflow-y-auto">
                {COMPATIBILITY_TAG_OPTIONS.map((tag) => {
                  const active = selectedTags.includes(tag.code);
                  return (
                    <button
                      key={tag.code}
                      type="button"
                      title={tag.hint}
                      onClick={() =>
                        setSelectedTags((prev) =>
                          prev.includes(tag.code) ? prev.filter((c) => c !== tag.code) : [...prev, tag.code]
                        )
                      }
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                    >
                      {tag.label} <span className="font-mono opacity-80">({tag.code})</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Liều khuyến cáo Min / Max</label>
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
              <label className="block font-bold text-slate-700 mb-1">Đơn vị liều lượng</label>
              <input
                type="text"
                value={doseUnit}
                onChange={(e) => setDoseUnit(e.target.value)}
                placeholder="L/ha, kg/ha, ml/bình"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Ghi chú an toàn / Cơ chế tác động</label>
              <textarea
                rows={2}
                value={safetyNotes}
                onChange={(e) => setSafetyNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={createMaterial}
                onChange={(e) => setCreateMaterial(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>Đồng thời tạo nhanh danh mục Vật tư trong Kho HTX liên kết hoạt chất này</span>
            </label>
            {createMaterial && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <input
                  type="text"
                  value={materialSku}
                  onChange={(e) => setMaterialSku(e.target.value.toUpperCase())}
                  placeholder="Mã SKU (VD: BVTV-DIN01)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono"
                />
                <input
                  type="text"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  placeholder="Tên thương mại hiển thị"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                />
                <input
                  type="text"
                  value={materialUnit}
                  onChange={(e) => setMaterialUnit(e.target.value)}
                  placeholder="ĐVT (Chai/Gói/Lít)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                />
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{isSubmitting ? 'Đang lưu...' : 'Lưu vào Từ điển HTX'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
