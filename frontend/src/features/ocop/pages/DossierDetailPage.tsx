import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Star,
  FileSpreadsheet,
  Printer,
  ChevronLeft,
  Lock,
  FileText,
  X,
  ShieldCheck,
  Building2,
  CheckCircle2,
} from 'lucide-react';

import {
  ocopServiceFull,
  OcopDossierItem,
  EvidenceItem,
} from '../../../services/ocopService';
import {
  ALL_INDICATORS,
  DEFAULT_SUGGESTED_SCORES,
  calculateOcopScores,
} from '../data/ocopQd148Data';
import { Qd148DocumentModal } from '../components/Qd148DocumentModal';
import { exportToExcel } from '@/utils/exportUtils';
import { apiClient } from '@/services/apiClient';

import { DossierSelfEvalTab } from '../components/DossierSelfEvalTab';
import { DossierEvidencesTab } from '../components/DossierEvidencesTab';
import { DossierPackageAndWorkflowTab } from '../components/DossierPackageAndWorkflowTab';
import { DossierReadinessAlertsBanner } from '../components/dossier/DossierReadinessAlertsBanner';
import { DossierChecklistTab } from '../components/dossier/DossierChecklistTab';
import { LiveEvidenceDocumentViewer } from '../components/evidences/LiveEvidenceDocumentViewer';
import { AddEvidenceModal } from '../components/AddEvidenceModal';

export const DossierDetailPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { id } = useParams();

  // Real Backend Data Query for Dossier Detail
  const { data: apiDossier, isLoading: loadingDossier } = useQuery<OcopDossierItem>({
    queryKey: ['ocop-dossier', id],
    queryFn: () => ocopServiceFull.getDossierDetail(id || ''),
    enabled: !!id,
  });

  const dossier = apiDossier || null;

  // Real Backend Evidences Query
  const { data: apiEvidences } = useQuery<EvidenceItem[]>({
    queryKey: ['ocop-evidences', dossier?.id],
    queryFn: () => (dossier?.id ? ocopServiceFull.getEvidences(dossier.id) : Promise.resolve([])),
    enabled: !!dossier?.id,
  });

  const allEvidences = apiEvidences || [];

  // Real Backend Self Assessments Query
  const { data: apiSelfAssessments } = useQuery<any[]>({
    queryKey: ['ocop-self-assessments', dossier?.id],
    queryFn: () => (dossier?.id ? ocopServiceFull.getSelfAssessments(dossier.id) : Promise.resolve([])),
    enabled: !!dossier?.id,
  });

  // 3-Tab Streamlined System (Aligned with Project Objectives & QĐ 148 / 1489)
  const [activeTab, setActiveTab] = useState<'self_eval' | 'evidences' | 'checklist' | 'package_workflow'>('self_eval');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [isAddEvidenceModalOpen, setIsAddEvidenceModalOpen] = useState<boolean>(false);
  const [selectedAttachCriterion, setSelectedAttachCriterion] = useState<string>('TC-A.1.1');
  const [isSubmittingEvidence, setIsSubmittingEvidence] = useState<boolean>(false);
  const [isExtractingAll, setIsExtractingAll] = useState<boolean>(false);
  const [selectedPreviewEvidence, setSelectedPreviewEvidence] = useState<EvidenceItem | null>(null);

  // Read-only Enforcement when Dossier is Submitted / Evaluated / Certified
  const isReadOnly = [
    'SUBMITTED',
    'IN_EVALUATION',
    'APPROVED',
    'CERTIFIED'
  ].includes(dossier?.status || '');

  // Criteria scores mapped to QĐ 148 standard 11 criteria
  const [criteriaScores, setCriteriaScores] = useState<Record<string, number>>({});
  // Justification explanations mapped to QĐ 148 Form 02
  const [criteriaExplanations, setCriteriaExplanations] = useState<Record<string, string>>({});

  // Hydrate criteriaScores and explanations from real database self assessments
  React.useEffect(() => {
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

  // Auto-save self assessment score & explanation mutation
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
        score: score,
        explanation: explanation || criteriaExplanations[indicatorCode] || `HTX tự đánh giá theo chuẩn QĐ 148 cho chỉ tiêu ${indicatorCode}`,
      });
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['ocop-self-assessments', dossier?.id] });
      setToastMessage(`Đã lưu điểm và căn cứ chỉ tiêu [${vars.indicatorCode}]: ${vars.score.toFixed(1)}đ`);
      setTimeout(() => setToastMessage(null), 2500);
    },
    onError: (err: any) => {
      console.warn('Auto-save self assessment warning:', err);
    },
  });

  const handleExplanationChange = (code: string, newExp: string) => {
    setCriteriaExplanations((prev) => ({ ...prev, [code]: newExp }));
    if (!isReadOnly && dossier?.id) {
      saveSelfAssessmentMutation.mutate({
        indicatorCode: code,
        score: criteriaScores[code] ?? 10.0,
        explanation: newExp,
      });
    }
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
      await apiClient.post(`/ocop/applications/${dossier.id}/extract-evidence`, {
        extraction_type: 'ALL',
      });
      setToastMessage('Đã tự động trích xuất toàn bộ 5 bộ minh chứng số hóa cốt lõi từ dữ liệu HTX (Mẫu 01-PUC, Lao động, Chuỗi thu mua, Vốn góp, Sổ VietGAP)!');
      queryClient.invalidateQueries({ queryKey: ['ocop-evidences', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-evidences-list'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossier', dossier.id] });
    } catch (err: any) {
      const errorMsg = err?.message || err?.response?.data?.message || 'Lỗi khi trích xuất minh chứng';
      setToastMessage(`Lỗi trích xuất: ${errorMsg}`);
    } finally {
      setIsExtractingAll(false);
      setTimeout(() => setToastMessage(null), 5000);
    }
  };

  // Calculate evidences count map dynamically
  const evidenceCountMap: Record<string, number> = React.useMemo(() => {
    const map: Record<string, number> = {};
    ALL_INDICATORS.forEach((ind) => {
      map[ind.code] = 0;
    });
    allEvidences.forEach((ev) => {
      if (ev.criterionCode) {
        ev.criterionCode.split(',').forEach((code) => {
          const c = code.trim();
          map[c] = (map[c] || 0) + 1;
        });
      }
    });
    return map;
  }, [allEvidences]);

  // Real-time reactive calculation
  const calculation = calculateOcopScores(criteriaScores, evidenceCountMap);

  const handleApplySmartSuggestions = async () => {
    if (!dossier?.id) return;
    try {
      const suggestionData = await ocopServiceFull.getScoreSuggestions(dossier.id);
      const suggestedMap: Record<string, number> = {};
      if (Array.isArray(suggestionData?.suggestions)) {
        suggestionData.suggestions.forEach((s: any) => {
          const code = s.indicator_code || s.criterion_code || s.code;
          const val = Number(s.suggested_score ?? s.score);
          if (code && !Number.isNaN(val)) {
            suggestedMap[code] = val;
          }
        });
      } else if (suggestionData && typeof suggestionData === 'object' && suggestionData.scores) {
        Object.assign(suggestedMap, suggestionData.scores);
      }

      if (Object.keys(suggestedMap).length > 0) {
        setCriteriaScores((prev) => ({ ...prev, ...suggestedMap }));
        setToastMessage(`Đã áp dụng ${Object.keys(suggestedMap).length} điểm gợi ý tự động từ dữ liệu hệ thống!`);
      } else {
        setCriteriaScores(DEFAULT_SUGGESTED_SCORES);
        setToastMessage(`Đã áp dụng bộ điểm gợi ý chuẩn QĐ 148 cho ${dossier.subjectName || 'HTX'}. Vui lòng rà soát lại trước khi lưu.`);
      }
    } catch (err: any) {
      setToastMessage(`Lỗi khi tải điểm gợi ý: ${err?.message || err?.response?.data?.message || 'Không thể kết nối máy chủ'}`);
    }
    setTimeout(() => setToastMessage(null), 4000);
  };

  const scrollToCriterion = (code: string) => {
    setActiveTab('self_eval');
    setTimeout(() => {
      const el = document.getElementById(`indicator-card-${code}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
  };

  const handleExportCriteriaExcel = () => {
    const exportData = ALL_INDICATORS.map((ind) => ({
      'Mã chỉ tiêu': ind.code,
      'Tiêu chí': ind.criterionName,
      'Nội dung đánh giá': ind.name,
      'Nhóm tiêu chí': ind.groupName,
      'Điểm tối đa': ind.maxScore,
      'Điểm tự đánh giá': criteriaScores[ind.code] ?? 0,
      'Bắt buộc (*)': ind.isMandatory ? 'Có' : 'Không',
      'Căn cứ giải trình': criteriaExplanations[ind.code] || ind.smartSuggestion.reason,
    }));
    exportToExcel(exportData, `Bang_Diem_Tu_Danh_Gia_OCOP_${dossier?.code || 'OCOP'}`, 'Diem_OCOP');
  };

  if (loadingDossier) {
    return (
      <div className="p-8 space-y-4 max-w-5xl mx-auto animate-pulse">
        <div className="h-12 bg-slate-200 rounded-2xl w-1/3" />
        <div className="h-40 bg-slate-100 rounded-3xl" />
        <div className="h-96 bg-slate-100 rounded-3xl" />
      </div>
    );
  }

  if (!dossier) {
    return (
      <div className="p-8 text-center text-slate-500 max-w-xl mx-auto space-y-3">
        <h3 className="text-base font-black text-slate-800">Không tìm thấy hồ sơ OCOP</h3>
        <button
          onClick={() => navigate('/ocop/dossiers')}
          className="px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-bold"
        >
          Quay lại danh sách hồ sơ
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 animate-fade-in text-slate-800">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl flex items-center gap-3 animate-slide-in-right text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-2 text-sm"
          >
            &times;
          </button>
        </div>
      )}

      {/* Top Navigation & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/ocop/dossiers')}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
            title="Quay lại danh sách hồ sơ"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="pill-badge pill-amber text-[10px]">{dossier.statusLabel}</span>
              <span className="text-xs font-mono font-bold text-slate-400">{dossier.code}</span>
              {isReadOnly && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                  <Lock className="w-3 h-3 text-slate-400" /> Khóa chỉ đọc
                </span>
              )}
            </div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight mt-0.5">
              {dossier.productName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCriteriaExcel}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
          </button>
          <button
            type="button"
            onClick={() => setIsFormModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-98 transition-all"
          >
            <Printer className="w-4 h-4" /> Xuất Bộ hồ sơ QĐ 148
          </button>
        </div>
      </div>

      {/* Product Summary Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4.5">
          <div className="w-32 h-28 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
            <img
              src={
                dossier.productImage ||
                'https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?auto=format&fit=crop&w=600&q=80'
              }
              alt={dossier.productName}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">{dossier.productName}</h2>
              <span className="pill-badge pill-green text-[10.5px]">QĐ 148 &amp; 1489 Chuẩn 100đ</span>
            </div>
            <p>
              <strong>Mã hồ sơ:</strong>{' '}
              <span className="font-mono font-bold text-slate-700">{dossier.code}</span>
            </p>
            <p>
              <strong>Chủ thể HTX:</strong> {dossier.subjectName}
            </p>
            <p>
              <strong>Người đại diện:</strong> {dossier.representative} &bull;{' '}
              <strong>Điện thoại:</strong> {dossier.phone}
            </p>
            <p>
              <strong>Vùng canh tác:</strong> {dossier.address}
            </p>
          </div>
        </div>

        {/* Circular Gauge Score Meter */}
        <div className="flex flex-col items-center justify-center p-4 bg-emerald-50/70 rounded-2xl border border-emerald-100 shrink-0 min-w-[180px]">
          <div className="relative w-22 h-22 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle cx="44" cy="44" r="35" stroke="#e2e8f0" strokeWidth="7" fill="transparent" />
              <circle
                cx="44"
                cy="44"
                r="35"
                stroke="#059669"
                strokeWidth="7"
                strokeDasharray={220}
                strokeDashoffset={220 - (220 * Math.min(calculation.totalScore, 100)) / 100}
                strokeLinecap="round"
                fill="transparent"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-black text-emerald-950 font-mono">
                {calculation.totalScore.toFixed(1).replace('.', ',')}
              </span>
              <span className="text-[10px] font-bold text-slate-400">/ 100đ</span>
            </div>
          </div>

          <div className="flex items-center gap-1 mt-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`w-3.5 h-3.5 ${
                  s <= calculation.starRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                }`}
              />
            ))}
          </div>
          <span className="text-xs font-black text-emerald-900 mt-0.5 text-center">
            {calculation.starLabel}
          </span>
          <span className="text-[11px] font-bold text-emerald-700 font-mono mt-0.5">
            Tiến độ: {calculation.completionPercentage}% Hoàn thành
          </span>
        </div>
      </div>

      {/* 7 Cảnh báo chuẩn bị hồ sơ & Đồng bộ Snapshot */}
      <DossierReadinessAlertsBanner
        alerts={(dossier as any)?.alerts || []}
        submissionBlockers={(dossier as any)?.readiness?.submission_blockers || []}
        isSnapshotStale={Boolean((dossier as any)?.isSnapshotStale)}
        onSyncSnapshots={async () => {
          if (!dossier?.id) return;
          await ocopServiceFull.syncDossierSnapshots(dossier.id);
          setToastMessage('Đã đồng bộ thông tin Chủ thể & Sản phẩm mới nhất!');
          queryClient.invalidateQueries({ queryKey: ['ocop-dossier', id] });
        }}
        onSwitchTab={(tab) => setActiveTab(tab === 'self-eval' ? 'self_eval' : (tab as any))}
      />

      {/* Streamlined 4-Tab Navigation Bar */}
      <div className="flex flex-wrap border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-2 gap-1 text-xs font-bold">
        {[
          { key: 'self_eval', label: '1. Tự đánh giá & Minh chứng tại chỗ' },
          { key: 'evidences', label: `2. Kho Minh chứng Số hóa (${allEvidences.length})` },
          {
            key: 'checklist',
            label: `3. Checklist 14 mục Biểu 02 (${(dossier as any)?.progress?.checklist_completed ?? 0}/14)`,
          },
          { key: 'package_workflow', label: '4. Bộ Hồ sơ QĐ 148 & Xuất PDF/DOCX/ZIP' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as any)}
            className={`py-2.5 px-4 border-b-2 transition-all cursor-pointer ${
              activeTab === tab.key
                ? 'border-emerald-700 text-emerald-900 font-black bg-emerald-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: TỰ ĐÁNH GIÁ & MINH CHỨNG TẠI CHỖ (All-in-One Evaluation Workspace) */}
      {activeTab === 'self_eval' && (
        <DossierSelfEvalTab
          calculation={calculation}
          criteriaScores={criteriaScores}
          explanations={criteriaExplanations}
          evidences={allEvidences}
          onScoreChange={(code, newScore) => {
            setCriteriaScores({ ...criteriaScores, [code]: newScore });
            saveSelfAssessmentMutation.mutate({ indicatorCode: code, score: newScore });
          }}
          onExplanationChange={handleExplanationChange}
          onApplySmartSuggestions={handleApplySmartSuggestions}
          onExportExcel={handleExportCriteriaExcel}
          onOpenPrintModal={() => setIsFormModalOpen(true)}
          onViewEvidenceDetail={(ev) => setSelectedPreviewEvidence(ev)}
          onAttachEvidence={(indicatorCode) => {
            setSelectedAttachCriterion(indicatorCode);
            setIsAddEvidenceModalOpen(true);
          }}
          isReadOnly={isReadOnly}
          onSaveDraft={async () => {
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
          }}
        />
      )}

      {/* TAB 2: KHO MINH CHỨNG SỐ HÓA & SHA-256 */}
      {activeTab === 'evidences' && (
        <DossierEvidencesTab
          evidences={allEvidences}
          onOpenAddModal={() => setIsAddEvidenceModalOpen(true)}
          onScrollToCriterion={scrollToCriterion}
          onAutoExtractAll={handleAutoExtractAll}
          isExtracting={isExtractingAll}
          isReadOnly={isReadOnly}
        />
      )}

      {/* TAB 3: BỘ HỒ SƠ QĐ 148 & TIẾN TRÌNH THẨM ĐỊNH */}
      {activeTab === 'checklist' && (
        <DossierChecklistTab
          items={(dossier as any)?.readiness?.checklist?.items || []}
          targetStar={Number((dossier as any)?.targetStar || 4)}
          isLocked={['SUBMITTED', 'APPROVED', 'CERTIFIED'].includes(dossier?.status || '')}
          onSaveChecklist={async (updates) => {
            if (!dossier?.id) return;
            await ocopServiceFull.updateDossierChecklist(dossier.id, updates);
            setToastMessage('Đã lưu tiến độ Checklist 14 mục Biểu 02!');
            queryClient.invalidateQueries({ queryKey: ['ocop-dossier', id] });
          }}
        />
      )}

      {activeTab === 'package_workflow' && (
        <DossierPackageAndWorkflowTab
          dossier={dossier}
          calculation={calculation}
          onOpenPrintModal={() => setIsFormModalOpen(true)}
          onRefreshDossier={() => queryClient.invalidateQueries({ queryKey: ['ocop-dossier', id] })}
        />
      )}

      {/* Modals */}
      <AddEvidenceModal
        isOpen={isAddEvidenceModalOpen}
        onClose={() => setIsAddEvidenceModalOpen(false)}
        onSubmit={handleAddEvidenceSubmit}
        isSubmitting={isSubmittingEvidence}
      />

      <Qd148DocumentModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        dossier={dossier}
        scores={criteriaScores}
        explanations={criteriaExplanations}
        evidences={allEvidences}
      />

      {/* Direct Inline Evidence Document Preview Modal */}
      {selectedPreviewEvidence && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fade-in"
          onClick={() => setSelectedPreviewEvidence(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <span className="font-extrabold text-xs text-white">Xem minh chứng số hóa</span>
                <span className="font-mono text-[11px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800 font-bold">
                  {selectedPreviewEvidence.criterionCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPreviewEvidence(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <LiveEvidenceDocumentViewer
                evidence={{
                  id: selectedPreviewEvidence.id,
                  title: selectedPreviewEvidence.title,
                  criterionCode: selectedPreviewEvidence.criterionCode,
                  category: selectedPreviewEvidence.categoryLabel,
                  fileName: selectedPreviewEvidence.fileName,
                  fileSize: selectedPreviewEvidence.fileSize,
                  sha256: selectedPreviewEvidence.fileHashSha256,
                  checksum: selectedPreviewEvidence.fileHashSha256,
                  status: selectedPreviewEvidence.status === 'VALID' ? 'Đã thẩm định' : 'Chờ duyệt',
                  format: selectedPreviewEvidence.format || 'PDF',
                  uploadedAt: selectedPreviewEvidence.uploadedAt,
                  downloadUrl: selectedPreviewEvidence.downloadUrl,
                  sourceType: selectedPreviewEvidence.sourceType,
                  extractedSnapshot: selectedPreviewEvidence.extractedSnapshot,
                  versionNumber: selectedPreviewEvidence.versionNumber,
                  uploader: 'Quản trị viên HTX',
                }}
                onClose={() => setSelectedPreviewEvidence(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DossierDetailPage;
