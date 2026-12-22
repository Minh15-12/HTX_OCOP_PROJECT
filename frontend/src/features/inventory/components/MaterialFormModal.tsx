import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, FlaskConical, Link2 } from 'lucide-react';
import { Material, MaterialCategory } from '../../../types/inventory';
import { fetchCatalogIngredients } from '@/services/agrochemicalApi';
import type { AgrochemicalIngredient } from '@/types/agriculture';

const CATEGORIES: MaterialCategory[] = ['Phân bón', 'Thuốc BVTV Sinh học', 'Vật tư đóng gói', 'Nông cụ'];

interface MaterialFormModalProps {
  mode: 'add' | 'edit';
  initialData?: Partial<Material>;
  onClose: () => void;
  onSave: (data: Partial<Material>) => void;
}

export const MaterialFormModal: React.FC<MaterialFormModalProps> = ({
  mode,
  initialData = {},
  onClose,
  onSave,
}) => {
  const [formData, setFormData] = useState<Partial<Material>>({
    code: mode === 'add' ? `VT-${Date.now().toString().slice(-5)}` : '',
    name: '',
    category: 'Phân bón',
    accountCode: '1521',
    isDurableTool: false,
    unit: 'kg',
    minSafetyStock: 0,
    unitPrice: 0,
    supplierName: '',
    warehouseName: '',
    expiryDate: '',
    description: '',
    dosage: '',
    formulation: '',
    resistanceGroup: '',
    compatibilityTags: [],
    phiDays: undefined,
    activeIngredient: '',
    activeIngredientId: null,
    status: 'ACTIVE',
    ...initialData,
  });

  const showCatalogLink =
    formData.category === 'Thuốc BVTV Sinh học' || formData.category === 'Phân bón';

  const { data: catalogIngredients = [] } = useQuery<AgrochemicalIngredient[]>({
    queryKey: ['agrochemical-ingredients', 'for-material-form'],
    queryFn: () => fetchCatalogIngredients(),
    enabled: showCatalogLink,
  });

  const selectableIngredients = useMemo(
    () => catalogIngredients.filter((ing) => ing.regulatory_status !== 'BANNED'),
    [catalogIngredients]
  );

  const handleSelectCatalogIngredient = (ingId: string) => {
    if (!ingId) {
      setFormData((prev) => ({ ...prev, activeIngredientId: null }));
      return;
    }
    const found = selectableIngredients.find((ing) => ing.id === ingId);
    if (!found) return;
    setFormData((prev) => ({
      ...prev,
      activeIngredientId: found.id,
      activeIngredient: found.canonical_name,
      phiDays:
        prev.phiDays !== undefined && prev.phiDays !== null
          ? Math.max(Number(prev.phiDays), Number(found.default_phi_days ?? 0))
          : Number(found.default_phi_days ?? 0),
      resistanceGroup: found.resistance_group || prev.resistanceGroup || '',
      formulation: found.formulation || prev.formulation || '',
      compatibilityTags:
        Array.isArray(found.compatibility_tags) && found.compatibility_tags.length > 0
          ? found.compatibility_tags
          : prev.compatibilityTags || [],
    }));
  };

  const isValid = Boolean(formData.code?.trim() && formData.name?.trim() && formData.unit?.trim());

  const handleCategoryChange = (nextCategory: MaterialCategory) => {
    const isTool = nextCategory === 'Nông cụ';
    setFormData({
      ...formData,
      category: nextCategory,
      isDurableTool: isTool,
      accountCode: isTool ? '1525' : nextCategory === 'Vật tư đóng gói' ? '1523' : '1521',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {mode === 'add' ? 'Thêm mới Vật tư / Nông cụ' : 'Chỉnh sửa Vật tư'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'add'
                ? 'Khai báo danh mục chuẩn kế toán TT 71/2024 (tồn kho chỉ tăng khi duyệt Phiếu nhập kho)'
                : `Mã vật tư: ${initialData.code || initialData.id}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-3.5 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SKU (*)</label>
              <input
                type="text"
                value={formData.code || ''}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                disabled={mode === 'edit'}
                placeholder="VD: NPK-16168"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-bold disabled:opacity-70"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên vật tư - nông cụ (*)</label>
              <input
                type="text"
                value={formData.name || ''}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="VD: Phân bón NPK 16-16-8 Đầu Trâu"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phân loại (*)</label>
              <select
                value={formData.category || 'Phân bón'}
                onChange={(e) => handleCategoryChange(e.target.value as MaterialCategory)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-medium"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ĐVT Kho (*)</label>
              <input
                type="text"
                value={formData.unit || ''}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                placeholder="kg / Lít / Chai"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ĐVT Dùng (Nhật ký)</label>
              <input
                type="text"
                value={formData.usageUnit ?? ''}
                onChange={(e) => setFormData({ ...formData, usageUnit: e.target.value })}
                placeholder="g / ml / kg"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-medium"
              />
            </div>

            <div>
              <label
                className="block text-xs font-semibold text-slate-700 mb-1"
                title="1 ĐVT Kho = Hệ số × ĐVT Dùng (VD: 1 kg = 1000 g)"
              >
                Hệ số quy đổi
              </label>
              <input
                type="number"
                step="0.01"
                min="0.0001"
                value={formData.conversionFactor ?? 1}
                onChange={(e) => setFormData({ ...formData, conversionFactor: Number(e.target.value) || 1 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-mono text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tài khoản kế toán (TT 71/2024)</label>
              <select
                value={formData.accountCode || '1521'}
                onChange={(e) => setFormData({ ...formData, accountCode: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-mono text-xs font-bold"
              >
                <option value="1521">1521 — Phân bón / Vật tư NN chính</option>
                <option value="1522">1522 — Thuốc BVTV / Chế phẩm sinh học</option>
                <option value="1523">1523 — Vật tư bao bì đóng gói</option>
                <option value="1525">1525 — Công cụ dụng cụ (Theo dõi TK 005)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngưỡng tồn an toàn (*)</label>
              <input
                type="number"
                min="0"
                value={formData.minSafetyStock ?? 0}
                onChange={(e) => setFormData({ ...formData, minSafetyStock: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-mono text-xs font-bold"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs font-semibold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(formData.isDurableTool)}
              onChange={(e) => setFormData({ ...formData, isDurableTool: e.target.checked })}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>Công cụ dụng cụ lâu bền (tự động ghi nhận ngoài bảng TK 005 khi xuất cho xã viên)</span>
          </label>

          {showCatalogLink && (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                <FlaskConical className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Liên kết Kho Tri thức Thuốc BVTV (Chuẩn hóa PHI, Tank-Mix &amp; TT 75/2025)</span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Chọn hoạt chất chuẩn từ Kho Tri thức BVTV</span>
                </label>
                <select
                  value={formData.activeIngredientId || ''}
                  onChange={(e) => handleSelectCatalogIngredient(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-semibold"
                >
                  <option value="">-- Chưa liên kết (hoặc chọn hoạt chất chuẩn...) --</option>
                  {selectableIngredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.canonical_name} — PHI {ing.default_phi_days} ngày
                      {ing.formulation ? ` • ${ing.formulation}` : ''}
                      {ing.resistance_group ? ` • ${ing.resistance_group}` : ''}
                      {ing.regulatory_status === 'RESTRICTED' ? ' [Hạn chế]' : ''}
                    </option>
                  ))}
                </select>
                {formData.activeIngredientId && (
                  <p className="text-[10.5px] text-emerald-800 mt-1">
                    ✓ Đã gắn hoạt chất chuẩn: <strong>{formData.activeIngredient}</strong>
                    {formData.formulation ? ` • Dạng ${formData.formulation}` : ''}
                    {formData.resistanceGroup ? ` • Nhóm ${formData.resistanceGroup}` : ''}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Liều lượng &amp; hướng dẫn pha in trên nhãn (hiển thị cho xã viên khi ghi nhật ký)
                </label>
                <input
                  type="text"
                  value={formData.dosage || ''}
                  onChange={(e) => setFormData({ ...formData, dosage: e.target.value })}
                  placeholder="VD: Pha 20ml / bình 16L phun trừ bọ trĩ, nhện đỏ"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn giá tham chiếu (VNĐ)</label>
              <input
                type="number"
                min="0"
                value={formData.unitPrice ?? 0}
                onChange={(e) => setFormData({ ...formData, unitPrice: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-mono text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hoạt chất chính (kiểm tra TT 75/2025)</label>
              <input
                type="text"
                value={formData.activeIngredient || ''}
                onChange={(e) => setFormData({ ...formData, activeIngredient: e.target.value })}
                placeholder="VD: Abamectin, Azoxystrobin..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none text-xs"
              />
            </div>
          </div>

          {formData.category === 'Thuốc BVTV Sinh học' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thời gian cách ly VietGAP (PHI — ngày)</label>
              <input
                type="number"
                min="0"
                value={formData.phiDays ?? ''}
                onChange={(e) => setFormData({ ...formData, phiDays: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="VD: 7 ngày"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none font-mono text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nhà cung cấp tham chiếu</label>
              <input
                type="text"
                value={formData.supplierName || ''}
                onChange={(e) => setFormData({ ...formData, supplierName: e.target.value })}
                placeholder="Tên nhà cung cấp..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hạn sử dụng mặc định</label>
              <input
                type="date"
                value={formData.expiryDate || ''}
                onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú & Đặc tả kỹ thuật</label>
            <textarea
              rows={2}
              value={formData.description || ''}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Ghi chú thành phần, chỉ dẫn sử dụng hoặc cách bảo quản..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={() => onSave(formData)}
              disabled={!isValid}
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              {mode === 'add' ? 'Thêm mới vật tư' : 'Lưu cập nhật'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
