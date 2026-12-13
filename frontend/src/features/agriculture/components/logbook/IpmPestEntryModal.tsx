import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, ShieldAlert, Clock, MapPin, Camera, AlertTriangle } from 'lucide-react';
import type { FarmPlot, FarmingLogPayload, ActivityType, FarmingLogItem } from '@/types/agriculture';
import type { CropSeason } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { calculateSafeHarvestDate, fetchBannedPesticides } from '@/services/farmingLogApi';
import { getVietnamDateString } from '@/utils/formatters';
import { FieldTankMixSection } from '../field/FieldTankMixSection';
import { compressImage } from '../../utils/imageCompressor';
import { useTankMixCompatibility } from '../../hooks/useTankMixCompatibility';

interface IpmPestEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: FarmingLogPayload) => Promise<void>;
  season?: CropSeason;
  plots: FarmPlot[];
  selectedPlotId?: string;
}

const createEmptyTankMixItem = (defaultMat?: any): FarmingLogItem => ({
  material_id: defaultMat?.id || '',
  material_name: defaultMat?.name || '',
  item_type: 'PESTICIDE',
  active_ingredient: defaultMat?.activeIngredient || '',
  resistance_group: '',
  quantity_applied: 100,
  unit: defaultMat?.usageUnit || defaultMat?.unit || 'ml',
  phi_days: defaultMat?.phiDays ?? 0,
  is_external_purchase: false,
  material_lot_number: '',
  material_export_slip_code: '',
});

export const IpmPestEntryModal: React.FC<IpmPestEntryModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  season,
  plots,
  selectedPlotId,
}) => {
  const [plotId, setPlotId] = useState<string>(selectedPlotId || plots[0]?.id || '');
  const [activityDate, setActivityDate] = useState<string>(() => getVietnamDateString());
  const [activityType, setActivityType] = useState<ActivityType>('SPRAYING');

  const [isCleanPest, setIsCleanPest] = useState<boolean>(true);
  const [pestTarget, setPestTarget] = useState<string>('');
  const [pestDensity, setPestDensity] = useState<string>('KHÔNG_PHÁT_HIỆN');

  const [biocontrolAgentName, setBiocontrolAgentName] = useState<string>('Amblyseius swirskii (Nhện bắt mồi)');
  const [biocontrolReleaseRate, setBiocontrolReleaseRate] = useState<string>('');

  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([createEmptyTankMixItem()]);
  const [waterVolumeLiters, setWaterVolumeLiters] = useState<string>('');
  const [materialExportSlipCode, setMaterialExportSlipCode] = useState<string>('');
  const [gpsLatitude, setGpsLatitude] = useState<number | null>(null);
  const [gpsLongitude, setGpsLongitude] = useState<number | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [description, setDescription] = useState<string>('');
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

  const { data: bannedPesticides = [] } = useQuery({
    queryKey: ['bannedPesticides'],
    queryFn: () => fetchBannedPesticides(),
    enabled: isOpen,
  });

  const { compatResult, isCheckingCompat, catalogIngredients } = useTankMixCompatibility({
    enabled: Boolean(isOpen && (activityType === 'SPRAYING' || activityType === 'BIOCONTROL')),
    plotId,
    activityDate,
    activityType,
    items: activityType === 'SPRAYING' ? tankMixItems : [],
  });

  const selectedPlotObj = useMemo(() => plots.find((p) => p.id === plotId) || null, [plots, plotId]);

  const plotCoords = useMemo(() => {
    if (!selectedPlotObj) return null;
    if (selectedPlotObj.geometry_geojson) {
      const geo = selectedPlotObj.geometry_geojson;
      const coords = geo.coordinates || geo.geometry?.coordinates;
      const ring = Array.isArray(coords?.[0]) && Array.isArray(coords[0][0]) ? coords[0] : coords;
      if (Array.isArray(ring) && ring.length > 0) {
        let sumLat = 0;
        let sumLng = 0;
        let count = 0;
        for (const pt of ring) {
          if (Array.isArray(pt) && pt.length >= 2) {
            sumLng += Number(pt[0]);
            sumLat += Number(pt[1]);
            count++;
          }
        }
        if (count > 0) return { lat: sumLat / count, lng: sumLng / count };
      }
    }
    if (selectedPlotObj.gps_coordinates) {
      const parts = selectedPlotObj.gps_coordinates.split(',').map((s) => parseFloat(s.trim()));
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        return { lat: parts[0], lng: parts[1] };
      }
    }
    return null;
  }, [selectedPlotObj]);

  const maxPhiDays = useMemo(() => {
    if (activityType !== 'SPRAYING') return 0;
    const itemMax = tankMixItems.reduce((max, item) => Math.max(max, Number(item.phi_days) || 0), 0);
    return Math.max(itemMax, compatResult?.max_phi_days || 0);
  }, [activityType, tankMixItems, compatResult?.max_phi_days]);

  const safeHarvestDate = useMemo(
    () => calculateSafeHarvestDate(activityDate, maxPhiDays),
    [activityDate, maxPhiDays]
  );

  React.useEffect(() => {
    if (isOpen) {
      setPlotId(selectedPlotId || plots[0]?.id || '');
      setActivityDate(getVietnamDateString());
      setActivityType('SPRAYING');
      setIsCleanPest(true);
      setPestTarget('');
      setPestDensity('KHÔNG_PHÁT_HIỆN');
      setBiocontrolAgentName('Amblyseius swirskii (Nhện bắt mồi)');
      setBiocontrolReleaseRate('');
      setTankMixItems([createEmptyTankMixItem()]);
      setWaterVolumeLiters('');
      setMaterialExportSlipCode('');
      setGpsLatitude(null);
      setGpsLongitude(null);
      setPhotos([]);
      setDescription('');
      setFormError(null);
    }
  }, [isOpen, selectedPlotId, plots]);

  if (!isOpen) return null;

  const handleCleanPestToggle = (clean: boolean) => {
    setIsCleanPest(clean);
    setPestDensity(clean ? 'KHÔNG_PHÁT_HIỆN' : '1.2 con/lá (Dưới ngưỡng phòng trừ)');
  };

  const handleAddItem = () => {
    if (tankMixItems.length >= 4) {
      setFormError('Tối đa phối trộn 4 loại thuốc/vật tư trong 1 lần phun!');
      return;
    }
    setTankMixItems((prev) => [...prev, createEmptyTankMixItem()]);
  };

  const handleRemoveItem = (idx: number) => {
    if (tankMixItems.length <= 1) return;
    setTankMixItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateItem = (idx: number, field: keyof FarmingLogItem, value: any) => {
    setTankMixItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleGetDeviceGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFormError('Trình duyệt không hỗ trợ định vị GPS. Vui lòng nhập vĩ độ/kinh độ thủ công bên dưới!');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLatitude(Number(pos.coords.latitude.toFixed(6)));
        setGpsLongitude(Number(pos.coords.longitude.toFixed(6)));
        setFormError(null);
      },
      () => {
        setFormError('Không thể lấy GPS từ thiết bị. Vui lòng bấm "Dùng GPS thửa" hoặc nhập tọa độ thủ công!');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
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
      setFormError('Vui lòng chọn ngày thực hiện!');
      return;
    }

    if (activityType === 'BIOCONTROL' && !biocontrolAgentName.trim()) {
      setFormError('Vui lòng chọn loài thiên địch sinh học!');
      return;
    }

    if (activityType === 'SPRAYING') {
      const seenMats = new Set<string>();
      for (let i = 0; i < tankMixItems.length; i++) {
        const it = tankMixItems[i];
        if (!it.material_name?.trim()) {
          setFormError(`Thành phần thuốc #${i + 1} chưa có tên thuốc hoặc hoạt chất!`);
          return;
        }
        if (it.material_id) {
          if (seenMats.has(it.material_id)) {
            setFormError(`Thuốc "${it.material_name}" bị chọn trùng trong cùng hỗn hợp bình phun!`);
            return;
          }
          seenMats.add(it.material_id);
        }
        if (it.active_ingredient) {
          const lower = it.active_ingredient.toLowerCase();
          const hit = bannedPesticides.find((b) => lower.includes(b.toLowerCase()));
          if (hit) {
            setFormError(`Hoạt chất "${it.active_ingredient}" nằm trong danh mục CẤM SỬ DỤNG theo Thông tư 75/2025/TT-BNNMT!`);
            return;
          }
        }
        if (Number(it.quantity_applied) <= 0 || isNaN(Number(it.quantity_applied))) {
          setFormError(`Số lượng của thuốc #${i + 1} (${it.material_name}) phải lớn hơn 0!`);
          return;
        }
        if (Number(it.phi_days ?? 0) < 0) {
          setFormError(`Số ngày PHI của thuốc #${i + 1} không được âm!`);
          return;
        }
      }
      if (gpsLatitude === null || gpsLongitude === null) {
        setFormError('Hoạt động phun thuốc BVTV bắt buộc có tọa độ GPS (BR-FARM-003). Bấm "Dùng GPS thửa" hoặc lấy tọa độ!');
        return;
      }
      if (photos.length === 0) {
        setFormError('Hoạt động phun thuốc BVTV bắt buộc đính kèm ít nhất 1 ảnh hiện trường (BR-FARM-003)!');
        return;
      }
    }

    const firstItem = tankMixItems[0];

    try {
      setIsSubmitting(true);
      await onSubmit({
        crop_season_id: season.id,
        plot_id: plotId,
        activity_type: activityType,
        activity_date: activityDate,
        pest_target: pestTarget || undefined,
        pest_density: activityType === 'IPM_SCOUTING' ? (isCleanPest ? 'KHÔNG_PHÁT_HIỆN' : pestDensity) : undefined,
        biocontrol_agent_name: activityType === 'BIOCONTROL' ? biocontrolAgentName : undefined,
        biocontrol_release_rate: activityType === 'BIOCONTROL' ? biocontrolReleaseRate || undefined : undefined,
        material_id: activityType === 'SPRAYING' ? firstItem?.material_id || undefined : undefined,
        material_name:
          activityType === 'SPRAYING'
            ? firstItem?.material_name
            : activityType === 'BIOCONTROL'
            ? biocontrolAgentName
            : undefined,
        is_external_purchase: activityType === 'SPRAYING' ? Boolean(firstItem?.is_external_purchase) : false,
        active_ingredient: activityType === 'SPRAYING' ? firstItem?.active_ingredient || undefined : undefined,
        resistance_group: activityType === 'SPRAYING' ? firstItem?.resistance_group || undefined : undefined,
        phi_days: activityType === 'SPRAYING' ? maxPhiDays : undefined,
        material_lot_number: activityType === 'SPRAYING' ? firstItem?.material_lot_number || undefined : undefined,
        material_export_slip_code: activityType === 'SPRAYING' ? materialExportSlipCode || undefined : undefined,
        water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
        items: activityType === 'SPRAYING' ? tankMixItems : undefined,
        gps_latitude: gpsLatitude ?? undefined,
        gps_longitude: gpsLongitude ?? undefined,
        attachment_reference: photos.length > 0 ? photos : undefined,
        description: description || undefined,
      });
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Không thể lưu bản ghi IPM / BVTV. Vui lòng kiểm tra lại!');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base">Ghi Nhận IPM, Thiên Địch &amp; Phối Trộn Thuốc BVTV</h3>
              <p className="text-xs text-slate-400">Hỗ trợ Tank-Mix nhiều loại thuốc • Tự động lấy MAX(PHI)</p>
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

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 overflow-y-auto flex-1 text-sm">
          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phân loại hoạt động bảo vệ thực vật *</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActivityType('IPM_SCOUTING')}
                className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition cursor-pointer ${
                  activityType === 'IPM_SCOUTING'
                    ? 'bg-purple-50 border-purple-600 text-purple-800 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                🔍 Điều tra IPM
              </button>
              <button
                type="button"
                onClick={() => setActivityType('BIOCONTROL')}
                className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition cursor-pointer ${
                  activityType === 'BIOCONTROL'
                    ? 'bg-teal-50 border-teal-600 text-teal-800 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                🐛 Thả Thiên Địch
              </button>
              <button
                type="button"
                onClick={() => setActivityType('SPRAYING')}
                className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition cursor-pointer ${
                  activityType === 'SPRAYING'
                    ? 'bg-rose-50 border-rose-600 text-rose-800 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                🛡️ Phun Thuốc (Tank-Mix)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thửa đất *</label>
              <select
                value={plotId}
                onChange={(e) => setPlotId(e.target.value)}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày thực hiện *</label>
              <input
                type="date"
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {activityType === 'IPM_SCOUTING' && (
            <div className="p-4 bg-purple-50/60 rounded-xl border border-purple-200 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-purple-900">Kết quả điều tra sâu bệnh</label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="cleanPest"
                    checked={isCleanPest}
                    onChange={(e) => handleCleanPestToggle(e.target.checked)}
                    className="rounded text-purple-600 focus:ring-purple-500"
                  />
                  <label htmlFor="cleanPest" className="text-xs font-semibold text-purple-800 cursor-pointer">
                    Không phát hiện sâu bệnh (Sạch)
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Đối tượng sinh vật hại theo dõi</label>
                <input
                  type="text"
                  value={pestTarget}
                  onChange={(e) => setPestTarget(e.target.value)}
                  placeholder="VD: Bọ trĩ, nhện đỏ, bệnh thán thư..."
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              {!isCleanPest && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mật độ / Tỷ lệ hại thực tế</label>
                  <input
                    type="text"
                    value={pestDensity}
                    onChange={(e) => setPestDensity(e.target.value)}
                    placeholder="Ví dụ: 1.2 con/lá (Dưới ngưỡng)"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {activityType === 'BIOCONTROL' && (
            <div className="p-4 bg-teal-50/60 rounded-xl border border-teal-200 space-y-3">
              <div className="flex items-start gap-2 text-xs text-teal-900">
                <Clock className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Quy tắc IPM Sinh học:</strong> Thả thiên địch bắt buộc ngưng phun thuốc hóa học ít nhất 21 ngày để bảo toàn quần thể thiên địch.
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tên loài thiên địch sinh học *</label>
                <select
                  value={biocontrolAgentName}
                  onChange={(e) => setBiocontrolAgentName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="Amblyseius swirskii (Nhện bắt mồi)">Amblyseius swirskii (Nhện bắt mồi bọ trĩ)</option>
                  <option value="Phytoseiulus persimilis (Bọ săn nhện đỏ)">Phytoseiulus persimilis (Bọ săn nhện đỏ)</option>
                  <option value="Orius insidiosus (Bọ xít bắt mồi)">Orius insidiosus (Bọ xít bắt mồi)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mật độ thả</label>
                <input
                  type="text"
                  value={biocontrolReleaseRate}
                  onChange={(e) => setBiocontrolReleaseRate(e.target.value)}
                  placeholder="VD: 50 gói / 1000m²"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          )}

          {activityType === 'SPRAYING' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tượng sâu bệnh hại</label>
                  <input
                    type="text"
                    value={pestTarget}
                    onChange={(e) => setPestTarget(e.target.value)}
                    placeholder="VD: Bọ trĩ + Bệnh thán thư"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã phiếu xuất kho HTX (02-VT)</label>
                  <input
                    type="text"
                    value={materialExportSlipCode}
                    onChange={(e) => setMaterialExportSlipCode(e.target.value)}
                    placeholder="VD: PXK-2026-001"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              <FieldTankMixSection
                tankMixItems={tankMixItems}
                warehouseMaterials={materials}
                materialsLoading={loadingMaterials}
                materialsError={materialsError}
                onRetryMaterials={() => void refetchMaterials()}
                catalogIngredients={catalogIngredients}
                maxPhiDays={maxPhiDays}
                safeHarvestDate={safeHarvestDate}
                waterVolumeLiters={waterVolumeLiters}
                onChangeWaterVolumeLiters={setWaterVolumeLiters}
                compatibilityResult={compatResult}
                isCheckingCompatibility={isCheckingCompat}
                onAddItem={handleAddItem}
                onRemoveItem={handleRemoveItem}
                onUpdateItem={handleUpdateItem}
              />

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                    Tọa độ GPS &amp; Ảnh hiện trường (Bắt buộc BR-FARM-003)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {plotCoords && (
                      <button
                        type="button"
                        onClick={() => {
                          setGpsLatitude(plotCoords.lat);
                          setGpsLongitude(plotCoords.lng);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold transition cursor-pointer"
                      >
                        Dùng GPS thửa {selectedPlotObj?.plot_code}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleGetDeviceGps}
                      className="px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 font-bold transition cursor-pointer"
                    >
                      Lấy GPS thiết bị
                    </button>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Tải ảnh ({photos.length})</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>
                </div>
                {!plotCoords && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="Vĩ độ (VD: 11.9404)"
                      value={gpsLatitude ?? ''}
                      onChange={(e) => setGpsLatitude(e.target.value === '' ? null : Number(e.target.value))}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-mono text-[11px]"
                    />
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="Kinh độ (VD: 108.4583)"
                      value={gpsLongitude ?? ''}
                      onChange={(e) => setGpsLongitude(e.target.value === '' ? null : Number(e.target.value))}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-mono text-[11px]"
                    />
                  </div>
                )}
                {gpsLatitude !== null && gpsLongitude !== null && (
                  <p className="font-mono text-[11px] text-emerald-800">
                    ✓ GPS: {gpsLatitude.toFixed(5)}, {gpsLongitude.toFixed(5)}
                  </p>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả / Ngưỡng phòng trừ</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500"
            />
          </div>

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
              className="flex-1 py-2.5 text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu Bản Ghi IPM / BVTV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
