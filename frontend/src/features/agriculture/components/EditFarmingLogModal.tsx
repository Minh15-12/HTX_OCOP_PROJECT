import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Layers,
  Save,
  AlertTriangle,
  Camera,
  ZoomIn,
} from 'lucide-react';
import type { FarmingLog, ActivityType, FarmingLogItem } from '@/types/agriculture';
import { updateFarmingLog, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FieldTankMixSection } from './field/FieldTankMixSection';
import { FieldFertigationSection } from './field/FieldFertigationSection';
import { FieldActivityDetailSection } from './field/FieldActivityDetailSection';
import { FieldPhotoLightbox } from './field/FieldPhotoLightbox';
import { FIELD_ENTRY_ACTIVITIES } from './field/fieldActivityConfig';
import { compressImage } from '../utils/imageCompressor';
import { useTankMixCompatibility } from '../hooks/useTankMixCompatibility';
import { useAuthStore } from '@/stores/authStore';

interface EditFarmingLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: FarmingLog | null;
  onSuccess: () => void;
}

export const EditFarmingLogModal: React.FC<EditFarmingLogModalProps> = ({
  isOpen,
  onClose,
  log,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const { user } = useAuthStore();
  const isMemberRole = Array.isArray((user as any)?.roles)
    ? (user as any).roles.some((r: any) => (typeof r === 'string' ? r : r?.code) === 'HTX_MEMBER')
    : false;
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [activityDate, setActivityDate] = useState('');
  const [activityType, setActivityType] = useState<ActivityType>('CARE');
  const [description, setDescription] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [materialBatchNumber, setMaterialBatchNumber] = useState('');
  const [quantityApplied, setQuantityApplied] = useState('');
  const [unit, setUnit] = useState('kg');
  const [isExternalPurchase, setIsExternalPurchase] = useState(false);
  const [phiDays, setPhiDays] = useState(0);
  const [waterVolumeLiters, setWaterVolumeLiters] = useState('');
  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([]);

  // Trường chuyên biệt cho 8 hoạt động còn lại
  const [fertigationMethod, setFertigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRENCH');
  const [ecSolution, setEcSolution] = useState('');
  const [ecDrain, setEcDrain] = useState('');
  const [phSolution, setPhSolution] = useState('');
  const [tankCompositionA, setTankCompositionA] = useState('');
  const [tankCompositionB, setTankCompositionB] = useState('');
  const [pestTarget, setPestTarget] = useState('');
  const [pestDensity, setPestDensity] = useState('');
  const [biocontrolAgentName, setBiocontrolAgentName] = useState('');
  const [biocontrolReleaseRate, setBiocontrolReleaseRate] = useState('');

  // Ảnh hiện trường
  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const {
    data: warehouseMaterials = [],
    isLoading: loadingMaterials,
    isError: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['materials', 'for-edit-log'],
    queryFn: () => inventoryApi.getMaterials(),
    enabled: isOpen,
  });

  useEffect(() => {
    if (log && isOpen) {
      setActivityDate(log.activity_date);
      setActivityType(log.activity_type);
      setDescription(log.description || '');
      setMaterialId(log.material_id || '');
      setMaterialName(log.material_name || '');
      setMaterialBatchNumber(log.material_batch_number || log.material_lot_number || '');
      setQuantityApplied(log.quantity_applied != null ? String(log.quantity_applied) : '');
      setUnit(log.unit || 'kg');
      setIsExternalPurchase(Boolean(log.is_external_purchase));
      setPhiDays(log.phi_days || 0);
      setWaterVolumeLiters(log.water_volume_liters ? String(log.water_volume_liters) : '');
      setFertigationMethod((log.fertigation_method as any) || (log.activity_type === 'IRRIGATION' ? 'DRIP_EMITTER' : 'DRENCH'));
      setEcSolution(log.ec_solution != null ? String(log.ec_solution) : '');
      setEcDrain(log.ec_drain != null ? String(log.ec_drain) : '');
      setPhSolution(log.ph_solution != null ? String(log.ph_solution) : '');
      setTankCompositionA(typeof log.tank_composition?.tank_a === 'string' ? log.tank_composition.tank_a : '');
      setTankCompositionB(typeof log.tank_composition?.tank_b === 'string' ? log.tank_composition.tank_b : '');
      setPestTarget(log.pest_target || '');
      setPestDensity(log.pest_density || '');
      setBiocontrolAgentName(log.biocontrol_agent_name || '');
      setBiocontrolReleaseRate(log.biocontrol_release_rate || '');
      setPhotos(Array.isArray(log.attachment_reference) ? log.attachment_reference.filter(Boolean) : []);
      setLightboxIdx(null);
      setTankMixItems(
        log.items && log.items.length > 0
          ? log.items.map((it) => ({
              material_id: it.material_id || '',
              material_name: it.material_name || it.item_name || '',
              item_type: it.item_type || 'PESTICIDE',
              active_ingredient: it.active_ingredient || '',
              resistance_group: it.resistance_group || '',
              quantity_applied: Number(it.quantity_applied) || 1,
              dose_per_tank: it.dose_per_tank,
              tank_capacity_liters: it.tank_capacity_liters,
              tank_count: it.tank_count,
              unit: it.unit || 'ml',
              phi_days: Number(it.phi_days) || 0,
              is_external_purchase: Boolean(it.is_external_purchase),
              material_lot_number: it.material_lot_number || '',
              material_export_slip_code: it.material_export_slip_code || '',
            }))
          : log.activity_type === 'SPRAYING'
          ? [
              {
                material_id: log.material_id || '',
                material_name: log.material_name || '',
                item_type: 'PESTICIDE',
                active_ingredient: log.active_ingredient || '',
                resistance_group: log.resistance_group || '',
                quantity_applied: Number(log.quantity_applied) || 1,
                unit: log.unit || 'ml',
                phi_days: Number(log.phi_days) || 0,
                is_external_purchase: Boolean(log.is_external_purchase),
                material_lot_number: log.material_lot_number || log.material_batch_number || '',
                material_export_slip_code: log.material_export_slip_code || '',
              },
            ]
          : []
      );
      setFormError(null);
    }
  }, [log, isOpen]);

  const isTankMixMode = activityType === 'SPRAYING';
  const isFertMode = activityType === 'FERTILIZATION' || activityType === 'FERTILIZING';
  const isOtherDetailMode = !isTankMixMode && !isFertMode;

  const { compatResult, isCheckingCompat, catalogIngredients } = useTankMixCompatibility({
    enabled: Boolean(isOpen && log && (isTankMixMode || activityType === 'BIOCONTROL')),
    plotId: log?.plot_id,
    activityDate,
    activityType,
    items: isTankMixMode ? tankMixItems : [],
  });

  const effectivePhiDays = useMemo(() => {
    if (isTankMixMode && tankMixItems.length > 0) {
      const itemMax = tankMixItems.reduce((max, it) => Math.max(max, Number(it.phi_days) || 0), 0);
      return Math.max(itemMax, compatResult?.max_phi_days || 0);
    }
    return phiDays;
  }, [isTankMixMode, tankMixItems, phiDays, compatResult?.max_phi_days]);

  if (!isOpen || !log) return null;

  const liveSafeDate = calculateSafeHarvestDate(activityDate, effectivePhiDays);

  const handleSelectSingleMaterial = (id: string) => {
    setMaterialId(id);
    const found = warehouseMaterials.find((m) => m.id === id);
    if (found) {
      setMaterialName(found.name);
      setUnit(found.usageUnit || found.unit || 'kg');
    } else {
      setMaterialName('');
    }
  };

  const handleAppendDescriptionChip = (chipText: string) => {
    setDescription((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chipText;
      if (trimmed.toLowerCase().includes(chipText.toLowerCase())) return prev;
      return `${trimmed}. ${chipText}`;
    });
  };

  const handleChangeActivityType = (nextType: ActivityType) => {
    setActivityType(nextType);
    if (nextType === 'SPRAYING' && tankMixItems.length === 0) {
      setTankMixItems([
        {
          material_id: '',
          material_name: '',
          item_type: 'PESTICIDE',
          active_ingredient: '',
          resistance_group: '',
          quantity_applied: 100,
          unit: 'ml',
          phi_days: 0,
          is_external_purchase: false,
        },
      ]);
    }
  };

  const handleAddTankMixItem = () => {
    if (tankMixItems.length >= 4) {
      setFormError('Tối đa phối trộn 4 loại thuốc trong 1 bình phun!');
      return;
    }
    setTankMixItems((prev) => [
      ...prev,
      {
        material_id: '',
        material_name: '',
        item_type: 'PESTICIDE',
        active_ingredient: '',
        resistance_group: '',
        quantity_applied: 100,
        unit: 'ml',
        phi_days: 0,
        is_external_purchase: false,
        material_lot_number: '',
        material_export_slip_code: '',
      },
    ]);
  };

  const handleRemoveTankMixItem = (idx: number) => {
    if (tankMixItems.length <= 1) return;
    setTankMixItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateTankMixItem = (idx: number, field: keyof FarmingLogItem, value: any) => {
    setTankMixItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!activityDate) {
      setFormError('Vui lòng chọn ngày thực hiện!');
      return;
    }

    if (isTankMixMode && tankMixItems.length > 0) {
      const seenMats = new Set<string>();
      for (let i = 0; i < tankMixItems.length; i++) {
        const it = tankMixItems[i];
        if (!it.material_name?.trim()) {
          setFormError(`Thuốc #${i + 1} chưa có tên thuốc / vật tư!`);
          return;
        }
        if (it.material_id) {
          if (seenMats.has(it.material_id)) {
            setFormError(`Thuốc "${it.material_name}" bị chọn trùng trong cùng bình phun!`);
            return;
          }
          seenMats.add(it.material_id);
        }
        if (Number(it.quantity_applied) <= 0 || isNaN(Number(it.quantity_applied))) {
          setFormError(`Số lượng của thuốc #${i + 1} (${it.material_name}) phải lớn hơn 0!`);
          return;
        }
      }
    } else if (quantityApplied && (parseFloat(quantityApplied) <= 0 || isNaN(parseFloat(quantityApplied)))) {
      setFormError('Khối lượng / thể tích vật tư phải lớn hơn 0!');
      return;
    }

    const tankComposition =
      tankCompositionA.trim() || tankCompositionB.trim()
        ? {
            ...(tankCompositionA.trim() ? { tank_a: tankCompositionA.trim() } : {}),
            ...(tankCompositionB.trim() ? { tank_b: tankCompositionB.trim() } : {}),
          }
        : undefined;

    try {
      setSubmitting(true);
      await updateFarmingLog(log.id, {
        activity_date: activityDate,
        activity_type: activityType,
        description,
        material_id: isTankMixMode ? tankMixItems[0]?.material_id || undefined : materialId || undefined,
        material_name: isTankMixMode ? tankMixItems[0]?.material_name : materialName || undefined,
        material_batch_number: materialBatchNumber || undefined,
        quantity_applied: isTankMixMode
          ? tankMixItems[0]?.quantity_applied
          : quantityApplied
          ? parseFloat(quantityApplied)
          : undefined,
        unit: isTankMixMode ? tankMixItems[0]?.unit : unit,
        is_external_purchase: isTankMixMode ? Boolean(tankMixItems[0]?.is_external_purchase) : isExternalPurchase,
        phi_days: effectivePhiDays,
        water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
        items: isTankMixMode ? tankMixItems : undefined,
        ...(isFertMode || activityType === 'IRRIGATION' ? { fertigation_method: fertigationMethod } : {}),
        ...(isFertMode
          ? {
              ec_solution: ecSolution ? parseFloat(ecSolution) : undefined,
              ec_drain: ecDrain ? parseFloat(ecDrain) : undefined,
              ph_solution: phSolution ? parseFloat(phSolution) : undefined,
              tank_composition: tankComposition,
            }
          : {}),
        ...(activityType === 'IPM_SCOUTING'
          ? {
              pest_target: pestTarget.trim() || undefined,
              pest_density: pestDensity.trim() || undefined,
            }
          : {}),
        ...(activityType === 'BIOCONTROL'
          ? {
              biocontrol_agent_name: biocontrolAgentName.trim() || undefined,
              biocontrol_release_rate: biocontrolReleaseRate.trim() || undefined,
            }
          : {}),
        attachment_reference: photos,
      });

      showToast('Cập nhật nhật ký canh tác thành công!', 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Cập nhật nhật ký canh tác thất bại!');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 sm:p-6 backdrop-blur-sm animate-fade-in text-[13px]">
      <div className="relative w-full max-w-2xl max-h-[92vh] bg-white rounded-3xl shadow-2xl border border-slate-100 flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50 via-white to-slate-50 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600" />
              Chỉnh Sửa Nhật Ký Canh Tác
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Thửa đất: <strong className="text-slate-800">{log.plot_code}</strong> • {log.plot_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {formError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* 1. Ngày thực hiện & Công việc (9 hoạt động chuẩn) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Ngày thực hiện *</label>
              <input
                type="date"
                required
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Công việc ngoài đồng *</label>
              <select
                value={activityType}
                onChange={(e) => handleChangeActivityType(e.target.value as ActivityType)}
                className={inputCls}
              >
                {FIELD_ENTRY_ACTIVITIES.map((act) => (
                  <option key={act.key} value={act.key}>
                    {act.icon} {act.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2. Khối chi tiết đúng theo 1 trong 9 hoạt động */}
          {isTankMixMode && (
            <FieldTankMixSection
              tankMixItems={tankMixItems}
              warehouseMaterials={warehouseMaterials}
              materialsLoading={loadingMaterials}
              materialsError={materialsError}
              onRetryMaterials={() => void refetchMaterials()}
              catalogIngredients={catalogIngredients}
              maxPhiDays={effectivePhiDays}
              safeHarvestDate={liveSafeDate}
              waterVolumeLiters={waterVolumeLiters}
              onChangeWaterVolumeLiters={setWaterVolumeLiters}
              compatibilityResult={compatResult}
              isCheckingCompatibility={isCheckingCompat}
              isMemberRole={isMemberRole}
              onAddItem={handleAddTankMixItem}
              onRemoveItem={handleRemoveTankMixItem}
              onUpdateItem={handleUpdateTankMixItem}
            />
          )}

          {isFertMode && (
            <FieldFertigationSection
              warehouseMaterials={warehouseMaterials}
              materialsLoading={loadingMaterials}
              materialsError={materialsError}
              onRetryMaterials={() => void refetchMaterials()}
              fertigationMethod={fertigationMethod}
              onChangeFertigationMethod={setFertigationMethod}
              fertMaterialId={materialId}
              onSelectFertMaterial={handleSelectSingleMaterial}
              fertQuantityApplied={quantityApplied}
              onChangeFertQuantityApplied={setQuantityApplied}
              fertUnit={unit}
              onChangeFertUnit={setUnit}
              fertIsExternalPurchase={isExternalPurchase}
              onChangeFertIsExternalPurchase={setIsExternalPurchase}
              ecSolution={ecSolution}
              onChangeEcSolution={setEcSolution}
              ecDrain={ecDrain}
              onChangeEcDrain={setEcDrain}
              phSolution={phSolution}
              onChangePhSolution={setPhSolution}
              tankCompositionA={tankCompositionA}
              onChangeTankCompositionA={setTankCompositionA}
              tankCompositionB={tankCompositionB}
              onChangeTankCompositionB={setTankCompositionB}
            />
          )}

          {isOtherDetailMode && (
            <FieldActivityDetailSection
              activityType={activityType}
              warehouseMaterials={warehouseMaterials}
              materialsLoading={loadingMaterials}
              materialsError={materialsError}
              onRetryMaterials={() => void refetchMaterials()}
              irrigationMethod={fertigationMethod}
              onChangeIrrigationMethod={setFertigationMethod}
              waterVolumeLiters={waterVolumeLiters}
              onChangeWaterVolumeLiters={setWaterVolumeLiters}
              pestTarget={pestTarget}
              onChangePestTarget={setPestTarget}
              pestDensity={pestDensity}
              onChangePestDensity={setPestDensity}
              biocontrolAgentName={biocontrolAgentName}
              onChangeBiocontrolAgentName={setBiocontrolAgentName}
              biocontrolReleaseRate={biocontrolReleaseRate}
              onChangeBiocontrolReleaseRate={setBiocontrolReleaseRate}
              compatResult={compatResult}
              isCheckingCompat={isCheckingCompat}
              prepMaterialId={materialId}
              onSelectPrepMaterial={handleSelectSingleMaterial}
              prepQuantity={quantityApplied}
              onChangePrepQuantity={setQuantityApplied}
              prepUnit={unit}
              onChangePrepUnit={setUnit}
              prepIsExternal={isExternalPurchase}
              onChangePrepIsExternal={setIsExternalPurchase}
              selectedPlotCode={log.plot_code || ''}
              description={description}
              onAppendDescriptionChip={handleAppendDescriptionChip}
            />
          )}

          {/* 3. Ảnh hiện trường có phóng to Lightbox */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-emerald-700" />
                <span>Ảnh chụp hiện trường ({photos.length})</span>
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-emerald-700" />
                <span>{isCompressingPhoto ? 'Đang xử lý ảnh...' : 'Thêm ảnh mới'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={isCompressingPhoto}
                  onChange={async (ev) => {
                    const file = ev.target.files?.[0];
                    if (!file) return;
                    try {
                      setIsCompressingPhoto(true);
                      const compressed = await compressImage(file, 960, 960, 0.78);
                      setPhotos((prev) => [...prev, compressed]);
                    } catch {
                      showToast('Không thể đọc ảnh đã chọn.', 'error');
                    } finally {
                      setIsCompressingPhoto(false);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>
            {photos.length > 0 ? (
              <div className="flex gap-2 overflow-x-auto py-1">
                {photos.map((src, idx) => (
                  <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-300 shrink-0">
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      className="w-full h-full block cursor-zoom-in relative"
                    >
                      <img src={src} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                        <ZoomIn className="w-2.5 h-2.5" />
                        <span>Xem</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">Chưa có ảnh hiện trường.</p>
            )}
          </div>

          {/* 4. Ghi chú công việc */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Ghi chú công việc ngoài đồng</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi nhận tình trạng cây trồng, thời tiết, chi tiết công việc..."
              className={inputCls}
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || compatResult?.overall_severity === 'PROHIBITED'}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? 'Đang lưu...' : 'Lưu Thay Đổi'}</span>
            </button>
          </div>
        </form>
      </div>

      <FieldPhotoLightbox
        photos={photos}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        onDeletePhoto={(idx) => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
        title="Ảnh hiện trường của nhật ký"
      />
    </div>
  );
};
