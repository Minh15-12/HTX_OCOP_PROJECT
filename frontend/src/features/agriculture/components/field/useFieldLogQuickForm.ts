import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ActivityType, FarmingLogPayload, FarmingLogItem } from '@/types/agriculture';
import { compressImage } from '../../utils/imageCompressor';
import { calculateSafeHarvestDate, fetchBannedPesticides } from '@/services/farmingLogApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { useAuthStore } from '@/stores/authStore';
import { saveOfflineLogAsync } from '../../utils/offlineLogStorage';

function getLocalTodayDate(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split('T')[0];
}

interface UseFieldLogQuickFormProps {
  selectedPlotId: string;
  selectedPlotCode: string;
  selectedSeasonId: string;
  plotGpsLat?: number;
  plotGpsLng?: number;
  expectedHarvestStart?: string;
  onSuccess: () => void;
  onSubmit: (payload: FarmingLogPayload) => Promise<void>;
}

export function useFieldLogQuickForm({
  selectedPlotId,
  selectedPlotCode,
  selectedSeasonId,
  plotGpsLat,
  plotGpsLng,
  expectedHarvestStart,
  onSuccess,
  onSubmit,
}: UseFieldLogQuickFormProps) {
  const { showToast } = useToast();
  const { user } = useAuthStore();

  const [activityType, setActivityType] = useState<ActivityType>('FERTILIZATION');
  const [activityDate, setActivityDate] = useState<string>(() => getLocalTodayDate());
  const [description, setDescription] = useState<string>('');
  const [isVoiceRecording, setIsVoiceRecording] = useState<boolean>(false);
  const [voiceRawText, setVoiceRawText] = useState<string>('');

  const [fertigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRIP_EMITTER');
  const [fertMaterialId, setFertMaterialId] = useState<string>('');
  const [fertQuantityApplied, setFertQuantityApplied] = useState<string>('');
  const [fertUnit, setFertUnit] = useState<string>('kg');
  const [fertIsExternalPurchase, setFertIsExternalPurchase] = useState<boolean>(false);
  const [ecSolution, setEcSolution] = useState<string>('');
  const [ecDrain, setEcDrain] = useState<string>('');
  const [phSolution, setPhSolution] = useState<string>('');
  const [tankCompositionA, setTankCompositionA] = useState<string>('');
  const [tankCompositionB, setTankCompositionB] = useState<string>('');
  const [waterVolumeLiters, setWaterVolumeLiters] = useState<string>('');

  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([
    {
      material_id: '',
      material_name: '',
      item_type: 'PESTICIDE',
      active_ingredient: '',
      resistance_group: '',
      quantity_applied: 1,
      unit: 'Lít',
      phi_days: 0,
      material_lot_number: '',
      material_export_slip_code: '',
    },
  ]);

  const [gpsLatitude, setGpsLatitude] = useState<number | null>(null);
  const [gpsLongitude, setGpsLongitude] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [distanceToEdge, setDistanceToEdge] = useState<number | null>(null);

  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const { data: warehouseMaterials = [] } = useQuery({
    queryKey: ['materials', 'for-field-log'],
    queryFn: () => inventoryApi.getMaterials(),
  });

  useEffect(() => {
    if (
      warehouseMaterials.length > 0 &&
      tankMixItems.length === 1 &&
      !tankMixItems[0].material_name &&
      !tankMixItems[0].material_id
    ) {
      const firstPesticide =
        warehouseMaterials.find(
          (m: any) =>
            String(m.category || '').toUpperCase().includes('PESTICIDE') ||
            String(m.category || '').includes('BVTV')
        ) || warehouseMaterials[0];
      if (firstPesticide) {
        setTankMixItems([
          {
            material_id: firstPesticide.id,
            material_name: firstPesticide.name,
            item_type: 'PESTICIDE',
            active_ingredient: (firstPesticide as any).activeIngredient || '',
            resistance_group: '',
            quantity_applied: 1,
            unit: firstPesticide.unit || 'Lít',
            phi_days: (firstPesticide as any).phiDays || 0,
            material_lot_number: '',
            material_export_slip_code: '',
          },
        ]);
      }
    }
  }, [warehouseMaterials, tankMixItems]);

  const { data: bannedPesticides = [] } = useQuery({
    queryKey: ['bannedPesticides'],
    queryFn: () => fetchBannedPesticides(),
  });

  const maxPhiDays = useMemo(() => {
    if (activityType !== 'SPRAYING') return 0;
    return tankMixItems.reduce((max, item) => Math.max(max, Number(item.phi_days) || 0), 0);
  }, [activityType, tankMixItems]);

  const safeHarvestDate = useMemo(() => calculateSafeHarvestDate(activityDate, maxPhiDays), [activityDate, maxPhiDays]);

  const hasHarvestCollision = useMemo(() => {
    if (maxPhiDays <= 0 || !expectedHarvestStart) return false;
    return new Date(safeHarvestDate) > new Date(expectedHarvestStart);
  }, [maxPhiDays, safeHarvestDate, expectedHarvestStart]);

  const bannedViolation = useMemo(() => {
    if (activityType !== 'SPRAYING') return null;
    for (const it of tankMixItems) {
      if (it.active_ingredient) {
        const lower = it.active_ingredient.toLowerCase();
        for (const banned of bannedPesticides) {
          if (lower.includes(banned.toLowerCase())) {
            return `Hoạt chất "${it.active_ingredient}" nằm trong danh mục CẤM SỬ DỤNG theo Thông tư 75/2025/TT-BNNMT!`;
          }
        }
      }
    }
    return null;
  }, [activityType, tankMixItems, bannedPesticides]);

  const handleToggleVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Trình duyệt không hỗ trợ nhận diện giọng nói (Web Speech API)', 'error');
      return;
    }
    if (isVoiceRecording) {
      setIsVoiceRecording(false);
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'vi-VN';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsVoiceRecording(true);
        showToast('Đang lắng nghe giọng nói tiếng Việt... Hãy đọc to công việc!', 'info');
      };
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setVoiceRawText(transcript);
        setDescription((prev) => (prev ? `${prev}. ${transcript}` : transcript));
        setIsVoiceRecording(false);
        showToast('Đã chuyển đổi giọng nói thành văn bản thành công!', 'success');
      };
      recognition.onerror = (event: any) => {
        setIsVoiceRecording(false);
        showToast(`Lỗi nhận diện giọng nói: ${event.error}`, 'error');
      };
      recognition.onend = () => setIsVoiceRecording(false);
      recognition.start();
    } catch (err: any) {
      setIsVoiceRecording(false);
      showToast('Không thể kích hoạt microphone: ' + err.message, 'error');
    }
  };

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Thiết bị không hỗ trợ định vị GPS!');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy);
        setGpsLatitude(lat);
        setGpsLongitude(lng);
        setGpsAccuracy(acc);
        setGpsLoading(false);

        if (plotGpsLat && plotGpsLng) {
          const dLat = (lat - plotGpsLat) * 111320;
          const dLng = (lng - plotGpsLng) * 111320 * Math.cos((plotGpsLat * Math.PI) / 180);
          const dist = Math.round(Math.sqrt(dLat * dLat + dLng * dLng));
          setDistanceToEdge(dist);
          if (dist > 50) {
            showToast(`Cảnh báo: GPS lệch cách mép thửa ${dist}m (Dung sai cho phép: 50m)`, 'info');
          } else {
            showToast(`Đã xác thực vị trí tại ruộng (Sai số ${dist}m, độ chính xác ${acc}m)!`, 'success');
          }
        } else {
          showToast(`Đã lấy tọa độ thực địa thành công (Độ chính xác: ±${acc}m)!`, 'success');
        }
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(`Không thể lấy GPS (${err.message}). Vui lòng bật vị trí trên điện thoại!`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleUsePlotGps = () => {
    if (!plotGpsLat || !plotGpsLng) return;
    setGpsLatitude(plotGpsLat);
    setGpsLongitude(plotGpsLng);
    setGpsAccuracy(5);
    setDistanceToEdge(0);
    showToast(
      `Đã nạp tọa độ GIS tâm thửa ${selectedPlotCode} (${plotGpsLat.toFixed(4)}, ${plotGpsLng.toFixed(4)})!`,
      'info'
    );
  };

  const handleAddTankMixItem = () => {
    if (tankMixItems.length >= 4) {
      showToast('Tối đa phối trộn 4 loại vật tư trong 1 lần phun', 'info');
      return;
    }
    const fallbackMaterial = warehouseMaterials[0];
    setTankMixItems((prev) => [
      ...prev,
      {
        material_id: fallbackMaterial?.id || '',
        material_name: fallbackMaterial?.name || '',
        item_type: 'PESTICIDE',
        active_ingredient: (fallbackMaterial as any)?.activeIngredient || '',
        resistance_group: '',
        quantity_applied: 1,
        unit: fallbackMaterial?.unit || 'Lít',
        phi_days: (fallbackMaterial as any)?.phiDays || 0,
        material_lot_number: '',
        material_export_slip_code: '',
      },
    ]);
  };

  const handleRemoveTankMixItem = (index: number) => {
    if (tankMixItems.length <= 1) {
      showToast('Bình phun bắt buộc phải có ít nhất 1 thành phần', 'info');
      return;
    }
    setTankMixItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateTankMixItem = (index: number, field: keyof FarmingLogItem, value: any) => {
    setTankMixItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsCompressingPhoto(true);
      const compressedBase64 = await compressImage(file, 800, 800, 0.75);
      setPhotos((prev) => [...prev, compressedBase64]);
      showToast('Đã chụp và nén ảnh hiện trường thành công!', 'success');
    } catch {
      showToast('Lỗi khi nén ảnh. Vui lòng thử lại!', 'error');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleSelectFertMaterial = (nextId: string) => {
    setFertMaterialId(nextId);
    const mat = warehouseMaterials.find((m) => m.id === nextId);
    if (mat) {
      setFertUnit(mat.usageUnit || mat.unit || 'kg');
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!selectedSeasonId) {
      setValidationError('Vui lòng chọn mùa vụ canh tác trước khi ghi nhật ký!');
      return;
    }
    if (!selectedPlotId) {
      setValidationError('Vui lòng chọn thửa đất trước khi ghi nhật ký!');
      return;
    }
    if (!activityDate) {
      setValidationError('Vui lòng chọn ngày tác nghiệp tại ruộng!');
      return;
    }
    if (bannedViolation) {
      setValidationError(bannedViolation);
      return;
    }
    if (activityType === 'FERTILIZATION') {
      const ecVal = ecSolution ? parseFloat(ecSolution) : null;
      const ecDrainVal = ecDrain ? parseFloat(ecDrain) : null;
      const phVal = phSolution ? parseFloat(phSolution) : null;
      if (ecVal !== null && (isNaN(ecVal) || ecVal < 0 || ecVal > 10)) {
        setValidationError('Giá trị EC dung dịch tưới phải nằm trong khoảng từ 0 đến 10 mS/cm!');
        return;
      }
      if (ecDrainVal !== null && (isNaN(ecDrainVal) || ecDrainVal < 0 || ecDrainVal > 10)) {
        setValidationError('Giá trị EC nước thoát Drain phải nằm trong khoảng từ 0 đến 10 mS/cm!');
        return;
      }
      if (phVal !== null && (isNaN(phVal) || phVal < 0 || phVal > 14)) {
        setValidationError('Giá trị pH dung dịch phải nằm trong khoảng chuẩn hóa học từ 0 đến 14!');
        return;
      }
      if (fertMaterialId && (!fertQuantityApplied || parseFloat(fertQuantityApplied) <= 0)) {
        setValidationError('Khi đã chọn phân bón từ kho HTX, số lượng sử dụng phải lớn hơn 0!');
        return;
      }
    }
    if (activityType === 'SPRAYING') {
      if (tankMixItems.length === 0) {
        setValidationError('Bình phun thuốc BVTV bắt buộc phải có ít nhất 1 thành phần!');
        return;
      }
      const seenMaterialIds = new Set<string>();
      for (let i = 0; i < tankMixItems.length; i++) {
        const it = tankMixItems[i];
        if (!it.material_name || !it.material_name.trim()) {
          setValidationError(`Thành phần phối trộn #${i + 1} chưa có tên thuốc / hoạt chất!`);
          return;
        }
        if (it.material_id) {
          if (seenMaterialIds.has(it.material_id)) {
            setValidationError(`Thành phần #${i + 1} (${it.material_name}) đang bị chọn trùng vật tư trong cùng bình phun!`);
            return;
          }
          seenMaterialIds.add(it.material_id);
        }
        if (Number(it.quantity_applied) <= 0 || isNaN(Number(it.quantity_applied))) {
          setValidationError(`Số lượng của thành phần #${i + 1} (${it.material_name}) phải lớn hơn 0!`);
          return;
        }
        if (Number(it.phi_days ?? 0) < 0) {
          setValidationError(`Số ngày cách ly PHI của thành phần #${i + 1} không được âm!`);
          return;
        }
      }
      if (!gpsLatitude || !gpsLongitude) {
        setValidationError(
          'Hoạt động phun thuốc BVTV bắt buộc phải có tọa độ GPS tại ruộng theo chuẩn TCVN 12850:2019 và VietGAP (BR-FARM-003)!'
        );
        return;
      }
      if (photos.length === 0) {
        setValidationError(
          'Hoạt động phun thuốc BVTV bắt buộc phải chụp ít nhất 1 ảnh hiện trường (vỏ thuốc/bình phun/thửa đất) theo quy định BR-FARM-003!'
        );
        return;
      }
    }

    const selectedFertMat = warehouseMaterials.find((m) => m.id === fertMaterialId);

    const payload: FarmingLogPayload = {
      crop_season_id: selectedSeasonId,
      plot_id: selectedPlotId,
      activity_type: activityType,
      activity_date: activityDate,
      description: description.trim() || undefined,
      voice_raw_text: voiceRawText.trim() || undefined,
      gps_latitude: gpsLatitude || undefined,
      gps_longitude: gpsLongitude || undefined,
      attachment_reference: photos.length > 0 ? photos : undefined,
      performed_by: user?.id || undefined,
      fertigation_method: activityType === 'FERTILIZATION' ? fertigationMethod : undefined,
      material_id: activityType === 'FERTILIZATION' && fertMaterialId ? fertMaterialId : undefined,
      material_name: activityType === 'FERTILIZATION' && selectedFertMat ? selectedFertMat.name : undefined,
      quantity_applied:
        activityType === 'FERTILIZATION' && fertQuantityApplied ? parseFloat(fertQuantityApplied) : undefined,
      unit: activityType === 'FERTILIZATION' ? fertUnit : undefined,
      is_external_purchase: activityType === 'FERTILIZATION' ? fertIsExternalPurchase : undefined,
      ec_solution: activityType === 'FERTILIZATION' && ecSolution ? parseFloat(ecSolution) : undefined,
      ec_drain: activityType === 'FERTILIZATION' && ecDrain ? parseFloat(ecDrain) : undefined,
      ph_solution: activityType === 'FERTILIZATION' && phSolution ? parseFloat(phSolution) : undefined,
      tank_composition:
        activityType === 'FERTILIZATION' && (tankCompositionA.trim() || tankCompositionB.trim())
          ? { tank_a: tankCompositionA.trim(), tank_b: tankCompositionB.trim() }
          : undefined,
      water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
      items: activityType === 'SPRAYING' ? tankMixItems : undefined,
      phi_days: maxPhiDays,
    };

    try {
      if (!navigator.onLine) {
        await saveOfflineLogAsync(payload);
        showToast('Mất sóng Internet! Đã lưu tạm an toàn vào IndexedDB trên máy. Sẽ tự đồng bộ khi có mạng.', 'info');
        setDescription('');
        setPhotos([]);
        onSuccess();
        return;
      }

      await onSubmit(payload);
      setDescription('');
      setPhotos([]);
      setFertMaterialId('');
      setFertQuantityApplied('');
      onSuccess();
    } catch (err: any) {
      if (err?.message?.includes('Network') || err?.message?.includes('Failed to fetch')) {
        await saveOfflineLogAsync(payload);
        showToast('Lỗi mạng truyền dẫn! Đã lưu bản ghi vào hàng đợi ngoại tuyến IndexedDB.', 'info');
        onSuccess();
        return;
      }
      setValidationError(err?.message || 'Có lỗi khi lưu nhật ký. Vui lòng thử lại!');
    }
  };

  return {
    activityType,
    setActivityType,
    activityDate,
    setActivityDate,
    description,
    setDescription,
    isVoiceRecording,
    fertMaterialId,
    handleSelectFertMaterial,
    fertQuantityApplied,
    setFertQuantityApplied,
    fertUnit,
    setFertUnit,
    fertIsExternalPurchase,
    setFertIsExternalPurchase,
    ecSolution,
    setEcSolution,
    ecDrain,
    setEcDrain,
    phSolution,
    setPhSolution,
    tankCompositionA,
    setTankCompositionA,
    tankCompositionB,
    setTankCompositionB,
    waterVolumeLiters,
    setWaterVolumeLiters,
    tankMixItems,
    warehouseMaterials,
    gpsLatitude,
    gpsLongitude,
    gpsAccuracy,
    gpsLoading,
    gpsError,
    distanceToEdge,
    photos,
    setPhotos,
    isCompressingPhoto,
    validationError,
    maxPhiDays,
    safeHarvestDate,
    hasHarvestCollision,
    handleToggleVoice,
    handleGetGps,
    handleUsePlotGps,
    handleAddTankMixItem,
    handleRemoveTankMixItem,
    handleUpdateTankMixItem,
    handlePhotoCapture,
    handleSubmitForm,
  };
}
