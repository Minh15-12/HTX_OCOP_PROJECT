import React, { useState, useMemo, useEffect } from 'react';
import type { ActivityType, FarmingLogPayload, FarmingLogItem } from '@/types/agriculture';
import { compressImage } from '../../utils/imageCompressor';
import { calculateSafeHarvestDate, fetchMemberIssuedMaterials } from '@/services/farmingLogApi';
import { fetchIcsPolicy } from '@/services/agrochemicalApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@/components/ui/ToastNotification';
import { useAuthStore } from '@/stores/authStore';
import {
  getIcsPolicyCache,
  saveIcsPolicyCache,
  saveOfflineLogAsync,
} from '../../utils/offlineLogStorage';
import { useTankMixCompatibility } from '../../hooks/useTankMixCompatibility';
import { formatVietnamDate } from './fieldActivityConfig';

function getLocalTodayDate(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split('T')[0];
}

export interface ReadinessCheckItem {
  id: string;
  label: string;
  done: boolean;
  required: boolean;
  targetId?: string;
}

interface UseFieldLogQuickFormProps {
  selectedPlotId: string;
  selectedPlotCode: string;
  selectedSeasonId: string;
  plotGpsLat?: number;
  plotGpsLng?: number;
  expectedHarvestStart?: string;
  isPlotQuarantined?: boolean;
  quarantineSafeDate?: string;
  quarantineDaysRemaining?: number;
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
  isPlotQuarantined = false,
  quarantineSafeDate,
  quarantineDaysRemaining,
  onSuccess,
  onSubmit,
}: UseFieldLogQuickFormProps) {
  const { showToast } = useToast();
  const { user } = useAuthStore();

  const isMemberRole = useMemo(() => {
    const roles = (user as any)?.roles || [];
    return Array.isArray(roles)
      ? roles.some((r: any) => (typeof r === 'string' ? r : r?.code) === 'HTX_MEMBER')
      : false;
  }, [user]);

  const [activityType, setActivityType] = useState<ActivityType>('FERTILIZATION');
  const [activityDate, setActivityDate] = useState<string>(() => getLocalTodayDate());
  const [description, setDescription] = useState<string>('');
  const [isVoiceRecording, setIsVoiceRecording] = useState<boolean>(false);
  const [voiceRawText, setVoiceRawText] = useState<string>('');

  // Bón phân
  const [fertigationMethod, setFertigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRENCH');
  const [fertMaterialId, setFertMaterialId] = useState<string>('');
  const [fertQuantityApplied, setFertQuantityApplied] = useState<string>('');
  const [fertUnit, setFertUnit] = useState<string>('kg');
  const [fertIsExternalPurchase, setFertIsExternalPurchase] = useState<boolean>(false);
  const [ecSolution, setEcSolution] = useState<string>('');
  const [ecDrain, setEcDrain] = useState<string>('');
  const [phSolution, setPhSolution] = useState<string>('');
  const [tankCompositionA, setTankCompositionA] = useState<string>('');
  const [tankCompositionB, setTankCompositionB] = useState<string>('');

  // Tưới nước
  const [irrigationMethod, setIrrigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRIP_EMITTER');
  const [irrigationWaterLiters, setIrrigationWaterLiters] = useState<string>('');

  // Thăm vườn & sâu bệnh (IPM_SCOUTING)
  const [pestTarget, setPestTarget] = useState<string>('');
  const [pestDensity, setPestDensity] = useState<string>('');

  // Thả thiên địch (BIOCONTROL)
  const [biocontrolAgentName, setBiocontrolAgentName] = useState<string>('');
  const [biocontrolReleaseRate, setBiocontrolReleaseRate] = useState<string>('');

  // Làm đất / Trồng cây (vật tư/giống tùy chọn)
  const [prepMaterialId, setPrepMaterialId] = useState<string>('');
  const [prepQuantity, setPrepQuantity] = useState<string>('');
  const [prepUnit, setPrepUnit] = useState<string>('kg');
  const [prepIsExternal, setPrepIsExternal] = useState<boolean>(false);

  // Phun thuốc (SPRAYING)
  const [waterVolumeLiters, setWaterVolumeLiters] = useState<string>('');
  const [applicationEquipment, setApplicationEquipment] = useState<string>(() => {
    try {
      return localStorage.getItem('htx_last_spray_equipment') || 'Bình điện đeo vai 16-20L';
    } catch {
      return 'Bình điện đeo vai 16-20L';
    }
  });
  const [treatedAreaM2, setTreatedAreaM2] = useState<string>('');
  const [ppeWeatherConfirmed, setPpeWeatherConfirmed] = useState<boolean>(true);
  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([
    {
      material_id: '',
      material_name: '',
      item_type: 'PESTICIDE',
      active_ingredient: '',
      resistance_group: '',
      quantity_applied: 0,
      unit: 'ml',
      phi_days: 0,
      material_lot_number: '',
      material_export_slip_code: '',
    },
  ]);

  const handleChangeApplicationEquipment = (val: string) => {
    setApplicationEquipment(val);
    try {
      localStorage.setItem('htx_last_spray_equipment', val);
    } catch {
      // ignore storage quota errors
    }
  };

  const [gpsLatitude, setGpsLatitude] = useState<number | null>(null);
  const [gpsLongitude, setGpsLongitude] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [distanceToEdge, setDistanceToEdge] = useState<number | null>(null);
  const [gpsToleranceMeters, setGpsToleranceMeters] = useState<number>(50);

  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [conflictModalBranch, setConflictModalBranch] = useState<'SPLIT' | 'INCIDENT'>('SPLIT');
  const [pendingPayload, setPendingPayload] = useState<FarmingLogPayload | null>(null);

  useEffect(() => {
    let active = true;
    const loadPolicy = async () => {
      try {
        if (navigator.onLine) {
          const policy = await fetchIcsPolicy();
          if (active && policy?.gps_tolerance_meters) {
            setGpsToleranceMeters(policy.gps_tolerance_meters);
            void saveIcsPolicyCache(policy);
          }
          return;
        }
      } catch {
        // fallback cache
      }
      const cached = await getIcsPolicyCache();
      if (active && cached?.gps_tolerance_meters) {
        setGpsToleranceMeters(cached.gps_tolerance_meters);
      }
    };
    void loadPolicy();
    return () => {
      active = false;
    };
  }, []);

  const {
    data: warehouseMaterials = [],
    isLoading: loadingMaterials,
    isError: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['materials', 'for-field-log'],
    queryFn: () => inventoryApi.getMaterials(),
  });

  const { data: issuedMaterials = [] } = useQuery({
    queryKey: ['member-issued-materials', selectedSeasonId, selectedPlotId],
    queryFn: () =>
      fetchMemberIssuedMaterials({
        crop_season_id: selectedSeasonId || undefined,
        plot_id: selectedPlotId || undefined,
      }),
    enabled: Boolean(activityType === 'SPRAYING' && (selectedSeasonId || selectedPlotId)),
    staleTime: 60_000,
  });

  const { catalogIngredients, compatResult, isCheckingCompat, setCompatResult } = useTankMixCompatibility({
    enabled: activityType === 'SPRAYING' || activityType === 'BIOCONTROL',
    plotId: selectedPlotId,
    activityDate,
    activityType,
    items: activityType === 'SPRAYING' ? tankMixItems : [],
  });

  const maxPhiDays = useMemo(() => {
    if (activityType !== 'SPRAYING') return 0;
    const itemMax = tankMixItems.reduce((max, item) => Math.max(max, Number(item.phi_days) || 0), 0);
    return Math.max(itemMax, compatResult?.max_phi_days || 0);
  }, [activityType, tankMixItems, compatResult?.max_phi_days]);

  const safeHarvestDate = useMemo(() => calculateSafeHarvestDate(activityDate, maxPhiDays), [activityDate, maxPhiDays]);

  const hasHarvestCollision = useMemo(() => {
    if (maxPhiDays <= 0 || !expectedHarvestStart) return false;
    return new Date(safeHarvestDate) > new Date(expectedHarvestStart);
  }, [maxPhiDays, safeHarvestDate, expectedHarvestStart]);

  const bannedViolation = useMemo(() => {
    if (activityType !== 'SPRAYING') return null;
    if (compatResult?.overall_severity === 'PROHIBITED') {
      const ban = compatResult.warnings.find((w) => w.severity === 'PROHIBITED');
      return ban?.reason || 'Phát hiện thuốc / hoạt chất BỊ CẤM SỬ DỤNG hoặc đình chỉ lưu hành!';
    }
    return null;
  }, [activityType, compatResult]);

  const hasExternalPurchaseActive = useMemo(() => {
    if (activityType === 'SPRAYING') {
      return tankMixItems.some((it) => Boolean(it.is_external_purchase));
    }
    if (activityType === 'FERTILIZATION') {
      return fertIsExternalPurchase;
    }
    if (activityType === 'LAND_PREPARATION' || activityType === 'PLANTING') {
      return prepIsExternal;
    }
    return false;
  }, [activityType, tankMixItems, fertIsExternalPurchase, prepIsExternal]);

  const requiresGps = activityType === 'SPRAYING';
  const requiresPhoto = activityType === 'SPRAYING' || hasExternalPurchaseActive;

  // Checklist trực quan ngay phía trên nút Gửi
  const readinessChecklist = useMemo<ReadinessCheckItem[]>(() => {
    const checks: ReadinessCheckItem[] = [
      {
        id: 'plot',
        label: selectedPlotCode ? `Thửa ${selectedPlotCode}` : 'Chưa chọn thửa',
        done: Boolean(selectedPlotId && selectedSeasonId),
        required: true,
      },
    ];

    if (activityType === 'SPRAYING') {
      const seenMaterialIds = new Set<string>();
      let firstInvalidSprayHint: string | null = null;
      if (tankMixItems.length === 0) {
        firstInvalidSprayHint = 'Chưa chọn thuốc & lượng';
      } else {
        for (let i = 0; i < tankMixItems.length; i++) {
          const it = tankMixItems[i];
          if (!it.material_name || !it.material_name.trim()) {
            firstInvalidSprayHint = `Thuốc #${i + 1} chưa chọn tên`;
            break;
          }
          if (it.material_id) {
            if (seenMaterialIds.has(it.material_id)) {
              firstInvalidSprayHint = `Thuốc #${i + 1} bị chọn trùng`;
              break;
            }
            seenMaterialIds.add(it.material_id);
          }
          if (Number(it.quantity_applied) <= 0 || isNaN(Number(it.quantity_applied))) {
            firstInvalidSprayHint = `Thuốc #${i + 1} chưa nhập số lượng`;
            break;
          }
        }
      }
      const hasValidSpray = firstInvalidSprayHint === null;

      checks.push({
        id: 'pest',
        label: pestTarget.trim() ? `Dịch hại: ${pestTarget.trim().slice(0, 22)}` : 'Chưa chọn sâu/bệnh',
        done: Boolean(pestTarget.trim()),
        required: true,
        targetId: 'field-pest-section',
      });
      checks.push({
        id: 'drug',
        label: hasValidSpray ? `Đã chọn ${tankMixItems.length} thuốc` : firstInvalidSprayHint || 'Chưa chọn thuốc & lượng',
        done: hasValidSpray && !bannedViolation,
        required: true,
        targetId: 'field-step-detail',
      });
    } else if (activityType === 'FERTILIZATION' && fertMaterialId) {
      checks.push({
        id: 'fert_qty',
        label: Number(fertQuantityApplied) > 0 ? 'Đã ghi lượng phân' : 'Chưa ghi số lượng phân',
        done: Number(fertQuantityApplied) > 0,
        required: true,
        targetId: 'field-step-detail',
      });
    }

    checks.push({
      id: 'gps',
      label: gpsLatitude && gpsLongitude ? 'Đã lấy vị trí ruộng' : requiresGps ? 'Cần lấy vị trí ruộng' : 'Vị trí ruộng (khuyên dùng)',
      done: Boolean(gpsLatitude && gpsLongitude),
      required: requiresGps,
      targetId: 'field-gps-section',
    });

    checks.push({
      id: 'photo',
      label:
        photos.length > 0
          ? `Đã chụp ${photos.length} ảnh`
          : requiresPhoto
          ? 'Cần chụp ảnh nhãn / ruộng'
          : 'Ảnh hiện trường (khuyên chụp)',
      done: photos.length > 0,
      required: requiresPhoto,
      targetId: 'field-photo-section',
    });

    return checks;
  }, [
    selectedPlotId,
    selectedPlotCode,
    selectedSeasonId,
    activityType,
    pestTarget,
    tankMixItems,
    bannedViolation,
    fertMaterialId,
    fertQuantityApplied,
    gpsLatitude,
    gpsLongitude,
    requiresGps,
    photos.length,
    requiresPhoto,
  ]);

  // Xóa thông báo lỗi cũ ngay khi người dùng chỉnh sửa các trường chính
  useEffect(() => {
    setValidationError(null);
  }, [
    selectedPlotId,
    selectedSeasonId,
    activityType,
    activityDate,
    pestTarget,
    tankMixItems,
    fertMaterialId,
    fertQuantityApplied,
    gpsLatitude,
    gpsLongitude,
    photos.length,
  ]);

  const handleToggleVoice = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Trình duyệt không hỗ trợ ghi âm giọng nói', 'error');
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
        showToast('Đang lắng nghe giọng nói... Hãy nói to công việc bạn vừa làm!', 'info');
      };
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setVoiceRawText(transcript);
        setDescription((prev) => (prev ? `${prev}. ${transcript}` : transcript));
        setIsVoiceRecording(false);
        showToast('Đã ghi lời nói vào ô ghi chú!', 'success');
      };
      recognition.onerror = (event: any) => {
        setIsVoiceRecording(false);
        showToast(`Không ghi âm được (${event.error})`, 'error');
      };
      recognition.onend = () => setIsVoiceRecording(false);
      recognition.start();
    } catch (err: any) {
      setIsVoiceRecording(false);
      showToast('Không thể bật micro: ' + err.message, 'error');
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
          if (dist > gpsToleranceMeters) {
            showToast(`Lưu ý: Vị trí GPS cách mép thửa ${dist}m (Mức chuẩn: ${gpsToleranceMeters}m)`, 'info');
          } else {
            showToast(`Đã xác nhận vị trí tại ruộng (lệch ${dist}m)!`, 'success');
          }
        } else {
          showToast(`Đã lấy vị trí ruộng thành công (±${acc}m)!`, 'success');
        }
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(`Không lấy được vị trí (${err.message}). Hãy bật định vị trên điện thoại!`);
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
    showToast(`Đã lấy vị trí thửa ${selectedPlotCode} từ bản đồ HTX!`, 'info');
  };

  const handleAddTankMixItem = () => {
    if (tankMixItems.length >= 4) {
      showToast('Chỉ nên pha chung tối đa 4 loại thuốc trong 1 bình phun', 'info');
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
        quantity_applied: 0,
        unit: 'ml',
        phi_days: 0,
        material_lot_number: '',
        material_export_slip_code: '',
      },
    ]);
  };

  const handleRemoveTankMixItem = (index: number) => {
    if (tankMixItems.length <= 1) {
      showToast('Bình phun cần có ít nhất 1 loại thuốc', 'info');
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

  const handleRemoveProhibitedItems = () => {
    const bannedTerms = new Set(
      (compatResult?.warnings || [])
        .filter((w) => w.severity === 'PROHIBITED')
        .flatMap((w) => w.pair || [])
        .map((s) => s.toLowerCase().trim())
    );

    setTankMixItems((prev) => {
      const remaining = prev.filter((it) => {
        const n = (it.material_name || '').toLowerCase().trim();
        const a = (it.active_ingredient || '').toLowerCase().trim();
        return !bannedTerms.has(n) && !bannedTerms.has(a);
      });
      if (remaining.length > 0) return remaining;
      return [
        {
          material_id: '',
          material_name: '',
          item_type: 'PESTICIDE',
          active_ingredient: '',
          resistance_group: '',
          quantity_applied: 0,
          unit: 'ml',
          phi_days: 0,
          material_lot_number: '',
          material_export_slip_code: '',
        },
      ];
    });
    setValidationError(null);
    showToast('Đã bỏ thuốc bị cấm ra khỏi bình phun.', 'info');
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsCompressingPhoto(true);
      const compressedBase64 = await compressImage(file, 800, 800, 0.75);
      setPhotos((prev) => [...prev, compressedBase64]);
      showToast('Đã thêm ảnh chụp tại ruộng thành công!', 'success');
    } catch {
      showToast('Lỗi khi xử lý ảnh. Vui lòng chụp lại!', 'error');
    } finally {
      setIsCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSelectFertMaterial = (nextId: string) => {
    setFertMaterialId(nextId);
    const mat = warehouseMaterials.find((m) => m.id === nextId);
    if (mat) {
      setFertUnit(mat.usageUnit || mat.unit || 'kg');
    }
  };

  const handleSelectPrepMaterial = (nextId: string) => {
    setPrepMaterialId(nextId);
    const mat = warehouseMaterials.find((m) => m.id === nextId);
    if (mat) {
      setPrepUnit(mat.usageUnit || mat.unit || 'kg');
    }
  };

  const handleAppendDescriptionChip = (chipText: string) => {
    setDescription((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chipText;
      if (trimmed.includes(chipText)) return trimmed;
      return `${trimmed}; ${chipText}`;
    });
  };

  const buildPayload = (): FarmingLogPayload => {
    const selectedFertMat = warehouseMaterials.find((m) => m.id === fertMaterialId);
    const selectedPrepMat = warehouseMaterials.find((m) => m.id === prepMaterialId);
    const isPrepOrPlant = activityType === 'LAND_PREPARATION' || activityType === 'PLANTING';

    const sprayContextSuffix: string[] = [];
    if (activityType === 'SPRAYING') {
      if (treatedAreaM2 && Number(treatedAreaM2) > 0) {
        sprayContextSuffix.push(`Phạm vi phun cục bộ: ${treatedAreaM2} m²`);
      }
      if (ppeWeatherConfirmed) {
        sprayContextSuffix.push('Đã xác nhận bảo hộ PPE & điều kiện thời tiết VietGAP');
      }
    }
    const mergedDescription = [description.trim(), ...sprayContextSuffix].filter(Boolean).join(' | ');

    return {
      crop_season_id: selectedSeasonId,
      plot_id: selectedPlotId,
      activity_type: activityType,
      activity_date: activityDate,
      client_captured_at: new Date().toISOString(),
      description: mergedDescription || undefined,
      voice_raw_text: voiceRawText.trim() || undefined,
      gps_latitude: gpsLatitude || undefined,
      gps_longitude: gpsLongitude || undefined,
      attachment_reference: photos.length > 0 ? photos : undefined,
      performed_by: user?.id || undefined,
      // Bón phân hoặc Tưới nước
      fertigation_method:
        activityType === 'FERTILIZATION'
          ? fertigationMethod
          : activityType === 'IRRIGATION'
          ? irrigationMethod
          : undefined,
      // Vật tư đơn (Bón phân hoặc Làm đất / Trồng cây)
      material_id:
        activityType === 'FERTILIZATION' && fertMaterialId
          ? fertMaterialId
          : isPrepOrPlant && prepMaterialId
          ? prepMaterialId
          : undefined,
      material_name:
        activityType === 'FERTILIZATION' && selectedFertMat
          ? selectedFertMat.name
          : isPrepOrPlant && selectedPrepMat
          ? selectedPrepMat.name
          : undefined,
      quantity_applied:
        activityType === 'FERTILIZATION' && fertQuantityApplied
          ? parseFloat(fertQuantityApplied)
          : isPrepOrPlant && prepQuantity
          ? parseFloat(prepQuantity)
          : undefined,
      unit:
        activityType === 'FERTILIZATION'
          ? fertUnit
          : isPrepOrPlant && (prepMaterialId || prepQuantity)
          ? prepUnit
          : undefined,
      is_external_purchase:
        activityType === 'FERTILIZATION'
          ? fertIsExternalPurchase
          : isPrepOrPlant
          ? prepIsExternal
          : undefined,
      // Thông số nhà màng
      ec_solution: activityType === 'FERTILIZATION' && ecSolution ? parseFloat(ecSolution) : undefined,
      ec_drain: activityType === 'FERTILIZATION' && ecDrain ? parseFloat(ecDrain) : undefined,
      ph_solution: activityType === 'FERTILIZATION' && phSolution ? parseFloat(phSolution) : undefined,
      tank_composition:
        activityType === 'FERTILIZATION' && (tankCompositionA.trim() || tankCompositionB.trim())
          ? { tank_a: tankCompositionA.trim(), tank_b: tankCompositionB.trim() }
          : undefined,
      // Lượng nước (Phun thuốc hoặc Tưới nước)
      water_volume_liters:
        activityType === 'SPRAYING' && waterVolumeLiters
          ? parseFloat(waterVolumeLiters)
          : activityType === 'IRRIGATION' && irrigationWaterLiters
          ? parseFloat(irrigationWaterLiters)
          : undefined,
      // Thăm vườn & sâu bệnh / Đối tượng phun thuốc BVTV (VietGAP bắt buộc)
      pest_target:
        (activityType === 'IPM_SCOUTING' || activityType === 'SPRAYING') && pestTarget.trim()
          ? pestTarget.trim()
          : undefined,
      pest_density: activityType === 'IPM_SCOUTING' && pestDensity.trim() ? pestDensity.trim() : undefined,
      application_equipment:
        activityType === 'SPRAYING' && applicationEquipment.trim() ? applicationEquipment.trim() : undefined,
      // Thả thiên địch
      biocontrol_agent_name:
        activityType === 'BIOCONTROL' && biocontrolAgentName.trim() ? biocontrolAgentName.trim() : undefined,
      biocontrol_release_rate:
        activityType === 'BIOCONTROL' && biocontrolReleaseRate.trim() ? biocontrolReleaseRate.trim() : undefined,
      // Phun thuốc
      items: activityType === 'SPRAYING' ? tankMixItems : undefined,
      material_lot_number: activityType === 'SPRAYING' ? tankMixItems[0]?.material_lot_number || undefined : undefined,
      material_export_slip_code:
        activityType === 'SPRAYING' ? tankMixItems[0]?.material_export_slip_code || undefined : undefined,
      phi_days: maxPhiDays,
    };
  };

  const handleOpenConflictAction = (branch: 'SPLIT' | 'INCIDENT') => {
    setConflictModalBranch(branch);
    setPendingPayload(buildPayload());
    setConflictModalOpen(true);
  };

  const reportValidationFailure = (message: string, targetId?: string) => {
    setValidationError(message);
    showToast(message, 'error');
    if (typeof document !== 'undefined') {
      const targetEl = targetId ? document.getElementById(targetId) : null;
      const fallbackEl = document.getElementById('field-form-validation-error');
      const el = targetEl || fallbackEl;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!selectedSeasonId) {
      reportValidationFailure('Vui lòng chọn mùa vụ canh tác trước khi gửi nhật ký!');
      return;
    }
    if (!selectedPlotId) {
      reportValidationFailure('Vui lòng chọn thửa đất ở Bước 1 trước khi gửi nhật ký!');
      return;
    }
    if (!activityDate) {
      reportValidationFailure('Vui lòng chọn ngày làm việc ngoài ruộng!', 'field-gps-section');
      return;
    }
    if (bannedViolation) {
      reportValidationFailure(bannedViolation, 'field-step-detail');
      return;
    }
    const isHarvestBlockedByQuarantine =
      activityType === 'HARVEST' &&
      Boolean(isPlotQuarantined) &&
      (!quarantineSafeDate || activityDate < quarantineSafeDate);
    if (isHarvestBlockedByQuarantine) {
      reportValidationFailure(
        `Thửa đất đang trong ngày cách ly thuốc${
          quarantineSafeDate ? ` đến hết ${formatVietnamDate(quarantineSafeDate)}` : ''
        }${
          quarantineDaysRemaining ? ` (còn ${quarantineDaysRemaining} ngày)` : ''
        }. Chưa được phép thu hoạch trước ngày an toàn!`
      );
      return;
    }
    if (activityType === 'FERTILIZATION') {
      const ecVal = ecSolution ? parseFloat(ecSolution) : null;
      const ecDrainVal = ecDrain ? parseFloat(ecDrain) : null;
      const phVal = phSolution ? parseFloat(phSolution) : null;
      if (ecVal !== null && (isNaN(ecVal) || ecVal < 0 || ecVal > 10)) {
        reportValidationFailure('Chỉ số EC nước tưới phải nằm trong khoảng từ 0 đến 10!', 'field-step-detail');
        return;
      }
      if (ecDrainVal !== null && (isNaN(ecDrainVal) || ecDrainVal < 0 || ecDrainVal > 10)) {
        reportValidationFailure('Chỉ số EC nước thoát phải nằm trong khoảng từ 0 đến 10!', 'field-step-detail');
        return;
      }
      if (phVal !== null && (isNaN(phVal) || phVal < 0 || phVal > 14)) {
        reportValidationFailure('Độ pH phải nằm trong khoảng từ 0 đến 14!', 'field-step-detail');
        return;
      }
      if (fertMaterialId && (!fertQuantityApplied || parseFloat(fertQuantityApplied) <= 0)) {
        reportValidationFailure(
          'Khi đã chọn loại phân bón từ Kho HTX, hãy nhập số lượng đã bón lớn hơn 0!',
          'field-step-detail'
        );
        return;
      }
    }
    if (activityType === 'SPRAYING') {
      if (!pestTarget.trim()) {
        reportValidationFailure(
          'Theo chuẩn VietGAP, vui lòng chạm chọn ít nhất 1 đối tượng sâu/bệnh mục tiêu (lý do phun)!',
          'field-pest-section'
        );
        return;
      }
      if (tankMixItems.length === 0) {
        reportValidationFailure('Hãy chọn ít nhất 1 loại thuốc trong bình phun!', 'field-step-detail');
        return;
      }
      const seenMaterialIds = new Set<string>();
      for (let i = 0; i < tankMixItems.length; i++) {
        const it = tankMixItems[i];
        if (!it.material_name || !it.material_name.trim()) {
          reportValidationFailure(
            `Thuốc #${i + 1} chưa có tên thuốc — hãy chọn từ Kho HTX hoặc nhập tên thuốc!`,
            'field-step-detail'
          );
          return;
        }
        if (it.material_id) {
          if (seenMaterialIds.has(it.material_id)) {
            reportValidationFailure(
              `Thuốc #${i + 1} (${it.material_name}) đang bị chọn trùng 2 lần trong cùng 1 bình!`,
              'field-step-detail'
            );
            return;
          }
          seenMaterialIds.add(it.material_id);
        }
        if (Number(it.quantity_applied) <= 0 || isNaN(Number(it.quantity_applied))) {
          reportValidationFailure(
            `Số lượng của thuốc #${i + 1} (${it.material_name}) phải lớn hơn 0!`,
            'field-step-detail'
          );
          return;
        }
        if (Number(it.phi_days ?? 0) < 0) {
          reportValidationFailure(`Số ngày đợi hái của thuốc #${i + 1} không được âm!`, 'field-step-detail');
          return;
        }
      }
      if (!gpsLatitude || !gpsLongitude) {
        reportValidationFailure(
          'Khi phun thuốc sâu bệnh, bắt buộc bấm "Lấy tọa độ tại ruộng" (hoặc "Dùng GPS thửa") ở Bước 4!',
          'field-gps-section'
        );
        return;
      }
      if (photos.length === 0) {
        reportValidationFailure(
          'Khi phun thuốc sâu bệnh, bắt buộc chụp ít nhất 1 ảnh vỏ chai thuốc hoặc thửa ruộng ở Bước 4!',
          'field-photo-section'
        );
        return;
      }
    }
    if (hasExternalPurchaseActive && photos.length === 0) {
      reportValidationFailure(
        'Vật tư / thuốc tự mua ngoài tiệm bắt buộc phải chụp ảnh nhãn bao bì ở Bước 4!',
        'field-photo-section'
      );
      return;
    }

    const payload = buildPayload();

    if (compatResult?.overall_severity === 'CRITICAL_CONFLICT') {
      setPendingPayload(payload);
      setConflictModalBranch('SPLIT');
      setConflictModalOpen(true);
      return;
    }

    setPendingPayload(payload);
    setReviewModalOpen(true);
  };

  const resetAfterSubmit = () => {
    setDescription('');
    setPhotos([]);
    setFertMaterialId('');
    setFertQuantityApplied('');
    setPrepMaterialId('');
    setPrepQuantity('');
    setPestTarget('');
    setPestDensity('');
    setBiocontrolAgentName('');
    setBiocontrolReleaseRate('');
    setIrrigationWaterLiters('');
    setReviewModalOpen(false);
    setConflictModalOpen(false);
    setPendingPayload(null);
  };

  const executePayloadSubmit = async (payloadToSend: FarmingLogPayload) => {
    try {
      if (!navigator.onLine) {
        await saveOfflineLogAsync(payloadToSend);
        showToast('Đang mất sóng! Nhật ký đã được lưu an toàn trên máy và sẽ tự gửi khi có mạng.', 'info');
        resetAfterSubmit();
        onSuccess();
        return;
      }

      await onSubmit(payloadToSend);
      resetAfterSubmit();
      onSuccess();
    } catch (err: any) {
      if (err?.message?.includes('Network') || err?.message?.includes('Failed to fetch')) {
        await saveOfflineLogAsync(payloadToSend);
        showToast('Mạng yếu! Nhật ký đã được lưu tạm trên máy để tự đồng bộ sau.', 'info');
        setReviewModalOpen(false);
        setConflictModalOpen(false);
        setPendingPayload(null);
        onSuccess();
        return;
      }

      const errCode = err?.response?.data?.error?.code ?? err?.response?.data?.code ?? err?.code;
      const compatFromServer =
        err?.response?.data?.error?.details?.compatibility ?? err?.response?.data?.details?.compatibility;

      if (errCode === 'ERR_TANK_MIX_CRITICAL_CONFLICT') {
        if (compatFromServer) {
          setCompatResult(compatFromServer);
        }
        setReviewModalOpen(false);
        setPendingPayload(payloadToSend);
        setConflictModalBranch('SPLIT');
        setConflictModalOpen(true);
        return;
      }

      setReviewModalOpen(false);
      setConflictModalOpen(false);
      setValidationError(err?.response?.data?.message || err?.message || 'Có lỗi khi lưu nhật ký. Vui lòng thử lại!');
    }
  };

  const handleConfirmReviewSubmit = async () => {
    if (!pendingPayload) return;
    await executePayloadSubmit(pendingPayload);
  };

  const handleConfirmConflictIncident = async (note: string) => {
    if (!pendingPayload) return;
    await executePayloadSubmit({
      ...pendingPayload,
      conflict_acknowledged: true,
      conflict_acknowledgement_note: note,
    });
  };

  const handleRemoveConflictingItem = (itemName: string) => {
    setTankMixItems((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((it) => it.material_name !== itemName);
      return filtered.length > 0 ? filtered : prev;
    });
    setConflictModalOpen(false);
    setPendingPayload(null);
  };

  return {
    activityType,
    setActivityType,
    activityDate,
    setActivityDate,
    description,
    setDescription,
    isVoiceRecording,
    isMemberRole,
    catalogIngredients,
    compatResult,
    isCheckingCompat,
    // Fertigation
    fertigationMethod,
    setFertigationMethod,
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
    // Irrigation
    irrigationMethod,
    setIrrigationMethod,
    irrigationWaterLiters,
    setIrrigationWaterLiters,
    // Scouting
    pestTarget,
    setPestTarget,
    pestDensity,
    setPestDensity,
    // Biocontrol
    biocontrolAgentName,
    setBiocontrolAgentName,
    biocontrolReleaseRate,
    setBiocontrolReleaseRate,
    // Prep / Planting
    prepMaterialId,
    handleSelectPrepMaterial,
    prepQuantity,
    setPrepQuantity,
    prepUnit,
    setPrepUnit,
    prepIsExternal,
    setPrepIsExternal,
    // Spraying
    waterVolumeLiters,
    setWaterVolumeLiters,
    applicationEquipment,
    setApplicationEquipment: handleChangeApplicationEquipment,
    treatedAreaM2,
    setTreatedAreaM2,
    ppeWeatherConfirmed,
    setPpeWeatherConfirmed,
    tankMixItems,
    warehouseMaterials,
    issuedMaterials,
    loadingMaterials,
    materialsError,
    refetchMaterials,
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
    requiresGps,
    requiresPhoto,
    readinessChecklist,
    reviewModalOpen,
    setReviewModalOpen,
    conflictModalOpen,
    setConflictModalOpen,
    conflictModalBranch,
    pendingPayload,
    handleOpenConflictAction,
    handleRemoveProhibitedItems,
    handleAppendDescriptionChip,
    handleConfirmReviewSubmit,
    handleConfirmConflictIncident,
    handleRemoveConflictingItem,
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
