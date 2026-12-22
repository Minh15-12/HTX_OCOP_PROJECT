import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Sprout,
  CheckCircle,
  AlertTriangle,
  MapPin,
  Camera,
  ZoomIn,
} from 'lucide-react';
import type { ActivityType, FarmingLogItem, FarmingLogPayload } from '@/types/agriculture';
import { createFarmingLog, calculateSafeHarvestDate, fetchMemberIssuedMaterials } from '@/services/farmingLogApi';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { fetchCropSeasons, CropSeason } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { useAuthStore } from '@/stores/authStore';
import { compressImage } from '../utils/imageCompressor';
import { QuickLogActivitySelector } from './quickLog/QuickLogActivitySelector';
import { QuickLogSeasonPlotDate } from './quickLog/QuickLogSeasonPlotDate';
import { FieldTankMixSection } from './field/FieldTankMixSection';
import { FieldFertigationSection } from './field/FieldFertigationSection';
import { FieldActivityDetailSection } from './field/FieldActivityDetailSection';
import { FieldPhotoLightbox } from './field/FieldPhotoLightbox';
import {
  FIELD_ENTRY_ACTIVITY_MAP,
  formatVietnamDate,
  getActivityFriendlyLabel,
} from './field/fieldActivityConfig';
import { useTankMixCompatibility } from '../hooks/useTankMixCompatibility';
import { getVietnamDateString } from '@/utils/formatters';

interface QuickMobileLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  preselectedSeasonId?: string;
}

const createEmptyTankMixItem = (): FarmingLogItem => ({
  material_id: '',
  material_name: '',
  item_type: 'PESTICIDE',
  active_ingredient: '',
  resistance_group: '',
  quantity_applied: 0,
  unit: 'ml',
  phi_days: 0,
  is_external_purchase: false,
  material_lot_number: '',
  material_export_slip_code: '',
});

export const QuickMobileLogModal: React.FC<QuickMobileLogModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preselectedSeasonId,
}) => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();
  const { user } = useAuthStore();
  const isMemberRole = Array.isArray((user as any)?.roles)
    ? (user as any).roles.some((r: any) => (typeof r === 'string' ? r : r?.code) === 'HTX_MEMBER')
    : false;

  const [cropSeasonId, setCropSeasonId] = useState<string>(preselectedSeasonId || '');
  const [activityType, setActivityType] = useState<ActivityType>('FERTILIZATION');
  const [plotId, setPlotId] = useState<string>('');
  const [activityDate, setActivityDate] = useState<string>(() => getVietnamDateString());
  const [description, setDescription] = useState<string>('');

  // Tank-Mix (SPRAYING)
  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([createEmptyTankMixItem()]);
  const [waterVolumeLiters, setWaterVolumeLiters] = useState<string>('');
  const [applicationEquipment, setApplicationEquipment] = useState<string>('Bình điện đeo vai 16-20L');
  const [treatedAreaM2, setTreatedAreaM2] = useState<string>('');
  const [ppeWeatherConfirmed, setPpeWeatherConfirmed] = useState<boolean>(true);

  // Bón phân / Tưới / Vật tư đơn
  const [fertigationMethod, setFertigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRENCH');
  const [materialId, setMaterialId] = useState<string>('');
  const [materialName, setMaterialName] = useState<string>('');
  const [isExternalPurchase, setIsExternalPurchase] = useState<boolean>(false);
  const [quantityApplied, setQuantityApplied] = useState<string>('');
  const [unit, setUnit] = useState<string>('kg');
  const [ecSolution, setEcSolution] = useState<string>('');
  const [ecDrain, setEcDrain] = useState<string>('');
  const [phSolution, setPhSolution] = useState<string>('');
  const [tankCompositionA, setTankCompositionA] = useState<string>('');
  const [tankCompositionB, setTankCompositionB] = useState<string>('');

  // IPM & Biocontrol
  const [pestTarget, setPestTarget] = useState<string>('');
  const [pestDensity, setPestDensity] = useState<string>('');
  const [biocontrolAgentName, setBiocontrolAgentName] = useState<string>('');
  const [biocontrolReleaseRate, setBiocontrolReleaseRate] = useState<string>('');

  // GPS & Photos
  const [gpsLatitude, setGpsLatitude] = useState<number | null>(null);
  const [gpsLongitude, setGpsLongitude] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const {
    data: rawPlots = [],
    isLoading: loadingPlots,
    isError: plotsError,
  } = useQuery({
    queryKey: ['farmPlots', 'quick-log'],
    queryFn: () => fetchAllPlots(),
    enabled: isOpen,
  });

  const {
    data: seasons = [],
    isLoading: loadingSeasons,
    isError: seasonsError,
  } = useQuery<CropSeason[]>({
    queryKey: ['cropSeasons', 'quick-log'],
    queryFn: () => fetchCropSeasons(),
    enabled: isOpen,
  });

  const {
    data: materials = [],
    isLoading: loadingMaterials,
    isError: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['materials', 'quick-log'],
    queryFn: () => inventoryApi.getMaterials(),
    enabled: isOpen,
  });

  const plots = useMemo(
    () =>
      (Array.isArray(rawPlots) ? rawPlots : []).map((p: any) => ({
        id: p.id,
        plot_code: p.plot_code,
        name: `${p.plot_code} - ${p.unit_name || p.production_unit_name || 'Vùng trồng'}`,
        raw: p,
      })),
    [rawPlots]
  );

  const selectedPlotObj = useMemo(
    () => plots.find((p) => p.id === plotId)?.raw || null,
    [plots, plotId]
  );

  const isSprayMode = activityType === 'SPRAYING';
  const isFertMode = activityType === 'FERTILIZATION' || activityType === 'FERTILIZING';
  const isOtherDetailMode = !isSprayMode && !isFertMode;

  const { data: issuedMaterials = [] } = useQuery({
    queryKey: ['member-issued-materials', 'quick-log', cropSeasonId, plotId],
    queryFn: () =>
      fetchMemberIssuedMaterials({
        crop_season_id: cropSeasonId || undefined,
        plot_id: plotId || undefined,
      }),
    enabled: Boolean(isOpen && isSprayMode && (cropSeasonId || plotId)),
    staleTime: 60_000,
  });

  const { compatResult, isCheckingCompat, catalogIngredients } = useTankMixCompatibility({
    enabled: Boolean(isOpen && (isSprayMode || activityType === 'BIOCONTROL')),
    plotId,
    activityDate,
    activityType,
    items: isSprayMode ? tankMixItems : [],
  });

  const maxPhiDays = useMemo(() => {
    if (!isSprayMode) return 0;
    const itemMax = tankMixItems.reduce((m, it) => Math.max(m, Number(it.phi_days) || 0), 0);
    return Math.max(itemMax, compatResult?.max_phi_days || 0);
  }, [isSprayMode, tankMixItems, compatResult?.max_phi_days]);

  const safeHarvestDate = calculateSafeHarvestDate(activityDate, maxPhiDays);

  useEffect(() => {
    if (isOpen) {
      if (plots.length > 0 && !plotId) setPlotId(plots[0].id);
      if (seasons.length > 0 && !cropSeasonId) setCropSeasonId(preselectedSeasonId || seasons[0].id);
      setValidationError(null);
    }
  }, [isOpen, plots, seasons, preselectedSeasonId, plotId, cropSeasonId]);

  const handleSelectSingleMaterial = (id: string) => {
    setMaterialId(id);
    const found = materials.find((m) => m.id === id);
    if (found) {
      setMaterialName(found.name);
      setUnit(found.usageUnit || found.unit || 'kg');
    } else {
      setMaterialName('');
    }
  };

  const handleUsePlotGps = () => {
    setGpsError(null);
    const geo = selectedPlotObj?.geometry_geojson;
    const coords = geo?.coordinates || geo?.geometry?.coordinates;
    if (Array.isArray(coords)) {
      const ring = Array.isArray(coords[0]) && Array.isArray(coords[0][0]) ? coords[0] : coords;
      if (Array.isArray(ring) && ring.length > 0) {
        let sLat = 0;
        let sLng = 0;
        let cnt = 0;
        for (const pt of ring) {
          if (Array.isArray(pt) && pt.length >= 2) {
            sLng += Number(pt[0]);
            sLat += Number(pt[1]);
            cnt++;
          }
        }
        if (cnt > 0) {
          setGpsLatitude(Number((sLat / cnt).toFixed(6)));
          setGpsLongitude(Number((sLng / cnt).toFixed(6)));
          return;
        }
      }
    }
    if (typeof selectedPlotObj?.gps_coordinates === 'string') {
      const parts = selectedPlotObj.gps_coordinates.split(',').map((v: string) => parseFloat(v.trim()));
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        setGpsLatitude(parts[0]);
        setGpsLongitude(parts[1]);
        return;
      }
    }
    setGpsError('Thửa đất chưa có tọa độ bản đồ, vui lòng dùng nút "Lấy GPS thiết bị".');
  };

  const handleGetGps = () => {
    setGpsLoading(true);
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Thiết bị không hỗ trợ GPS. Bạn có thể bấm "Dùng tọa độ thửa đất".');
      setGpsLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLatitude(Number(pos.coords.latitude.toFixed(6)));
        setGpsLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(`Không lấy được GPS (${err.message}). Bạn có thể bấm "Dùng tọa độ thửa đất".`);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsCompressingPhoto(true);
      const compressed = await compressImage(file, 1024, 1024, 0.78);
      setPhotos((prev) => [...prev, compressed]);
    } catch {
      showToast('Không thể xử lý ảnh đã chọn.', 'error');
    } finally {
      setIsCompressingPhoto(false);
      e.target.value = '';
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!cropSeasonId) {
      setValidationError('Vui lòng chọn Mùa vụ canh tác.');
      return;
    }
    if (!plotId) {
      setValidationError('Vui lòng chọn Thửa đất canh tác.');
      return;
    }

    if (isSprayMode) {
      if (!pestTarget.trim()) {
        setValidationError('Theo chuẩn VietGAP, vui lòng chạm chọn ít nhất 1 đối tượng sâu/bệnh mục tiêu (lý do phun).');
        return;
      }
      for (let i = 0; i < tankMixItems.length; i++) {
        if (!tankMixItems[i].material_name?.trim()) {
          setValidationError(`Vui lòng chọn hoặc nhập tên thuốc cho Thuốc #${i + 1}.`);
          return;
        }
        if (Number(tankMixItems[i].quantity_applied) <= 0 || isNaN(Number(tankMixItems[i].quantity_applied))) {
          setValidationError(`Vui lòng nhập lượng thuốc đã dùng lớn hơn 0 cho Thuốc #${i + 1}.`);
          return;
        }
      }
      if (gpsLatitude === null || gpsLongitude === null) {
        setValidationError('Hoạt động Phun thuốc sâu bệnh bắt buộc phải có tọa độ vị trí ruộng (GPS).');
        return;
      }
      if (photos.length === 0) {
        setValidationError('Hoạt động Phun thuốc sâu bệnh bắt buộc phải có ít nhất 1 ảnh chụp hiện trường.');
        return;
      }
      if (compatResult?.overall_severity === 'PROHIBITED') {
        setValidationError('Bình phun chứa thuốc thuộc danh mục CẤM SỬ DỤNG, không thể lưu.');
        return;
      }
    }

    const tankComposition =
      tankCompositionA.trim() || tankCompositionB.trim()
        ? {
            ...(tankCompositionA.trim() ? { tank_a: tankCompositionA.trim() } : {}),
            ...(tankCompositionB.trim() ? { tank_b: tankCompositionB.trim() } : {}),
          }
        : undefined;

    setIsSubmitting(true);
    try {
      const payload: FarmingLogPayload = {
        crop_season_id: cropSeasonId,
        plot_id: plotId,
        activity_type: activityType,
        activity_date: activityDate,
        description: description.trim() || `Ghi nhận ${getActivityFriendlyLabel(activityType)}`,
        ...(isSprayMode
          ? {
              items: tankMixItems,
              material_id: tankMixItems[0]?.material_id || undefined,
              material_name: tankMixItems[0]?.material_name || undefined,
              material_lot_number: tankMixItems[0]?.material_lot_number || undefined,
              material_export_slip_code: tankMixItems[0]?.material_export_slip_code || undefined,
              quantity_applied: tankMixItems[0]?.quantity_applied,
              unit: tankMixItems[0]?.unit || 'ml',
              phi_days: maxPhiDays,
              water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
              pest_target: pestTarget.trim() || undefined,
              application_equipment: applicationEquipment.trim() || undefined,
              is_external_purchase: tankMixItems.some((it) => it.is_external_purchase),
            }
          : {
              material_id: materialId || undefined,
              material_name: materialName || undefined,
              quantity_applied: quantityApplied ? parseFloat(quantityApplied) : undefined,
              unit: unit || 'kg',
              is_external_purchase: isExternalPurchase,
              water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
            }),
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
        gps_latitude: gpsLatitude !== null ? gpsLatitude : undefined,
        gps_longitude: gpsLongitude !== null ? gpsLongitude : undefined,
        attachment_reference: photos.length > 0 ? photos : undefined,
      };

      await createFarmingLog(payload);
      showToast(
        maxPhiDays > 0
          ? `Đã lưu nhật ký phun thuốc! Thửa đất cách ly PHI đến ${formatVietnamDate(safeHarvestDate)}.`
          : 'Ghi nhận nhật ký canh tác thành công!',
        'success'
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      setValidationError(err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi lưu nhật ký.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const currentActDef = FIELD_ENTRY_ACTIVITY_MAP[activityType];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl my-6 animate-scale-up">
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-700 to-teal-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md shadow-sm">
              <Sprout className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                Ghi Nhật Ký Canh Tác (Đồng bộ 9 việc ngoài đồng)
              </h2>
              <p className="text-xs text-emerald-100 font-medium">
                {activeCooperative?.legal_name || activeCooperative?.short_name || 'Hợp tác xã Nông nghiệp'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white/80 transition hover:bg-white/20 hover:text-white cursor-pointer"
            aria-label="Đóng cửa sổ ghi nhật ký"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {validationError && (
            <div role="alert" className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Cần kiểm tra lại:</span>
                <p className="mt-0.5 leading-relaxed">{validationError}</p>
              </div>
            </div>
          )}

          {/* Bước 1: Chọn 1 trong 9 việc chuẩn + Mùa vụ/Thửa/Ngày */}
          <QuickLogActivitySelector activityType={activityType} onSelectActivity={setActivityType} />

          <QuickLogSeasonPlotDate
            cropSeasonId={cropSeasonId}
            setCropSeasonId={setCropSeasonId}
            seasons={seasons}
            seasonsLoading={loadingSeasons}
            seasonsError={seasonsError}
            plotId={plotId}
            setPlotId={setPlotId}
            plots={plots}
            plotsLoading={loadingPlots}
            plotsError={plotsError}
            activityDate={activityDate}
            setActivityDate={setActivityDate}
          />

          {/* Bước 2: Form chi tiết đúng theo 1 trong 9 việc ngoài đồng */}
          {isSprayMode && (
            <FieldTankMixSection
              tankMixItems={tankMixItems}
              warehouseMaterials={materials}
              issuedMaterials={issuedMaterials}
              materialsLoading={loadingMaterials}
              materialsError={materialsError}
              onRetryMaterials={() => void refetchMaterials()}
              catalogIngredients={catalogIngredients}
              maxPhiDays={maxPhiDays}
              safeHarvestDate={safeHarvestDate}
              waterVolumeLiters={waterVolumeLiters}
              onChangeWaterVolumeLiters={setWaterVolumeLiters}
              pestTarget={pestTarget}
              onChangePestTarget={setPestTarget}
              applicationEquipment={applicationEquipment}
              onChangeApplicationEquipment={setApplicationEquipment}
              treatedAreaM2={treatedAreaM2}
              onChangeTreatedAreaM2={setTreatedAreaM2}
              ppeWeatherConfirmed={ppeWeatherConfirmed}
              onChangePpeWeatherConfirmed={setPpeWeatherConfirmed}
              plotAreaM2={
                selectedPlotObj?.area
                  ? Number(selectedPlotObj.area) < 100
                    ? Number(selectedPlotObj.area) * 10000
                    : Number(selectedPlotObj.area)
                  : undefined
              }
              plotCode={selectedPlotObj?.plot_code}
              cropName={(seasons.find((s) => s.id === cropSeasonId) as any)?.crop_name}
              compatibilityResult={compatResult}
              isCheckingCompatibility={isCheckingCompat}
              isMemberRole={isMemberRole}
              onAddItem={() => {
                if (tankMixItems.length < 4) setTankMixItems((prev) => [...prev, createEmptyTankMixItem()]);
              }}
              onRemoveItem={(idx) => setTankMixItems((prev) => prev.filter((_, i) => i !== idx))}
              onUpdateItem={(idx, field, val) =>
                setTankMixItems((prev) => {
                  const next = [...prev];
                  next[idx] = { ...next[idx], [field]: val };
                  return next;
                })
              }
            />
          )}

          {isFertMode && (
            <FieldFertigationSection
              warehouseMaterials={materials}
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
              warehouseMaterials={materials}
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
              selectedPlotCode={selectedPlotObj?.plot_code || ''}
              description={description}
              onAppendDescriptionChip={handleAppendDescriptionChip}
            />
          )}

          {/* Bước 3: Vị trí GPS & Ảnh hiện trường có phóng to */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-700" />
                <span>3a. Vị trí ruộng (GPS) {isSprayMode ? '*' : '(tùy chọn)'}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleGetGps}
                  disabled={gpsLoading}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                >
                  {gpsLoading ? 'Đang lấy...' : 'Lấy GPS thiết bị'}
                </button>
                <button
                  type="button"
                  onClick={handleUsePlotGps}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[11px] cursor-pointer"
                >
                  Dùng tọa độ thửa đất
                </button>
              </div>
              {gpsLatitude !== null && gpsLongitude !== null && (
                <div className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
                  📍 {gpsLatitude}, {gpsLongitude}
                </div>
              )}
              {gpsError && <p className="text-[11px] text-rose-700 font-semibold">{gpsError}</p>}
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-800 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-emerald-700" />
                  <span>3b. Ảnh chụp ({photos.length}) {isSprayMode ? '*' : ''}</span>
                </span>
                <label className="px-2.5 py-1 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer">
                  {isCompressingPhoto ? 'Đang nén...' : '+ Thêm ảnh'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={isCompressingPhoto}
                    onChange={handlePhotoCapture}
                    className="hidden"
                  />
                </label>
              </div>
              {photos.length > 0 ? (
                <div className="flex gap-2 overflow-x-auto py-0.5">
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative w-14 h-14 rounded-xl overflow-hidden border border-slate-300 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLightboxIdx(idx)}
                        className="w-full h-full block cursor-zoom-in relative"
                      >
                        <img src={src} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[8.5px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                          <ZoomIn className="w-2.5 h-2.5" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 text-white text-[10px] flex items-center justify-center cursor-pointer"
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">Chụp ảnh thực tế tại ruộng / nhãn thuốc.</p>
              )}
            </div>
          </div>

          {/* Bước 4: Ghi chú */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">4. Ghi chú công việc ngoài đồng</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={currentActDef?.notePlaceholder || 'VD: Ghi nhận tình trạng cây trồng ngoài vườn...'}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isSubmitting || compatResult?.overall_severity === 'PROHIBITED'}
              className="min-h-[44px] px-6 py-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-extrabold shadow-md transition flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Lưu Nhật Ký Canh Tác</span>
                </>
              )}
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
        title="Xem trước ảnh hiện trường"
      />
    </div>
  );
};
