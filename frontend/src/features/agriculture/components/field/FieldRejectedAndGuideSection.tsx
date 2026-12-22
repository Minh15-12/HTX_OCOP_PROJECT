import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Edit3,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import type { FarmingLog } from '@/types/agriculture';
import { ACTIVITY_TYPES_META } from '@/types/agriculture';
import { buildFarmerIssueGuides, type CorrectionSectionKey } from './farmerCorrectionGuides';

interface FieldRejectedAndGuideSectionProps {
  rejectedLogs: FarmingLog[];
  isManagerOrOfficer: boolean;
  onStartCorrection: (log: FarmingLog, focusSection?: CorrectionSectionKey) => void;
  onNavigateLogbook: () => void;
}

export const FieldRejectedAndGuideSection: React.FC<FieldRejectedAndGuideSectionProps> = ({
  rejectedLogs,
  isManagerOrOfficer,
  onStartCorrection,
  onNavigateLogbook,
}) => {
  const [showGuide, setShowGuide] = useState<boolean>(false);

  return (
    <div className="space-y-3">
      {/* 1. Cảnh báo nổi bật nhất: Nhật ký bị ICS trả về cần bà con sửa hoặc ghi lại */}
      {rejectedLogs.length > 0 && (
        <section
          aria-label="Cảnh báo nhật ký cần sửa lại"
          className="rounded-3xl border-2 border-rose-400 bg-rose-50/95 p-4 sm:p-5 space-y-3.5 text-xs text-rose-950 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-black text-rose-900">
                  Cần Sửa / Ghi Lại Ngay: Có {rejectedLogs.length} nhật ký cần bà con chỉnh lại
                </h2>
                <p className="text-[11.5px] text-rose-800 font-medium mt-0.5 leading-relaxed">
                  Bà con không cần viết lại từ đầu. Bấm thẳng vào <strong>nhãn lỗi màu đỏ/vàng</strong> hoặc nút{' '}
                  <strong>&ldquo;Sửa &amp; Gửi lại ngay&rdquo;</strong> để nhảy đúng chỗ cần sửa:
                </p>
              </div>
            </div>

            {isManagerOrOfficer && (
              <button
                type="button"
                onClick={onNavigateLogbook}
                className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] transition cursor-pointer shrink-0"
              >
                Mở Bàn Hậu Kiểm ICS
              </button>
            )}
          </div>

          {/* Hướng dẫn 3 bước sửa cực dễ hiểu cho nông dân */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white/80 border border-rose-200 rounded-2xl p-3 text-[11px]">
            <div className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-rose-700 text-white font-black flex items-center justify-center shrink-0 text-[10px]">
                1
              </span>
              <span>
                <strong className="text-rose-950 block">Xem lý do trả về</strong>
                Đọc phần chữ đỏ xem sai số lượng, sai đơn vị, mờ ảnh hay gửi trùng.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-rose-700 text-white font-black flex items-center justify-center shrink-0 text-[10px]">
                2
              </span>
              <span>
                <strong className="text-rose-950 block">Chọn đúng cách xử lý</strong>
                Sửa đúng số/ngày rồi gửi lại; nếu bấm nhầm 2 lần thì chọn tab <strong>Hủy bản ghi</strong>.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-700 text-white font-black flex items-center justify-center shrink-0 text-[10px]">
                3
              </span>
              <span>
                <strong className="text-emerald-950 block">Giữ chuẩn VietGAP</strong>
                Hệ thống tự lưu vết phiên bản sửa và cập nhật lại ngày cách ly an toàn.
              </span>
            </div>
          </div>

          {/* Danh sách từng phiếu bị từ chối trên tất cả thửa đất */}
          <div className="space-y-2">
            {rejectedLogs.map((rl) => {
              const actLabel = ACTIVITY_TYPES_META[rl.activity_type]?.label || rl.activity_type;
              const issueGuides = buildFarmerIssueGuides(rl);
              const materialSummary =
                rl.items && rl.items.length > 0
                  ? rl.items.map((it) => `${it.material_name} (${it.quantity_applied} ${it.unit})`).join(' + ')
                  : rl.material_name
                  ? `${rl.material_name} (${rl.quantity_applied ?? ''} ${rl.unit || ''})`
                  : null;

              return (
                <div
                  key={rl.id}
                  className="p-3.5 rounded-2xl bg-white border border-rose-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-black text-rose-900 bg-rose-100 px-2 py-0.5 rounded-lg border border-rose-200">
                        {rl.plot_code || 'Thửa đất'}
                      </span>
                      <span className="font-bold text-slate-800">{actLabel}</span>
                      <span className="text-slate-500 font-mono text-[11px]">&bull; {rl.activity_date}</span>
                      {isManagerOrOfficer && rl.performer_name && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          👤 {rl.performer_name}
                        </span>
                      )}
                    </div>
                    {issueGuides.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {issueGuides.map((g) => (
                          <button
                            key={g.code}
                            type="button"
                            onClick={() => onStartCorrection(rl, g.section)}
                            title={`${g.title} — bấm để nhảy tới đúng chỗ sửa`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black border cursor-pointer transition ${
                              g.severity === 'FAIL'
                                ? 'bg-rose-100 hover:bg-rose-200 text-rose-900 border-rose-300'
                                : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                            }`}
                          >
                            <span>{g.emoji}</span>
                            <span>{g.shortChip}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {materialSummary && (
                      <div className="text-[11px] font-semibold text-slate-700 break-words whitespace-normal">
                        Vật tư đã ghi: <span className="text-slate-900">{materialSummary}</span>
                      </div>
                    )}
                    <div className="p-2 rounded-xl bg-rose-50/90 border border-rose-200 text-rose-900 font-semibold break-words whitespace-normal">
                      <span className="font-black text-rose-700">Ghi chú của Kỹ sư: </span>
                      {rl.rejection_reason || 'Cần kiểm tra lại thông tin thực tế và bổ sung giải trình.'}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartCorrection(rl, issueGuides[0]?.section)}
                    className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shrink-0 transition shadow-xs cursor-pointer active:scale-95"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Sửa &amp; Gửi lại ngay</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Thanh hướng dẫn ngắn gọn cho bà con khi ghi mới ngoài đồng */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left font-bold cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Hướng dẫn nhanh 3 bước ghi Nhật ký An toàn (tránh thuốc cấm &amp; nhầm bình pha)</span>
          </span>
          {showGuide ? (
            <ChevronUp className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
          )}
        </button>

        {showGuide && (
          <div className="mt-3 pt-3 border-t border-emerald-200 grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11.5px]">
            <div className="p-2.5 rounded-xl bg-white border border-emerald-100 space-y-1">
              <div className="font-black text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Bước 1: Chọn đúng thửa đất</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Nhìn thẻ màu cam nếu thửa đang <strong>cách ly thuốc</strong> để không thu hoạch sớm trước ngày an toàn.
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-emerald-100 space-y-1">
              <div className="font-black text-emerald-900 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                <span>Bước 2: Chọn việc &amp; xem đèn an toàn</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Chọn đúng 1 trong 9 việc ngoài đồng. Khi phun thuốc, xem bảng <strong>Đèn Xanh / Vàng / Đỏ</strong>: thấy Đỏ mà <em>chưa pha</em> hãy tách thành 2 bình.
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-emerald-100 space-y-1">
              <div className="font-black text-emerald-900 flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-rose-600" />
                <span>Bước 3: Chụp ảnh nhãn &amp; Bấm Gửi</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Chụp ảnh mới ngay tại ruộng (không dùng lại ảnh cũ). Ghi nhầm có thể bấm <strong>Sửa / Hủy</strong> ở ngay dưới lịch sử.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
