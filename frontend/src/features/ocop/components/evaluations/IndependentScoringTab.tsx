import React from 'react';
import { Award, Lock, Save, Eye, AlertTriangle, FileText } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { StatusBadge } from '@/components/ui/StatusBadge';

export interface ScoringRowIndicator {
  id: string;
  code: string;
  name: string;
  max_score: number;
  mandatory?: boolean;
  evidenceCount?: number;
}

interface IndependentScoringTabProps {
  loading?: boolean;
  locked?: boolean;
  evaluatorName?: string;
  sessionCode?: string;
  productName?: string;
  indicators: ScoringRowIndicator[];
  scores: Record<string, number>;
  comments: Record<string, string>;
  onChangeScore: (indicatorId: string, value: number | undefined) => void;
  onChangeComment: (indicatorId: string, comment: string) => void;
  onSaveDraft: () => void;
  onLock: () => void;
  savingDraft?: boolean;
  locking?: boolean;
  totalScore: number;
  maxTotalScore: number;
  onOpenEvidence?: (evidenceId: string) => void;
}

/**
 * Bảng chấm điểm độc lập của giám khảo: dữ liệu chỉ tiêu lấy từ đúng phiên bản tiêu chí
 * của hồ sơ (bản ghi thật), không dùng dữ liệu cứng. Điểm nhập được kẹp trong [0, max_score].
 */
export const IndependentScoringTab: React.FC<IndependentScoringTabProps> = ({
  loading = false,
  locked = false,
  evaluatorName,
  sessionCode,
  productName,
  indicators,
  scores,
  comments,
  onChangeScore,
  onChangeComment,
  onSaveDraft,
  onLock,
  savingDraft = false,
  locking = false,
  totalScore,
  maxTotalScore,
  onOpenEvidence,
}) => {
  const mandatoryIndicators = indicators.filter((i) => i.mandatory);
  const scoredMandatory = mandatoryIndicators.filter((i) => Number.isFinite(scores[i.id]) && scores[i.id] > 0).length;
  const allScored = indicators.length > 0 && indicators.every((i) => Number.isFinite(scores[i.id]));
  const incompleteCount = indicators.filter((i) => !Number.isFinite(scores[i.id])).length;

  const handleScoreInput = (indicator: ScoringRowIndicator, raw: string) => {
    if (locked) return;
    if (raw.trim() === '') {
      onChangeScore(indicator.id, undefined);
      return;
    }
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) {
      onChangeScore(indicator.id, undefined);
      return;
    }
    const clamped = Math.min(Math.max(numeric, 0), indicator.max_score);
    onChangeScore(indicator.id, clamped);
  };

  return (
    <Card className="p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-700" />
            Phiếu chấm điểm độc lập của Giám khảo
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {sessionCode ? `Phiên: ${sessionCode}` : 'Phiên đánh giá'}
            {productName ? ` • Sản phẩm: ${productName}` : ''}
            {evaluatorName ? ` • Giám khảo: ${evaluatorName}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Tổng điểm ghi nhận</div>
            <div className="text-xl font-black text-emerald-800">
              {totalScore.toFixed(1)} <span className="text-xs font-medium text-slate-400">/ {maxTotalScore.toFixed(0)}</span>
            </div>
          </div>
          {locked ? (
            <StatusBadge status="LOCKED" label="Đã khóa phiếu" />
          ) : (
            <StatusBadge status="PENDING" label="Đang chấm" />
          )}
        </div>
      </div>

      {/* Guardrails */}
      {!locked && incompleteCount > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Còn <strong>{incompleteCount}</strong> chỉ tiêu chưa chấm điểm. Hệ thống chỉ cho khóa phiếu khi tất cả chỉ tiêu
            thuộc bộ tiêu chí của hồ sơ đã có điểm; điểm mỗi chỉ tiêu không vượt quá điểm tối đa cấu hình.
          </span>
        </div>
      )}
      {!locked && mandatoryIndicators.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-xs text-blue-800">
          <FileText className="w-4 h-4 shrink-0" />
          <span>
            Chỉ tiêu bắt buộc dấu sao (*): <strong>{scoredMandatory}/{mandatoryIndicators.length}</strong> đã có điểm &gt; 0.
            Nhóm điều kiện bắt buộc thấp sẽ bị Hội đồng khống chế hạ sao khi tổng hợp.
          </span>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2 text-left font-semibold w-10">STT</th>
              <th className="px-3 py-2 text-left font-semibold">Chỉ tiêu</th>
              <th className="px-3 py-2 text-center font-semibold w-20">Điểm tối đa</th>
              <th className="px-3 py-2 text-center font-semibold w-28">Điểm giám khảo</th>
              <th className="px-3 py-2 text-left font-semibold w-64">Ghi chú / căn cứ</th>
              <th className="px-3 py-2 text-center font-semibold w-24">Minh chứng</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                  Đang tải bộ chỉ tiêu của hồ sơ…
                </td>
              </tr>
            )}
            {!loading && indicators.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                  Chưa tải được chỉ tiêu đánh giá. Vui lòng chọn phiên đánh giá có hồ sơ và phân công giám khảo.
                </td>
              </tr>
            )}
            {!loading &&
              indicators.map((indicator, idx) => {
                const scoreValue = scores[indicator.id];
                const hasScore = Number.isFinite(scoreValue);
                return (
                  <tr key={indicator.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                    <td className="px-3 py-2 text-slate-500 text-center">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-800">
                        {indicator.code}
                        {indicator.mandatory && <span className="text-red-600 ml-1">(*)</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">{indicator.name}</div>
                    </td>
                    <td className="px-3 py-2 text-center font-medium text-slate-700">{indicator.max_score}</td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        max={indicator.max_score}
                        step={0.5}
                        disabled={locked}
                        value={hasScore ? scoreValue : ''}
                        onChange={(e) => handleScoreInput(indicator, e.target.value)}
                        className="text-center font-semibold"
                        placeholder={`0–${indicator.max_score}`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Textarea
                        rows={1}
                        disabled={locked}
                        value={comments[indicator.id] ?? ''}
                        onChange={(e) => onChangeComment(indicator.id, e.target.value)}
                        placeholder="Ghi chú căn cứ chấm điểm…"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      {indicator.evidenceCount ? (
                        <button
                          type="button"
                          onClick={() => onOpenEvidence?.('__INDICATOR__' + indicator.id)}
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                          title="Xem danh sách minh chứng của chỉ tiêu"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {indicator.evidenceCount} tệp
                        </button>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
          <tfoot className="bg-slate-50 font-semibold text-slate-800">
            <tr>
              <td colSpan={2} className="px-3 py-2 text-right">TỔNG ĐIỂM TỰ CHẤM:</td>
              <td className="px-3 py-2 text-center">{maxTotalScore.toFixed(0)}</td>
              <td className="px-3 py-2 text-center text-emerald-800">{totalScore.toFixed(1)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-end sm:items-center justify-between gap-3 pt-2">
        <p className="text-[11px] text-slate-500">
          Sau khi lưu nháp, giám khảo có thể chỉnh sửa; sau khi <strong>Khóa phiếu</strong>, điểm không thể thay đổi và được
          đưa vào tổng hợp trung bình của Hội đồng.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={locked || savingDraft} onClick={onSaveDraft}>
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {savingDraft ? 'Đang lưu…' : 'Lưu nháp phiếu chấm'}
          </Button>
          <Button variant="primary" disabled={locked || !allScored || locking} onClick={onLock}>
            <Lock className="w-3.5 h-3.5 mr-1.5" />
            {locking ? 'Đang khóa…' : 'Khóa & nộp phiếu chấm'}
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default IndependentScoringTab;
