import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  Loader2,
  ShieldCheck,
  Split,
  Trash2,
  Ban,
} from 'lucide-react';
import type { TankMixCheckResult } from '@/types/agriculture';
import { formatVietnamDate } from './fieldActivityConfig';

interface FieldTankMixSafetyPanelProps {
  compatibilityResult?: TankMixCheckResult | null;
  isCheckingCompatibility?: boolean;
  effectiveMaxPhi: number;
  safeHarvestDate: string;
  itemCount: number;
  onOpenConflictAction?: (branch: 'SPLIT' | 'INCIDENT') => void;
  onRemoveProhibitedItems?: () => void;
}

const WALES_FRIENDLY_TYPE: Record<string, string> = {
  W: 'Thuốc dạng gói / bột cốm (cho vào trước để tan hết)',
  A: 'Thuốc dạng sữa / sinh học',
  L: 'Thuốc dạng nước lỏng hòa tan',
  E: 'Thuốc dạng nhũ dầu / dầu khoáng',
  S: 'Chất bám dính / phụ gia (cho vào sau cùng)',
};

export const FieldTankMixSafetyPanel: React.FC<FieldTankMixSafetyPanelProps> = ({
  compatibilityResult,
  isCheckingCompatibility = false,
  effectiveMaxPhi,
  safeHarvestDate,
  itemCount,
  onOpenConflictAction,
  onRemoveProhibitedItems,
}) => {
  const severity = compatibilityResult?.overall_severity;
  const formattedSafeDate = formatVietnamDate(safeHarvestDate);

  // Trạng thái CHỜ (chưa chọn thuốc nào) -> luôn hiển thị rõ 3 việc hệ thống sẽ kiểm tra giúp nông dân
  if (!isCheckingCompatibility && !compatibilityResult) {
    return (
      <div className="p-3.5 rounded-2xl bg-white/95 border border-slate-200 text-xs text-slate-700 space-y-2">
        <div className="font-black text-slate-900 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Kiểm tra An toàn Bình thuốc (Tự động chạy ngay khi bạn chọn thuốc)</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
            <strong className="text-slate-900 block">1. Kiểm tra thuốc cấm</strong>
            <span>Tự báo chặn ngay nếu thuốc thuộc danh mục cấm lưu hành.</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
            <strong className="text-slate-900 block">2. Kiểm tra pha chung</strong>
            <span>Báo đèn Đỏ / Vàng nếu 2 thuốc kỵ nhau, dễ cháy lá hoặc lắng cặn.</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
            <strong className="text-slate-900 block">3. Tính ngày được hái</strong>
            <span>Tự lấy theo thuốc đợi lâu nhất để bảo đảm an toàn bán hàng.</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={`p-4 rounded-2xl border-2 space-y-3 text-xs transition-all ${
        isCheckingCompatibility
          ? 'bg-white border-slate-300 text-slate-800'
          : severity === 'PROHIBITED' || severity === 'CRITICAL_CONFLICT'
          ? 'bg-rose-100/90 border-rose-500 text-rose-950'
          : severity === 'CAUTION'
          ? 'bg-amber-50 border-amber-400 text-amber-950'
          : 'bg-emerald-50 border-emerald-400 text-emerald-950'
      }`}
    >
      {/* Dòng tiêu đề Đèn giao thông 3 màu */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-black text-[13px]">
        <div className="flex items-center gap-2">
          {isCheckingCompatibility ? (
            <Loader2 className="w-4 h-4 animate-spin text-slate-600 shrink-0" />
          ) : severity === 'SAFE' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          ) : severity === 'CAUTION' ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          ) : severity === 'PROHIBITED' ? (
            <Ban className="w-5 h-5 text-rose-700 shrink-0" />
          ) : (
            <FlaskConical className="w-5 h-5 text-rose-700 shrink-0" />
          )}

          <span>
            {isCheckingCompatibility
              ? 'Đang kiểm tra thuốc cấm, xung đột pha chung & lịch sử thửa...'
              : severity === 'PROHIBITED'
              ? '⛔ ĐÈN ĐỎ KHÓA: THUỐC BỊ CẤM / ĐÌNH CHỈ SỬ DỤNG'
              : severity === 'CRITICAL_CONFLICT'
              ? '🔴 ĐÈN ĐỎ NGUY HIỂM: KHÔNG ĐƯỢC PHA CHUNG BÌNH!'
              : severity === 'CAUTION'
              ? '🟡 ĐÈN VÀNG LƯU Ý: CẦN PHA THỬ TRƯỚC & ĐỔ ĐÚNG THỨ TỰ'
              : '🟢 ĐÈN XANH AN TOÀN: CÓ THỂ PHA VÀ PHUN BÌNH NÀY'}
          </span>
        </div>

        {!isCheckingCompatibility && severity === 'SAFE' && (
          <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold">
            Hái an toàn từ {formattedSafeDate} (đợi {effectiveMaxPhi} ngày)
          </span>
        )}
      </div>

      {/* Chi tiết các cảnh báo cụ thể bằng chữ dễ đọc */}
      {!isCheckingCompatibility && compatibilityResult?.warnings && compatibilityResult.warnings.length > 0 && (
        <ul className="space-y-1.5 text-[11.5px]">
          {compatibilityResult.warnings.map((w, i) => (
            <li
              key={i}
              className="p-2.5 rounded-xl bg-white/95 border border-current/20 break-words whitespace-normal space-y-1"
            >
              <div className="font-bold text-slate-900">
                {w.pair && w.pair.length > 0 ? `• ${w.pair.join(' + ')}: ` : '• '}
                <span className="font-semibold text-slate-800">{w.reason}</span>
              </div>
              {w.recommendation && (
                <div className="text-slate-700">
                  <strong className="text-slate-900">Nên làm:</strong> {w.recommendation}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Hướng dẫn hành động 1 chạm cho nông dân theo từng mức độ */}
      {!isCheckingCompatibility && severity === 'PROHIBITED' && (
        <div className="p-3 rounded-xl bg-white border border-rose-300 space-y-2 text-[11.5px]">
          <p className="font-semibold text-rose-900 leading-relaxed">
            <strong>Hướng dẫn xử lý cho bà con:</strong> Thuốc này không được phép dùng trên vườn VietGAP. Hãy xóa dòng thuốc bị cấm hoặc đổi sang thuốc an toàn trong Kho HTX.
          </p>
          {onRemoveProhibitedItems && (
            <button
              type="button"
              onClick={onRemoveProhibitedItems}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black text-xs transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa thuốc bị cấm khỏi bình ngay</span>
            </button>
          )}
        </div>
      )}

      {!isCheckingCompatibility && severity === 'CRITICAL_CONFLICT' && (
        <div className="p-3 rounded-xl bg-white border border-rose-300 space-y-2.5 text-[11.5px]">
          <p className="font-semibold text-rose-950 leading-relaxed">
            <strong>Hướng dẫn xử lý cho bà con:</strong> Không trộn chung 2 thuốc này vào cùng một bình vì dễ gây cháy lá, hỏng thuốc hoặc ảnh hưởng vườn. Hãy chọn đúng tình huống hiện tại:
          </p>
          {onOpenConflictAction && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenConflictAction('SPLIT')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs transition cursor-pointer"
              >
                <Split className="w-3.5 h-3.5" />
                <span>Chưa pha — Tách làm 2 bình riêng (Khuyên dùng)</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenConflictAction('INCIDENT')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs transition cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Đã lỡ phun rồi — Khai báo để kỹ thuật hỗ trợ</span>
              </button>
            </div>
          )}
        </div>
      )}

      {!isCheckingCompatibility && severity === 'CAUTION' && (
        <div className="p-3 rounded-xl bg-white border border-amber-300 text-[11.5px] leading-relaxed break-words whitespace-normal">
          <strong className="font-black text-amber-950 block mb-0.5">Hướng dẫn xử lý cho bà con:</strong>
          <span>
            Trước khi pha đầy bình, nên pha thử 1 ít trong ca nước sạch 1–2 phút xem có bị vón cục hay lắng cặn không, rồi đổ lần lượt theo đúng thứ tự bên dưới.
          </span>
        </div>
      )}

      {/* Thứ tự đổ thuốc vào bình đánh số Bước 1 -> 2 -> 3 dễ hiểu */}
      {!isCheckingCompatibility &&
        compatibilityResult?.wales_order &&
        compatibilityResult.wales_order.length >= 2 && (
          <div className="p-3 rounded-xl bg-white/95 border border-current/20 text-[11.5px] space-y-2">
            <div className="font-black text-slate-900">
              Thứ tự đổ thuốc vào bình (đổ nước nửa bình trước, khuấy tan từng loại):
            </div>
            <ol className="space-y-1.5">
              {compatibilityResult.wales_order.map((step, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200/80 break-words whitespace-normal"
                >
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-white font-black text-[10.5px] flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="font-black text-slate-900">{step.material_name}</span>
                    <span className="text-slate-600 block text-[11px]">
                      {WALES_FRIENDLY_TYPE[step.code] || step.label}{' '}
                      <span className="font-mono text-[10px] text-slate-400">({step.code})</span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

      {/* Tóm tắt số ngày đợi hái khi pha >= 1 thuốc */}
      {!isCheckingCompatibility && severity !== 'SAFE' && (
        <div className="pt-1 text-[11px] font-bold flex flex-wrap items-center justify-between gap-2">
          <span>Thời gian đợi an toàn ({itemCount} loại thuốc, lấy theo thuốc đợi lâu nhất):</span>
          <span className="font-mono font-black px-2 py-0.5 rounded bg-white border border-current/20">
            Đợi {effectiveMaxPhi} ngày • Hái từ {formattedSafeDate}
          </span>
        </div>
      )}
    </div>
  );
};
