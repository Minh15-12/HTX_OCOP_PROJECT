import React from 'react';
import { AlertTriangle, Send, Loader2, ShieldAlert, CheckCircle2, Circle, Info } from 'lucide-react';
import type { FarmingLogPayload } from '@/types/agriculture';
import { useFieldLogQuickForm } from './useFieldLogQuickForm';
import { FieldFertigationSection } from './FieldFertigationSection';
import { FieldTankMixSection } from './FieldTankMixSection';
import { FieldActivityDetailSection } from './FieldActivityDetailSection';
import { FieldGpsPhotoSection } from './FieldGpsPhotoSection';
import { FieldLogReviewModal } from './FieldLogReviewModal';
import { TankMixConflictModal } from './TankMixConflictModal';
import {
  FIELD_ENTRY_ACTIVITIES,
  FIELD_ENTRY_ACTIVITY_MAP,
  formatVietnamDate,
} from './fieldActivityConfig';

interface FieldLogQuickFormProps {
  selectedPlotId: string;
  selectedPlotCode: string;
  selectedSeasonId: string;
  plotAreaM2?: number;
  cropName?: string;
  plotGpsLat?: number;
  plotGpsLng?: number;
  plotBoundary?: any[];
  expectedHarvestStart?: string;
  isPlotQuarantined?: boolean;
  quarantineSafeDate?: string;
  quarantineDaysRemaining?: number;
  onSuccess: () => void;
  onSubmit: (payload: FarmingLogPayload) => Promise<void>;
  onNavigateHarvests?: () => void;
  isSubmitting: boolean;
}

export const FieldLogQuickForm: React.FC<FieldLogQuickFormProps> = ({
  selectedPlotId,
  selectedPlotCode,
  selectedSeasonId,
  plotAreaM2,
  cropName,
  plotGpsLat,
  plotGpsLng,
  expectedHarvestStart,
  isPlotQuarantined = false,
  quarantineSafeDate,
  quarantineDaysRemaining,
  onSuccess,
  onSubmit,
  onNavigateHarvests,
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

  const currentActivityDef = FIELD_ENTRY_ACTIVITY_MAP[form.activityType];
  const isProhibited =
    form.activityType === 'SPRAYING' && form.compatResult?.overall_severity === 'PROHIBITED';
  const isHarvestQuarantined =
    form.activityType === 'HARVEST' &&
    Boolean(isPlotQuarantined) &&
    (!quarantineSafeDate || form.activityDate < quarantineSafeDate);

  const scrollToTarget = (targetId?: string) => {
    if (!targetId) return;
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <>
      <form onSubmit={form.handleSubmitForm} noValidate className="space-y-5 animate-fade-in text-slate-800">
        {isHarvestQuarantined && (
          <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-400 text-rose-900 text-xs flex items-start gap-2.5 shadow-xs">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-black block">KHÓA THU HOẠCH DO ĐANG CÁCH LY THUỐC</span>
              <p className="mt-0.5 leading-relaxed">
                Thửa {selectedPlotCode} đang trong ngày cách ly
                {quarantineSafeDate ? ` đến hết ${formatVietnamDate(quarantineSafeDate)}` : ''}
                {quarantineDaysRemaining ? ` (còn ${quarantineDaysRemaining} ngày)` : ''}. Chưa được phép thu hoạch trước ngày an toàn.
              </p>
            </div>
          </div>
        )}

        {form.hasHarvestCollision && (
          <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 text-xs flex items-start gap-3 shadow-xs">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
            <div className="break-words whitespace-normal">
              <span className="font-black text-amber-900 block text-[13px]">
                CẢNH BÁO TRÙNG LỊCH THU HOẠCH DỰ KIẾN!
              </span>
              <p className="mt-1 leading-relaxed">
                Thuốc này cần đợi <strong>{form.maxPhiDays} ngày</strong> (đến ngày{' '}
                <strong className="font-mono underline">{formatVietnamDate(form.safeHarvestDate)}</strong> mới được hái), trễ hơn ngày dự kiến thu hoạch (
                <strong className="font-mono">{formatVietnamDate(expectedHarvestStart)}</strong>). Hãy cân nhắc đổi thuốc có thời gian cách ly ngắn hơn!
              </p>
            </div>
          </div>
        )}

        {/* BƯỚC 2: CHỌN CÔNG VIỆC NGOÀI RUỘNG (ĐÚNG 9 VIỆC CHUẨN 3x3) */}
        <div>
          <label className="block text-xs font-black uppercase tracking-wider text-slate-600 mb-2.5">
            2. Hôm nay bạn làm việc gì ngoài ruộng? <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Chọn hoạt động ngoài ruộng">
            {FIELD_ENTRY_ACTIVITIES.map((act) => {
              const isSelected = form.activityType === act.key;
              const harvestLockedBadge = act.key === 'HARVEST' && isPlotQuarantined;
              return (
                <button
                  key={act.key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-activity-key={act.key}
                  onClick={() => form.setActivityType(act.key)}
                  className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all text-center cursor-pointer min-h-[92px] active:scale-[0.98] ${
                    isSelected
                      ? harvestLockedBadge
                        ? 'border-rose-500 bg-rose-50 text-rose-950 shadow-xs ring-2 ring-rose-500/20'
                        : 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs ring-2 ring-emerald-500/20'
                      : harvestLockedBadge
                      ? 'border-amber-300 bg-amber-50/70 hover:bg-amber-100/70 text-amber-900'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="text-2xl mb-1 leading-none" aria-hidden="true">
                    {act.icon}
                  </span>
                  <span className={`text-xs leading-tight ${isSelected ? 'font-black' : 'font-bold'}`}>
                    {act.label}
                  </span>
                  <span className="text-[10.5px] text-slate-500 font-medium mt-0.5 leading-snug break-words whitespace-normal">
                    {act.shortHint}
                  </span>
                  {harvestLockedBadge && (
                    <span className="mt-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9.5px] font-black">
                      🔒 Đang cách ly thuốc
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* BƯỚC 3: THÔNG TIN CỦA ĐÚNG CÔNG VIỆC ĐANG CHỌN */}
        <div id="field-step-detail" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
              3. {currentActivityDef?.stepTitle || 'Điền thông tin công việc'}
            </label>
          </div>

          {currentActivityDef?.guideBanner && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11.5px] text-slate-700 flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{currentActivityDef.guideBanner}</span>
            </div>
          )}

          {form.activityType === 'FERTILIZATION' && (
            <FieldFertigationSection
              warehouseMaterials={form.warehouseMaterials}
              materialsLoading={form.loadingMaterials}
              materialsError={form.materialsError}
              onRetryMaterials={() => void form.refetchMaterials()}
              fertigationMethod={form.fertigationMethod}
              onChangeFertigationMethod={form.setFertigationMethod}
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

          {form.activityType === 'SPRAYING' && (
            <FieldTankMixSection
              tankMixItems={form.tankMixItems}
              warehouseMaterials={form.warehouseMaterials}
              issuedMaterials={form.issuedMaterials}
              materialsLoading={form.loadingMaterials}
              materialsError={form.materialsError}
              onRetryMaterials={() => void form.refetchMaterials()}
              catalogIngredients={form.catalogIngredients}
              maxPhiDays={form.maxPhiDays}
              safeHarvestDate={form.safeHarvestDate}
              waterVolumeLiters={form.waterVolumeLiters}
              onChangeWaterVolumeLiters={form.setWaterVolumeLiters}
              pestTarget={form.pestTarget}
              onChangePestTarget={form.setPestTarget}
              applicationEquipment={form.applicationEquipment}
              onChangeApplicationEquipment={form.setApplicationEquipment}
              treatedAreaM2={form.treatedAreaM2}
              onChangeTreatedAreaM2={form.setTreatedAreaM2}
              ppeWeatherConfirmed={form.ppeWeatherConfirmed}
              onChangePpeWeatherConfirmed={form.setPpeWeatherConfirmed}
              plotAreaM2={plotAreaM2}
              plotCode={selectedPlotCode}
              cropName={cropName}
              compatibilityResult={form.compatResult}
              isCheckingCompatibility={form.isCheckingCompat}
              isMemberRole={form.isMemberRole}
              onAddItem={form.handleAddTankMixItem}
              onRemoveItem={form.handleRemoveTankMixItem}
              onUpdateItem={form.handleUpdateTankMixItem}
              onOpenConflictAction={form.handleOpenConflictAction}
              onRemoveProhibitedItems={form.handleRemoveProhibitedItems}
            />
          )}

          {form.activityType !== 'FERTILIZATION' && form.activityType !== 'SPRAYING' && (
            <FieldActivityDetailSection
              activityType={form.activityType}
              warehouseMaterials={form.warehouseMaterials}
              materialsLoading={form.loadingMaterials}
              materialsError={form.materialsError}
              onRetryMaterials={() => void form.refetchMaterials()}
              irrigationMethod={form.irrigationMethod}
              onChangeIrrigationMethod={form.setIrrigationMethod}
              waterVolumeLiters={form.irrigationWaterLiters}
              onChangeWaterVolumeLiters={form.setIrrigationWaterLiters}
              pestTarget={form.pestTarget}
              onChangePestTarget={form.setPestTarget}
              pestDensity={form.pestDensity}
              onChangePestDensity={form.setPestDensity}
              biocontrolAgentName={form.biocontrolAgentName}
              onChangeBiocontrolAgentName={form.setBiocontrolAgentName}
              biocontrolReleaseRate={form.biocontrolReleaseRate}
              onChangeBiocontrolReleaseRate={form.setBiocontrolReleaseRate}
              compatResult={form.compatResult}
              isCheckingCompat={form.isCheckingCompat}
              prepMaterialId={form.prepMaterialId}
              onSelectPrepMaterial={form.handleSelectPrepMaterial}
              prepQuantity={form.prepQuantity}
              onChangePrepQuantity={form.setPrepQuantity}
              prepUnit={form.prepUnit}
              onChangePrepUnit={form.setPrepUnit}
              prepIsExternal={form.prepIsExternal}
              onChangePrepIsExternal={form.setPrepIsExternal}
              isPlotQuarantined={isPlotQuarantined}
              quarantineSafeDate={quarantineSafeDate}
              quarantineDaysRemaining={quarantineDaysRemaining}
              selectedPlotCode={selectedPlotCode}
              onNavigateHarvests={onNavigateHarvests}
              description={form.description}
              onAppendDescriptionChip={form.handleAppendDescriptionChip}
            />
          )}
        </div>

        <FieldGpsPhotoSection
          activityType={form.activityType}
          requiresGps={form.requiresGps}
          requiresPhoto={form.requiresPhoto}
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

        {/* Thanh Checklist kiểm tra nhanh trước khi bấm Gửi */}
        <div className="pt-1 space-y-2.5">
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center gap-2 text-[11.5px]">
            <span className="font-black text-slate-600 mr-1">Kiểm tra nhanh:</span>
            {form.readinessChecklist.map((chk) => (
              <button
                key={chk.id}
                type="button"
                onClick={() => scrollToTarget(chk.targetId)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold border transition ${
                  chk.done
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : chk.required
                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 cursor-pointer'
                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100 cursor-pointer'
                }`}
              >
                {chk.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-3 h-3 text-amber-600 shrink-0" />
                )}
                <span>{chk.label}</span>
              </button>
            ))}
          </div>

          {form.validationError && (
            <div
              id="field-form-validation-error"
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs flex items-start gap-2.5 shadow-xs"
            >
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="font-semibold leading-relaxed break-words whitespace-normal">
                {form.validationError}
              </div>
            </div>
          )}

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
                  {isProhibited ? 'Không thể lưu (Đang có thuốc BỊ CẤM)' : 'Kiểm tra & Nộp Nhật Ký'}
                </span>
              </>
            )}
          </button>
          <p className="text-center text-[11px] text-slate-500">
            Nhật ký sẽ được lưu an toàn và gửi kỹ thuật viên HTX xác nhận vào sổ VietGAP.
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
        initialBranch={form.conflictModalBranch}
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
