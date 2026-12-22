import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ocopServiceFull, OcopDossierItem, EvidenceItem } from '../../../../services/ocopService';
import {
  buildCriteriaGroupsFromDossier,
  buildStarRulesFromVersion,
  calculateDynamicOcopScores,
} from '../../utils/dynamicCriteriaHelper';
import { isEvidenceValidForMandatory } from '../../utils/evidenceHelpers';
import { exportToExcel } from '@/utils/exportUtils';
import { apiClient } from '@/services/apiClient';

export type DossierTabKey = 'self_eval' | 'evidences' | 'checklist' | 'package_workflow';

export function useDossierDetailData() {
  const queryClient = useQueryClient();
  const { id } = useParams();

  const {
    data: apiDossier,
    isLoading: loadingDossier,
    isError: isErrorDossier,
    error: dossierError,
    refetch: refetchDossier,
  } = useQuery<OcopDossierItem>({
    queryKey: ['ocop-dossier', id],
    queryFn: () => ocopServiceFull.getDossierDetail(id || ''),
    enabled: !!id,
  });

  const dossier = apiDossier || null;

  const { data: apiEvidences } = useQuery<EvidenceItem[]>({
    queryKey: ['ocop-evidences', dossier?.id],
    queryFn: () => (dossier?.id ? ocopServiceFull.getEvidences(dossier.id) : Promise.resolve([])),
    enabled: !!dossier?.id,
  });

  const allEvidences = apiEvidences || [];

  const { data: apiSelfAssessments } = useQuery<any[]>({
    queryKey: ['ocop-self-assessments', dossier?.id],
    queryFn: () => (dossier?.id ? ocopServiceFull.getSelfAssessments(dossier.id) : Promise.resolve([])),
    enabled: !!dossier?.id,
  });

  const { data: apiScoreSuggestions } = useQuery<any>({
    queryKey: ['ocop-score-suggestions', dossier?.id],
    queryFn: () => (dossier?.id ? ocopServiceFull.getScoreSuggestions(dossier.id) : Promise.resolve(null)),
    enabled: !!dossier?.id,
  });

  const scoreSuggestionsMap = useMemo(() => {
    const map: Record<string, { suggestedScore: number; reason: string; dataSource?: string; mandatoryFloor?: number }> = {};
    const rawSuggestions = apiScoreSuggestions?.suggestions;
    const entries: any[] = Array.isArray(rawSuggestions)
      ? rawSuggestions
      : rawSuggestions && typeof rawSuggestions === 'object'
      ? Object.entries(rawSuggestions).map(([key, item]: [string, any]) => ({
          ...(typeof item === 'object' && item !== null ? item : {}),
          indicator_code: (item as any)?.indicator_code || key,
        }))
      : [];

    entries.forEach((s: any) => {
      const code = s.indicator_code || s.criterion_code || s.code;
      const val = Number(s.suggested_score ?? s.score);
      if (code && !Number.isNaN(val)) {
        map[code] = {
          suggestedScore: val,
          reason: String(s.reason || 'Gợi ý tính toán từ dữ liệu thực tế HTX'),
          dataSource: s.data_source || 'CSDL HTX (Live)',
          mandatoryFloor: s.mandatory_floor != null ? Number(s.mandatory_floor) : undefined,
        };
      }
    });
    return map;
  }, [apiScoreSuggestions]);

  const [activeTab, setActiveTab] = useState<DossierTabKey>('self_eval');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [isAddEvidenceModalOpen, setIsAddEvidenceModalOpen] = useState<boolean>(false);
  const [isRawMaterialModalOpen, setIsRawMaterialModalOpen] = useState<boolean>(false);
  const [selectedAttachCriterion, setSelectedAttachCriterion] = useState<string>('TC-A.1.1');
  const [isSubmittingEvidence, setIsSubmittingEvidence] = useState<boolean>(false);
  const [isExtractingAll, setIsExtractingAll] = useState<boolean>(false);
  const [selectedPreviewEvidence, setSelectedPreviewEvidence] = useState<EvidenceItem | null>(null);

  const isReadOnly = ['SUBMITTED', 'IN_EVALUATION', 'APPROVED', 'CERTIFIED'].includes(dossier?.status || '');

  const [criteriaScores, setCriteriaScores] = useState<Record<string, number>>({});
  const [criteriaExplanations, setCriteriaExplanations] = useState<Record<string, string>>({});

  useEffect(() => {
    if (apiSelfAssessments && apiSelfAssessments.length > 0) {
      const dbScores: Record<string, number> = {};
      const dbExps: Record<string, string> = {};
      apiSelfAssessments.forEach((item: any) => {
        const code = item.indicator?.criterion?.code || item.indicator?.code || item.criterion_code;
        if (code && typeof item.score === 'number') {
          dbScores[code] = item.score;
        }
        if (code && item.explanation) {
          dbExps[code] = item.explanation;
        }
      });
      if (Object.keys(dbScores).length > 0) {
        setCriteriaScores((prev) => ({ ...prev, ...dbScores }));
      }
      if (Object.keys(dbExps).length > 0) {
        setCriteriaExplanations((prev) => ({ ...prev, ...dbExps }));
      }
    }
  }, [apiSelfAssessments]);

  const saveSelfAssessmentMutation = useMutation({
    mutationFn: async ({
      indicatorCode,
      score,
      explanation,
    }: {
      indicatorCode: string;
      score: number;
      explanation?: string;
    }) => {
      if (!dossier?.id) return;
      return apiClient.post(`/ocop/applications/${dossier.id}/self-assessments`, {
        indicator_id: indicatorCode,
        score,
        explanation:
          explanation ||
          criteriaExplanations[indicatorCode] ||
          `HTX tự đánh giá theo chuẩn QĐ 148 cho chỉ tiêu ${indicatorCode}`,
      });
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['ocop-self-assessments', dossier?.id] });
      setToastMessage(`Đã lưu điểm và căn cứ chỉ tiêu [${vars.indicatorCode}]: ${vars.score.toFixed(1)}đ`);
      setTimeout(() => setToastMessage(null), 2500);
    },
    onError: (err: any) => {
      console.warn('Auto-save self assessment warning:', err);
      const msg = err?.message || 'Không thể lưu điểm tự đánh giá. Vui lòng thử lại.';
      setToastMessage(`Lỗi lưu điểm: ${msg}`);
      setTimeout(() => setToastMessage(null), 4000);
    },
  });

  const explanationTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = explanationTimersRef.current;
    return () => {
      Object.values(timers).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const handleExplanationChange = (code: string, newExp: string) => {
    setCriteriaExplanations((prev) => ({ ...prev, [code]: newExp }));
    if (!isReadOnly && dossier?.id) {
      if (explanationTimersRef.current[code]) {
        clearTimeout(explanationTimersRef.current[code]);
      }
      explanationTimersRef.current[code] = setTimeout(() => {
        saveSelfAssessmentMutation.mutate({
          indicatorCode: code,
          score: criteriaScores[code] ?? 0,
          explanation: newExp,
        });
      }, 600);
    }
  };

  const handleScoreChange = (code: string, newScore: number) => {
    setCriteriaScores((prev) => ({ ...prev, [code]: newScore }));
    saveSelfAssessmentMutation.mutate({ indicatorCode: code, score: newScore });
  };

  const handleAddEvidenceSubmit = async (data: {
    indicatorCode: string;
    title: string;
    evidenceType: 'CERTIFICATE' | 'LAB_REPORT' | 'PROCESS_PHOTO' | 'LEGAL_DOCUMENT';
    file?: File;
    sourceType?: string;
    sourceRef?: string;
    productionUnitId?: string;
    cropSeasonId?: string;
    dateFrom?: string;
    dateTo?: string;
    validFrom?: string;
    validTo?: string;
  }) => {
    if (!dossier?.id) return;
    try {
      setIsSubmittingEvidence(true);
      if (data.sourceType === 'FILE_UPLOAD' && data.file) {
        const formData = new FormData();
        formData.append('file', data.file);
        formData.append('title', data.title);
        formData.append('evidence_type', data.evidenceType);
        formData.append('application_id', dossier.id);
        if (data.validFrom) formData.append('valid_from', data.validFrom);
        if (data.validTo) formData.append('valid_to', data.validTo);

        const res: any = await apiClient.post(`/ocop/applications/${dossier.id}/evidences`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        const newEvidenceId = res.data?.data?.id || res.data?.id;
        const targetInd = data.indicatorCode || selectedAttachCriterion;
        if (newEvidenceId && targetInd) {
          try {
            await apiClient.post(`/ocop/evidences/${newEvidenceId}/links`, {
              indicator_id: targetInd,
            });
          } catch (err) {
            console.warn('Auto link indicator notice:', err);
          }
        }
        setToastMessage(`Đã tải lên minh chứng "${data.title}" và tạo mã băm SHA-256 an toàn!`);
      } else {
        await apiClient.post(`/ocop/applications/${dossier.id}/extract-evidence`, {
          extraction_type: data.sourceType || 'FARM_PLOT',
          production_unit_id: data.productionUnitId || null,
          crop_season_id: data.cropSeasonId || null,
          date_from: data.dateFrom || null,
          date_to: data.dateTo || null,
          target_indicator_code: data.indicatorCode || null,
        });
        setToastMessage(`Đã trích xuất thành công minh chứng số hóa "${data.title}" với mã băm SHA-256 tamper-evident!`);
      }

      setIsAddEvidenceModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['ocop-evidences', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-evidences-list'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossier', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-readiness', dossier.id] });
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Lỗi khi xử lý minh chứng';
      setToastMessage(`Lỗi: ${errorMsg}`);
    } finally {
      setIsSubmittingEvidence(false);
      setTimeout(() => setToastMessage(null), 4000);
    }
  };

  const handleAutoExtractAll = async () => {
    if (!dossier?.id) return;
    setIsExtractingAll(true);
    try {
      await apiClient.post(`/ocop/applications/${dossier.id}/extract-evidence`, { extraction_type: 'ALL' });
      setToastMessage(
        'Đã tự động trích xuất toàn bộ bộ minh chứng số hóa cốt lõi từ dữ liệu HTX (Mẫu 01-PUC, Lao động, Chuỗi thu mua, Vốn góp, Sổ VietGAP, Kế toán, GS1)!'
      );
      queryClient.invalidateQueries({ queryKey: ['ocop-evidences', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-evidences-list'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossier', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-readiness', dossier.id] });
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Lỗi khi trích xuất minh chứng';
      setToastMessage(`Lỗi trích xuất: ${errorMsg}`);
    } finally {
      setIsExtractingAll(false);
      setTimeout(() => setToastMessage(null), 5000);
    }
  };

  const criteriaGroups = useMemo(
    () => buildCriteriaGroupsFromDossier(dossier?.criteriaVersionDetail),
    [dossier?.criteriaVersionDetail]
  );

  const dynamicIndicators = useMemo(
    () => criteriaGroups.flatMap((g) => g.indicators),
    [criteriaGroups]
  );

  const evidenceCountMap: Record<string, number> = useMemo(() => {
    const map: Record<string, number> = {};
    dynamicIndicators.forEach((ind) => {
      map[ind.code] = 0;
    });
    allEvidences.forEach((ev) => {
      if (!isEvidenceValidForMandatory(ev)) return;
      if (ev.criterionCode) {
        ev.criterionCode.split(',').forEach((code) => {
          const c = code.trim();
          map[c] = (map[c] || 0) + 1;
        });
      }
    });
    return map;
  }, [allEvidences, dynamicIndicators]);

  const versionStarRules = useMemo(
    () => buildStarRulesFromVersion(dossier?.criteriaVersionDetail),
    [dossier?.criteriaVersionDetail]
  );

  const calculation = calculateDynamicOcopScores(
    criteriaGroups,
    criteriaScores,
    evidenceCountMap,
    versionStarRules
  );

  const handleApplySmartSuggestions = async () => {
    if (!dossier?.id) return;
    try {
      const suggestionData = await ocopServiceFull.getScoreSuggestions(dossier.id);
      const suggestedMap: Record<string, number> = {};
      const suggestedExplanations: Record<string, string> = {};

      const rawSuggestions = suggestionData?.suggestions;
      const entries: any[] = Array.isArray(rawSuggestions)
        ? rawSuggestions
        : rawSuggestions && typeof rawSuggestions === 'object'
        ? Object.entries(rawSuggestions).map(([key, item]: [string, any]) => ({
            ...(typeof item === 'object' && item !== null ? item : {}),
            indicator_code: (item as any)?.indicator_code || key,
          }))
        : [];

      entries.forEach((s: any) => {
        const code = s.indicator_code || s.criterion_code || s.code;
        const val = Number(s.suggested_score ?? s.score);
        if (code && !Number.isNaN(val)) {
          suggestedMap[code] = val;
        }
        if (code && s.reason) {
          suggestedExplanations[code] = String(s.reason);
        }
      });

      if (Object.keys(suggestedMap).length === 0 && suggestionData?.scores && typeof suggestionData.scores === 'object') {
        Object.assign(suggestedMap, suggestionData.scores);
      }

      if (Object.keys(suggestedMap).length > 0) {
        setCriteriaScores((prev) => ({ ...prev, ...suggestedMap }));
        if (Object.keys(suggestedExplanations).length > 0) {
          setCriteriaExplanations((prev) => ({ ...prev, ...suggestedExplanations }));
        }
        const totalSuggested = suggestionData?.total_suggested_score ?? Object.values(suggestedMap).reduce((a, b) => a + b, 0);
        setToastMessage(
          `Đã áp dụng ${Object.keys(suggestedMap).length} điểm gợi ý từ dữ liệu thật HTX (Tổng: ${Number(totalSuggested).toFixed(1)}đ — ${suggestionData?.predicted_star_label || ''}). Bấm "Lưu điểm & căn cứ" để đồng bộ!`
        );
      } else {
        // Không điền điểm giả khi API không có gợi ý nào (ví dụ bộ tiêu chí mới chưa có quy tắc)
        setToastMessage('Chưa có gợi ý tự động từ CSDL cho các chỉ tiêu của hồ sơ này. Vui lòng tự chấm điểm.');
      }
    } catch (err: any) {
      setToastMessage(
        `Lỗi khi tải điểm gợi ý: ${err?.message || err?.response?.data?.message || 'Không thể kết nối máy chủ'}`
      );
    }
    setTimeout(() => setToastMessage(null), 4000);
  };

  const scrollToCriterion = (code: string) => {
    setActiveTab('self_eval');
    setTimeout(() => {
      document.getElementById(`indicator-card-${code}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  };

  const handleExportCriteriaExcel = () => {
    const exportData = dynamicIndicators.map((ind) => ({
      'Mã chỉ tiêu': ind.code,
      'Tiêu chí': ind.criterionName,
      'Nội dung đánh giá': ind.name,
      'Nhóm tiêu chí': ind.groupName,
      'Điểm tối đa': ind.maxScore,
      'Điểm tự đánh giá': criteriaScores[ind.code] ?? 0,
      'Bắt buộc (*)': ind.isMandatory ? 'Có' : 'Không',
      'Căn cứ giải trình': criteriaExplanations[ind.code] || ind.smartSuggestion?.reason || '',
    }));
    exportToExcel(exportData, `Bang_Diem_Tu_Danh_Gia_OCOP_${dossier?.code || 'OCOP'}`, 'Diem_OCOP');
  };

  const handleSaveDraft = async () => {
    if (!dossier?.id) return;
    const entries = Object.entries(criteriaScores);
    let failedCount = 0;
    let lastErrorMsg = '';
    for (const [code, val] of entries) {
      try {
        await apiClient.post(`/ocop/applications/${dossier.id}/self-assessments`, {
          indicator_id: code,
          score: val,
          explanation: criteriaExplanations[code] || `HTX tự đánh giá theo QĐ 148 cho chỉ tiêu ${code}`,
        });
      } catch (err: any) {
        failedCount++;
        lastErrorMsg = err?.message || err?.response?.data?.message || 'Lỗi kết nối';
      }
    }
    queryClient.invalidateQueries({ queryKey: ['ocop-self-assessments', dossier.id] });
    queryClient.invalidateQueries({ queryKey: ['ocop-readiness', dossier.id] });
    if (failedCount > 0) {
      setToastMessage(`Không thể lưu ${failedCount}/${entries.length} chỉ tiêu (${lastErrorMsg}). Vui lòng kiểm tra lại!`);
    } else {
      setToastMessage('Đã đồng bộ toàn bộ bảng điểm và giải trình tự đánh giá lên cơ sở dữ liệu!');
    }
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleUpdateRawMaterial = async (
    selectedPlots: any[],
    summary: {
      totalAreaHa: number;
      totalYieldTons: number;
      locationText: string;
      productionUnitIds?: string[];
    }
  ) => {
    if (!dossier?.id) return;
    try {
      await apiClient.patch(`/ocop/applications/${dossier.id}`, {
        raw_material_info: {
          location_text: summary.locationText,
          area_ha: `${summary.totalAreaHa} ha`,
          annual_yield: `${summary.totalYieldTons.toLocaleString('vi-VN')} tấn/năm`,
          plot_ids: selectedPlots.map((p) => p.id),
          production_unit_ids: summary.productionUnitIds || [],
          sync_to_product: true,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ocop-dossier', dossier.id] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      ]);
      setToastMessage('Đã cập nhật Vùng nguyên liệu & đồng bộ sang Sản phẩm OCOP thành công!');
    } catch (err: any) {
      setToastMessage(err?.message || err?.response?.data?.message || 'Không thể cập nhật Vùng nguyên liệu hồ sơ OCOP');
    }
    setTimeout(() => setToastMessage(null), 4000);
  };

  return {
    id,
    queryClient,
    dossier,
    loadingDossier,
    isErrorDossier,
    dossierError,
    refetchDossier,
    allEvidences,
    activeTab,
    setActiveTab,
    toastMessage,
    setToastMessage,
    isFormModalOpen,
    setIsFormModalOpen,
    isAddEvidenceModalOpen,
    setIsAddEvidenceModalOpen,
    isRawMaterialModalOpen,
    setIsRawMaterialModalOpen,
    setSelectedAttachCriterion,
    isSubmittingEvidence,
    isExtractingAll,
    selectedPreviewEvidence,
    setSelectedPreviewEvidence,
    isReadOnly,
    criteriaScores,
    criteriaExplanations,
    criteriaGroups,
    scoreSuggestionsMap,
    calculation,
    handleExplanationChange,
    handleScoreChange,
    handleAddEvidenceSubmit,
    handleAutoExtractAll,
    handleApplySmartSuggestions,
    scrollToCriterion,
    handleExportCriteriaExcel,
    handleSaveDraft,
    handleUpdateRawMaterial,
  };
}
