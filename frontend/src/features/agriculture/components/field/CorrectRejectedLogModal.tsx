import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, AlertTriangle, RotateCcw, Ban, Save, Loader2, Camera, ZoomIn, MapPin, ArrowDown, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import {
  buildFarmerIssueGuides,
  groupGuidesBySection,
  type CorrectionSectionKey,
  type FarmerIssueGuide,
} from './farmerCorrectionGuides';
import type { FarmingLog, FarmingLogItem } from '@/types/agriculture';
import {
  calculateSafeHarvestDate,
  correctAndResubmitFarmingLog,
  resolveFarmingLogPhotoUrls,
  voidFarmingLog,
} from '@/services/farmingLogApi';
import { inventoryApi } from '@/services/inventoryApi';
import { useToast } from '@/components/ui/ToastNotification';
import { FieldTankMixSection } from './FieldTankMixSection';
import { FieldFertigationSection } from './FieldFertigationSection';
import { FieldActivityDetailSection } from './FieldActivityDetailSection';
import { FieldPhotoLightbox } from './FieldPhotoLightbox';
import {
  formatVietnamDate,
  getActivityFriendlyLabel,
  getActivityIcon,
} from './fieldActivityConfig';
import { compressImage } from '../../utils/imageCompressor';
import { useTankMixCompatibility } from '../../hooks/useTankMixCompatibility';
import { useAuthStore } from '@/stores/authStore';

interface CorrectRejectedLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: FarmingLog | null;
  initialTab?: 'CORRECT' | 'VOID';
  initialFocusSection?: CorrectionSectionKey;
  onSuccess: () => void;
}

export const CorrectRejectedLogModal: React.FC<CorrectRejectedLogModalProps> = ({
  isOpen,
  onClose,
  log,
  initialTab = 'CORRECT',
  initialFocusSection,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const { user } = useAuthStore();
  const isMemberRole = Array.isArray(user?.roles)
    ? user.roles.some((r: any) => (typeof r === 'string' ? r : r?.code) === 'HTX_MEMBER')
    : false;

  const [tab, setTab] = useState<'CORRECT' | 'VOID'>('CORRECT');
  const [activityDate, setActivityDate] = useState('');
  const [description, setDescription] = useState('');
  const [waterVolumeLiters, setWaterVolumeLiters] = useState('');
  const [tankMixItems, setTankMixItems] = useState<FarmingLogItem[]>([]);

  // Trường chuyên biệt cho 8 hoạt động còn lại (Bón phân, Tưới nước, Thăm vườn, Thả thiên địch, Làm đất/Trồng cây)
  const [fertigationMethod, setFertigationMethod] = useState<'DRIP_EMITTER' | 'DRENCH' | 'FOLIAR'>('DRENCH');
  const [materialId, setMaterialId] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [quantityApplied, setQuantityApplied] = useState('');
  const [unit, setUnit] = useState('kg');
  const [isExternalPurchase, setIsExternalPurchase] = useState(false);
  const [ecSolution, setEcSolution] = useState('');
  const [ecDrain, setEcDrain] = useState('');
  const [phSolution, setPhSolution] = useState('');
  const [tankCompositionA, setTankCompositionA] = useState('');
  const [tankCompositionB, setTankCompositionB] = useState('');
  const [pestTarget, setPestTarget] = useState('');
  const [pestDensity, setPestDensity] = useState('');
  const [biocontrolAgentName, setBiocontrolAgentName] = useState('');
  const [biocontrolReleaseRate, setBiocontrolReleaseRate] = useState('');

  const [correctionReason, setCorrectionReason] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [gpsLatitude, setGpsLatitude] = useState<number | null>(null);
  const [gpsLongitude, setGpsLongitude] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsUpdated, setGpsUpdated] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [focusMode, setFocusMode] = useState(true);
  const [showOtherSections, setShowOtherSections] = useState(false);
  const [activeJumpSection, setActiveJumpSection] = useState<CorrectionSectionKey | null>(null);

  const sectionRefs = useRef<Record<CorrectionSectionKey, HTMLDivElement | null>>({
    date: null,
    material: null,
    gps: null,
    photo: null,
  });

  const issueGuides = useMemo(() => (log ? buildFarmerIssueGuides(log) : []), [log]);
  const guidesBySection = useMemo(() => groupGuidesBySection(issueGuides), [issueGuides]);
  const hasTargetedIssues = issueGuides.length > 0;

  const {
    data: warehouseMaterials = [],
    isLoading: loadingMaterials,
    isError: materialsError,
    refetch: refetchMaterials,
  } = useQuery({
    queryKey: ['materials', 'for-correct-log'],
    queryFn: () => inventoryApi.getMaterials(),
    enabled: isOpen,
  });

  useEffect(() => {
    if (log && isOpen) {
      setTab(initialTab);
      setActivityDate(log.activity_date || '');
      setDescription(log.description || '');
      setGpsLatitude(log.gps_latitude ?? null);
      setGpsLongitude(log.gps_longitude ?? null);
      setGpsUpdated(false);
      setGpsFeedback(null);
      setWaterVolumeLiters(log.water_volume_liters ? String(log.water_volume_liters) : '');
      setFertigationMethod((log.fertigation_method as any) || (log.activity_type === 'IRRIGATION' ? 'DRIP_EMITTER' : 'DRENCH'));
      setMaterialId(log.material_id || '');
      setMaterialName(log.material_name || '');
      setQuantityApplied(log.quantity_applied != null ? String(log.quantity_applied) : '');
      setUnit(log.unit || 'kg');
      setIsExternalPurchase(Boolean(log.is_external_purchase));
      setEcSolution(log.ec_solution != null ? String(log.ec_solution) : '');
      setEcDrain(log.ec_drain != null ? String(log.ec_drain) : '');
      setPhSolution(log.ph_solution != null ? String(log.ph_solution) : '');
      setTankCompositionA(
        typeof log.tank_composition?.tank_a === 'string' ? log.tank_composition.tank_a : ''
      );
      setTankCompositionB(
        typeof log.tank_composition?.tank_b === 'string' ? log.tank_composition.tank_b : ''
      );
      setPestTarget(log.pest_target || '');
      setPestDensity(log.pest_density || '');
      setBiocontrolAgentName(log.biocontrol_agent_name || '');
      setBiocontrolReleaseRate(log.biocontrol_release_rate || '');
      setCorrectionReason('');
      setVoidReason('');
      setPhotos(resolveFarmingLogPhotoUrls(log));
      setLightboxIdx(null);
      setErrorMsg(null);
      const initialGuides = buildFarmerIssueGuides(log);
      setFocusMode(initialGuides.length > 0);
      setShowOtherSections(initialGuides.length === 0);
      setActiveJumpSection(initialFocusSection || initialGuides[0]?.section || null);
      setTankMixItems(
        log.items && log.items.length > 0
          ? log.items.map((it) => ({ ...it }))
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
              },
            ]
          : []
      );
    }
  }, [log, isOpen, initialTab, initialFocusSection]);

  useEffect(() => {
    if (!isOpen || !log || tab !== 'CORRECT') return;
    const target = initialFocusSection || issueGuides[0]?.section;
    if (!target) return;
    const timer = window.setTimeout(() => {
      sectionRefs.current[target]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen, log, tab, initialFocusSection, issueGuides]);

  const jumpToSection = (section: CorrectionSectionKey) => {
    const sectionHasIssue = guidesBySection[section].length > 0;
    if (!sectionHasIssue) {
      setShowOtherSections(true);
    }
    setActiveJumpSection(section);
    window.setTimeout(() => {
      sectionRefs.current[section]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const renderSectionBadge = (guides: FarmerIssueGuide[]) => {
    if (guides.length === 0) return null;
    const isFail = guides.some((g) => g.severity === 'FAIL');
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
          isFail
            ? 'bg-rose-600 text-white border-rose-700'
            : 'bg-amber-200 text-amber-950 border-amber-300'
        }`}
      >
        <span>{isFail ? 'Cần sửa chỗ này' : 'Cần kiểm tra'}</span>
      </span>
    );
  };

  const sectionWrapperClass = (section: CorrectionSectionKey): string => {
    const guides = guidesBySection[section];
    const isFocused = activeJumpSection === section;
    if (guides.some((g) => g.severity === 'FAIL')) {
      return `rounded-2xl p-3 border-2 border-rose-400 bg-rose-50/40 space-y-2 transition ${isFocused ? 'ring-2 ring-rose-300' : ''}`;
    }
    if (guides.length > 0) {
      return `rounded-2xl p-3 border-2 border-amber-300 bg-amber-50/40 space-y-2 transition ${isFocused ? 'ring-2 ring-amber-200' : ''}`;
    }
    return 'space-y-2';
  };

  const isSectionVisible = (section: CorrectionSectionKey): boolean => {
    if (!hasTargetedIssues || !focusMode || showOtherSections) return true;
    return guidesBySection[section].length > 0;
  };

  const actType = log?.activity_type || 'CARE';
  const isSprayMode = actType === 'SPRAYING' || tankMixItems.length > 0;
  const isFertMode = !isSprayMode && (actType === 'FERTILIZATION' || actType === 'FERTILIZING');
  const isOtherDetailMode = !isSprayMode && !isFertMode;

  const { compatResult, isCheckingCompat, catalogIngredients } = useTankMixCompatibility({
    enabled: Boolean(isOpen && log && (isSprayMode || actType === 'BIOCONTROL') && tab === 'CORRECT'),
    plotId: log?.plot_id,
    activityDate,
    activityType: actType,
    items: isSprayMode ? tankMixItems : [],
  });

  if (!isOpen || !log) return null;

  const maxPhiDays = tankMixItems.reduce(
    (max, it) => Math.max(max, Number(it.phi_days) || 0),
    Number(log.phi_days || 0)
  );
  const effectivePhi = Math.max(maxPhiDays, compatResult?.max_phi_days || 0);
  const safeHarvestDate = calculateSafeHarvestDate(activityDate, effectivePhi);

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

  const handleCorrectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (correctionReason.trim().length < 5) {
      setErrorMsg('Vui lòng nhập lý do chỉnh sửa & giải trình (tối thiểu 5 ký tự).');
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
      await correctAndResubmitFarmingLog(log.id, {
        activity_date: activityDate,
        description,
        water_volume_liters: waterVolumeLiters ? parseFloat(waterVolumeLiters) : undefined,
        phi_days: effectivePhi,
        items: isSprayMode ? tankMixItems : undefined,
        ...(isFertMode || actType === 'IRRIGATION' ? { fertigation_method: fertigationMethod } : {}),
        ...(isFertMode || actType === 'LAND_PREPARATION' || actType === 'PLANTING'
          ? {
              material_id: materialId || undefined,
              material_name: materialName || undefined,
              quantity_applied: quantityApplied ? parseFloat(quantityApplied) : undefined,
              unit: unit || undefined,
              is_external_purchase: isExternalPurchase,
            }
          : {}),
        ...(isFertMode
          ? {
              ec_solution: ecSolution ? parseFloat(ecSolution) : undefined,
              ec_drain: ecDrain ? parseFloat(ecDrain) : undefined,
              ph_solution: phSolution ? parseFloat(phSolution) : undefined,
              tank_composition: tankComposition,
            }
          : {}),
        ...(actType === 'IPM_SCOUTING'
          ? {
              pest_target: pestTarget.trim() || undefined,
              pest_density: pestDensity.trim() || undefined,
            }
          : {}),
        ...(actType === 'BIOCONTROL'
          ? {
              biocontrol_agent_name: biocontrolAgentName.trim() || undefined,
              biocontrol_release_rate: biocontrolReleaseRate.trim() || undefined,
            }
          : {}),
        attachment_reference: photos.length > 0 ? photos : undefined,
        ...(gpsUpdated && gpsLatitude !== null && gpsLongitude !== null
          ? { gps_latitude: gpsLatitude, gps_longitude: gpsLongitude }
          : {}),
        correction_reason: correctionReason.trim(),
      });
      showToast('Đã lưu phiên bản giải trình và gửi lại ban ICS kiểm tra!', 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể lưu bản chỉnh sửa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (voidReason.trim().length < 5) {
      setErrorMsg('Vui lòng nhập lý do hủy bản ghi nhầm lẫn (tối thiểu 5 ký tự).');
      return;
    }
    try {
      setSubmitting(true);
      await voidFarmingLog(log.id, voidReason.trim());
      showToast('Đã đánh dấu hủy bản ghi (VOIDED) và bảo toàn chuỗi kiểm toán.', 'success');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không thể hủy bản ghi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black">Sửa Phiếu Nhật Ký Bị Trả Về</h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Thửa <span className="font-mono font-bold text-emerald-300">{log.plot_code}</span> &bull;{' '}
              {getActivityIcon(actType)} {getActivityFriendlyLabel(actType)} &bull; Ngày {formatVietnamDate(log.activity_date)} &bull; Lần sửa: {log.revision_count || 0}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setTab('CORRECT')}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === 'CORRECT' ? 'border-emerald-600 text-emerald-800 bg-white' : 'border-transparent text-slate-500'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sửa &amp; gửi lại</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('VOID')}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === 'VOID' ? 'border-rose-600 text-rose-800 bg-white' : 'border-transparent text-slate-500'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>Hủy phiếu ghi nhầm / trùng</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {(log.rejection_reason || issueGuides.length > 0) && tab === 'CORRECT' && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-2.5">
              {log.rejection_reason && (
                <div>
                  <strong className="block text-[11px] uppercase text-rose-700">Ghi chú của Kỹ sư:</strong>
                  <p className="font-semibold mt-0.5 break-words whitespace-normal">{log.rejection_reason}</p>
                </div>
              )}

              {issueGuides.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-rose-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[11px] font-black text-rose-900">
                      Cần sửa đúng chỗ nào ({issueGuides.length} mục):
                    </strong>
                    <button
                      type="button"
                      onClick={() => {
                        const nextFocus = !focusMode;
                        setFocusMode(nextFocus);
                        setShowOtherSections(!nextFocus);
                      }}
                      className="text-[10.5px] font-bold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-300 px-2.5 py-1 rounded-lg cursor-pointer"
                    >
                      {focusMode && !showOtherSections ? 'Hiện đầy đủ tất cả mục' : 'Chế độ sửa gọn'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {issueGuides.map((g) => (
                      <div
                        key={g.code}
                        className={`p-2.5 rounded-xl border bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          g.severity === 'FAIL' ? 'border-rose-300' : 'border-amber-300'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-black text-[11.5px] flex items-center gap-1.5 flex-wrap">
                            <span>{g.emoji}</span>
                            <span>{g.title}</span>
                            {!g.farmerCanFix && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[9.5px] font-bold">
                                Việc của HTX / Thủ kho
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-700 leading-snug break-words whitespace-normal">
                            {g.instruction}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => jumpToSection(g.section)}
                          className={`shrink-0 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-black border cursor-pointer transition ${
                            g.severity === 'FAIL'
                              ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
                              : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300'
                          }`}
                        >
                          <span>{g.jumpLabel}</span>
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'CORRECT' ? (
            <form onSubmit={handleCorrectSubmit} className="space-y-4">
              {hasTargetedIssues && focusMode && (
                <button
                  type="button"
                  onClick={() => setShowOtherSections((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-900 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {showOtherSections
                        ? 'Thu gọn các mục đã đúng (chỉ hiện chỗ cần sửa)'
                        : 'Đang mở đúng chỗ cần sửa — bấm để xem thêm các mục khác'}
                    </span>
                  </span>
                  {showOtherSections ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              )}

              {isSectionVisible('date') && (
                <div
                  ref={(el) => {
                    sectionRefs.current.date = el;
                  }}
                  className={sectionWrapperClass('date')}
                >
                  {guidesBySection.date.length > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-800">📅 Ngày làm &amp; Ghi chú</span>
                      {renderSectionBadge(guidesBySection.date)}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Ngày thực hiện</label>
                      <input
                        type="date"
                        value={activityDate}
                        onChange={(e) => setActivityDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Ghi chú công việc</label>
                      <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {isSectionVisible('material') && (isSprayMode || isFertMode || isOtherDetailMode) && (
                <div
                  ref={(el) => {
                    sectionRefs.current.material = el;
                  }}
                  className={sectionWrapperClass('material')}
                >
                  {guidesBySection.material.length > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-800">⚖️ Thuốc / Vật tư &amp; Liều lượng</span>
                      {renderSectionBadge(guidesBySection.material)}
                    </div>
                  )}

                  {isSprayMode && (
                <FieldTankMixSection
                  tankMixItems={tankMixItems}
                  warehouseMaterials={warehouseMaterials}
                  materialsLoading={loadingMaterials}
                  materialsError={materialsError}
                  onRetryMaterials={() => void refetchMaterials()}
                  catalogIngredients={catalogIngredients}
                  maxPhiDays={effectivePhi}
                  safeHarvestDate={safeHarvestDate}
                  waterVolumeLiters={waterVolumeLiters}
                  onChangeWaterVolumeLiters={setWaterVolumeLiters}
                  compatibilityResult={compatResult}
                  isCheckingCompatibility={isCheckingCompat}
                  isMemberRole={isMemberRole}
                  onAddItem={() =>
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
                      },
                    ])
                  }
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
                  activityType={actType}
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
                </div>
              )}

              {/* Tọa độ GPS thực địa: cho phép lấy lại khi bị từ chối vì thiếu GPS / lệch ranh giới thửa */}
              {isSectionVisible('gps') && (
              <div
                ref={(el) => {
                  sectionRefs.current.gps = el;
                }}
                className={
                  guidesBySection.gps.length > 0
                    ? sectionWrapperClass('gps')
                    : 'p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 inline-flex items-center gap-1.5 flex-wrap">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Vị trí GPS tại ruộng</span>
                    {renderSectionBadge(guidesBySection.gps)}
                    {gpsUpdated && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9.5px] font-black">
                        Sẽ cập nhật
                      </span>
                    )}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {log.plot_geofence?.center_lat != null && log.plot_geofence?.center_lng != null && (
                      <button
                        type="button"
                        onClick={() => {
                          setGpsLatitude(Number(log.plot_geofence!.center_lat));
                          setGpsLongitude(Number(log.plot_geofence!.center_lng));
                          setGpsUpdated(true);
                          setGpsFeedback(`Đã lấy tọa độ tâm thửa ${log.plot_code || ''}. Hệ thống sẽ tính lại khoảng cách ranh giới khi lưu.`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 text-slate-500" />
                        <span>Dùng GPS thửa {log.plot_code || ''}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={gpsLoading}
                      onClick={() => {
                        if (!navigator.geolocation) {
                          setGpsFeedback('Trình duyệt/thiết bị không hỗ trợ GPS. Vui lòng dùng nút "Dùng GPS thửa" hoặc kiểm tra quyền vị trí.');
                          return;
                        }
                        setGpsLoading(true);
                        setGpsFeedback(null);
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setGpsLatitude(Number(pos.coords.latitude.toFixed(6)));
                            setGpsLongitude(Number(pos.coords.longitude.toFixed(6)));
                            setGpsUpdated(true);
                            setGpsLoading(false);
                            setGpsFeedback(`Đã lấy tọa độ mới (±${Math.round(pos.coords.accuracy)}m). Hệ thống sẽ tự kiểm tra lại ranh giới khi lưu.`);
                          },
                          () => {
                            setGpsLoading(false);
                            setGpsFeedback('Không lấy được vị trí GPS (hãy bật quyền định vị trên thiết bị hoặc dùng GPS thửa).');
                          },
                          { enableHighAccuracy: true, timeout: 10000 }
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {gpsLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <MapPin className="w-3 h-3" />}
                      <span>{gpsLatitude !== null ? 'Lấy lại tọa độ GPS' : 'Lấy tọa độ tại ruộng'}</span>
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-600 font-mono flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>
                    {gpsLatitude !== null && gpsLongitude !== null
                      ? `Tọa độ: ${gpsLatitude.toFixed(5)}, ${gpsLongitude.toFixed(5)}`
                      : 'Chưa có tọa độ GPS'}
                  </span>
                  {!gpsUpdated && log.gps_distance_to_edge_meters != null && (
                    <span className={log.gps_distance_to_edge_meters > 50 ? 'text-rose-700 font-sans font-bold' : 'text-emerald-700 font-sans font-bold'}>
                      Cách mép thửa (cũ): {Number(log.gps_distance_to_edge_meters).toFixed(1)}m
                    </span>
                  )}
                </div>
                {gpsFeedback && (
                  <p className="text-[10.5px] font-semibold text-emerald-800">{gpsFeedback}</p>
                )}
              </div>
              )}

              {/* Ảnh hiện trường: xem phóng to ảnh cũ hoặc chụp bổ sung/thay ảnh mới */}
              {isSectionVisible('photo') && (
              <div
                ref={(el) => {
                  sectionRefs.current.photo = el;
                }}
                className={
                  guidesBySection.photo.length > 0
                    ? sectionWrapperClass('photo')
                    : 'p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 inline-flex items-center gap-1.5 flex-wrap">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Ảnh hiện trường đính kèm ({photos.length})</span>
                    {renderSectionBadge(guidesBySection.photo)}
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{isCompressingPhoto ? 'Đang xử lý ảnh...' : 'Chụp / Thêm ảnh mới'}</span>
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
                          const compressed = await compressImage(file, 800, 800, 0.75);
                          setPhotos((prev) => [...prev, compressed]);
                        } catch {
                          showToast('Lỗi khi xử lý ảnh mới. Vui lòng thử lại!', 'error');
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
                      <div
                        key={idx}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-300 hover:border-emerald-500 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxIdx(idx)}
                          aria-label={`Phóng to ảnh phiếu sửa ${idx + 1}`}
                          className="w-full h-full block cursor-zoom-in relative"
                        >
                          <img src={src} alt={`Ảnh phiếu ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5">
                            <ZoomIn className="w-2.5 h-2.5" />
                            <span>Xem</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Xóa ảnh phiếu ${idx + 1}`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center text-[10px] cursor-pointer"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Chưa có ảnh đính kèm. Nếu kỹ sư báo ảnh mờ, hãy bấm &quot;Chụp / Thêm ảnh mới&quot;.
                  </p>
                )}
              </div>
              )}

              <div>
                <label className="block text-[11px] font-black text-emerald-900 mb-1.5">
                  Bà con ghi ngắn đã sửa gì (gửi lại Kỹ sư kiểm tra) *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    'Ghi nhầm liều lượng / đơn vị, đã chỉnh đúng theo vỏ bao',
                    'Đã tách 2 thuốc thành 2 lần phun riêng biệt',
                    'Đã lấy lại đúng vị trí GPS tại ruộng',
                    'Ghi nhầm ngày thực hiện, đã chỉnh đúng ngày làm',
                    'Đã chụp lại ảnh mới rõ nét ngoài vườn',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCorrectionReason(preset)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold transition cursor-pointer text-left"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Hoặc bấm chọn nhanh gợi ý phía trên rồi sửa lại theo thực tế..."
                  className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 py-2 text-xs font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer">
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting || compatResult?.overall_severity === 'PROHIBITED'}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Lưu &amp; Gửi Lại Cho Kỹ Sư</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVoidSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed">
                <strong>Lưu lịch sử rõ ràng:</strong> Phiếu cũ vẫn được giữ trong sổ với trạng thái{' '}
                <strong className="text-rose-700">Đã hủy</strong> để dễ đối chiếu, nhưng sẽ không còn tính vào ngày cách ly hay lượng thuốc đã dùng.
              </div>
              <div>
                <label className="block text-[11px] font-black text-rose-900 mb-1.5">
                  Lý do hủy phiếu ghi nhầm / trùng (bắt buộc) *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    'Bấm gửi trùng 2 lần liên tiếp lúc mất sóng 4G',
                    'Chọn nhầm thửa đất khác khi ghi chép',
                    'Không có đợt phun/chăm sóc này trong thực tế',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setVoidReason(preset)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 text-[11px] font-bold transition cursor-pointer text-left"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Hoặc bấm chọn nhanh gợi ý phía trên..."
                  className="w-full rounded-xl border border-rose-300 bg-rose-50/30 px-3 py-2 text-xs font-medium"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer">
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
                  <span>Xác Nhận Hủy Phiếu</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <FieldPhotoLightbox
        photos={photos}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={(nextIdx) => setLightboxIdx(nextIdx)}
        onDeletePhoto={(idx) => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
        title="Ảnh hiện trường của nhật ký cần sửa"
      />
    </div>
  );
};
