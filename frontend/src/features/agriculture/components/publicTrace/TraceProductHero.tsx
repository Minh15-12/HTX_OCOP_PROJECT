import React from 'react';
import {
  Award,
  MapPin,
  Sprout,
  Phone,
  Building,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { QrCodeSvg } from '../QrCodeSvg';
import type { PublicTraceabilityData } from '@/types/agriculture';

interface TraceProductHeroProps {
  trace: PublicTraceabilityData;
  copied: boolean;
  onShare: () => void;
}

export const TraceProductHero: React.FC<TraceProductHeroProps> = ({ trace, copied, onShare }) => {
  return (
    <>
      {trace.is_recalled && (
        <div className="bg-rose-50 border-2 border-rose-500 rounded-3xl p-5 shadow-lg space-y-3 animate-fade-in text-rose-950">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-rose-600 text-white rounded-2xl shadow-sm shrink-0">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-600 text-white uppercase tracking-wider">
                  THÔNG BÁO KHẨN CẤP
                </span>
                <span className="text-xs font-bold text-rose-800">Thu hồi theo quy trình VietGAP Mục 4.10</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-rose-900 mt-1">LÔ HÀNG NÀY ĐANG ĐƯỢC THU HỒI</h2>
              <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                Hợp tác xã đã kích hoạt lệnh thu hồi đối với lô nông sản mã{' '}
                <strong className="font-mono text-rose-950">{trace.lot_code}</strong>.
              </p>
            </div>
          </div>

          <div className="bg-white/80 p-3.5 rounded-2xl border border-rose-200 text-xs space-y-2">
            <div>
              <span className="font-bold text-slate-600">Lý do thu hồi / Nội dung kiểm định:</span>
              <p className="font-bold text-rose-900 mt-0.5">
                {trace.recall_reason || 'Diễn tập thu hồi sản phẩm định kỳ hoặc kiểm định an toàn thực phẩm.'}
              </p>
            </div>
            {trace.recalled_at && (
              <div className="text-[11px] text-slate-500">
                Thời điểm kích hoạt lệnh: <strong className="font-mono text-slate-700">{trace.recalled_at}</strong>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs">
            <p className="text-rose-800 text-[11px] leading-snug">
              Đại lý hoặc người tiêu dùng vui lòng dừng tiêu thụ và liên hệ đơn vị sản xuất để được hỗ trợ:
            </p>
            {trace.cooperative.hotline && (
              <a
                href={`tel:${trace.cooperative.hotline}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs self-start sm:self-auto shrink-0"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Hotline: {trace.cooperative.hotline}</span>
              </a>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200 shadow-md overflow-hidden">
        <div className="p-6 sm:p-8 bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-white border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              {trace.certifications.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 mb-2.5">
                  <Award className="w-3.5 h-3.5 text-amber-600" />{' '}
                  {trace.certifications.find((c) => c.badge_label.includes('OCOP'))?.badge_label ||
                    trace.certifications[0].badge_label}
                </span>
              )}
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight">
                {trace.product.name || 'Sản phẩm nông nghiệp'}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-800 font-bold mt-1">
                {trace.cooperative.name || 'Hợp tác xã sản xuất'}
              </p>
              <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-500 mt-2">
                {trace.cooperative.province && (
                  <span className="flex items-center gap-1 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" /> {trace.cooperative.province}
                  </span>
                )}
                <span className="flex items-center gap-1 font-mono font-semibold text-slate-700">
                  <Building className="w-3.5 h-3.5 text-slate-400" /> Mã PUC: {trace.product.puc_code || '—'}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center bg-white p-3 rounded-2xl border border-slate-200 shadow-sm shrink-0">
              <QrCodeSvg
                value={
                  trace.qr_verify_url && trace.qr_verify_url.startsWith('http')
                    ? trace.qr_verify_url
                    : `${window.location.origin}/trace/${trace.lot_code}`
                }
                size={96}
              />
              <span className="text-[9px] font-mono text-slate-400 mt-1 uppercase font-bold">Mã GS1 Chuẩn</span>
            </div>
          </div>

          {trace.product.description && (
            <p className="mt-4 text-xs sm:text-sm text-slate-600 leading-relaxed bg-white/80 p-3.5 rounded-2xl border border-slate-100">
              {trace.product.description}
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-2xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Phân hạng</span>
              <span className="text-xs font-black text-emerald-700">{trace.product.grade || '—'}</span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-2xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Độ ngọt Brix</span>
              <span className="text-xs font-black text-slate-900">
                {trace.product.brix_level != null ? `${trace.product.brix_level}° Brix` : '—'}
              </span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-2xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Độ đồng đều</span>
              <span className="text-xs font-black text-slate-900">
                {trace.product.uniformity_rate != null ? `${trace.product.uniformity_rate}%` : '—'}
              </span>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-center shadow-2xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Kiểm soát PHI</span>
              <span className="text-xs font-black text-emerald-700">
                {trace.kcs_inspection.phi_status === 'IN_QUARANTINE'
                  ? 'Đang cách ly'
                  : trace.kcs_inspection.phi_status === 'SAFE'
                    ? 'An toàn PHI'
                    : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] uppercase tracking-wider font-extrabold text-slate-400 block">
              Mã Lô Định Danh Toàn Cầu (GS1 Lot Code):
            </span>
            <span className="font-mono text-base sm:text-lg font-black text-slate-900 block mt-0.5">
              {trace.lot_code}
            </span>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
              {trace.gtin && (
                <>
                  <span>
                    Mã GTIN-13: <strong className="font-mono text-slate-800">{trace.gtin}</strong>
                  </span>
                  <span>•</span>
                </>
              )}
              <span>
                Thu hoạch: <strong>{trace.product.harvest_date || '—'}</strong>
              </span>
              <span>•</span>
              <span>
                HSD: <strong>{trace.product.expiry_date || '—'}</strong>
              </span>
            </div>
          </div>

          <button
            onClick={onShare}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition self-start sm:self-auto"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{copied ? 'Đã sao chép link!' : 'Chia sẻ chứng thực'}</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Sprout className="w-5 h-5 text-emerald-600" />
            Nguồn Gốc Cây Giống &amp; Hợp Đồng Bao Tiêu Chuẩn OCOP
          </h2>
          {trace.product.variety && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
              {trace.product.variety}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 space-y-2">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Cơ sở cung cấp hạt giống:</span>
              <p className="font-bold text-slate-800 mt-0.5">{trace.product.seed_supplier || 'Chưa cập nhật'}</p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Nghiệm thu xuất vườn cây giống:
              </span>
              <p className="text-slate-600 font-medium mt-0.5">
                {trace.product.seedling_standard_checklist
                  ? `Tuổi cây: ${trace.product.seedling_standard_checklist.age_days ?? '—'} ngày • Chiều cao: ${trace.product.seedling_standard_checklist.height_cm ?? '—'} cm • ${trace.product.seedling_standard_checklist.root_status || 'Đạt chuẩn'}`
                  : 'Theo hồ sơ mùa vụ của HTX'}
              </p>
            </div>
          </div>

          <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 space-y-2">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Hợp đồng bao tiêu thương mại:</span>
              <p className="font-bold text-slate-800 mt-0.5">
                {trace.product.buyer_contract_info?.buyer_name || 'Chưa cập nhật'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Cơ sở đóng gói (PHC):</span>
                <p className="font-mono font-bold text-slate-700">{trace.product.buyer_contract_info?.phc_code || '—'}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Hạn mức PUC Quota:</span>
                <p className="font-bold text-emerald-700">
                  {trace.product.puc_quota_kg ? `${trace.product.puc_quota_kg.toLocaleString('vi-VN')} kg` : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
