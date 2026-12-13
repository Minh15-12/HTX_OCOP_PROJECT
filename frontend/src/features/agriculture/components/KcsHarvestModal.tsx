import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Scale,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Send,
  Loader2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  FarmPlot,
  HarvestPayload,
  QualityGrade,
  QuickLabResult,
  KcsEvidenceImage,
  HarvestWindowInfo,
} from '@/types/agriculture';
import { useAuthStore } from '@/stores/authStore';
import { fetchHarvestWindow } from '@/services/harvestApi';
import { fetchCropSeasons, CropSeason } from '@/services/cropSeasonApi';
import { KcsGateCheckStep } from './kcs/KcsGateCheckStep';
import { KcsQuickLabStep } from './kcs/KcsQuickLabStep';
import { KcsGradingStep } from './kcs/KcsGradingStep';
import { KcsColdChainStep } from './kcs/KcsColdChainStep';
import { getVietnamDateString } from '@/utils/formatters';

export interface KcsHarvestModalProps {
  isOpen: boolean;
  onClose: () => void;
  plots: FarmPlot[];
  plotId?: string;
  onSubmit: (payload: HarvestPayload) => Promise<void>;
  isSubmitting?: boolean;
}

export const KcsHarvestModal: React.FC<KcsHarvestModalProps> = ({
  isOpen,
  onClose,
  plots,
  plotId: initialPlotId,
  onSubmit,
  isSubmitting = false,
}) => {
  const { user } = useAuthStore();

  const { data: cropSeasons = [] } = useQuery<CropSeason[]>({
    queryKey: ['cropSeasons'],
    queryFn: () => fetchCropSeasons(),
    enabled: isOpen,
  });

  const [plotId, setPlotId] = useState(initialPlotId || (plots[0]?.id ?? ''));
  const [cropSeasonId, setCropSeasonId] = useState('');
  const [harvestDate, setHarvestDate] = useState(() => getVietnamDateString());
  const [weighingSlipCode, setWeighingSlipCode] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [gradeAKg, setGradeAKg] = useState('');
  const [gradeBKg, setGradeBKg] = useState('');
  const [rejectKg, setRejectKg] = useState('0');
  const [qualityGrade, setQualityGrade] = useState<QualityGrade>('GRADE_A');
  const [brixLevel, setBrixLevel] = useState('');
  const [uniformityRate, setUniformityRate] = useState('');
  const [quickLabResult, setQuickLabResult] = useState<QuickLabResult>('LAB_PASSED');
  const [labKitCode, setLabKitCode] = useState('');
  const [residuePpm, setResiduePpm] = useState('');
  const [testerName, setTesterName] = useState(user?.full_name || 'Tổ KCS HTX');
  const [evidenceImages, setEvidenceImages] = useState<KcsEvidenceImage[]>([]);
  const [scaleSlipPhotoUrl, setScaleSlipPhotoUrl] = useState('');

  // Cold Chain & Picking Standards (VietGAP TCVN 11892-1:2017)
  const [harvestRipenessPercent, setHarvestRipenessPercent] = useState('88');
  const [cuttingToolSterilized, setCuttingToolSterilized] = useState(true);
  const [stemLengthCm, setStemLengthCm] = useState('1.5');
  const [crateLayerCount, setCrateLayerCount] = useState('2');
  const [transportDurationHours, setTransportDurationHours] = useState('1.0');
  const [coldStorageTempC, setColdStorageTempC] = useState('11.0');
  const [coldStorageHumidityPercent, setColdStorageHumidityPercent] = useState('92');

  const [harvestWindow, setHarvestWindow] = useState<HarvestWindowInfo | null>(null);
  const [, setIsLoadingWindow] = useState(false);
  const [viewMode, setViewMode] = useState<'ALL_IN_ONE' | 'STAGED'>('ALL_IN_ONE');
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [validationError, setValidationError] = useState<string | null>(null);

  const kitFileInputRef = useRef<HTMLInputElement>(null);
  const brixFileInputRef = useRef<HTMLInputElement>(null);
  const scaleSlipFileInputRef = useRef<HTMLInputElement>(null);

  // Prefer ACTIVE seasons cleanly
  const orderedCropSeasons = useMemo(() => {
    return [...cropSeasons].sort((a, b) => {
      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
      if (a.status !== 'ACTIVE' && b.status === 'ACTIVE') return 1;
      return 0;
    });
  }, [cropSeasons]);

  const wasOpenRef = useRef(false);

  // Sync initial plot & season only when modal opens (never wipe on background refetch)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const targetPlotId = initialPlotId || plots[0]?.id || '';
      setPlotId(targetPlotId);
      const targetPlot = plots.find((p) => p.id === targetPlotId || p.plot_code === targetPlotId);
      const plotSeasonId = (targetPlot as any)?.active_season_id || (targetPlot as any)?.crop_season_id || '';
      const activeDefault = orderedCropSeasons.find((s) => s.status === 'ACTIVE')?.id || orderedCropSeasons[0]?.id || '';
      setCropSeasonId(plotSeasonId || activeDefault);
      setHarvestDate(getVietnamDateString());
      setWeighingSlipCode('');
      setQuantityKg('');
      setGradeAKg('');
      setGradeBKg('');
      setRejectKg('0');
      setQualityGrade('GRADE_A');
      setBrixLevel('');
      setUniformityRate('');
      setQuickLabResult('LAB_PASSED');
      setLabKitCode('');
      setResiduePpm('');
      setTesterName(user?.full_name || 'Tổ KCS HTX');
      setEvidenceImages([]);
      setScaleSlipPhotoUrl('');
      setHarvestRipenessPercent('88');
      setCuttingToolSterilized(true);
      setStemLengthCm('1.5');
      setCrateLayerCount('2');
      setTransportDurationHours('1.0');
      setColdStorageTempC('11.0');
      setColdStorageHumidityPercent('92');
      setHarvestWindow(null);
      setViewMode('ALL_IN_ONE');
      setCurrentStep(1);
      setValidationError(null);
    } else if (isOpen && !plotId && (initialPlotId || plots[0]?.id)) {
      setPlotId(initialPlotId || plots[0].id);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialPlotId, plots, orderedCropSeasons, user, plotId]);

  useEffect(() => {
    if (isOpen && !cropSeasonId && orderedCropSeasons.length > 0) {
      setCropSeasonId(orderedCropSeasons[0].id);
    }
  }, [isOpen, cropSeasonId, orderedCropSeasons]);

  const selectedSeason = useMemo(
    () => orderedCropSeasons.find((s) => s.id === cropSeasonId),
    [orderedCropSeasons, cropSeasonId]
  );

  const eligiblePlots = useMemo(() => {
    if (!selectedSeason?.production_unit_id) return plots;
    const matched = plots.filter((p) => p.production_unit_id === selectedSeason.production_unit_id);
    return matched.length > 0 ? matched : plots;
  }, [plots, selectedSeason]);

  useEffect(() => {
    if (!isOpen || !selectedSeason?.production_unit_id || eligiblePlots.length === 0) return;
    const isCurrentValid = eligiblePlots.some((p) => p.id === plotId || p.plot_code === plotId);
    if (!isCurrentValid) {
      setPlotId(eligiblePlots[0].id);
    }
  }, [isOpen, selectedSeason, eligiblePlots, plotId]);

  const isSeasonClosed = Boolean(
    selectedSeason && (selectedSeason.status === 'COMPLETED' || selectedSeason.status === 'CANCELLED')
  );

  // Current Plot Resolution
  const selectedPlot = useMemo(() => {
    return eligiblePlots.find((p) => p.id === plotId || p.plot_code === plotId) || eligiblePlots[0] || plots[0];
  }, [eligiblePlots, plots, plotId]);

  const isUnderPucReview = (selectedPlot as any)?.production_unit_status === 'UNDER_PUC_REVIEW';

  // Fetch Harvest Window Advisory
  useEffect(() => {
    if (!isOpen || !plotId || !cropSeasonId) {
      setHarvestWindow(null);
      return;
    }
    let isMounted = true;
    const loadWindow = async () => {
      try {
        setIsLoadingWindow(true);
        const res = await fetchHarvestWindow(selectedPlot?.id || plotId, cropSeasonId);
        if (isMounted) setHarvestWindow(res);
      } catch (err) {
        console.error('Lỗi tính cửa sổ thu hoạch:', err);
        if (isMounted) setHarvestWindow(null);
      } finally {
        if (isMounted) setIsLoadingWindow(false);
      }
    };
    loadWindow();
    return () => { isMounted = false; };
  }, [isOpen, plotId, cropSeasonId, selectedPlot]);

  const assignedMemberName = useMemo(() => {
    const rawAssignments = selectedPlot?.assignments;
    if (Array.isArray(rawAssignments) && rawAssignments.length > 0) {
      const first: any = rawAssignments[0];
      return first?.member_name || first?.name || 'Xã viên HTX';
    }
    return 'Xã viên liên kết HTX';
  }, [selectedPlot]);

  const assignedMemberCode = useMemo(() => {
    const rawAssignments = selectedPlot?.assignments;
    if (Array.isArray(rawAssignments) && rawAssignments.length > 0) {
      return rawAssignments[0]?.member_code || '';
    }
    return '';
  }, [selectedPlot]);

  const effectiveSafeDate = (selectedPlot as any)?.safe_harvest_date || (selectedPlot as any)?.quarantine_until;

  // Real-time Gate Check PHI verification
  const isPhiViolated = Boolean(
    effectiveSafeDate && new Date(harvestDate) < new Date(effectiveSafeDate)
  );

  // Mass Balance Calculation
  const totalWeight = parseFloat(quantityKg) || 0;
  const valGradeA = parseFloat(gradeAKg) || 0;
  const valGradeB = parseFloat(gradeBKg) || 0;
  const valReject = parseFloat(rejectKg) || 0;
  const distributedSum = Math.round((valGradeA + valGradeB + valReject) * 100) / 100;
  const massDifference = Math.round((distributedSum - totalWeight) * 100) / 100;
  const isMassBalanced = totalWeight > 0 && massDifference === 0;

  // Auto-distribute standard ratio (85% Grade A / 15% Grade B)
  const handleAutoDistributeStandard = () => {
    if (totalWeight <= 0) return;
    const a = Math.round(totalWeight * 0.85 * 10) / 10;
    const b = Math.round((totalWeight - a) * 10) / 10;
    setGradeAKg(String(a));
    setGradeBKg(String(b));
    setRejectKg('0');
  };

  // Auto-balance remaining quantity to Grade B
  const handleBalanceRemainingToGradeB = () => {
    if (totalWeight <= 0) return;
    const remaining = Math.round((totalWeight - valGradeA - valReject) * 100) / 100;
    setGradeBKg(String(Math.max(0, remaining)));
  };

  // Handle Image Upload
  const handleFileUpload = (type: 'TEST_KIT' | 'BRIX_METER', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64Url = reader.result as string;
      setEvidenceImages((prev) => [
        ...prev.filter((img) => img.type !== type),
        {
          id: `img-${Date.now()}`,
          type,
          url: base64Url,
          caption: type === 'TEST_KIT' ? `Ảnh que test: ${file.name}` : `Ảnh Brix: ${file.name}`,
          uploaded_at: new Date().toISOString(),
        },
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = (type: 'TEST_KIT' | 'BRIX_METER') => {
    setEvidenceImages((prev) => prev.filter((img) => img.type !== type));
  };

  const handleScaleSlipUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setScaleSlipPhotoUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Submit Handler
  const handleSubmit = async () => {
    setValidationError(null);
    if (isSeasonClosed) {
      setValidationError('Không thể ghi nhận thu hoạch cho mùa vụ đã kết thúc hoặc đã hủy.');
      return;
    }
    if (totalWeight <= 0) {
      setValidationError('Tổng sản lượng thu hoạch phải lớn hơn 0 kg.');
      return;
    }
    if (!isMassBalanced) {
      setValidationError('Tổng sản lượng Loại A + Loại B + Hàng loại phải khớp chính xác Tổng sản lượng cân.');
      return;
    }

    const parsedBrix = brixLevel.trim() ? parseFloat(brixLevel) : undefined;
    const parsedUniformity = uniformityRate.trim() ? parseFloat(uniformityRate) : undefined;

    if (parsedBrix !== undefined && (Number.isNaN(parsedBrix) || parsedBrix < 0 || parsedBrix > 40)) {
      setValidationError('Độ ngọt Brix phải nằm trong khoảng 0 - 40°.');
      return;
    }
    if (parsedUniformity !== undefined && (Number.isNaN(parsedUniformity) || parsedUniformity < 0 || parsedUniformity > 100)) {
      setValidationError('Độ đồng đều mẫu quả phải nằm trong khoảng 0% - 100%.');
      return;
    }
    if (
      qualityGrade === 'GRADE_A' &&
      quickLabResult !== 'LAB_REJECTED' &&
      ((parsedBrix !== undefined && parsedBrix < 7.0) ||
        (parsedUniformity !== undefined && parsedUniformity < 90.0))
    ) {
      setValidationError(
        'Hàng Loại A (OCOP/Xuất khẩu) yêu cầu độ ngọt Brix >= 7.0° và độ đồng đều >= 90%. Vui lòng chuyển sang Loại B hoặc kiểm tra lại chỉ số.'
      );
      return;
    }

    const resolvedSeasonId =
      cropSeasonId || (selectedPlot as any)?.active_season_id || (selectedPlot as any)?.crop_season_id || '';
    if (!resolvedSeasonId) {
      setValidationError('Vui lòng chọn Mùa vụ canh tác hợp lệ.');
      return;
    }

    await onSubmit({
      plot_id: selectedPlot?.id || plotId,
      crop_season_id: resolvedSeasonId,
      harvest_date: harvestDate,
      weighing_slip_code: weighingSlipCode.trim() || undefined,
      scale_slip_photo_url: scaleSlipPhotoUrl.trim() || undefined,
      quantity_kg: totalWeight,
      grade_a_kg: valGradeA,
      grade_b_kg: valGradeB,
      reject_kg: valReject,
      rejection_weight_kg: valReject,
      brix_level: parsedBrix,
      uniformity_rate: parsedUniformity,
      quality_grade: quickLabResult === 'LAB_REJECTED' ? 'REJECT' : qualityGrade,
      kcs_status: quickLabResult === 'LAB_PASSED' ? 'PASSED' : 'REJECTED',
      kcs_gate_check: {
        passed: !isPhiViolated,
        phi_checked: true,
        safe_harvest_date: effectiveSafeDate || harvestDate,
        harvest_date: harvestDate,
        note: isPhiViolated ? 'Vi phạm ngày an toàn PHI' : 'Đối soát cổng hợp lệ',
      },
      kcs_quick_lab: {
        test_result: quickLabResult,
        kit_code: labKitCode,
        residue_ppm: parseFloat(residuePpm) || 0,
        tested_at: new Date().toISOString(),
        tester_name: testerName.trim() || 'Tổ KCS HTX',
        evidence_images: evidenceImages,
        note:
          quickLabResult === 'LAB_PASSED'
            ? 'Đạt kiểm nghiệm an toàn dư lượng'
            : 'Phát hiện hoạt chất cấm vượt ngưỡng',
      },
      harvest_ripeness_percent: parseFloat(harvestRipenessPercent) || undefined,
      cutting_tool_sterilized: cuttingToolSterilized,
      stem_length_cm: parseFloat(stemLengthCm) || undefined,
      crate_layer_count: parseInt(crateLayerCount) || undefined,
      transport_duration_hours: parseFloat(transportDurationHours) || undefined,
      cold_storage_temp_c: parseFloat(coldStorageTempC) || undefined,
      cold_storage_humidity_percent: parseFloat(coldStorageHumidityPercent) || undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title={
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full pr-6 gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Ghi Nhận Thu Hoạch & Kiểm Soát KCS 3 Cấp
              </h3>
              <p className="text-[11px] font-semibold text-slate-500">
                Chuẩn hóa GS1 Traceability · VietGAP TCVN 11892-1 · Tiêu chí 2.1 & 3.1 OCOP
              </p>
            </div>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('ALL_IN_ONE')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
                viewMode === 'ALL_IN_ONE'
                  ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Trọn gói (All-in-One)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('STAGED')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all ${
                viewMode === 'STAGED'
                  ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Phân kỳ 4 Bước
            </button>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="text-[11px] text-slate-500 hidden sm:block">
            {isMassBalanced ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Khối lượng phân bổ hợp lệ (100%)
              </span>
            ) : totalWeight > 0 ? (
              <span className="text-rose-600 font-bold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Khối lượng chưa cân bằng (Lệch{' '}
                {Math.abs(massDifference)} kg)
              </span>
            ) : (
              <span>Vui lòng nhập tổng sản lượng thu hoạch</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
              Đóng
            </Button>

            {viewMode === 'STAGED' && currentStep > 1 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentStep((prev) => (prev - 1) as any)}
                disabled={isSubmitting}
              >
                Quay lại
              </Button>
            )}

            {viewMode === 'STAGED' && currentStep < 4 ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setCurrentStep((prev) => (prev + 1) as any)}
                disabled={isPhiViolated && currentStep === 1}
              >
                Bước tiếp theo
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={handleSubmit}
                disabled={
                  isSubmitting ||
                  totalWeight <= 0 ||
                  !isMassBalanced ||
                  isPhiViolated ||
                  isSeasonClosed
                }
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                    Đang lưu KCS...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-1.5" />
                    Xác nhận & Cấp Lô GS1
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {validationError && (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-400 rounded-xl text-xs font-bold text-rose-900 flex items-start gap-2"
          >
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{validationError}</span>
          </div>
        )}

        {isSeasonClosed && (
          <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 font-semibold flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>
              Mùa vụ đã ở trạng thái <strong>{selectedSeason?.status}</strong> — Hệ thống khóa ghi nhận thu hoạch mới.
            </span>
          </div>
        )}

        {isUnderPucReview && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 font-semibold flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Vùng trồng đang ở trạng thái Đánh giá/Treo mã PUC (UNDER_PUC_REVIEW) — Theo quy định BR-FARM-005, sản lượng thu hoạch chỉ phục vụ tiêu thụ nội địa, chưa đủ điều kiện xuất khẩu.
            </span>
          </div>
        )}

        {/* GATE CHECK STATUS BANNER */}
        {isPhiViolated ? (
          <div className="p-3.5 bg-rose-50 border-2 border-rose-500 rounded-2xl text-xs text-rose-900 shadow-sm animate-pulse">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-black text-rose-950 uppercase tracking-wide text-xs">
                  Cảnh Báo Cấp 1: Vi Phạm Thời Gian Cách Ly PHI (Chống Thu Hoạch Sớm)
                </h4>
                <p className="mt-1 leading-relaxed text-rose-900 font-medium">
                  Thửa đất đang trong thời gian cách ly thuốc BVTV đến ngày{' '}
                  <span className="font-mono font-bold underline bg-rose-200/80 px-1 py-0.5 rounded">
                    {effectiveSafeDate}
                  </span>
                  . Lệnh thu hoạch vào ngày <span className="underline font-bold">{harvestDate}</span> vi phạm quy tắc an toàn BR-FARM-001.
                </p>
                <p className="mt-1.5 font-bold text-rose-800 text-[11px]">
                  Hệ thống đã khóa nút Xác nhận. Vui lòng dời ngày thu hoạch sau khi hết thời hạn cách ly!
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3 bg-emerald-50/80 border border-emerald-300 rounded-xl text-xs text-emerald-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="leading-snug">
                <strong>Cấp 1 - Gate Check Hợp Lệ:</strong> Thửa đất đã vượt qua thời hạn cách ly an toàn PHI (hoặc không dùng thuốc BVTV có cách ly).
              </span>
            </div>
            {effectiveSafeDate && (
              <span className="text-[11px] font-mono bg-white px-2 py-0.5 rounded border border-emerald-200 text-emerald-800 font-bold shrink-0 ml-2">
                Hết cách ly: {effectiveSafeDate}
              </span>
            )}
          </div>
        )}

        {/* STEPPER HEADER (IF STAGED MODE) */}
        {viewMode === 'STAGED' && (
          <div className="grid grid-cols-4 gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                currentStep === 1
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px]">1</span>
              <span className="truncate">Cổng PHI & Cân</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                currentStep === 2
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px]">2</span>
              <span className="truncate">Quick Lab Dư lượng</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                currentStep === 3
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px]">3</span>
              <span className="truncate">Grading & Phẩm cấp</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(4)}
              className={`py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                currentStep === 4
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px]">4</span>
              <span className="truncate">Chuỗi Lạnh VietGAP</span>
            </button>
          </div>
        )}

        {/* SECTION 1: CỔNG NÔNG TRƯỜNG & THỬA ĐẤT */}
        {(viewMode === 'ALL_IN_ONE' || currentStep === 1) && (
          <>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                Mùa Vụ Canh Tác <span className="text-rose-500">*</span>
              </label>
              <select
                value={cropSeasonId}
                onChange={(e) => setCropSeasonId(e.target.value)}
                className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none shadow-2xs"
              >
                {orderedCropSeasons.length === 0 ? (
                  <option value="">Đang tải danh sách mùa vụ...</option>
                ) : (
                  orderedCropSeasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.crop}) — {s.status}
                    </option>
                  ))
                )}
              </select>
            </div>
            <KcsGateCheckStep
              plots={eligiblePlots}
              plotId={plotId}
              setPlotId={setPlotId}
              selectedPlot={selectedPlot}
              harvestDate={harvestDate}
              setHarvestDate={setHarvestDate}
              assignedMemberName={assignedMemberName}
              assignedMemberCode={assignedMemberCode}
              effectiveSafeDate={effectiveSafeDate}
              isPhiViolated={isPhiViolated}
              harvestWindow={harvestWindow}
              weighingSlipCode={weighingSlipCode}
              setWeighingSlipCode={setWeighingSlipCode}
              testerName={testerName}
              setTesterName={setTesterName}
              scaleSlipPhotoUrl={scaleSlipPhotoUrl}
              setScaleSlipPhotoUrl={setScaleSlipPhotoUrl}
              scaleSlipFileInputRef={scaleSlipFileInputRef}
              handleScaleSlipUpload={handleScaleSlipUpload}
            />
          </>
        )}

        {/* SECTION 2: CẤP 2 - QUICK LAB */}
        {(viewMode === 'ALL_IN_ONE' || currentStep === 2) && (
          <KcsQuickLabStep
            quickLabResult={quickLabResult}
            setQuickLabResult={setQuickLabResult}
            setQualityGrade={setQualityGrade}
            labKitCode={labKitCode}
            setLabKitCode={setLabKitCode}
            residuePpm={residuePpm}
            setResiduePpm={setResiduePpm}
            evidenceImages={evidenceImages}
            kitFileInputRef={kitFileInputRef}
            handleFileUpload={handleFileUpload}
            handleRemoveImage={handleRemoveImage}
          />
        )}

        {/* SECTION 3: CẤP 3 - GRADING */}
        {(viewMode === 'ALL_IN_ONE' || currentStep === 3) && (
          <KcsGradingStep
            quantityKg={quantityKg}
            setQuantityKg={setQuantityKg}
            gradeAKg={gradeAKg}
            setGradeAKg={setGradeAKg}
            gradeBKg={gradeBKg}
            setGradeBKg={setGradeBKg}
            rejectKg={rejectKg}
            setRejectKg={setRejectKg}
            totalWeight={totalWeight}
            valGradeA={valGradeA}
            valGradeB={valGradeB}
            valReject={valReject}
            distributedSum={distributedSum}
            massDifference={massDifference}
            isMassBalanced={isMassBalanced}
            brixLevel={brixLevel}
            setBrixLevel={setBrixLevel}
            uniformityRate={uniformityRate}
            setUniformityRate={setUniformityRate}
            qualityGrade={qualityGrade}
            setQualityGrade={setQualityGrade}
            quickLabResult={quickLabResult}
            handleAutoDistributeStandard={handleAutoDistributeStandard}
            handleBalanceRemainingToGradeB={handleBalanceRemainingToGradeB}
            evidenceImages={evidenceImages}
            brixFileInputRef={brixFileInputRef}
            handleFileUpload={handleFileUpload}
            handleRemoveImage={handleRemoveImage}
          />
        )}

        {/* SECTION 4: QUY CHUẨN THU HÁI & CHUỖI LẠNH (VIETGAP) */}
        {(viewMode === 'ALL_IN_ONE' || currentStep === 4) && (
          <KcsColdChainStep
            harvestRipenessPercent={harvestRipenessPercent}
            setHarvestRipenessPercent={setHarvestRipenessPercent}
            cuttingToolSterilized={cuttingToolSterilized}
            setCuttingToolSterilized={setCuttingToolSterilized}
            stemLengthCm={stemLengthCm}
            setStemLengthCm={setStemLengthCm}
            crateLayerCount={crateLayerCount}
            setCrateLayerCount={setCrateLayerCount}
            transportDurationHours={transportDurationHours}
            setTransportDurationHours={setTransportDurationHours}
            coldStorageTempC={coldStorageTempC}
            setColdStorageTempC={setColdStorageTempC}
            coldStorageHumidityPercent={coldStorageHumidityPercent}
            setColdStorageHumidityPercent={setColdStorageHumidityPercent}
          />
        )}
      </div>
    </Modal>
  );
};
