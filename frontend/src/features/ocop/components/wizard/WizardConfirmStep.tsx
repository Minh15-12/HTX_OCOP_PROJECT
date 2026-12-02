import React from 'react';
import { CheckCircle2, Star, AlertTriangle, Send, Loader2 } from 'lucide-react';
import { calculateOcopScores } from '../../data/ocopQd148Data';
import { WizardFormData } from './wizardTypes';

interface WizardConfirmStepProps {
  formData: WizardFormData;
  evidencesCount: number;
  calculation: ReturnType<typeof calculateOcopScores>;
  activeCooperativeName: string;
  isSubmitting?: boolean;
  onSubmit: () => void;
  onBack: () => void;
}

export const WizardConfirmStep: React.FC<WizardConfirmStepProps> = ({
  formData,
  evidencesCount,
  calculation,
  activeCooperativeName,
  isSubmitting = false,
  onSubmit,
  onBack,
}) => {
  const canSubmit = calculation.isPassingMandatory && !isSubmitting;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
      <div className="border-b pb-3">
        <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> 5. Rà soát &amp; Xác nhận hồ sơ trước khi nộp
        </h3>
        <p className="text-[11.5px] text-slate-500 mt-0.5">
          Rà soát tổng hợp điểm, điều kiện khống chế và tính pháp lý của hồ sơ theo QĐ 148/QĐ-TTg.
        </p>
      </div>

      <div className="space-y-3">
        <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Chủ thể: <strong>{activeCooperativeName || formData.subjectName}</strong> ({formData.subjectType || 'Hợp tác xã'})</span>
            </div>
            <span className="pill-badge pill-green">Đã hoàn thành</span>
          </div>
          <div className="text-[11px] font-normal text-slate-600 pl-6 space-y-0.5">
            <div>
              Mã HTX/MST: <strong className="font-mono text-slate-800">{formData.subjectCode || 'Chưa có'}</strong> &bull; SĐT: {formData.phone || 'Chưa có'} &bull; ĐKKD: {formData.establishedDate || 'Chưa rõ'}
            </div>
            <div>
              Đại diện: <strong>{formData.repName}</strong> ({formData.repRole || 'Người đại diện pháp luật'} &bull; {formData.repPhone || 'N/A'})
              {formData.creatorName && <> &bull; Cán bộ OCOP: <strong>{formData.creatorName}</strong></>}
            </div>
            {formData.address && (
              <div className="text-slate-500 text-[10.5px]">
                Trụ sở: {formData.address}
              </div>
            )}
          </div>
        </div>

        <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Sản phẩm OCOP: <strong>{formData.productName || 'Chưa đặt tên'}</strong>{formData.area ? ` (${formData.area})` : ''}</span>
            </div>
            <span className="pill-badge pill-green">Đã hoàn thành</span>
          </div>

          {(formData.category || formData.subCategory) && (
            <div className="text-[11px] font-normal text-emerald-800 pl-6 space-y-0.5">
              <div>Phân nhóm: <strong>{formData.category?.split('(')[0]?.trim()}</strong> &bull; Bộ tiêu chí QĐ 148: <strong className="font-semibold">{formData.subCategory || 'Chưa chọn'}</strong></div>
              <div className="text-slate-600">
                Lần đăng ký: <strong className="text-slate-800">{formData.registrationType === 'UPGRADE' ? 'Nâng hạng sao' : formData.registrationType === 'RE_EVALUATION' ? 'Đánh giá lại (36 tháng)' : 'Đăng ký lần đầu'}</strong>
                {' '}&bull; Mục tiêu: <strong className="text-amber-700">{formData.targetStar || '4'} Sao</strong> ({formData.targetStar === '3' ? 'UBND Cấp Huyện' : formData.targetStar === '5' ? 'Trung ương (Bộ NN&PTNT)' : 'UBND Cấp Tỉnh'})
              </div>
              {(formData.packagingSpec || formData.qualityStandard) && (
                <div className="text-slate-600">
                  Quy cách: <span className="text-slate-700">{formData.packagingSpec || 'Chưa kê khai'}</span>
                  {formData.qualityStandard && <> &bull; Tiêu chuẩn: <strong className="text-emerald-700">{formData.qualityStandard}</strong></>}
                </div>
              )}
              {(formData.brandName || formData.gtinCode) && (
                <div className="text-slate-500 text-[10.5px]">
                  {formData.brandName && <>Nhãn hiệu/SHTT: <span className="text-slate-700 font-medium">{formData.brandName}</span></>}
                  {formData.gtinCode && <> &bull; Mã GTIN: <span className="font-mono font-bold text-slate-800">{formData.gtinCode}</span></>}
                </div>
              )}
              {(formData.selectedPlots && formData.selectedPlots.length > 0) ? (
                <div className="text-slate-600 bg-emerald-100/60 p-2 rounded-lg mt-1 border border-emerald-200/80">
                  <div className="font-semibold text-emerald-900 flex items-center gap-1.5 flex-wrap">
                    <span>🌾 Vùng nguyên liệu:</span>
                    <span className="text-emerald-700">{formData.selectedPlots.length} thửa đất ({formData.area || 'N/A'})</span>
                    {formData.yield && <span>&bull; Sản lượng ước tính: {formData.yield}</span>}
                  </div>
                  {formData.rawLocation && (
                    <div className="text-[10.5px] text-slate-500 mt-0.5 whitespace-normal break-words">
                      Địa bàn: {formData.rawLocation}
                    </div>
                  )}
                </div>
              ) : formData.rawLocation ? (
                <div className="text-slate-600 text-[11px]">
                  🌾 Vùng nguyên liệu: <span className="text-slate-700">{formData.rawLocation}</span>
                  {formData.area && <> &bull; Diện tích: {formData.area}</>}
                  {formData.yield && <> &bull; Sản lượng: {formData.yield}</>}
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5 font-bold text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Kho minh chứng số hóa ({evidencesCount} tài liệu kèm mã băm SHA-256)</span>
          </div>
          <span className="pill-badge pill-green">{evidencesCount} tài liệu hợp lệ</span>
        </div>

        <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5 font-bold text-amber-900">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
            <span>Tổng điểm tự chấm: <strong>{calculation.totalScore.toFixed(1)} / 100đ</strong> &bull; Đề xuất {calculation.starLabel}</span>
          </div>
          <span className="pill-badge pill-amber">{calculation.totalScore.toFixed(1)}đ</span>
        </div>

        {/* Mandatory Issues Alert in Step 5 */}
        {!calculation.isPassingMandatory && calculation.mandatoryIssues.length > 0 && (
          <div className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 space-y-2 animate-fade-in">
            <div className="flex items-center gap-2 font-black text-rose-800 text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Chưa đủ điều kiện nộp hồ sơ: Còn chỉ tiêu bắt buộc khống chế (*) chưa đạt</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11.5px] font-medium text-rose-800">
              {calculation.mandatoryIssues.map((issue, idx) => (
                <li key={idx}>{issue}</li>
              ))}
            </ul>
            <p className="text-[11px] text-rose-700 italic pt-1 border-t border-rose-200">
              👉 Vui lòng quay lại Bước 4 để chấm điểm &gt; 0 và đính kèm minh chứng cho các chỉ tiêu bắt buộc trước khi nộp.
            </p>
          </div>
        )}
      </div>

      {/* Legal Confirmation Checkbox */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
        <label className="flex items-start gap-2 cursor-pointer font-bold text-slate-800">
          <input type="checkbox" defaultChecked className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500" />
          <span>
            Tôi là <strong>{formData.repName}</strong> (Giám đốc {activeCooperativeName || formData.subjectName}), cam đoan toàn bộ thông tin kê khai và tài liệu minh chứng trong hồ sơ là hoàn toàn trung thực, chính xác và chịu mọi trách nhiệm trước pháp luật.
          </span>
        </label>
      </div>

      <div className="flex justify-between pt-4 border-t">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
        >
          Quay lại
        </button>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onSubmit();
            }}
            disabled={isSubmitting}
            className="px-5 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 disabled:opacity-50 font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <span>Lưu bản nháp (Làm tiếp sau)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              (formData as any).submitImmediately = true;
              onSubmit();
            }}
            disabled={!canSubmit}
            title={!calculation.isPassingMandatory ? 'Cần hoàn thành 100% tiêu chí bắt buộc (*) trước khi nộp hồ sơ' : undefined}
            className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-extrabold text-xs rounded-xl shadow-md inline-flex items-center gap-2 active:scale-98 transition-all cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Đang lưu và nộp hồ sơ lên hệ thống...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Nộp hồ sơ thẩm định chính thức</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
