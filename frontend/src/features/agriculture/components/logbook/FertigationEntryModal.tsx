import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Droplets,
  Beaker,
  Camera,
} from 'lucide-react';
import type { FarmPlot, FarmingLogPayload } from '@/types/agriculture';
import type { CropSeason } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { getVietnamDateString } from '@/utils/formatters';
import { compressImage } from '../../utils/imageCompressor';

interface FertigationEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: FarmingLogPayload) => Promise<void>;
  season?: CropSeason;
  plots: FarmPlot[];
  selectedPlotId?: string;
}

export const FertigationEntryModal: React.FC<FertigationEntryModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  season,
  plots,
  selectedPlotId,
}) => {
  const [plotId, setPlotId] = useState<string>(selectedPlotId || plots[0]?.id || '');
  const [activityDate, setActivityDate] = useState<string>(() => getVietnamDateString());
  const [fertigationMethod, setFertigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRIP_EMITTER');
  const [ecSolution, setEcSolution] = useState<string>('');
  const [ecDrain, setEcDrain] = useState<string>('');
  const [phSolution, setPhSolution] = useState<string>('');
  const [materialId, setMaterialId] = useState<string>('');
  const [materialName, setMaterialName] = useState<string>('');
  const [isExternalPurchase, setIsExternalPurchase] = useState<boolean>(false);
  const [materialLotNumber, setMaterialLotNumber] = useState<string>('');
  const [materialExportSlipCode, setMaterialExportSlipCode] = useState<string>('');
  const [quantityApplied, setQuantityApplied] = useState<string>('');
  const [unit, setUnit] = useState<string>('kg');
  const [description, setDescription] = useState<string>('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const {
    data: materials = [],
    isLoading: loadingMaterials,
    isError: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['materials', 'for-log-modals'],
    queryFn: () => inventoryApi.getMaterials(),
    enabled: isOpen,
  });

  const fertilizerOptions = React.useMemo(() => {
    const filtered = materials.filter((m) => {
      const cat = String(m.rawCategory || m.category || '').toUpperCase();
      return cat.includes('FERTILIZER') || cat.includes('PHÂN');
    });
    return filtered.length > 0 ? filtered : materials;
  }, [materials]);

  const selectedMaterial = React.useMemo(
    () => materials.find((m) => m.id === materialId),
    [materials, materialId]
  );

  const unitOptions = React.useMemo(() => {
    const base = ['kg', 'g', 'Lít', 'ml', 'bao', 'gói', 'chai'];
    if (selectedMaterial) {
      return Array.from(new Set([selectedMaterial.usageUnit || selectedMaterial.unit, selectedMaterial.unit, ...base].filter(Boolean)));
    }
    return base;
  }, [selectedMaterial]);

  React.useEffect(() => {
    if (isOpen) {
      setPlotId(selectedPlotId || plots[0]?.id || '');
      setActivityDate(getVietnamDateString());
      setFertigationMethod('DRIP_EMITTER');
      setEcSolution('');
      setEcDrain('');
      setPhSolution('');
      setMaterialId('');
      setMaterialName('');
      setIsExternalPurchase(false);
      setMaterialLotNumber('');
      setMaterialExportSlipCode('');
      setQuantityApplied('');
      setUnit('kg');
      setDescription('');
      setPhotos([]);
      setFormError(null);
    }
  }, [isOpen, selectedPlotId]);

  if (!isOpen) return null;

  const handleSelectMaterial = (nextId: string) => {
    setMaterialId(nextId);
    const mat = materials.find((m) => m.id === nextId);
    if (mat) {
      setMaterialName(mat.name);
      setUnit(mat.usageUnit || mat.unit || 'kg');
    } else {
      setMaterialName('');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 800, 800, 0.75);
      setPhotos((prev) => [...prev, compressed]);
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setPhotos((prev) => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!plotId || !season?.id) {
      setFormError('Vui lòng chọn Thửa đất và Mùa vụ hợp lệ!');
      return;
    }
    if (!activityDate) {
      setFormError('Vui lòng chọn ngày tưới / châm phân!');
      return;
    }
    const ecVal = ecSolution ? parseFloat(ecSolution) : null;
    const ecDrainVal = ecDrain ? parseFloat(ecDrain) : null;
    const phVal = phSolution ? parseFloat(phSolution) : null;
    if (ecVal !== null && (isNaN(ecVal) || ecVal < 0 || ecVal > 10)) {
      setFormError('EC Tưới phải nằm trong khoảng 0 đến 10 mS/cm!');
      return;
    }
    if (ecDrainVal !== null && (isNaN(ecDrainVal) || ecDrainVal < 0 || ecDrainVal > 10)) {
      setFormError('EC Thoát/Rễ phải nằm trong khoảng 0 đến 10 mS/cm!');
      return;
    }
    if (phVal !== null && (isNaN(phVal) || phVal < 0 || phVal > 14)) {
      setFormError('Độ pH dung dịch phải nằm trong khoảng 0 đến 14!');
      return;
    }
    if (!isExternalPurchase && !materialId) {
      setFormError('Vui lòng chọn phân bón từ Kho HTX hoặc tích chọn "Vật tư tự mua ngoài"!');
      return;
    }
    if (isExternalPurchase && !materialId && !materialName.trim()) {
      setFormError('Vui lòng nhập tên phân bón tự mua ngoài!');
      return;
    }
    if (!quantityApplied || parseFloat(quantityApplied) <= 0 || isNaN(parseFloat(quantityApplied))) {
      setFormError('Số lượng sử dụng phải lớn hơn 0!');
      return;
    }
    if (isExternalPurchase && photos.length === 0) {
      setFormError('Vật tư tự mua ngoài HTX bắt buộc phải đính kèm ảnh chụp nhãn bao bì để kỹ sư ICS kiểm định!');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit({
        crop_season_id: season.id,
        plot_id: plotId,
        activity_type: 'FERTILIZATION',
        activity_date: activityDate,
        fertigation_method: fertigationMethod,
        ec_solution: ecVal ?? undefined,
        ec_drain: ecDrainVal ?? undefined,
        ph_solution: phVal ?? undefined,
        material_id: materialId || undefined,
        material_name: materialName || selectedMaterial?.name,
        is_external_purchase: isExternalPurchase,
        material_lot_number: materialLotNumber || undefined,
        material_export_slip_code: materialExportSlipCode || undefined,
        quantity_applied: parseFloat(quantityApplied),
        unit: unit,
        description: description,
        attachment_reference: photos.length > 0 ? photos : undefined,
      });
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Không thể lưu lượt dinh dưỡng. Vui lòng kiểm tra lại!');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-bold">
              <Droplets className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base">Ghi Lượt Dinh Dưỡng &amp; Tưới Fertigation</h3>
              <p className="text-xs text-slate-400">Kiểm soát EC, pH &amp; liên kết vật tư kho HTX</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 overflow-y-auto flex-1 text-sm">
          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {formError}
            </div>
          )}
          {/* Chọn Thửa & Ngày */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thửa đất canh tác *</label>
              <select
                value={plotId}
                onChange={(e) => setPlotId(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500"
              >
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>
                    Thửa {p.plot_code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày tưới / châm phân *</label>
              <input
                type="date"
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Phương pháp bón */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phương pháp bón / tưới *</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'DRIP_EMITTER', label: 'Nhỏ giọt que ghim' },
                { id: 'DRENCH', label: 'Tưới gốc' },
                { id: 'FOLIAR', label: 'Phun qua lá' },
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setFertigationMethod(m.id as any)}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition cursor-pointer ${
                    fertigationMethod === m.id
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800 shadow-xs'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Thông số CNC: EC Tưới, EC Thoát, pH */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Beaker className="w-4 h-4 text-emerald-600" />
              Thông số kiểm soát công nghệ cao (Tự động đối chiếu)
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">EC Tưới (mS/cm)</label>
                <input
                  type="number"
                  step="0.1"
                  value={ecSolution}
                  onChange={(e) => setEcSolution(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-bold font-mono focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">EC Thoát / Rễ (mS/cm)</label>
                <input
                  type="number"
                  step="0.1"
                  value={ecDrain}
                  onChange={(e) => setEcDrain(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-bold font-mono focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">pH Dung Dịch (Chuẩn 5.8-6.2)</label>
                <input
                  type="number"
                  step="0.1"
                  value={phSolution}
                  onChange={(e) => setPhSolution(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-bold font-mono focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Chọn phân bón chuẩn từ Kho HTX */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Chọn phân bón / vật tư từ Danh mục Kho HTX *
            </label>
            {materialsError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                <span>Không thể tải danh mục phân bón từ Kho HTX.</span>
                <button
                  type="button"
                  onClick={() => void refetchMaterials()}
                  className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                >
                  Tải lại
                </button>
              </div>
            )}
            <select
              value={materialId}
              disabled={loadingMaterials}
              onChange={(e) => handleSelectMaterial(e.target.value)}
              required={!isExternalPurchase}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold bg-white focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
            >
              <option value="">
                {loadingMaterials
                  ? '-- Đang tải danh mục phân bón Kho HTX... --'
                  : materialsError
                  ? '-- Không tải được danh mục Kho HTX (chọn tự mua ngoài bên dưới) --'
                  : '-- Chọn phân bón trong kho HTX để tự động đối soát --'}
              </option>
              {fertilizerOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.code}] {m.name} — ĐVT kho: {m.unit} (Tồn: {m.stockQty})
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={isExternalPurchase}
                onChange={(e) => setIsExternalPurchase(e.target.checked)}
                className="w-3.5 h-3.5 accent-amber-600 rounded"
              />
              <span>Vật tư hộ tự mua ngoài (không đối trừ vào tồn kho HTX)</span>
            </label>

            {!materialId && (
              <input
                type="text"
                value={materialName}
                onChange={(e) => setMaterialName(e.target.value)}
                placeholder="Nhập tên phân bón tự mua ngoài..."
                required={isExternalPurchase}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
              />
            )}

            <div className="pt-1.5 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-700">
                  Ảnh chụp nhãn bao bì / hiện trường{' '}
                  {isExternalPurchase ? <span className="text-rose-600">(Bắt buộc tự mua ngoài *)</span> : '(Tùy chọn)'}
                </span>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Tải ảnh ({photos.length})</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>
              {photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200">
                      <img src={src} alt={`Minh chứng ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0 right-0 bg-slate-900/75 text-white text-[9px] px-1 rounded-bl cursor-pointer"
                        title="Xóa ảnh"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số lượng sử dụng *</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={quantityApplied}
                  onChange={(e) => setQuantityApplied(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-emerald-500"
                />
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="px-2 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 text-slate-700 font-semibold"
                >
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              {selectedMaterial && (
                <p className="text-[10.5px] text-slate-400 mt-1">
                  ĐVT chuẩn kho: <strong>{selectedMaterial.unit}</strong>
                  {selectedMaterial.usageUnit && selectedMaterial.usageUnit !== selectedMaterial.unit
                    ? ` (1 ${selectedMaterial.unit} = ${selectedMaterial.conversionFactor || 1} ${selectedMaterial.usageUnit})`
                    : ''}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số Lô bao bì (Lot/LSX)</label>
              <input
                type="text"
                value={materialLotNumber}
                onChange={(e) => setMaterialLotNumber(e.target.value)}
                placeholder="LOT-PB-2601"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mã phiếu xuất kho HTX</label>
            <input
              type="text"
              value={materialExportSlipCode}
              onChange={(e) => setMaterialExportSlipCode(e.target.value)}
              placeholder="PXK-HTX-0042"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú kỹ thuật</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Footer buttons */}
          <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-2.5 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu Lượt Dinh Dưỡng'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
