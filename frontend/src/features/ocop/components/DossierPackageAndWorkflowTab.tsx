import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Printer,
  Send,
  CheckCircle2,
  Lock,
  Building2,
  Clock,
  ShieldCheck,
  Award,
  AlertCircle,
  FileCheck2,
  History,
  FileSpreadsheet
} from 'lucide-react';
import { OcopDossierItem, ocopServiceFull } from '@/services/ocopService';
import { formatPoints } from '../utils/groupTheme';

interface DossierPackageAndWorkflowTabProps {
  dossier: OcopDossierItem;
  calculation: any;
  onOpenPrintModal: () => void;
  onRefreshDossier?: () => void;
}

export const DossierPackageAndWorkflowTab: React.FC<DossierPackageAndWorkflowTabProps> = ({
  dossier,
  calculation,
  onOpenPrintModal,
  onRefreshDossier,
}) => {
  const queryClient = useQueryClient();
  const [feedbackToast, setFeedbackToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState<boolean>(false);

  const isSubmittedOrBeyond = [
    'SUBMITTED',
    'IN_EVALUATION',
    'APPROVED',
    'CERTIFIED'
  ].includes(dossier.status);
  const isReadyForSubmission = dossier.status === 'READY_FOR_SUBMISSION';

  const { data: readinessData } = useQuery({
    queryKey: ['ocop-readiness', dossier.id],
    queryFn: () => ocopServiceFull.getReadiness(dossier.id),
    enabled: !!dossier.id,
  });

  const { data: auditTraceLogs = [] } = useQuery<any[]>({
    queryKey: ['ocop-audit-trace', dossier.id],
    queryFn: () => ocopServiceFull.getOcopAuditTrace(dossier.id),
    enabled: !!dossier.id,
  });

  // Authority level according to QĐ 1489/QĐ-TTg
  const targetStar = dossier.targetStar || 4;
  const maxScore = Number(calculation.totalMaxScore || dossier.criteriaMaxScore || 100);
  const totalIndicatorsCount = Number(
    readinessData?.self_assessment?.total_indicators ??
      dossier.progress?.total_indicators ??
      calculation.totalIndicatorsCount ??
      0
  );
  const versionThresholds = dossier.criteriaVersionDetail?.star_thresholds;
  const minThreeStarScore = (() => {
    const raw = Number(versionThresholds?.['3'] ?? versionThresholds?.[3]);
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  })();
  const authorityLevel =
    targetStar >= 5
      ? 'Hội đồng OCOP Quốc gia (Bộ Nông nghiệp & Môi trường)'
      : 'Hội đồng OCOP Cấp Tỉnh (Ủy ban Nhân dân Tỉnh - QĐ 1489/QĐ-TTg)';

  const readyMutation = useMutation({
    mutationFn: () => ocopServiceFull.readyForSubmission(dossier.id),
    onSuccess: () => {
      setFeedbackToast({
        message: 'Đã xác nhận hồ sơ hoàn tất tự đánh giá và sẵn sàng nộp lên Hội đồng OCOP!',
        type: 'success',
      });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossier', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossiers-list'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-readiness', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-audit-trace', dossier.id] });
      onRefreshDossier?.();
      setTimeout(() => setFeedbackToast(null), 5000);
    },
    onError: (err: any) => {
      setFeedbackToast({
        message:
          err?.message ||
          err?.response?.data?.message ||
          `Chưa thể chốt sẵn sàng nộp. Vui lòng hoàn thành đủ ${totalIndicatorsCount > 0 ? `${totalIndicatorsCount} ` : ''}chỉ tiêu.`,
        type: 'error',
      });
      setTimeout(() => setFeedbackToast(null), 5000);
    },
  });

  const submitMutation = useMutation({
    mutationFn: () => ocopServiceFull.submitDossier(dossier.id),
    onSuccess: () => {
      setIsSubmitConfirmOpen(false);
      setFeedbackToast({
        message: 'Nộp hồ sơ lên Hội đồng Thẩm định OCOP thành công! Toàn bộ điểm số và minh chứng đã được khóa an toàn.',
        type: 'success',
      });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossier', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-dossiers-list'] });
      queryClient.invalidateQueries({ queryKey: ['ocop-readiness', dossier.id] });
      queryClient.invalidateQueries({ queryKey: ['ocop-audit-trace', dossier.id] });
      onRefreshDossier?.();
      setTimeout(() => setFeedbackToast(null), 5000);
    },
    onError: (err: any) => {
      setIsSubmitConfirmOpen(false);
      setFeedbackToast({
        message: err?.message || err?.response?.data?.message || 'Nộp hồ sơ thất bại. Vui lòng kiểm tra lại điều kiện minh chứng bắt buộc.',
        type: 'error',
      });
      setTimeout(() => setFeedbackToast(null), 5000);
    },
  });

  const handleOfficialSubmit = () => {
    if (minThreeStarScore !== null && calculation.totalScore < minThreeStarScore) {
      setFeedbackToast({
        message: `Hồ sơ cần đạt tối thiểu ${minThreeStarScore.toFixed(1)} điểm tự đánh giá để đủ điều kiện nộp lên Hội đồng OCOP.`,
        type: 'error',
      });
      return;
    }
    setIsSubmitConfirmOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Submission Confirmation Modal */}
      {isSubmitConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-sm text-slate-900">Xác nhận nộp chính thức hồ sơ OCOP</h4>
                <p className="text-slate-500 mt-0.5">
                  Sau khi nộp, hồ sơ chuyển sang trạng thái KHÓA CHỈ ĐỌC (Read-only) theo QĐ 148/QĐ-TTg.
                </p>
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
              <div>Mã hồ sơ: <strong className="font-mono text-slate-900">{dossier.code}</strong></div>
              <div>Tổng điểm tự chấm: <strong className="font-mono text-emerald-800">{calculation.totalScore.toFixed(1)} / {formatPoints(maxScore)}đ</strong></div>
              <div>Cơ quan tiếp nhận: <strong className="text-slate-900">{authorityLevel}</strong></div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsSubmitConfirmOpen(false)}
                disabled={submitMutation.isPending}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => submitMutation.mutate()}
                disabled={submitMutation.isPending}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {submitMutation.isPending ? 'Đang nộp hồ sơ...' : 'Xác nhận nộp hồ sơ'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Toast Alert */}
      {feedbackToast && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between shadow-md animate-fade-in ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackToast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{feedbackToast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            className="text-slate-400 hover:text-slate-700 ml-4 cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {/* Authority Level Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800">
              Bộ Hồ Sơ &amp; Tiến Trình Thẩm Định OCOP
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              (Căn cứ QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg)
            </span>
          </div>
          <h3 className="font-black text-slate-900 text-base mt-1 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-700" />
            {authorityLevel}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mục tiêu: <strong>{targetStar} Sao OCOP</strong> &bull; Điểm tự đánh giá HTX: <strong>{calculation.totalScore.toFixed(1)} / {formatPoints(maxScore)}đ</strong>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSubmittedOrBeyond ? (
            <span className="pill-badge pill-green text-xs font-black inline-flex items-center gap-1.5 py-1.5 px-3">
              <Lock className="w-4 h-4" /> Đã nộp lên Hội đồng OCOP
            </span>
          ) : (
            <span className="pill-badge pill-amber text-xs font-black inline-flex items-center gap-1.5 py-1.5 px-3">
              <Clock className="w-4 h-4" /> Giai đoạn hoàn thiện hồ sơ HTX
            </span>
          )}
        </div>
      </div>

      {/* SECTION 1: BỘ HỒ SƠ OCOP QUY CHUẨN */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-100">
          <div>
            <h4 className="font-extrabold text-slate-900 text-sm">
              1. Thành phần Bộ hồ sơ OCOP điện tử chuẩn hóa (QĐ 148)
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Hệ thống tự động biên soạn và điền dữ liệu vào các biểu mẫu quy định sẵn sàng in hoặc kết xuất PDF/Excel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={onOpenPrintModal}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Xem trước &amp; In
            </button>
            <button
              type="button"
              onClick={() => dossier?.id && ocopServiceFull.exportDossierDocument(dossier.id, 'FORM_01', 'pdf')}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold text-xs rounded-xl cursor-pointer"
            >
              Tải PDF
            </button>
            <button
              type="button"
              onClick={() => dossier?.id && ocopServiceFull.exportDossierDocument(dossier.id, 'FORM_01', 'docx')}
              className="px-3 py-2 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold text-xs rounded-xl cursor-pointer"
            >
              Tải Word (.docx)
            </button>
            <button
              type="button"
              onClick={() => dossier?.id && ocopServiceFull.exportDossierDocument(dossier.id, 'FULL_BUNDLE', 'zip')}
              className="px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs rounded-xl cursor-pointer"
            >
              Tải Gói (.zip)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div
            onClick={onOpenPrintModal}
            className="p-4 bg-slate-50 hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-400 rounded-2xl space-y-2 text-xs cursor-pointer transition-all group"
          >
            <div className="flex items-center justify-between">
              <FileText className="w-7 h-7 text-emerald-700" />
              <span className="pill-badge pill-green text-[10px]">&bull; Sẵn sàng xuất</span>
            </div>
            <h5 className="font-bold text-slate-900 text-sm group-hover:text-emerald-900 transition">
              Biểu số 01: Phiếu đăng ký
            </h5>
            <p className="text-[11.5px] text-slate-500 leading-snug">
              Phiếu đăng ký đánh giá, phân hạng sản phẩm OCOP gửi UBND Cấp Tỉnh (QĐ 1489/QĐ-TTg).
            </p>
          </div>

          <div
            onClick={onOpenPrintModal}
            className="p-4 bg-slate-50 hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-400 rounded-2xl space-y-2 text-xs cursor-pointer transition-all group"
          >
            <div className="flex items-center justify-between">
              <FileText className="w-7 h-7 text-emerald-700" />
              <span className="pill-badge pill-green text-[10px]">&bull; {calculation.totalScore.toFixed(1)}đ</span>
            </div>
            <h5 className="font-bold text-slate-900 text-sm group-hover:text-emerald-900 transition">
              Biểu số 02: Báo cáo tự đánh giá
            </h5>
            <p className="text-[11.5px] text-slate-500 leading-snug">
              Báo cáo các nhóm tiêu chí ({totalIndicatorsCount > 0 ? `${totalIndicatorsCount} chỉ tiêu` : 'động theo phiên bản'}) kèm căn cứ giải trình và danh mục phụ lục minh chứng.
            </p>
          </div>

          <div
            onClick={onOpenPrintModal}
            className="p-4 bg-slate-50 hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-400 rounded-2xl space-y-2 text-xs cursor-pointer transition-all group"
          >
            <div className="flex items-center justify-between">
              <FileCheck2 className="w-7 h-7 text-amber-600" />
              <span className="pill-badge pill-green text-[10px]">&bull; Đã xác nhận</span>
            </div>
            <h5 className="font-bold text-slate-900 text-sm group-hover:text-emerald-900 transition">
              Biểu số 03: Xác nhận UBND Xã
            </h5>
            <p className="text-[11.5px] text-slate-500 leading-snug">
              Văn bản xác nhận của UBND cấp xã về 4 nội dung pháp lý và vùng nguyên liệu tập trung.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 2: QUY TRÌNH NỘP & LỘ TRÌNH THẨM ĐỊNH HỘI ĐỒNG */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-100">
          <div>
            <h4 className="font-extrabold text-slate-900 text-sm">
              2. Trình nộp hồ sơ &amp; Lộ trình thẩm định Hội đồng
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Quy trình hành chính một cửa theo phân cấp thẩm quyền quy định tại QĐ 1489/QĐ-TTg.
            </p>
          </div>

          {!isSubmittedOrBeyond ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isReadyForSubmission && (
                <button
                  type="button"
                  disabled={readyMutation.isPending}
                  onClick={() => readyMutation.mutate()}
                  className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  {readyMutation.isPending ? 'Đang kiểm tra...' : 'Xác nhận Sẵn sàng nộp'}
                </button>
              )}
              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={handleOfficialSubmit}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-extrabold text-xs rounded-xl shadow-xs inline-flex items-center gap-2 cursor-pointer active:scale-98 transition-all shrink-0"
              >
                <Send className="w-4 h-4" />
                {submitMutation.isPending ? 'Đang nộp hồ sơ...' : 'Chính thức Nộp Hồ Sơ Lên Hội Đồng'}
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Đã gửi tiếp nhận hồ sơ thành công
            </div>
          )}
        </div>

        {/* Real Readiness Checklist from /reports/ocop-readiness/{id} */}
        {readinessData && (() => {
          const isReadyForSubmit = Boolean(
            readinessData.checklist?.is_ready_for_submission ??
            readinessData.is_ready_to_submit ??
            readinessData.ready_to_submit
          );
          const readinessPercent =
            readinessData.metrics?.overall_readiness_score ??
            readinessData.progress?.overall_percentage ??
            readinessData.readiness_percentage ??
            readinessData.readiness_percent ??
            calculation.progressPercent ??
            0;
          const blockers =
            readinessData.submission_blockers ??
            readinessData.missing_requirements ??
            [];

          return (
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">
                  Kiểm tra mức độ sẵn sàng hồ sơ (Backend Readiness Check):
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-black text-[11px] ${
                    isReadyForSubmit
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {readinessPercent}% hoàn thiện
                  {isReadyForSubmit ? ' • Đạt điều kiện nộp' : ' • Còn mục thiếu'}
                </span>
              </div>
              {Array.isArray(blockers) && blockers.length > 0 && (
                <ul className="list-disc pl-5 text-[11px] text-amber-900 space-y-0.5">
                  {blockers.map((item: any, idx: number) => (
                    <li key={idx}>{typeof item === 'string' ? item : item?.message || item?.name || JSON.stringify(item)}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })()}

        {/* 4 Steps Roadmap */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border bg-emerald-50/70 border-emerald-300 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span className="font-black text-emerald-900">Bước 1: Tự đánh giá HTX</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-[11px] text-slate-600">
              HTX hoàn thiện {totalIndicatorsCount > 0 ? `${totalIndicatorsCount} ` : ''}chỉ tiêu, gán mã băm SHA-256 minh chứng và xuất Biểu 01, 02, 03.
            </p>
          </div>

          <div className={`p-3.5 rounded-xl border space-y-1.5 ${
            isSubmittedOrBeyond ? 'bg-emerald-50/70 border-emerald-300' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span className="font-black text-slate-900">Bước 2: Nộp &amp; Tiếp nhận</span>
              {isSubmittedOrBeyond ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <Clock className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              Cơ quan thường trực OCOP kiểm tra tính đầy đủ của hồ sơ và phân công giám khảo.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border bg-slate-50 border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span className="font-black text-slate-900">Bước 3: Chấm điểm độc lập</span>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-[11px] text-slate-600">
              Các thành viên Hội đồng chấm điểm độc lập (Blind scoring) trên hệ thống.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border bg-slate-50 border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span className="font-black text-slate-900">Bước 4: Công nhận OCOP</span>
              <Award className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-[11px] text-slate-600">
              Chủ tịch Hội đồng ký phê duyệt, cấp Chứng nhận OCOP có giá trị trong 36 tháng.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 3: AUDIT TRAIL TOÀN VẸN HỒ SƠ */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
        <h4 className="font-extrabold text-slate-900 text-xs flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-600" />
          Nhật ký Kiểm toán &amp; Toàn vẹn Dữ liệu (SHA-256 Audit Trail)
        </h4>
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-600 font-medium">Trạng thái hồ sơ:</span>
            <span className="font-bold text-slate-900">{dossier.statusLabel}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600 font-medium">Sự kiện kiểm toán đã ghi nhận:</span>
            <span className="font-mono text-[11px] text-emerald-800 font-bold">
              {auditTraceLogs.length} bản ghi chuỗi SHA-256
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600 font-medium">Mã hồ sơ điện tử:</span>
            <span className="font-mono text-[11px] text-slate-700 font-bold">{dossier.code}</span>
          </div>

          {auditTraceLogs.length > 0 ? (
            <div className="pt-2 mt-2 border-t border-slate-200 space-y-1.5 max-h-48 overflow-y-auto">
              {auditTraceLogs.slice(0, 8).map((log: any, idx: number) => (
                <div key={log.id || idx} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800">{log.action || log.event_type || 'AUDIT_EVENT'}</span>
                    {log.created_at && (
                      <span className="text-slate-400 ml-2">
                        {new Date(log.created_at).toLocaleString('vi-VN')}
                      </span>
                    )}
                  </div>
                  {(log.current_hash || log.hash) && (
                    <span className="font-mono text-[10px] text-emerald-700 shrink-0">
                      #{String(log.current_hash || log.hash).slice(0, 12)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="pt-2 text-[11px] text-slate-500 italic">
              Chưa có sự kiện audit bổ sung cho hồ sơ này.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
