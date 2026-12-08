import React, { useState, useEffect } from 'react';
import { X, Sprout, Check } from 'lucide-react';
import type { CropItem } from '@/types/agriculture';

interface CropModalProps {
  isOpen: boolean;
  onClose: () => void;
  cropToEdit?: CropItem | null;
  onSubmit: (crop: Omit<CropItem, 'id'>, id?: string) => Promise<void>;
  isSubmitting?: boolean;
}

export const CropModal: React.FC<CropModalProps> = ({
  isOpen,
  onClose,
  cropToEdit,
  onSubmit,
  isSubmitting = false,
}) => {
  const [cropCode, setCropCode] = useState('');
  const [name, setName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [category, setCategory] = useState('Rau củ quả OCOP');
  const [growthDuration, setGrowthDuration] = useState<number>(120);
  const [daysToFirstHarvest, setDaysToFirstHarvest] = useState<number>(75);
  const [yieldTonHa, setYieldTonHa] = useState<number>(70);
  const [plantingDensity, setPlantingDensity] = useState<string>('');
  const [defaultPhi, setDefaultPhi] = useState<number>(7);
  const [qualityStandard, setQualityStandard] = useState('');
  const [origin, setOrigin] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setFormError(null);
    if (cropToEdit) {
      setCropCode(cropToEdit.crop_code);
      setName(cropToEdit.name);
      setScientificName(cropToEdit.scientific_name || '');
      setCategory(cropToEdit.category || 'Rau củ quả OCOP');
      setGrowthDuration(cropToEdit.growth_duration_days ?? 120);
      setDaysToFirstHarvest(cropToEdit.days_to_first_harvest ?? 75);
      setYieldTonHa(cropToEdit.standard_yield_ton_ha ?? 70);
      setPlantingDensity(
        cropToEdit.planting_density_per_sqm !== null && cropToEdit.planting_density_per_sqm !== undefined
          ? String(cropToEdit.planting_density_per_sqm)
          : ''
      );
      setDefaultPhi(cropToEdit.default_phi_days ?? 7);
      setQualityStandard(cropToEdit.quality_standard || '');
      setOrigin(cropToEdit.origin || '');
      setDescription(cropToEdit.description || '');
      setStatus(cropToEdit.status || 'ACTIVE');
    } else {
      setCropCode(`CROP-${Date.now().toString().slice(-4)}`);
      setName('');
      setScientificName('');
      setCategory('Rau củ quả OCOP');
      setGrowthDuration(120);
      setDaysToFirstHarvest(75);
      setYieldTonHa(70);
      setPlantingDensity('');
      setDefaultPhi(7);
      setQualityStandard('');
      setOrigin('Hạt giống F1 nhập khẩu');
      setDescription('');
      setStatus('ACTIVE');
    }
  }, [cropToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!cropCode.trim() || !name.trim()) {
      setFormError('Vui lòng nhập đầy đủ Mã giống cây và Tên giống cây trồng.');
      return;
    }
    if (Number(growthDuration) < 1) {
      setFormError('Chu kỳ sinh trưởng phải lớn hơn hoặc bằng 1 ngày.');
      return;
    }
    if (Number(daysToFirstHarvest) < 1 || Number(daysToFirstHarvest) > Number(growthDuration)) {
      setFormError('Số ngày thu bói phải từ 1 ngày và không vượt quá tổng chu kỳ sinh trưởng.');
      return;
    }
    if (Number(defaultPhi) < 0) {
      setFormError('Thời gian cách ly PHI không được nhỏ hơn 0.');
      return;
    }
    try {
      await onSubmit(
        {
          crop_code: cropCode.trim().toUpperCase(),
          name: name.trim(),
          scientific_name: scientificName.trim(),
          category,
          growth_duration_days: Number(growthDuration) || 120,
          days_to_first_harvest: Number(daysToFirstHarvest) || 75,
          standard_yield_ton_ha: Number(yieldTonHa) || 70,
          planting_density_per_sqm: plantingDensity ? Number(plantingDensity) : null,
          default_phi_days: Number(defaultPhi) ?? 7,
          quality_standard: qualityStandard.trim(),
          origin: origin.trim(),
          description: description.trim(),
          status,
        },
        cropToEdit?.id
      );
    } catch (err: any) {
      const apiMsg = err?.response?.data?.message || err?.message || 'Lưu giống cây thất bại.';
      setFormError(apiMsg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in text-[13px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b pb-3 border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-sm">
                {cropToEdit ? 'Chỉnh sửa Giống Cây Trồng' : 'Thêm Giống Cây Trồng Mới'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Danh mục giống chuẩn phục vụ lập kế hoạch mùa vụ và VietGAP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5 text-xs">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800"
            >
              {formError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Mã giống cây *</label>
              <input
                type="text"
                value={cropCode}
                onChange={(e) => setCropCode(e.target.value)}
                placeholder="VD: CROP-PALERMO-RED"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-800 uppercase"
                required
              />
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Nhóm ngành hàng *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800"
              >
                <option value="Rau củ quả OCOP">Rau củ quả OCOP</option>
                <option value="Cây ăn trái đặc sản">Cây ăn trái đặc sản</option>
                <option value="Dược liệu & Nấm">Dược liệu & Nấm</option>
                <option value="Hoa & Cây cảnh">Hoa & Cây cảnh</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Tên giống cây trồng *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Ớt Chuông Sweet Palermo Đỏ Đà Lạt"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Tên khoa học</label>
              <input
                type="text"
                value={scientificName}
                onChange={(e) => setScientificName(e.target.value)}
                placeholder="VD: Capsicum annuum var. grossum"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-serif italic text-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-bold mb-1">Xuất xứ hạt giống</label>
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="VD: Rijk Zwaan (Hà Lan)"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col justify-between">
              <label className="block text-slate-700 font-bold mb-1 whitespace-nowrap">Chu kỳ (ngày)</label>
              <input
                type="number"
                min={1}
                value={growthDuration}
                onChange={(e) => setGrowthDuration(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800"
              />
            </div>
            <div className="flex flex-col justify-between">
              <label className="block text-slate-700 font-bold mb-1 whitespace-nowrap">Thu bói (ngày)</label>
              <input
                type="number"
                min={1}
                value={daysToFirstHarvest}
                onChange={(e) => setDaysToFirstHarvest(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800"
              />
            </div>
            <div className="flex flex-col justify-between">
              <label className="block text-slate-700 font-bold mb-1 whitespace-nowrap">Cách ly PHI (ngày)</label>
              <input
                type="number"
                min={0}
                value={defaultPhi}
                onChange={(e) => setDefaultPhi(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-emerald-800 font-bold"
              />
            </div>
          </div>

          {/* Preview 4 giai đoạn sinh trưởng tự động theo chu kỳ */}
          {(() => {
            const total = Math.max(10, Number(growthDuration) || 120);
            const harvestDay = Math.max(5, Math.min(total - 1, Number(daysToFirstHarvest) || 75));
            const d1 = Math.max(3, Math.round(harvestDay * 0.3));
            const d2 = Math.max(d1 + 3, Math.round(harvestDay * 0.7));
            return (
              <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-[11px] text-emerald-900">
                <div className="font-bold mb-1 text-emerald-800">
                  Phác đồ 4 giai đoạn tự động ({total} ngày):
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                  <div className="bg-white/80 px-2 py-1 rounded-lg border border-emerald-100">
                    <span className="font-bold text-emerald-700 block">1. Ươm &amp; Bén rễ</span>
                    <span className="font-mono text-slate-600">Ngày 1 – {d1}</span>
                  </div>
                  <div className="bg-white/80 px-2 py-1 rounded-lg border border-teal-100">
                    <span className="font-bold text-teal-700 block">2. Thân lá &amp; Tán</span>
                    <span className="font-mono text-slate-600">Ngày {d1 + 1} – {d2}</span>
                  </div>
                  <div className="bg-white/80 px-2 py-1 rounded-lg border border-amber-100">
                    <span className="font-bold text-amber-700 block">3. Hoa &amp; Đậu quả</span>
                    <span className="font-mono text-slate-600">Ngày {d2 + 1} – {harvestDay}</span>
                  </div>
                  <div className="bg-white/80 px-2 py-1 rounded-lg border border-blue-100">
                    <span className="font-bold text-blue-700 block">4. Thu hoạch &amp; PHI</span>
                    <span className="font-mono text-slate-600">Ngày {harvestDay + 1} – {total}</span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col justify-between">
              <label className="block text-slate-700 font-bold mb-1 whitespace-nowrap">Năng suất (tấn/ha)</label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={yieldTonHa}
                onChange={(e) => setYieldTonHa(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800"
              />
            </div>
            <div className="flex flex-col justify-between">
              <label className="block text-slate-700 font-bold mb-1 whitespace-nowrap">Mật độ (cây/m²)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={plantingDensity}
                onChange={(e) => setPlantingDensity(e.target.value)}
                placeholder="VD: 2.5"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800"
              />
            </div>
            <div className="flex flex-col justify-between">
              <label className="block text-slate-700 font-bold mb-1 whitespace-nowrap">Trạng thái</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800"
              >
                <option value="ACTIVE">Đang canh tác</option>
                <option value="INACTIVE">Ngưng sử dụng</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Quy cách chất lượng / Ngưỡng KCS &amp; OCOP</label>
            <input
              type="text"
              value={qualityStandard}
              onChange={(e) => setQualityStandard(e.target.value)}
              placeholder="VD: Độ ngọt Brix ≥ 9.5°, quả dài 16–20cm, chuẩn VietGAP"
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Mô tả đặc tính &amp; Lưu ý canh tác</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Khả năng chống chịu sâu bệnh, yêu cầu giá thể, tưới EC..."
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer active:scale-98 disabled:opacity-50"
            >
              {isSubmitting ? 'Đang lưu...' : cropToEdit ? 'Cập nhật' : 'Thêm giống cây'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
