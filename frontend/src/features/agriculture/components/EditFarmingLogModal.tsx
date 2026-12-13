import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Layers,
  Package,
  ShieldCheck,
  Save,
  AlertTriangle,
} from 'lucide-react';
import type { FarmingLog, ActivityType, FarmingLogItem } from '@/types/agriculture';
import { updateFarmingLog, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FieldTankMixSection } from './field/FieldTankMixSection';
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
  const [materialName, setMaterialName] = useState('');
  const [materialSku, setMaterialSku] = useState('');
  const [materialBatchNumber, setMaterialBatchNumber] = useState('');
  const [quantityApplied, setQuantityApplied] = useState('');
  const [unit, setUnit] = useState('Lít');
  const [phiDays, setPhiDays] = useState(0);
  const [performerName, setPerformerName] = useState('');
  const [waterVolumeLiters, setWaterVolumeLiters] = useState('');
  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([]);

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
      setMaterialName(log.material_name || '');
      setMaterialSku(log.material_sku || '');
      setMaterialBatchNumber(log.material_batch_number || '');
      setQuantityApplied(log.quantity_applied ? String(log.quantity_applied) : '');
      setUnit(log.unit || 'Lít');
      setPhiDays(log.phi_days || 0);
      setPerformerName(log.performer_name || log.performed_by || '');
      setWaterVolumeLiters(log.water_volume_liters ? String(log.water_volume_liters) : '');
      setTankMixItems(
        log.items && log.items.length > 0
          ? log.items.map((it) => ({
              material_id: it.material_id || '',
              material_name: it.material_name || it.item_name || '',
              item_type: it.item_type || 'PESTICIDE',
              active_ingredient: it.active_ingredient || '',
              resistance_group: it.resistance_group || '',
              quantity_applied: Number(it.quantity_applied) || 1,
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
                unit: log.unit || 'Lít',
                phi_days: Number(log.phi_days) || 0,
                is_external_purchase: false,
                material_lot_number: log.material_lot_number || log.material_batch_number || '',
                material_export_slip_code: log.material_export_slip_code || '',
              },
            ]
          : []
      );
      setFormError(null);
    }
  }, [log, isOpen]);

  const isTankMixMode = activityType === 'SPRAYING' || tankMixItems.length > 0;

  const { compatResult, isCheckingCompat, catalogIngredients } = useTankMixCompatibility({
    enabled: Boolean(isOpen && log && isTankMixMode),
    plotId: log?.plot_id,
    activityDate,
    activityType,
    items: tankMixItems,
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
        quantity_applied: 1,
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
          setFormError(`Thành phần phối trộn #${i + 1} chưa có tên thuốc / vật tư!`);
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

    try {
      setSubmitting(true);
      await updateFarmingLog(log.id, {
        activity_date: activityDate,
        activity_type: activityType,
        description,
        material_name: isTankMixMode ? tankMixItems[0]?.material_name : materialName || undefined,
        material_sku: materialSku || undefined,
        material_batch_number: materialBatchNumber || undefined,
        quantity_applied: isTankMixMode
          ? tankMixItems[0]?.quantity_applied
          : quantityApplied
          ? parseFloat(quantityApplied)
          : undefined,
        unit: isTankMixMode ? tankMixItems[0]?.unit : unit,
        phi_days: effectivePhiDays,
        water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
        items: isTankMixMode ? tankMixItems : undefined,
        performed_by: performerName,
      });

      showToast('Cập nhật nhật ký canh tác thành công!', 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Cập nhật nhật ký canh tác thất bại!');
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
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-6 space-y-4">
          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ngày thực hiện <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Loại hoạt động canh tác <span className="text-rose-500">*</span>
              </label>
              <select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value as ActivityType)}
                className={inputCls}
              >
                <option value="LAND_PREPARATION">Làm đất &amp; Xử lý giá thể</option>
                <option value="FERTILIZATION">Bón phân &amp; Dinh dưỡng</option>
                <option value="SPRAYING">Phun thuốc BVTV &amp; Phối trộn (Tank-Mix)</option>
                <option value="BIOCONTROL">Thả Thiên Địch (Sinh học)</option>
                <option value="IPM_SCOUTING">Điều tra Dịch hại (IPM)</option>
                <option value="CARE">Chăm sóc &amp; Tỉa cành</option>
                <option value="HARVEST">Thu hoạch</option>
              </select>
            </div>
          </div>

          {isTankMixMode ? (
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
          ) : (
            <>
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-600" />
                  Thông tin vật tư &amp; Chế phẩm
                </h4>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tên vật tư / phân bón / chế phẩm
                  </label>
                  <input
                    type="text"
                    value={materialName}
                    onChange={(e) => setMaterialName(e.target.value)}
                    placeholder="VD: Chế phẩm sinh học Bio-Tricho"
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Mã SKU vật tư
                    </label>
                    <input
                      type="text"
                      value={materialSku}
                      onChange={(e) => setMaterialSku(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Số lô sản xuất vật tư
                    </label>
                    <input
                      type="text"
                      value={materialBatchNumber}
                      onChange={(e) => setMaterialBatchNumber(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Khối lượng / Thể tích
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={quantityApplied}
                      onChange={(e) => setQuantityApplied(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Đơn vị tính
                    </label>
                    <select
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className={inputCls}
                    >
                      <option value="Lít">Lít</option>
                      <option value="ml">ml</option>
                      <option value="Kg">Kg</option>
                      <option value="kg">kg</option>
                      <option value="g">g</option>
                      <option value="Chai">Chai</option>
                      <option value="Gói">Gói</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Kiểm soát cách ly an toàn (PHI)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Số ngày cách ly (PHI)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={phiDays}
                      onChange={(e) => setPhiDays(parseInt(e.target.value, 10) || 0)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ngày an toàn có thể thu hoạch
                    </label>
                    <div className="px-3 py-2 bg-emerald-50 rounded-xl border border-emerald-200 text-xs font-extrabold text-emerald-800">
                      {liveSafeDate}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Người thực hiện / Cán bộ kỹ thuật
              </label>
              <input
                type="text"
                value={performerName}
                onChange={(e) => setPerformerName(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Mô tả chi tiết công việc
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi nhận phương thức thao tác, tình trạng cây trồng..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition disabled:opacity-60 flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? 'Đang lưu...' : 'Lưu Thay Đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
