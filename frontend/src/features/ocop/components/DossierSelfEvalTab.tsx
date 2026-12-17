import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  FileSpreadsheet,
  Printer,
  ShieldAlert,
  CheckCircle2,
  Lock,
  BarChart3,
  MapPin,
  FileText,
  Maximize2,
  X,
  AlertTriangle,
  Database,
  Upload,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from 'recharts';
import { RealtimeProgressBar } from './RealtimeProgressBar';
import { FarmerCriterionCard } from './FarmerCriterionCard';
import { LiveEvidenceDocumentViewer } from './evidences/LiveEvidenceDocumentViewer';
import { CriteriaGroup, OCOP_QD148_CRITERIA_DATA } from '../data/ocopQd148Data';
import { EvidenceItem } from '@/services/ocopService';
import {
  getEvidenceExpiryLabel,
  isEvidenceExpiringSoon,
  isEvidenceValidForMandatory,
  isSystemVerifiedEvidence,
  matchesIndicatorCode,
} from '../utils/evidenceHelpers';

interface DossierSelfEvalTabProps {
  calculation: any;
  criteriaGroups?: CriteriaGroup[];
  criteriaScores: Record<string, number>;
  explanations?: Record<string, string>;
  scoreSuggestionsMap?: Record<string, { suggestedScore: number; reason: string; dataSource?: string }>;
  evidences?: EvidenceItem[];
  rawMaterialInfo?: {
    location_text?: string | null;
    area_ha?: string | null;
    annual_yield?: string | null;
    plot_ids?: string[];
    production_unit_ids?: string[];
    puc_codes?: string[];
  } | null;
  onEditRawMaterial?: () => void;
  onScoreChange: (code: string, newScore: number) => void;
  onExplanationChange?: (code: string, newExplanation: string) => void;
  onApplySmartSuggestions: () => void;
  onExportExcel: () => void;
  onOpenPrintModal: () => void;
  onViewEvidenceDetail?: (ev: EvidenceItem) => void;
  onAttachEvidence?: (indicatorCode: string) => void;
  onSaveDraft?: () => void;
  isReadOnly?: boolean;
}

export const DossierSelfEvalTab: React.FC<DossierSelfEvalTabProps> = ({
  calculation,
  criteriaGroups = OCOP_QD148_CRITERIA_DATA,
  criteriaScores,
  explanations = {},
  scoreSuggestionsMap = {},
  evidences = [],
  rawMaterialInfo,
  onEditRawMaterial,
  onScoreChange,
  onExplanationChange,
  onApplySmartSuggestions,
  onExportExcel,
  onOpenPrintModal,
  onViewEvidenceDetail,
  onAttachEvidence,
  onSaveDraft,
  isReadOnly = false,
}) => {
  const [activeGroupCode, setActiveGroupCode] = useState<
    'ALL' | 'URGENT' | 'DISCREPANCY' | 'MANDATORY' | 'GA' | 'GB' | 'GC'
  >('ALL');
  const [splitPreviewEvidence, setSplitPreviewEvidence] = useState<EvidenceItem | null>(null);

  const partAMax = calculation.partAMax ?? criteriaGroups[0]?.maxScore ?? 40;
  const partBMax = calculation.partBMax ?? criteriaGroups[1]?.maxScore ?? 25;
  const partCMax = calculation.partCMax ?? criteriaGroups[2]?.maxScore ?? 35;

  const pillarChartData = [
    { name: 'Phần A (Sản phẩm)', actual: Number(calculation.partAScore.toFixed(1)), max: partAMax },
    { name: 'Phần B (Tiếp thị)', actual: Number(calculation.partBScore.toFixed(1)), max: partBMax },
    { name: 'Phần C (Chất lượng)', actual: Number(calculation.partCScore.toFixed(1)), max: partCMax },
  ];

  // Thống kê chỉ tiêu bắt buộc khống chế cứng (*) — chỉ tính đạt khi có điểm > 0 VÀ minh chứng hợp lệ (không bị REJECTED/hết hạn)
  const totalIndicatorsCount = criteriaGroups.reduce((sum, g) => sum + g.indicators.length, 0);
  const allMandatoryIndicators = criteriaGroups.flatMap((g) => g.indicators).filter(
    (ind) => ind.isMandatory
  );
  const completedMandatoryCount = allMandatoryIndicators.filter((ind) => {
    const hasScore = (criteriaScores[ind.code] || 0) > 0;
    const hasValidEvidence = evidences.some(
      (e) => matchesIndicatorCode(e, ind.code) && isEvidenceValidForMandatory(e)
    );
    return hasScore && hasValidEvidence;
  }).length;
  const isAllMandatoryPassed = completedMandatoryCount === allMandatoryIndicators.length;

  const { urgentIndicatorCodes, discrepancyIndicatorCodes } = useMemo(() => {
    const urgent = new Set<string>();
    const discrepancy = new Set<string>();

    criteriaGroups.forEach((group) => {
      group.indicators.forEach((ind) => {
        const linked = evidences.filter((e) => matchesIndicatorCode(e, ind.code));
        const hasValid = linked.some(isEvidenceValidForMandatory);
        const hasInvalidOrExpiring = linked.some(
          (e) => !isEvidenceValidForMandatory(e) || isEvidenceExpiringSoon(e)
        );
        const score = criteriaScores[ind.code];
        if ((ind.isMandatory && (!hasValid || !score || score <= 0)) || hasInvalidOrExpiring) {
          urgent.add(ind.code);
        }

        const suggested = scoreSuggestionsMap[ind.code]?.suggestedScore ?? ind.smartSuggestion.suggestedScore;
        if (score !== undefined && score > suggested) {
          discrepancy.add(ind.code);
        }
      });
    });

    return { urgentIndicatorCodes: urgent, discrepancyIndicatorCodes: discrepancy };
  }, [evidences, criteriaScores, scoreSuggestionsMap]);

  return (
    <div className="space-y-5">
      {/* Read-only Banner if Dossier Submitted */}
      {isReadOnly && (
        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-amber-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-black text-xs uppercase tracking-wider text-amber-400">
                Hồ sơ đã nộp — Chế độ Khóa Chỉ Đọc (Read-only)
              </h4>
              <p className="text-[11.5px] text-slate-300 mt-0.5">
                Điểm số tự chấm và các giải trình căn cứ đã được niêm phong để Hội đồng OCOP thẩm định. Không thể chỉnh sửa điểm.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPrintModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0 cursor-pointer"
          >
            In Biểu số 02
          </button>
        </div>
      )}

      {/* Vùng nguyên liệu & Nguồn gốc sản phẩm (Căn cứ Biểu số 02 & Nhóm tiêu chí Phần A) */}
      <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <MapPin className="w-4.5 h-4.5" />
          </div>
          <div className="space-y-1 min-w-0 flex-1 break-words whitespace-normal">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-slate-900 text-[12.5px]">
                Vùng nguyên liệu &amp; Nguồn gốc sản phẩm (Biểu 02 — Phần II &amp; Tiêu chí Phần A)
              </span>
              {rawMaterialInfo?.puc_codes && rawMaterialInfo.puc_codes.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {rawMaterialInfo.puc_codes.map((code) => (
                    <span
                      key={code}
                      className="font-mono font-bold text-[10.5px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <p className="text-slate-600 text-[11.5px]">
              {rawMaterialInfo?.location_text ||
                'Chưa chọn vùng trồng / thửa đất liên kết cho hồ sơ này. Hãy cập nhật để đồng bộ Biểu số 02 và tiêu chí A.1.1 / A.1.2.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-semibold">
              <span>
                Số vùng trồng:{' '}
                <strong className="text-slate-800">
                  {rawMaterialInfo?.production_unit_ids?.length || 0} vùng
                </strong>
              </span>
              <span>&bull;</span>
              <span>
                Số thửa đất ghim:{' '}
                <strong className="text-slate-800">
                  {rawMaterialInfo?.plot_ids?.length || 0} thửa
                </strong>
              </span>
              {rawMaterialInfo?.area_ha && (
                <>
                  <span>&bull;</span>
                  <span>
                    Quy mô: <strong className="text-emerald-800">{rawMaterialInfo.area_ha}</strong>
                  </span>
                </>
              )}
              {rawMaterialInfo?.annual_yield && (
                <>
                  <span>&bull;</span>
                  <span>
                    Sản lượng dự kiến:{' '}
                    <strong className="text-emerald-800">{rawMaterialInfo.annual_yield}</strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        {!isReadOnly && onEditRawMaterial && (
          <button
            type="button"
            onClick={onEditRawMaterial}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            Chọn / Cập nhật Vùng trồng
          </button>
        )}
      </div>

      {/* Reactive Real-time Progress Bar */}
      <RealtimeProgressBar calculation={calculation} targetStar={4} />

      {/* Top 3 Group Summary Cards + Visual Pillar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 grid grid-cols-1 gap-3">
          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1 flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
              <span>Phần A: Sản phẩm &amp; Cộng đồng</span>
              <span className="font-mono text-emerald-800 font-black">
                {calculation.partAScore.toFixed(1)} / 40.0đ
              </span>
            </div>
            <div className="w-full bg-emerald-200/60 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-emerald-700 h-full rounded-full transition-all"
                style={{ width: `${Math.min((calculation.partAScore / 40.0) * 100, 100)}%` }}
              />
            </div>
          </div>

          <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1 flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs font-bold text-blue-950">
              <span>Phần B: Khả năng Tiếp thị</span>
              <span className="font-mono text-blue-800 font-black">
                {calculation.partBScore.toFixed(1)} / 25.0đ
              </span>
            </div>
            <div className="w-full bg-blue-200/60 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-blue-700 h-full rounded-full transition-all"
                style={{ width: `${Math.min((calculation.partBScore / 25.0) * 100, 100)}%` }}
              />
            </div>
          </div>

          <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-1 flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs font-bold text-purple-950">
              <span>Phần C: Chất lượng Sản phẩm</span>
              <span className="font-mono text-purple-800 font-black">
                {calculation.partCScore.toFixed(1)} / 35.0đ
              </span>
            </div>
            <div className="w-full bg-purple-200/60 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-purple-700 h-full rounded-full transition-all"
                style={{ width: `${Math.min((calculation.partCScore / 35.0) * 100, 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              Biểu đồ đối chiếu điểm 3 Trụ cột QĐ 148 (Thực tế / Tối đa)
            </h4>
            <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
              {calculation.totalScore.toFixed(1)} / 100đ
            </span>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pillarChartData} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 700 }} />
                <YAxis domain={[0, 40]} tick={{ fontSize: 10 }} />
                <RechartsTooltip />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                <Bar dataKey="actual" name="Điểm tự chấm" fill="#059669" radius={[5, 5, 0, 0]} />
                <Bar dataKey="max" name="Điểm tối đa" fill="#cbd5e1" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Cảnh báo tiến độ tiêu chí khống chế cứng (*) */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        isAllMandatoryPassed
          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
          : 'bg-rose-50/80 border-rose-200 text-rose-900'
      }`}>
        <div className="flex items-center gap-2.5">
          {isAllMandatoryPassed ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <div>
            <span className="font-extrabold uppercase tracking-wide">
              {isAllMandatoryPassed
                ? 'Đã hoàn thành 100% tiêu chí bắt buộc khống chế (*)'
                : 'Yêu cầu hoàn thành các tiêu chí bắt buộc (*)'}
            </span>
            <p className="text-[11.5px] opacity-80 mt-0.5">
              Theo QĐ 148, tiêu chí bắt buộc cần có điểm &gt; 0 và minh chứng đính kèm để đủ điều kiện công nhận hạng sao.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`px-3 py-1.5 rounded-xl font-mono font-black text-xs border ${
            isAllMandatoryPassed
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-rose-600 text-white border-rose-700'
          }`}>
            {completedMandatoryCount} / {allMandatoryIndicators.length} Chỉ tiêu đạt chuẩn
          </span>
          {activeGroupCode !== 'MANDATORY' && (
            <button
              type="button"
              onClick={() => setActiveGroupCode('MANDATORY')}
              className="px-3 py-1.5 bg-white rounded-xl border border-slate-300 hover:bg-slate-50 font-bold text-slate-800 transition-colors shadow-xs cursor-pointer"
            >
              Lọc xem ngay
            </button>
          )}
        </div>
      </div>

      {/* Sub Header Bar with Filter & 1-Click Smart Suggestion */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center flex-wrap gap-2 text-xs font-bold">
          <span className="text-slate-500 mr-1">Lọc nhóm:</span>
          <button
            type="button"
            onClick={() => setActiveGroupCode('ALL')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeGroupCode === 'ALL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Tất cả ({totalIndicatorsCount} chỉ tiêu)
          </button>
          <button
            type="button"
            onClick={() => setActiveGroupCode('MANDATORY')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              activeGroupCode === 'MANDATORY'
                ? 'bg-rose-700 text-white shadow-xs font-black'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>(*) Tiêu chí bắt buộc ({allMandatoryIndicators.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveGroupCode('URGENT')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              activeGroupCode === 'URGENT'
                ? 'bg-amber-600 text-white shadow-xs font-black'
                : 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Cần xem gấp ({urgentIndicatorCodes.size})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveGroupCode('DISCREPANCY')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              activeGroupCode === 'DISCREPANCY'
                ? 'bg-orange-600 text-white shadow-xs font-black'
                : 'bg-orange-50 text-orange-900 hover:bg-orange-100 border border-orange-200'
            }`}
          >
            <span>Chênh lệch gợi ý ({discrepancyIndicatorCodes.size})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveGroupCode('GA')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeGroupCode === 'GA'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            Phần A: Sản phẩm (40đ)
          </button>
          <button
            type="button"
            onClick={() => setActiveGroupCode('GB')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeGroupCode === 'GB'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
            }`}
          >
            Phần B: Tiếp thị (25đ)
          </button>
          <button
            type="button"
            onClick={() => setActiveGroupCode('GC')}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeGroupCode === 'GC'
                ? 'bg-purple-700 text-white shadow-xs'
                : 'bg-purple-50 text-purple-800 hover:bg-purple-100'
            }`}
          >
            Phần C: Chất lượng (35đ)
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!isReadOnly && (
            <button
              type="button"
              onClick={onApplySmartSuggestions}
              className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs rounded-xl shadow-xs flex items-center gap-1.5 active:scale-98 transition-all cursor-pointer"
              title="Tự động áp dụng toàn bộ mức điểm gợi ý từ hệ thống"
            >
              <Sparkles className="w-3.5 h-3.5" />
              💡 Gợi ý thông minh từ dữ liệu HTX
            </button>
          )}

          <button
            type="button"
            onClick={onExportExcel}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Xuất Excel
          </button>
        </div>
      </div>

      {/* Split-View 2 Columns: Left Criteria List (45-50%) + Right Sticky Evidence Preview (50-55%) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Criteria List */}
        <div className="xl:col-span-6 space-y-4">
          {criteriaGroups.map((group) => {
            const filteredIndicators = group.indicators.filter((ind) => {
              if (activeGroupCode === 'MANDATORY') return ind.isMandatory;
              if (activeGroupCode === 'URGENT') return urgentIndicatorCodes.has(ind.code);
              if (activeGroupCode === 'DISCREPANCY') return discrepancyIndicatorCodes.has(ind.code);
              if (activeGroupCode === 'ALL') return true;
              return activeGroupCode === group.code;
            });

            if (filteredIndicators.length === 0) return null;

            return (
              <div key={group.code} className="space-y-3">
                <div className="flex items-center justify-between bg-slate-100/90 px-4 py-2.5 rounded-xl border border-slate-200">
                  <span className="font-black text-xs text-slate-900 uppercase tracking-wide">
                    {group.name}: {group.fullName} (Tối đa {group.maxScore.toFixed(1)}đ)
                  </span>
                  <span className="text-xs font-mono font-black text-emerald-800">
                    Thực đạt:{' '}
                    {group.code === 'GA'
                      ? calculation.partAScore.toFixed(1)
                      : group.code === 'GB'
                      ? calculation.partBScore.toFixed(1)
                      : calculation.partCScore.toFixed(1)}{' '}
                    / {group.maxScore.toFixed(1)}đ
                  </span>
                </div>

                <div className="space-y-3">
                  {filteredIndicators.map((ind) => {
                    const linked = evidences.filter((e) => matchesIndicatorCode(e, ind.code));
                    return (
                      <FarmerCriterionCard
                        key={ind.code}
                        indicator={ind}
                        selectedScore={criteriaScores[ind.code]}
                        onSelectScore={(newScore) => onScoreChange(ind.code, newScore)}
                        explanation={explanations[ind.code] || ''}
                        onExplanationChange={(newExp) => onExplanationChange?.(ind.code, newExp)}
                        linkedEvidences={linked}
                        liveSuggestion={scoreSuggestionsMap[ind.code]}
                        activePreviewEvidenceId={splitPreviewEvidence?.id || null}
                        onViewEvidenceDetail={(ev) => setSplitPreviewEvidence(ev)}
                        onAttachEvidence={() => onAttachEvidence?.(ind.code)}
                        isReadOnly={isReadOnly}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {activeGroupCode !== 'ALL' &&
            criteriaGroups.every((g) =>
              g.indicators.every((ind) => {
                if (activeGroupCode === 'MANDATORY') return !ind.isMandatory;
                if (activeGroupCode === 'URGENT') return !urgentIndicatorCodes.has(ind.code);
                if (activeGroupCode === 'DISCREPANCY') return !discrepancyIndicatorCodes.has(ind.code);
                return activeGroupCode !== g.code;
              })
            ) && (
              <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center text-xs text-slate-500 space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="font-bold text-slate-800">Không có chỉ tiêu nào thuộc bộ lọc này.</p>
                <button
                  type="button"
                  onClick={() => setActiveGroupCode('ALL')}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-slate-700 cursor-pointer"
                >
                  Hiển thị tất cả chỉ tiêu
                </button>
              </div>
            )}
        </div>

        {/* Right Column: Sticky Split-View Evidence Preview */}
        <div className="xl:col-span-6 xl:sticky xl:top-4">
          {splitPreviewEvidence ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col max-h-[calc(100vh-2rem)]">
              <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-extrabold text-xs truncate">
                    {splitPreviewEvidence.title}
                  </span>
                  <span className="font-mono text-[10.5px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800 font-bold shrink-0">
                    {splitPreviewEvidence.criterionCode}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onViewEvidenceDetail && (
                    <button
                      type="button"
                      onClick={() => onViewEvidenceDetail(splitPreviewEvidence)}
                      className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                      title="Mở rộng toàn màn hình"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSplitPreviewEvidence(null)}
                    className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                    title="Đóng khung xem trước"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Metadata Verification Strip */}
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center flex-wrap gap-2 text-[11px] shrink-0">
                {isSystemVerifiedEvidence(splitPreviewEvidence) ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                    <Database className="w-3 h-3" />
                    Đã xác thực từ CSDL HTX
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-bold border border-blue-200">
                    <Upload className="w-3 h-3" />
                    Tệp pháp lý / Scan tải lên ngoài
                  </span>
                )}
                {(() => {
                  const expiry = getEvidenceExpiryLabel(splitPreviewEvidence);
                  if (!expiry) return null;
                  return (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold border ${
                        expiry.tone === 'rose'
                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                          : expiry.tone === 'amber'
                          ? 'bg-amber-100 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {expiry.label}
                    </span>
                  );
                })()}
                {(splitPreviewEvidence.status === 'INVALID' ||
                  splitPreviewEvidence.verificationStatus === 'REJECTED') && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-extrabold border border-rose-200">
                    Trạng thái: Đã từ chối
                  </span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                <LiveEvidenceDocumentViewer
                  evidence={{
                    id: splitPreviewEvidence.id,
                    title: splitPreviewEvidence.title,
                    criterionCode: splitPreviewEvidence.criterionCode,
                    category: splitPreviewEvidence.categoryLabel,
                    fileName: splitPreviewEvidence.fileName,
                    fileSize: splitPreviewEvidence.fileSize,
                    sha256: splitPreviewEvidence.fileHashSha256,
                    checksum: splitPreviewEvidence.fileHashSha256,
                    status: splitPreviewEvidence.status === 'VALID' ? 'Đã thẩm định' : 'Chờ duyệt',
                    format: splitPreviewEvidence.format || 'PDF',
                    uploadedAt: splitPreviewEvidence.uploadedAt,
                    downloadUrl: splitPreviewEvidence.downloadUrl,
                    sourceType: splitPreviewEvidence.sourceType,
                    extractedSnapshot: splitPreviewEvidence.extractedSnapshot,
                    versionNumber: splitPreviewEvidence.versionNumber,
                    uploader: 'Quản trị viên HTX',
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-3 shadow-2xs">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-black text-slate-900">
                  Trình xem Minh chứng Gắn liền (Split-View)
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Bấm vào bất kỳ thẻ minh chứng nào ở khung bên trái để mở xem song song PDF/Ảnh/Dữ liệu CSDL tại đây mà không cần đóng mở cửa sổ lặp lại.
                </p>
              </div>
              {evidences.length > 0 && (
                <div className="pt-2 border-t border-slate-100 text-left space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    Mở nhanh minh chứng hiện có ({evidences.length}):
                  </p>
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {evidences.slice(0, 6).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSplitPreviewEvidence(ev)}
                        className="w-full p-2 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60 flex items-center justify-between gap-2 text-left transition cursor-pointer"
                      >
                        <span className="text-xs font-bold text-slate-800 break-words whitespace-normal">
                          {ev.title}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                          {ev.criterionCode}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Action Footer */}
      <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
        {!isReadOnly && onSaveDraft && (
          <button
            type="button"
            onClick={onSaveDraft}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
          >
            Lưu nháp
          </button>
        )}
        <button
          type="button"
          onClick={onOpenPrintModal}
          className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Xem trước &amp; In Biểu mẫu 02 - QĐ 148
        </button>
      </div>
    </div>
  );
};
