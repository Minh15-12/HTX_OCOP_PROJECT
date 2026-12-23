import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Star, Award, AlertCircle, Layers } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { DEFAULT_SUGGESTED_SCORES } from '../data/ocopQd148Data';
import {
  buildCriteriaGroupsFromDossier,
  buildStarRulesFromVersion,
  calculateDynamicOcopScores,
} from '../utils/dynamicCriteriaHelper';
import { UploadedEvidence, WizardFormData } from '../components/wizard/wizardTypes';
import { WizardStepper } from '../components/wizard/WizardStepper';
import { WizardGeneralStep } from '../components/wizard/WizardGeneralStep';
import { WizardProductStep } from '../components/wizard/WizardProductStep';
import { WizardEvidencesStep } from '../components/wizard/WizardEvidencesStep';
import { WizardCriteriaStep } from '../components/wizard/WizardCriteriaStep';
import { WizardConfirmStep } from '../components/wizard/WizardConfirmStep';
import { WizardSuccessStep } from '../components/wizard/WizardSuccessStep';
import { tokenStorage } from '@/services/tokenStorage';
import { ocopServiceFull } from '@/services/ocopService';
import { apiClient } from '@/services/apiClient';
import {
  extractVersionList,
  findMatchingVersionForGroup,
  pickDefaultVersionId,
  selectIssuableVersions,
} from '../utils/criteriaVersionSelection';
import { inferProductGroupCodeFromText, normalizeProductGroupCode } from '../utils/productGroupCode';

export const CreateDossierWizardPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const incomingProduct = (location.state as any)?.product;
  const incomingRegistrationType =
    (location.state as any)?.registrationType ||
    (incomingProduct?.ocop_status === 'EXPIRED_RENEWAL'
      ? 'RE_EVALUATION'
      : incomingProduct?.ocop_status === 'CERTIFIED'
      ? 'UPGRADE'
      : 'FIRST_TIME');

  const incomingPackaging =
    typeof incomingProduct?.specification === 'string'
      ? incomingProduct.specification
      : incomingProduct?.specification?.packaging ||
        incomingProduct?.specification?.package ||
        '';

  const incomingStar =
    incomingProduct?.star_rating && incomingProduct.star_rating >= 3
      ? String(Math.min(5, incomingProduct.star_rating + 1))
      : '4';

  const incomingQuality =
    incomingProduct?.standard_applied ||
    incomingProduct?.quality_information?.standard_applied ||
    '';

  const { activeCooperative } = useTenantContextStore();
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();
  const user = tokenStorage.getUser();

  // Clean Initial Form State pre-populated with incoming product if available
  const [formData, setFormData] = useState<WizardFormData>({
    dossierCode: `HS-OCOP-${currentYear}-${Date.now().toString().slice(-4)}`,
    evalYear: String(currentYear),
    evalBatch: `Đợt 1 (${currentYear})`,
    createdDate: new Date().toLocaleDateString('vi-VN'),
    status: 'Lưu nháp',
    evalLevel: 'Cấp tỉnh',
    creatorName: user?.full_name || '',
    creatorRole: (user?.roles?.[0]?.display_name || user?.roles?.[0]?.name || (typeof user?.roles?.[0] === 'string' ? user?.roles?.[0] : '')) || 'Cán bộ phụ trách OCOP',
    creatorPhone: (user as any)?.phone_number || (user as any)?.phone || '',

    subjectName: activeCooperative?.legal_name || '',
    subjectCode: activeCooperative?.cooperative_code || (activeCooperative as any)?.tax_code || '',
    subjectType: 'Hợp tác xã',
    address: activeCooperative?.address || '',
    phone: activeCooperative?.phone_number || activeCooperative?.phone || activeCooperative?.contact_phone || '',
    email: activeCooperative?.email || '',

    repName: (activeCooperative as any)?.representative_name || (activeCooperative as any)?.director_name || '',
    repRole: (activeCooperative as any)?.representative_title || 'Chủ tịch HĐQT kiêm Giám đốc',
    repPhone: activeCooperative?.phone_number || activeCooperative?.phone || '',
    repEmail: activeCooperative?.email || '',

    memberCount: (activeCooperative as any)?.total_members_count != null ? String((activeCooperative as any).total_members_count) : '',
    laborCount: (activeCooperative as any)?.labor_count != null ? String((activeCooperative as any).labor_count) : '',
    establishedDate: (activeCooperative as any)?.established_date || '',
    notes: incomingProduct?.product_story ? `Câu chuyện sản phẩm: ${incomingProduct.product_story}` : '',

    selectedProductId: incomingProduct?.id || '',
    productName: incomingProduct?.product_name || '',
    productCode: incomingProduct?.product_code || '',
    productGroupCode: incomingProduct?.product_group_code || '',
    category: incomingProduct?.category || 'Thực phẩm (Rau củ quả, lương thực, thịt trứng, thủy sản, đồ ăn nhanh)',
    subCategory: incomingProduct?.specification?.sub_category || incomingProduct?.sub_category || 'Rau, củ, quả, hạt tươi',
    rawLocation: incomingProduct?.puc_code || incomingProduct?.farm_plot_name || '',
    area: '',
    yield: '',

    // Trường chuẩn bổ sung theo Biểu số 01 & Biểu số 02 (QĐ 148/QĐ-TTg)
    registrationType: incomingRegistrationType,
    targetStar: incomingStar,
    packagingSpec: incomingPackaging,
    qualityStandard: incomingQuality,
    brandName: incomingProduct?.brand || '',
    gtinCode: incomingProduct?.gtin_barcode || '',
    productStorySummary: incomingProduct?.product_story || '',
  });

  // FE-03: chỉ cho chọn phiên bản bộ tiêu chí đang phát hành (loại DRAFT / ARCHIVED)
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const {
    data: versionsRes,
    isLoading: versionsLoading,
    isError: versionsError,
    refetch: refetchVersions,
  } = useQuery({
    queryKey: ['ocop-criteria-versions-issuable'],
    queryFn: async () => {
      const res: any = await apiClient.get('/ocop/criteria-versions', { params: { per_page: 100 } });
      return res;
    },
  });
  const issuableVersions = useMemo(
    () => selectIssuableVersions(extractVersionList(versionsRes)),
    [versionsRes]
  );
  const noIssuableVersion = !versionsLoading && !versionsError && issuableVersions.length === 0;
  const selectedVersion = issuableVersions.find((v) => v.id === selectedVersionId);
  const inferredProductGroupCode = useMemo(
    () =>
      normalizeProductGroupCode(formData.productGroupCode) ||
      inferProductGroupCodeFromText(formData.subCategory),
    [formData.productGroupCode, formData.subCategory]
  );
  const selectedVersionGroupCode = useMemo(
    () => normalizeProductGroupCode(selectedVersion?.product_group_code),
    [selectedVersion?.product_group_code]
  );
  const matchingVersionForProduct = useMemo(
    () => findMatchingVersionForGroup(issuableVersions, inferredProductGroupCode),
    [issuableVersions, inferredProductGroupCode]
  );
  const isVersionProductMismatch = Boolean(
    inferredProductGroupCode &&
      selectedVersionGroupCode &&
      inferredProductGroupCode !== selectedVersionGroupCode
  );

  useEffect(() => {
    setSelectedVersionId((prev) =>
      pickDefaultVersionId(issuableVersions, prev, inferredProductGroupCode)
    );
  }, [issuableVersions, inferredProductGroupCode]);

  useEffect(() => {
    if (selectedVersionId && formData.criteriaVersionId !== selectedVersionId) {
      setFormData((prev) => ({ ...prev, criteriaVersionId: selectedVersionId }));
    }
  }, [selectedVersionId, formData.criteriaVersionId]);

  const { data: selectedVersionDetail } = useQuery({
    queryKey: ['criteria-version-detail', selectedVersionId],
    enabled: Boolean(selectedVersionId),
    queryFn: async () => {
      const res: any = await apiClient.get(`/ocop/criteria-versions/${selectedVersionId}`);
      return res?.data || res;
    },
  });

  const criteriaGroups = useMemo(
    () => buildCriteriaGroupsFromDossier(selectedVersionDetail),
    [selectedVersionDetail]
  );

  // Empty Evidences & Scores State (Truthful Initial Data State)
  const [evidences, setEvidences] = useState<UploadedEvidence[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [smartAppliedNotification, setSmartAppliedNotification] = useState<string | null>(null);

  // Khi đổi phiên bản tiêu chí, loại bỏ mã không còn tồn tại và giới hạn điểm theo maxScore mới
  useEffect(() => {
    if (!selectedVersionDetail?.groups) return;
    const maxMap = new Map<string, number>();
    criteriaGroups.forEach((g) => g.indicators.forEach((ind) => maxMap.set(ind.code, ind.maxScore)));
    setScores((prev) => {
      const next: Record<string, number> = {};
      let changed = false;
      Object.entries(prev).forEach(([code, val]) => {
        const max = maxMap.get(code);
        if (max === undefined) {
          changed = true;
          return;
        }
        const clamped = Math.min(Math.max(val, 0), max);
        if (clamped !== val) changed = true;
        next[code] = clamped;
      });
      return changed ? next : prev;
    });
  }, [selectedVersionDetail, criteriaGroups]);

  // Evidence map for score calculator
  const evidenceCountMap: Record<string, number> = {};
  evidences.forEach((ev) => {
    evidenceCountMap[ev.criterionCode] = (evidenceCountMap[ev.criterionCode] || 0) + 1;
  });

  // Real-time calculation theo cây tiêu chí và ngưỡng phân sao thật của phiên bản đã chọn
  const versionStarRules = useMemo(
    () => buildStarRulesFromVersion(selectedVersionDetail),
    [selectedVersionDetail]
  );

  const calculation = useMemo(
    () => calculateDynamicOcopScores(criteriaGroups, scores, evidenceCountMap, versionStarRules),
    [criteriaGroups, scores, evidences, versionStarRules]
  );

  const steps = [
    { num: 1, title: 'Thông tin chung' },
    { num: 2, title: 'Sản phẩm OCOP' },
    { num: 3, title: 'Hồ sơ minh chứng' },
    { num: 4, title: 'Tiêu chí đánh giá' },
    { num: 5, title: 'Xác nhận hồ sơ' },
    { num: 6, title: 'Gửi đánh giá' },
  ];

  const handleApplyAllSmartSuggestions = () => {
    const nextScores: Record<string, number> = {};
    criteriaGroups.forEach((group) => {
      group.indicators.forEach((ind) => {
        const defaultSuggested = DEFAULT_SUGGESTED_SCORES[ind.code];
        const rawScore =
          defaultSuggested !== undefined ? Math.min(defaultSuggested, ind.maxScore) : ind.maxScore;
        nextScores[ind.code] = Number(Math.max(0, rawScore).toFixed(1));
      });
    });
    const nextCalc = calculateDynamicOcopScores(criteriaGroups, nextScores, evidenceCountMap, versionStarRules);
    setScores(nextScores);
    setSmartAppliedNotification(
      `Đã áp dụng mức điểm gợi ý theo phiên bản [${selectedVersion?.version_code || 'OCOP'}] cho ${
        activeCooperative?.legal_name || 'HTX'
      } (Tổng: ${nextCalc.totalScore.toFixed(1)}đ - ${nextCalc.starLabel})!`
    );
    setTimeout(() => {
      setSmartAppliedNotification(null);
    }, 5000);
  };

  const handleAddEvidence = (newEv: UploadedEvidence | UploadedEvidence[]) => {
    const toAdd = Array.isArray(newEv) ? newEv : [newEv];
    setEvidences((prev) => [...toAdd, ...prev]);
  };

  const handleDeleteEvidence = (id: string) => {
    setEvidences(evidences.filter((e) => e.id !== id));
  };

  // Thực thi lưu hồ sơ thật vào cơ sở dữ liệu PostgreSQL
  const handleSubmitDossier = async () => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);

      // 1. Xác định Product ID bắt buộc (từ Sản phẩm đã chọn hoặc vừa tạo mới ở Bước 2)
      const targetProductId = (formData as any).selectedProductId || incomingProduct?.id;
      if (!targetProductId) {
        throw new Error('Vui lòng chọn một Sản phẩm OCOP có sẵn hoặc tạo mới sản phẩm ở Bước 2 trước khi lập hồ sơ.');
      }

      // 2. Phiên bản bộ tiêu chí do người dùng chọn (chỉ gồm bản đang phát hành)
      const targetCriteriaVersionId = selectedVersion?.id;
      if (!targetCriteriaVersionId) {
        throw new Error('Chưa có phiên bản bộ tiêu chí đang phát hành để lập hồ sơ. Vui lòng liên hệ quản trị bộ tiêu chí.');
      }

      const targetStarNum = Number((formData as any).targetStar) || (calculation.starRating >= 3 ? calculation.starRating : 4);
      const evalLevelCode = targetStarNum >= 5 ? 'NATIONAL' : 'PROVINCE';

      // 3. Tạo hồ sơ mới trong PostgreSQL (kèm thông tin Vùng nguyên liệu & tùy chọn đồng bộ về Sản phẩm gốc)
      const newDossier = await ocopServiceFull.createDossier({
        product_id: targetProductId,
        criteria_version_id: targetCriteriaVersionId,
        target_star: targetStarNum as any,
        eval_year: Number(formData.evalYear) || currentYear,
        eval_batch: formData.evalBatch,
        eval_level: evalLevelCode,
        raw_material_info: {
          location_text: formData.rawLocation || undefined,
          area_ha: formData.area || undefined,
          annual_yield: formData.yield || undefined,
          plot_ids: formData.selectedPlotIds || [],
          production_unit_ids: formData.selectedProductionUnitIds || [],
          sync_to_product: Boolean(
            (formData.syncPlotsToProduct ?? true) &&
              ((formData.selectedPlotIds?.length || 0) > 0 || (formData.selectedProductionUnitIds?.length || 0) > 0)
          ),
        },
      } as any);

      // 4. Trích xuất minh chứng nội bộ HTX nếu người dùng đã chọn ở Bước 3
      const autoExtractedTypes = Array.from(
        new Set(
          evidences
            .filter((e) => e.sourceType === 'AUTO_EXTRACTED' && e.extractedType)
            .map((e) => e.extractedType!)
        )
      );
      if (autoExtractedTypes.length > 0) {
        const plotIds = Array.isArray(formData.selectedPlots)
          ? formData.selectedPlots.map((p: any) => p.id).filter(Boolean)
          : (formData.selectedPlotIds || []).filter(Boolean);
        const yearTrim = (formData.evalYear || '').trim();
        const hasValidYear = /^\d{4}$/.test(yearTrim);

        await apiClient.post(`/ocop/applications/${newDossier.id}/extract-evidence`, {
          extraction_types: autoExtractedTypes,
          plot_ids: plotIds.length > 0 ? plotIds : undefined,
          crop_season_id: formData.extractCropSeasonId || undefined,
          date_from: formData.extractDateFrom || (hasValidYear ? `${yearTrim}-01-01` : undefined),
          date_to: formData.extractDateTo || (hasValidYear ? `${yearTrim}-12-31` : undefined),
        });
      }

      // 5. Upload các tệp minh chứng thủ công & Đính kèm từ Kho số ở Bước 3
      for (const ev of evidences) {
        if (ev.file instanceof File) {
          const evForm = new FormData();
          evForm.append('file', ev.file);
          evForm.append('title', ev.title || 'Minh chứng đính kèm');
          evForm.append('evidence_type', 'OTHER');
          evForm.append('application_id', newDossier.id);
          const evRes: any = await apiClient.post(`/ocop/applications/${newDossier.id}/evidences`, evForm, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          const createdEvId = evRes.data?.data?.id || evRes.data?.id;
          if (createdEvId && ev.criterionCode) {
            await apiClient.post(`/ocop/evidences/${createdEvId}/links`, {
              indicator_id: ev.criterionCode,
            });
          }
        } else if (ev.sourceType === 'VAULT_PICK' && ev.id) {
          await ocopServiceFull.attachVaultEvidence(newDossier.id, {
            evidence_id: ev.id,
            indicator_id: ev.criterionCode || undefined,
          });
        }
      }

      // 6. Lưu từng chỉ tiêu đã chấm vào self-assessments (lọc và giới hạn theo đúng cây phiên bản đã chọn)
      const indicatorMaxMap = new Map<string, number>();
      criteriaGroups.forEach((g) => g.indicators.forEach((ind) => indicatorMaxMap.set(ind.code, ind.maxScore)));
      const scoreEntries = Object.entries(scores).filter(([code]) => indicatorMaxMap.has(code));
      for (const [code, val] of scoreEntries) {
        const maxScore = indicatorMaxMap.get(code) ?? 100;
        const safeScore = Math.min(Math.max(Number(val) || 0, 0), maxScore);
        await ocopServiceFull.saveSelfAssessment(newDossier.id, {
          indicator_id: code,
          score: safeScore,
          explanation: `HTX tự chấm điểm theo bộ tiêu chí ${selectedVersion?.version_code || 'OCOP'} cho chỉ tiêu ${code}`,
        });
      }

      // 7. Chỉ nộp chính thức nếu người dùng chọn "Lưu & Nộp thẩm định"; mặc định giữ DRAFT để hoàn thiện dần
      if ((formData as any).submitImmediately === true) {
        await ocopServiceFull.submitDossier(newDossier.id);
      }

      if (newDossier.code) {
        setFormData((prev) => ({ ...prev, dossierCode: newDossier.code }));
      }

      // Invalidate cache danh sách hồ sơ và sản phẩm OCOP
      queryClient.invalidateQueries({ queryKey: ['ocop-dossiers-list'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-applications'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });

      // Chuyển sang Bước 6 (Hoàn tất)
      setCurrentStep(6);
    } catch (err: any) {
      setSubmitError(err?.message || err?.response?.data?.message || 'Có lỗi xảy ra khi nộp hồ sơ. Vui lòng kiểm tra điểm tự chấm và thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20 animate-fade-in text-slate-800">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/ocop/dossiers')}
            className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white text-slate-700 transition-all shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11.5px] font-mono font-bold text-slate-400">Trang chủ / OCOP / Hồ sơ OCOP</span>
              <span className="pill-badge pill-blue">
                {selectedVersion?.framework?.legal_document_number || selectedVersion?.version_code || 'Bộ tiêu chí động'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
              Chuẩn bị Hồ sơ Phân hạng OCOP
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {calculation.totalScore > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-xl text-xs font-black text-amber-800 shadow-2xs">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              <span>{calculation.totalScore.toFixed(1)}đ ({calculation.starLabel})</span>
            </div>
          )}
          <span className="pill-badge pill-green font-mono font-black text-xs">
            {calculation.completionPercentage}% Hoàn thành
          </span>
        </div>
      </div>

      {/* Error alert if any */}
      {submitError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Informational banner when pre-populated */}
      {incomingProduct && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black text-emerald-900">
                Đang chuẩn bị hồ sơ OCOP cho: {incomingProduct.product_name} ({incomingProduct.product_code})
              </div>
              <div className="text-[11.5px] text-emerald-700 mt-0.5">
                Ngành hàng: <span className="font-bold">{incomingProduct.category}</span>
                {incomingProduct.puc_code && (
                  <> | Mã số vùng trồng (PUC): <span className="font-mono font-bold">{incomingProduct.puc_code}</span></>
                )}
                {incomingProduct.gtin_barcode && (
                  <> | GTIN-13: <span className="font-mono font-bold">{incomingProduct.gtin_barcode}</span></>
                )}
              </div>
            </div>
          </div>
          <span className="text-[10.5px] font-bold px-3 py-1 rounded-full bg-emerald-200/70 text-emerald-900 shrink-0 self-start sm:self-auto border border-emerald-300">
            Dữ liệu liên thông từ Kho Thành Phẩm
          </span>
        </div>
      )}

      {/* FE-03: phiên bản bộ tiêu chí áp dụng cho hồ sơ mới */}
      {versionsError && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            Không tải được danh sách phiên bản bộ tiêu chí từ máy chủ.
          </span>
          <button
            type="button"
            onClick={() => refetchVersions()}
            className="px-3 py-1 rounded-lg border border-rose-300 bg-white font-bold text-rose-800 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {noIssuableVersion && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>
            Chưa có phiên bản bộ tiêu chí nào đang phát hành nên chưa thể lập hồ sơ mới. Bản nháp và bản đã lưu trữ
            không dùng được cho hồ sơ mới. Vui lòng liên hệ quản trị bộ tiêu chí để phát hành một phiên bản.
          </span>
        </div>
      )}

      {issuableVersions.length > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <Layers className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="font-black text-slate-900">Phiên bản bộ tiêu chí áp dụng cho hồ sơ này</span>
          </div>
          {issuableVersions.length > 1 ? (
            <select
              aria-label="Chọn phiên bản bộ tiêu chí áp dụng cho hồ sơ mới"
              value={selectedVersionId}
              onChange={(e) => setSelectedVersionId(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none cursor-pointer"
            >
              {issuableVersions.map((v) => {
                const groupTag = normalizeProductGroupCode(v.product_group_code);
                const fwTag = v.framework?.legal_document_number || v.framework?.code;
                return (
                  <option key={v.id} value={v.id}>
                    {fwTag ? `[${fwTag}] ` : ''}
                    {groupTag ? `${groupTag} · ` : ''}
                    {v.version_code || v.name || v.id}
                    {v.effective_from ? ` (từ ${v.effective_from})` : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <span className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              {issuableVersions[0].version_code || issuableVersions[0].name || issuableVersions[0].id}
            </span>
          )}
        </div>
      )}

      {isVersionProductMismatch && (
        <div
          role="alert"
          className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Nhóm sản phẩm đang chọn thuộc bộ <strong>{inferredProductGroupCode}</strong>, nhưng phiên bản tiêu chí hiện tại áp dụng cho{' '}
              <strong>{selectedVersionGroupCode}</strong> ({selectedVersion?.version_code}).
              {!matchingVersionForProduct && ' Hiện chưa có phiên bản đang phát hành khớp trực tiếp với bộ sản phẩm này.'}
            </span>
          </div>
          {matchingVersionForProduct && (
            <button
              type="button"
              onClick={() => setSelectedVersionId(matchingVersionForProduct.id)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 cursor-pointer transition-colors"
            >
              Chuyển sang {matchingVersionForProduct.version_code || inferredProductGroupCode}
            </button>
          )}
        </div>
      )}

      {/* Stepper Progress Bar Header */}
      {!noIssuableVersion && (
        <WizardStepper
          steps={steps}
          currentStep={currentStep}
          onSelectStep={setCurrentStep}
        />
      )}

      {/* Main Form Content */}
      <div className="space-y-6" hidden={noIssuableVersion}>
        {currentStep === 1 && (
          <WizardGeneralStep
            formData={formData}
            setFormData={setFormData}
            selectedVersionLabel={
              selectedVersion
                ? `${
                    selectedVersion.framework?.legal_document_number || selectedVersion.framework?.code
                      ? `[${selectedVersion.framework?.legal_document_number || selectedVersion.framework?.code}] `
                      : ''
                  }${
                    normalizeProductGroupCode(selectedVersion.product_group_code)
                      ? `${normalizeProductGroupCode(selectedVersion.product_group_code)} · `
                      : ''
                  }${selectedVersion.version_code || selectedVersion.id} — ${selectedVersion.name || ''}`
                : undefined
            }
            isLoadingVersions={versionsLoading}
            onNext={() => setCurrentStep(2)}
          />
        )}

        {currentStep === 2 && (
          <WizardProductStep
            formData={formData}
            setFormData={setFormData}
            issuableVersions={issuableVersions}
            onNext={() => setCurrentStep(3)}
            onBack={() => setCurrentStep(1)}
          />
        )}

        {currentStep === 3 && (
          <WizardEvidencesStep
            evidences={evidences}
            criteriaGroups={criteriaGroups}
            formData={formData}
            onAddEvidence={handleAddEvidence}
            onDeleteEvidence={handleDeleteEvidence}
            onNext={() => setCurrentStep(4)}
            onBack={() => setCurrentStep(2)}
          />
        )}

        {currentStep === 4 && (
          <WizardCriteriaStep
            criteriaGroups={criteriaGroups}
            versionCode={selectedVersion?.version_code ?? undefined}
            targetStar={Number(formData.targetStar) || 4}
            scores={scores}
            onSelectScore={(code, score) => setScores({ ...scores, [code]: score })}
            onApplyAllSmartSuggestions={handleApplyAllSmartSuggestions}
            smartAppliedNotification={smartAppliedNotification}
            calculation={calculation}
            evidenceCountMap={evidenceCountMap}
            onNext={() => setCurrentStep(5)}
            onBack={() => setCurrentStep(3)}
          />
        )}

        {currentStep === 5 && (
          <WizardConfirmStep
            formData={formData}
            evidencesCount={evidences.length}
            calculation={calculation}
            activeCooperativeName={activeCooperative?.legal_name || ''}
            isSubmitting={isSubmitting}
            onSubmit={handleSubmitDossier}
            onBack={() => setCurrentStep(4)}
          />
        )}

        {currentStep === 6 && (
          <WizardSuccessStep
            dossierCode={formData.dossierCode}
            productName={formData.productName}
            onFinish={() => navigate('/ocop/dossiers')}
          />
        )}
      </div>
    </div>
  );
};

export default CreateDossierWizardPage;
