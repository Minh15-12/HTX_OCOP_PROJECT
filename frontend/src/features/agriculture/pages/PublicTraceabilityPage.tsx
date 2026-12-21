import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Phone, Mail, BadgeCheck, ShieldAlert } from 'lucide-react';
import { fetchPublicTraceability } from '@/services/traceabilityApi';
import type { PublicTraceabilityData } from '@/types/agriculture';
import { TraceProductHero } from '../components/publicTrace/TraceProductHero';
import { TraceQualityAndColdChain } from '../components/publicTrace/TraceQualityAndColdChain';
import { TraceTimelineAndPlotSection } from '../components/publicTrace/TraceTimelineAndPlotSection';

export const PublicTraceabilityPage: React.FC = () => {
  const { lotId = 'LOT-TT-XV003-01-20261015-01' } = useParams<{ lotId: string }>();
  const [copied, setCopied] = useState(false);
  const [showHashDetails, setShowHashDetails] = useState(false);

  const { data: trace, isLoading, isError } = useQuery<PublicTraceabilityData>({
    queryKey: ['public-traceability', lotId],
    queryFn: async () => fetchPublicTraceability(lotId),
    retry: false,
  });

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" role="status" aria-label="Đang tải" />
          <p className="text-sm font-semibold text-slate-600">Đang tải hồ sơ nguồn gốc nông sản OCOP...</p>
        </div>
      </div>
    );
  }

  if (isError || !trace) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-800 pb-16 font-sans">
        <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white px-4 py-2.5 shadow-sm">
          <div className="max-w-3xl mx-auto flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-emerald-300" />
              <span className="font-extrabold tracking-wide uppercase">Cổng Tra Cứu Nguồn Gốc Công Khai (OCOP 148)</span>
            </div>
            <span className="bg-rose-500/80 px-2.5 py-0.5 rounded-full font-bold text-[11px] backdrop-blur-xs">
              Mã Lô Không Khả Dụng
            </span>
          </div>
        </div>

        <div className="max-w-xl mx-auto px-4 pt-12 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-rose-50 border border-rose-200 text-rose-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900">Không Tìm Thấy Hồ Sơ Lô Hàng</h2>
              <p className="font-mono text-xs font-bold text-rose-700 mt-1 break-all bg-rose-50/80 p-2 rounded-xl border border-rose-100">
                {lotId}
              </p>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed text-left bg-slate-50 p-4 rounded-2xl border border-slate-100">
              Mã lô truy xuất nguồn gốc này chưa được kích hoạt hoặc không tồn tại trên hệ thống. Vui lòng kiểm tra lại tem nhãn dán trên sản phẩm hoặc quét lại mã QR GS1 Digital Link.
            </p>

            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                Thử kiểm tra lại
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16 font-sans">
      <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 text-white px-4 py-2.5 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-emerald-300" />
            <span className="font-extrabold tracking-wide uppercase">Cổng Tra Cứu Nguồn Gốc Công Khai (OCOP 148)</span>
          </div>
          <span className="bg-white/20 px-2.5 py-0.5 rounded-full font-bold text-[11px] backdrop-blur-xs">
            Xác thực 100%
          </span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <TraceProductHero trace={trace} copied={copied} onShare={handleShare} />
        <TraceQualityAndColdChain trace={trace} />
        <TraceTimelineAndPlotSection
          trace={trace}
          showHashDetails={showHashDetails}
          onToggleHashDetails={() => setShowHashDetails(!showHashDetails)}
        />

        <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-2">
          <h4 className="text-sm font-black text-slate-900">{trace.cooperative.name || 'Hợp tác xã sản xuất'}</h4>
          {trace.cooperative.address && <p className="text-xs text-slate-500">{trace.cooperative.address}</p>}
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-600 font-bold pt-1">
            {trace.cooperative.hotline && (
              <span className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-600" /> {trace.cooperative.hotline}
              </span>
            )}
            {trace.cooperative.email && (
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-emerald-600" /> {trace.cooperative.email}
              </span>
            )}
          </div>
          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
            Hệ thống Quản lý Nông nghiệp &amp; Đánh giá phân hạng OCOP (QĐ 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg) •{' '}
            {trace.cooperative.name || 'HTX'}
          </div>
        </div>
      </div>
    </div>
  );
};
