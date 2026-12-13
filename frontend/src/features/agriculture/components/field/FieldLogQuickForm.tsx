import React from 'react';
import { AlertTriangle, Send, Loader2, ShieldAlert } from 'lucide-react';
import type { ActivityType, FarmingLogPayload } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { useFieldLogQuickForm } from './useFieldLogQuickForm';
import { FieldFertigationSection } from './FieldFertigationSection';
import { FieldTankMixSection } from './FieldTankMixSection';
import { FieldGpsPhotoSection } from './FieldGpsPhotoSection';
import { FieldLogReviewModal } from './FieldLogReviewModal';
import { TankMixConflictModal } from './TankMixConflictModal';

interface FieldLogQuickFormProps {
  selectedPlotId: string;
  selectedPlotCode: string;
  selectedSeasonId: string;
  plotGpsLat?: number;
  plotGpsLng?: number;
  plotBoundary?: any[];
  expectedHarvestStart?: string;
  isPlotQuarantined?: boolean;
  quarantineSafeDate?: string;
  quarantineDaysRemaining?: number;
  onSuccess: () => void;
  onSubmit: (payload: FarmingLogPayload) => Promise<void>;
  isSubmitting: boolean;
}

export const FieldLogQuickForm: React.FC<FieldLogQuickFormProps> = ({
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
  isSubmitting,
}) => {
  const form = useFieldLogQuickForm({
    selectedPlotId,
    selectedPlotCode,
    selectedSeasonId,
    plotGpsLat,
    plotGpsLng,
    expectedHarvestStart,
    isPlotQuarantined,
    quarantineSafeDate,
    quarantineDaysRemaining,
    onSuccess,
    onSubmit,
  });

  const isProhibited =
    form.activityType === 'SPRAYING' && form.compatResult?.overall_severity === 'PROHIBITED';
  const isHarvestQuarantined =
    form.activityType === 'HARVEST' &&
    Boolean(isPlotQuarantined) &&
    (!quarantineSafeDate || form.activityDate < quarantineSafeDate);

  return (
    <>
      <form onSubmit={form.handleSubmitForm} noValidate className="space-y-5 animate-fade-in text-slate-800">
        {form.validationError && (
          <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 shadow-xs animate-shake">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="font-semibold leading-relaxed">{form.validationError}</div>
          </div>
        )}

        {isHarvestQuarantined && (
          <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-400 text-rose-900 text-xs flex items-start gap-2.5 shadow-xs">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-black block">KHÓA THU HOẠCH DO ĐANG CÁCH LY PHI</span>
              <p className="mt-0.5 leading-relaxed">
                Thửa {selectedPlotCode} đang trong thời gian cách ly
                {quarantineSafeDate ? ` đến hết ${quarantineSafeDate}` : ''}
                {quarantineDaysRemaining ? ` (còn ${quarantineDaysRemaining} ngày)` : ''}. Không được phép thu hoạch trước ngày an toàn.
              </p>
            </div>
          </div>
        )}

        {form.hasHarvestCollision && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 text-amber-900 text-xs flex items-start gap-3 shadow-xs">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
            <div>
              <span className="font-black text-amber-800 block text-[13px]">
                CẢNH BÁO XUNG ĐỘT LỊCH THU HOẠCH SIÊU THỊ!
              </span>
              <p className="mt-1 leading-relaxed">
                Thời gian cách ly PHI ({form.maxPhiDays} ngày) sẽ kéo dài an toàn đến ngày{' '}
                <strong className="font-mono text-amber-950 underline">{form.safeHarvestDate}</strong>, trùng với khung cắt hàng dự kiến (<strong className="font-mono">{expectedHarvestStart}</strong>). Việc phun hóa chất có thể dẫn đến trễ hạn giao hàng hoặc bị từ chối nhập kho!
              </p>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5">
            1. Chọn hoạt động ngoài ruộng <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {(Object.keys(ACTIVITY_TYPES_META) as ActivityType[]).map((key) => {
              const meta = ACTIVITY_TYPES_META[key];
              const isSelected = form.activityType === key;
              const harvestLockedBadge = key === 'HARVEST' && isPlotQuarantined;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => form.setActivityType(key)}
                  className={`flex flex-col items-center justify-center p-3.5 rounded-2xl border transition-all text-center cursor-pointer min-h-[82px] active:scale-[0.98] ${
                    isSelected
                      ? harvestLockedBadge
                        ? 'border-rose-500 bg-rose-50 text-rose-950 font-black shadow-xs ring-2 ring-rose-500/20'
                        : 'border-emerald-600 bg-emerald-50 text-emerald-950 font-black shadow-xs ring-2 ring-emerald-500/20'
                      : harvestLockedBadge
                      ? 'border-amber-300 bg-amber-50/70 hover:bg-amber-100/70 text-amber-900 font-bold'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold'
                  }`}
                >
                  <span className="text-xl mb-1">
                    {meta.label.includes('Tưới')
                      ? '💧'
                      : meta.label.includes('Thuốc')
                      ? '🛡️'
                      : meta.label.includes('Thiên')
                      ? '🐞'
                      : meta.label.includes('Thu hoạch')
                      ? '🍇'
                      : '🌿'}
                  </span>
                  <span className="text-xs leading-tight">{meta.label}</span>
                  {harvestLockedBadge && (
                    <span className="mt-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9.5px] font-black">
                      🔒 Đang cách ly PHI
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {form.activityType === 'FERTILIZATION' && (
          <FieldFertigationSection
            warehouseMaterials={form.warehouseMaterials}
            materialsLoading={form.loadingMaterials}
            materialsError={form.materialsError}
            onRetryMaterials={() => void form.refetchMaterials()}
            fertMaterialId={form.fertMaterialId}
            onSelectFertMaterial={form.handleSelectFertMaterial}
            fertQuantityApplied={form.fertQuantityApplied}
            onChangeFertQuantityApplied={form.setFertQuantityApplied}
            fertUnit={form.fertUnit}
            onChangeFertUnit={form.setFertUnit}
            fertIsExternalPurchase={form.fertIsExternalPurchase}
            onChangeFertIsExternalPurchase={form.setFertIsExternalPurchase}
            ecSolution={form.ecSolution}
            onChangeEcSolution={form.setEcSolution}
            ecDrain={form.ecDrain}
            onChangeEcDrain={form.setEcDrain}
            phSolution={form.phSolution}
            onChangePhSolution={form.setPhSolution}
            tankCompositionA={form.tankCompositionA}
            onChangeTankCompositionA={form.setTankCompositionA}
            tankCompositionB={form.tankCompositionB}
            onChangeTankCompositionB={form.setTankCompositionB}
          />
        )}

        {form.activityType === 'BIOCONTROL' && form.compatResult?.warnings && form.compatResult.warnings.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1.5">
            <div className="font-black flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Cảnh báo Tương thích Sinh học (Thả Thiên Địch)</span>
            </div>
            {form.compatResult.warnings.map((w, idx) => (
              <p key={idx} className="leading-relaxed break-words">
                &bull; {w.reason}
              </p>
            ))}
          </div>
        )}

        {form.activityType === 'SPRAYING' && (
          <FieldTankMixSection
            tankMixItems={form.tankMixItems}
            warehouseMaterials={form.warehouseMaterials}
            materialsLoading={form.loadingMaterials}
            materialsError={form.materialsError}
            onRetryMaterials={() => void form.refetchMaterials()}
            catalogIngredients={form.catalogIngredients}
            maxPhiDays={form.maxPhiDays}
            safeHarvestDate={form.safeHarvestDate}
            waterVolumeLiters={form.waterVolumeLiters}
            onChangeWaterVolumeLiters={form.setWaterVolumeLiters}
            compatibilityResult={form.compatResult}
            isCheckingCompatibility={form.isCheckingCompat}
            isMemberRole={form.isMemberRole}
            onAddItem={form.handleAddTankMixItem}
            onRemoveItem={form.handleRemoveTankMixItem}
            onUpdateItem={form.handleUpdateTankMixItem}
          />
        )}

        <FieldGpsPhotoSection
          activityDate={form.activityDate}
          onChangeActivityDate={form.setActivityDate}
          description={form.description}
          onChangeDescription={form.setDescription}
          isVoiceRecording={form.isVoiceRecording}
          onToggleVoice={form.handleToggleVoice}
          selectedPlotCode={selectedPlotCode}
          plotGpsLat={plotGpsLat}
          plotGpsLng={plotGpsLng}
          gpsLatitude={form.gpsLatitude}
          gpsLongitude={form.gpsLongitude}
          gpsAccuracy={form.gpsAccuracy}
          gpsLoading={form.gpsLoading}
          gpsError={form.gpsError}
          distanceToEdge={form.distanceToEdge}
          onGetGps={form.handleGetGps}
          onUsePlotGps={form.handleUsePlotGps}
          photos={form.photos}
          onPhotoCapture={form.handlePhotoCapture}
          onRemovePhoto={(idx) => form.setPhotos((prev) => prev.filter((_, i) => i !== idx))}
        />

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting || form.isCompressingPhoto || isProhibited}
            className="w-full py-3.5 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white font-extrabold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang lưu nhật ký...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>
                  {isProhibited ? 'Không thể lưu (Chứa hoạt chất CẤM / Đình chỉ)' : 'Kiểm tra & Nộp Nhật Ký'}
                </span>
              </>
            )}
          </button>
          <p className="text-center text-[11px] text-slate-400 mt-2">
            Dữ liệu được lưu với mã băm SHA-256 bảo chứng toàn vẹn và chuyển tới Ban Kỹ thuật ICS thẩm định.
          </p>
        </div>
      </form>

      <FieldLogReviewModal
        isOpen={form.reviewModalOpen}
        onClose={() => form.setReviewModalOpen(false)}
        onConfirmSubmit={form.handleConfirmReviewSubmit}
        payload={form.pendingPayload}
        selectedPlotCode={selectedPlotCode}
        maxPhiDays={form.maxPhiDays}
        safeHarvestDate={form.safeHarvestDate}
        compatResult={form.compatResult}
        distanceToEdge={form.distanceToEdge}
        isSubmitting={isSubmitting}
      />

      <TankMixConflictModal
        isOpen={form.conflictModalOpen}
        onClose={() => form.setConflictModalOpen(false)}
        warnings={form.compatResult?.warnings || []}
        tankMixItems={form.tankMixItems}
        maxPhiDays={form.maxPhiDays}
        onRemoveConflictingItem={form.handleRemoveConflictingItem}
        onConfirmIncident={form.handleConfirmConflictIncident}
        isSubmitting={isSubmitting}
      />
    </>
  );
};
