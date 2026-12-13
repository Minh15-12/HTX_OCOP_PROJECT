import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Sprout,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import type { ActivityType, FarmingLogPayload } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { createFarmingLog, calculateSafeHarvestDate } from '@/services/farmingLogApi';
import { fetchAllPlots } from '@/services/farmPlotApi';
import { fetchCropSeasons, CropSeason } from '@/services/cropSeasonApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { compressImage } from '../utils/imageCompressor';
import { QuickLogMaterialsForm } from './quickLog/QuickLogMaterialsForm';
import { QuickLogGpsAndCamera } from './quickLog/QuickLogGpsAndCamera';
import { QuickLogActivitySelector } from './quickLog/QuickLogActivitySelector';
import { QuickLogSeasonPlotDate } from './quickLog/QuickLogSeasonPlotDate';
import { tokenStorage } from '@/services/tokenStorage';
import { getVietnamDateString } from '@/utils/formatters';

interface QuickMobileLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  preselectedSeasonId?: string;
}

export const QuickMobileLogModal: React.FC<QuickMobileLogModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preselectedSeasonId,
}) => {
  const { showToast } = useToast();
  const { activeCooperative } = useTenantContextStore();

  const [cropSeasonId, setCropSeasonId] = useState<string>(preselectedSeasonId || '');
  const [activityType, setActivityType] = useState<ActivityType>('SPRAYING');
  const [plotId, setPlotId] = useState<string>('');
  const [activityDate, setActivityDate] = useState<string>(() => getVietnamDateString());
  const [description, setDescription] = useState<string>('');
  const [materialId, setMaterialId] = useState<string>('');
  const [isExternalPurchase, setIsExternalPurchase] = useState<boolean>(false);
  const [materialName, setMaterialName] = useState<string>('');
  const [materialSku, setMaterialSku] = useState<string>('');
  const [materialBatchNumber, setMaterialBatchNumber] = useState<string>('');
  const [quantityApplied, setQuantityApplied] = useState<string>('');
  const [unit, setUnit] = useState<string>('Lít');
  const [phiDays, setPhiDays] = useState<number>(0);

  // GPS state
  const [gpsLatitude, setGpsLatitude] = useState<number | null>(null);
  const [gpsLongitude, setGpsLongitude] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Evidence Photos state
  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [performerName, setPerformerName] = useState<string>(
    () => tokenStorage.getUser()?.full_name || ''
  );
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

  const plots = React.useMemo(
    () =>
      (Array.isArray(rawPlots) ? rawPlots : []).map((p: any) => ({
        id: p.id,
        plot_code: p.plot_code,
        name: `${p.plot_code} - ${p.unit_name || p.production_unit_name || 'Vùng trồng'}`,
      })),
    [rawPlots]
  );

  const safeHarvestDate = calculateSafeHarvestDate(activityDate, phiDays);

  useEffect(() => {
    if (isOpen) {
      if (plots.length > 0 && !plotId) {
        setPlotId(plots[0].id);
      }
      if (seasons.length > 0 && !cropSeasonId) {
        setCropSeasonId(preselectedSeasonId || seasons[0].id);
      }
      setValidationError(null);
    }
  }, [isOpen, plots, seasons, preselectedSeasonId, plotId, cropSeasonId]);

  const handleSelectMaterial = (id: string) => {
    setMaterialId(id);
    const found = materials.find((m) => m.id === id);
    if (found) {
      setMaterialName(found.name);
      setMaterialSku(found.code || '');
      setPhiDays(found.phiDays || 0);
      setUnit(found.usageUnit || found.unit || 'Lít');
    } else {
      setMaterialName('');
      setMaterialSku('');
      setPhiDays(0);
    }
  };

  const handleGetGps = () => {
    setGpsLoading(true);
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Thiết bị không hỗ trợ định vị GPS. Vui lòng sử dụng điện thoại/trình duyệt có GPS.');
      setGpsLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLatitude(Number(pos.coords.latitude.toFixed(6)));
        setGpsLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(`Không truy cập được GPS thiết bị (${err.message}). Vui lòng cấp quyền vị trí để ghi nhận tọa độ thật.`);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];

    try {
      setIsCompressingPhoto(true);
      const compressedDataUrl = await compressImage(file, 1024, 1024, 0.75);
      setPhotos((prev) => [...prev, compressedDataUrl]);
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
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

    if (activityType === 'SPRAYING') {
      if (gpsLatitude === null || gpsLongitude === null || isNaN(gpsLatitude) || isNaN(gpsLongitude)) {
        setValidationError(
          'Quy tắc an toàn BR-FARM-003 & TCVN 12850:2019: Hoạt động Phun thuốc BVTV BẮT BUỘC phải có tọa độ GPS thực địa!'
        );
        return;
      }
      if (photos.length === 0) {
        setValidationError(
          'Quy tắc an toàn BR-FARM-003: Hoạt động Phun thuốc BVTV BẮT BUỘC phải chụp ít nhất 1 ảnh hiện trường!'
        );
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const payload: FarmingLogPayload = {
        crop_season_id: cropSeasonId,
        plot_id: plotId,
        activity_type: activityType,
        activity_date: activityDate,
        description:
          description.trim() ||
          `Ghi nhận ${ACTIVITY_TYPES_META[activityType].label}`,
        material_id: materialId || undefined,
        material_name: materialName || undefined,
        material_sku: materialSku || undefined,
        material_batch_number: materialBatchNumber || undefined,
        is_external_purchase: isExternalPurchase,
        quantity_applied: quantityApplied ? parseFloat(quantityApplied) : undefined,
        unit: unit || 'Lít',
        phi_days: phiDays,
        gps_latitude: gpsLatitude !== null ? gpsLatitude : undefined,
        gps_longitude: gpsLongitude !== null ? gpsLongitude : undefined,
        attachment_reference: photos.length > 0 ? photos : undefined,
      };

      await createFarmingLog(payload);

      showToast(
        phiDays > 0
          ? `Ghi nhật ký phun thuốc thành công! Thửa đất đã chuyển sang CÁCH LY PHI đến ${safeHarvestDate}.`
          : 'Ghi nhận nhật ký canh tác thành công theo chuẩn TCVN 12850:2019 & VietGAP!',
        'success'
      );

      onSuccess();
      onClose();
    } catch (err: any) {
      setValidationError(err?.message || 'Có lỗi xảy ra khi lưu nhật ký.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/60 bg-white shadow-2xl my-6 animate-scale-up">
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-600 to-teal-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md shadow-sm">
              <Sprout className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                Ghi Nhật Ký Canh Tác 1 Chạm (VietGAP / TCVN 12850)
              </h2>
              <p className="text-xs text-emerald-100 font-medium">
                {activeCooperative?.legal_name || activeCooperative?.short_name || 'Hợp tác xã Nông nghiệp'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl text-white/80 transition hover:bg-white/20 hover:text-white cursor-pointer"
            aria-label="Đóng cửa sổ ghi nhật ký"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {validationError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Lỗi kiểm tra quy tắc:</span>
                <p className="mt-0.5 leading-relaxed">{validationError}</p>
              </div>
            </div>
          )}

          <QuickLogActivitySelector
            activityType={activityType}
            onSelectActivity={setActivityType}
          />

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

          <QuickLogMaterialsForm
            materials={materials}
            materialsLoading={loadingMaterials}
            materialsError={materialsError}
            onRetryMaterials={() => void refetchMaterials()}
            materialId={materialId}
            onSelectMaterial={handleSelectMaterial}
            isExternalPurchase={isExternalPurchase}
            onChangeExternalPurchase={setIsExternalPurchase}
            materialName={materialName}
            setMaterialName={setMaterialName}
            materialSku={materialSku}
            setMaterialSku={setMaterialSku}
            materialBatchNumber={materialBatchNumber}
            setMaterialBatchNumber={setMaterialBatchNumber}
            quantityApplied={quantityApplied}
            setQuantityApplied={setQuantityApplied}
            unit={unit}
            setUnit={setUnit}
            phiDays={phiDays}
            setPhiDays={setPhiDays}
            safeHarvestDate={safeHarvestDate}
          />

          <QuickLogGpsAndCamera
            activityType={activityType}
            gpsLatitude={gpsLatitude}
            gpsLongitude={gpsLongitude}
            gpsAccuracy={gpsAccuracy}
            gpsLoading={gpsLoading}
            gpsError={gpsError}
            handleGetGps={handleGetGps}
            photos={photos}
            isCompressingPhoto={isCompressingPhoto}
            handlePhotoCapture={handlePhotoCapture}
            handleRemovePhoto={handleRemovePhoto}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                7. Người thực hiện ghi nhật ký
              </label>
              <input
                type="text"
                value={performerName}
                onChange={(e) => setPerformerName(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                8. Ghi chú kỹ thuật chi tiết
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="VD: Cây sinh trưởng tốt, không phát hiện sâu bệnh"
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[48px] px-7 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-md hover:shadow-lg transition flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Đang lưu nhật ký...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Lưu Nhật Ký Canh Tác (VietGAP)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
