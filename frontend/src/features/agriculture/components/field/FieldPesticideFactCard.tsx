import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  FlaskConical,
  Lock,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { AgrochemicalIngredient, FarmingLogItem } from '@/types/agriculture';
import type { MemberIssuedMaterial } from '@/services/farmingLogApi';
import { computePlotSuggestedDose } from '../../constants/agrochemicalTaxonomy';
import { formatVietnamDate } from './fieldActivityConfig';

interface FieldPesticideFactCardProps {
  item: FarmingLogItem;
  selectedMat: any;
  matchedIngredient?: AgrochemicalIngredient;
  matchedIssued?: MemberIssuedMaterial;
  itemEffectivePhi: number;
  isMemberRole?: boolean;
  plotAreaM2?: number;
  plotCode?: string;
  cropName?: string;
  onApplySuggestedDose?: (qty: number, unit: string) => void;
}

export const FieldPesticideFactCard: React.FC<FieldPesticideFactCardProps> = ({
  item,
  selectedMat,
  matchedIngredient,
  matchedIssued,
  itemEffectivePhi,
  isMemberRole = false,
  plotAreaM2,
  plotCode,
  cropName,
  onApplySuggestedDose,
}) => {
  const [showSafetyDetail, setShowSafetyDetail] = useState(false);

  const formulation = selectedMat?.formulation || matchedIngredient?.formulation || matchedIssued?.formulation || '';
  const labelDosage = selectedMat?.dosage || matchedIssued?.dosage || '';
  const farmerUsageHint = selectedMat?.farmerUsageHint || '';
  const doseMin = selectedMat?.recommendedDoseMin ?? matchedIngredient?.recommended_dose_min ?? null;
  const doseMax = selectedMat?.recommendedDoseMax ?? matchedIngredient?.recommended_dose_max ?? null;
  const doseUnit = selectedMat?.doseUnit || matchedIngredient?.dose_unit || '';

  const plotDose = computePlotSuggestedDose(doseMin, doseMax, doseUnit, plotAreaM2);

  // Expiry check (prefer issued slip batch expiry, then FEFO batch, then material expiryDate)
  const fefoBatch = Array.isArray(selectedMat?.batches)
    ? selectedMat.batches.find((b: any) => Number(b.quantity) > 0) || selectedMat.batches[0]
    : null;
  const expiryDateStr = matchedIssued?.expired_at || fefoBatch?.expired_at || selectedMat?.expiryDate || '';
  let daysUntilExpiry: number | null = matchedIssued?.days_until_expiry ?? null;
  if (daysUntilExpiry === null && expiryDateStr) {
    const expMs = new Date(`${expiryDateStr}T00:00:00`).getTime();
    const todayMs = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00').getTime();
    if (!Number.isNaN(expMs)) {
      daysUntilExpiry = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
    }
  }
  const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;
  const isNearExpiry = daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 30;

  // Crop scope advisory check
  const cropScopes: string[] = Array.isArray(matchedIngredient?.crop_scopes) ? matchedIngredient.crop_scopes : [];
  const normalizedCrop = (cropName || '').toLowerCase();
  const isOutOfCropScope =
    cropScopes.length > 0 &&
    normalizedCrop.length > 2 &&
    !normalizedCrop.includes('cây trồng') &&
    !cropScopes.some((sc) => {
      const s = String(sc).toLowerCase();
      return (
        normalizedCrop.includes(s) ||
        s.includes(normalizedCrop) ||
        (normalizedCrop.includes('ớt') && (s.includes('ớt') || s.includes('rau') || s.includes('cà'))) ||
        s.includes('all') ||
        s.includes('đa cây')
      );
    });

  const safetyNotes = matchedIngredient?.safety_notes || selectedMat?.description || '';

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2 text-[11px]">
      {/* Hàng 1: Thành phần, Dạng thuốc & Khóa chuẩn HTX */}
      <div className="flex flex-wrap items-start justify-between gap-2 text-slate-800">
        <div className="space-y-0.5 break-words whitespace-normal min-w-0 flex-1">
          <div>
            <strong className="text-slate-900">Hoạt chất:</strong>{' '}
            <span className="font-bold text-emerald-950">{item.active_ingredient || 'Theo danh mục Kho HTX'}</span>
            {formulation && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded bg-white border border-slate-300 font-mono text-[10px] font-bold text-slate-700">
                Dạng {formulation}
              </span>
            )}
            {!isMemberRole && item.resistance_group && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200 font-mono text-[10px] font-bold text-indigo-800">
                {item.resistance_group}
              </span>
            )}
          </div>
          {farmerUsageHint && (
            <div className="mt-1 px-2 py-1 rounded-lg bg-emerald-50/90 border border-emerald-200/80 text-emerald-950 leading-snug">
              <strong className="text-emerald-800">Công dụng:</strong> {farmerUsageHint}
            </div>
          )}
          {labelDosage && (
            <div className="text-slate-600 mt-0.5">
              <strong className="text-slate-700">Liều pha gợi ý:</strong> {labelDosage}
            </div>
          )}
        </div>
        <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-1 shrink-0 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
          <Lock className="w-3 h-3" />
          Chuẩn Kho HTX
        </span>
      </div>

      {/* Hàng 2: Liều gợi ý tự tính theo diện tích thửa đất + nút 1 chạm điền nhanh */}
      {plotDose && (
        <div className="p-2 rounded-lg bg-indigo-50/80 border border-indigo-200 text-indigo-950 flex flex-wrap items-center justify-between gap-2">
          <div className="break-words whitespace-normal">
            <span className="font-bold inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              Định mức gợi ý cho thửa {plotCode || ''} ({Math.round(plotAreaM2 || 0).toLocaleString('vi-VN')} m²):
            </span>{' '}
            <strong className="font-mono text-indigo-900">{plotDose.text}</strong>
            {doseMin != null && doseMax != null && doseUnit && (
              <span className="text-indigo-700/90 ml-1">
                (chuẩn {doseMin}–{doseMax} {doseUnit})
              </span>
            )}
          </div>
          {onApplySuggestedDose && (
            <button
              type="button"
              onClick={() => onApplySuggestedDose(Math.round((plotDose.min + plotDose.max) / 2), plotDose.unit)}
              className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-[10.5px] shrink-0 cursor-pointer transition"
            >
              Điền nhanh {Math.round((plotDose.min + plotDose.max) / 2)} {plotDose.unit}
            </button>
          )}
        </div>
      )}

      {/* Hàng 3: Cách ly PHI + Nguồn phiếu xuất kho / Hạn sử dụng */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {itemEffectivePhi > 0 ? (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 font-bold flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              Cách ly <strong>{itemEffectivePhi} ngày</strong> trước khi hái bán.
            </span>
          </div>
        ) : (
          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Chế phẩm sinh học / không cần cách ly (<strong>0 ngày</strong>).
            </span>
          </div>
        )}

        {matchedIssued ? (
          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-emerald-950 font-semibold flex items-center gap-1.5 break-words whitespace-normal">
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>
              Khớp phiếu <strong className="font-mono">{matchedIssued.issue_code}</strong> • Còn{' '}
              <strong className="font-mono">
                {matchedIssued.remaining_usage_quantity.toLocaleString('vi-VN')} {matchedIssued.usage_unit}
              </strong>
              {expiryDateStr ? ` • HSD ${formatVietnamDate(expiryDateStr)}` : ''}
            </span>
          </div>
        ) : (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-50/80 border border-amber-300 text-amber-950 font-semibold flex items-start gap-1.5 break-words whitespace-normal">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Chưa thấy phiếu xuất kho vụ này cho thuốc này — vẫn ghi được nhật ký, phiếu sẽ vào <strong>Luồng Vàng ICS</strong> để kỹ thuật đối soát kho.
              {expiryDateStr ? ` (HSD lô kho: ${formatVietnamDate(expiryDateStr)})` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Cảnh báo đỏ nếu hết hạn sử dụng */}
      {isExpired && (
        <div className="p-2 rounded-lg bg-rose-100 border border-rose-400 text-rose-950 font-bold flex items-start gap-1.5 break-words whitespace-normal">
          <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <span>
            CẢNH BÁO HẾT HẠN SỬ DỤNG: Lô thuốc này đã quá hạn ({formatVietnamDate(expiryDateStr)}). Vui lòng kiểm tra lại vỏ chai hoặc đổi lô còn hạn tại Kho HTX!
          </span>
        </div>
      )}
      {!isExpired && isNearExpiry && (
        <div className="p-2 rounded-lg bg-amber-100/80 border border-amber-300 text-amber-950 font-semibold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span>Lưu ý: Lô thuốc sắp hết hạn ({formatVietnamDate(expiryDateStr)}, còn {daysUntilExpiry} ngày).</span>
        </div>
      )}

      {/* Cảnh báo phạm vi cây trồng nếu lệch */}
      {isOutOfCropScope && (
        <div className="p-2 rounded-lg bg-amber-100/80 border border-amber-300 text-amber-950 font-semibold flex items-start gap-1.5 break-words whitespace-normal">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Kiểm tra đối tượng cây trồng: Danh mục chuẩn ghi nhận cho [{cropScopes.join(', ')}]. Hãy đối chiếu kỹ nhãn chai trước khi phun cho {cropName}.
          </span>
        </div>
      )}

      {/* Progressive Disclosure: Hướng dẫn an toàn & PPE */}
      {safetyNotes && (
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setShowSafetyDetail((v) => !v)}
            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-600 hover:text-emerald-800 cursor-pointer"
          >
            <FlaskConical className="w-3 h-3" />
            <span>{showSafetyDetail ? 'Ẩn lưu ý an toàn & bảo hộ' : 'Xem lưu ý kỹ thuật & an toàn thuốc'}</span>
            {showSafetyDetail ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {showSafetyDetail && (
            <div className="mt-1.5 p-2 rounded-lg bg-white border border-slate-200 text-slate-700 leading-relaxed break-words whitespace-normal">
              {safetyNotes}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
