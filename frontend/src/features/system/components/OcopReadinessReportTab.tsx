import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Star, FileText, CheckCircle2, Printer, ExternalLink, FileSpreadsheet, Eye } from 'lucide-react';
import { DashboardMetrics } from '@/services/reportApi';
import type { OcopDossierItem } from '@/services/ocopService';
import { openInteractivePrintWindow } from '@/utils/pdfExportUtils';
import { exportToExcel } from '@/utils/exportUtils';
import { useTenantContextStore } from '@/stores/tenantContextStore';
import { Skeleton } from '@/components/ui/Skeleton';
import { escapeHtml, formatDate, getVietnamDateString } from '@/utils/formatters';

interface OcopReadinessReportTabProps {
  metrics: DashboardMetrics | undefined;
  dossiers?: OcopDossierItem[];
  isLoading: boolean;
}

export const OcopReadinessReportTab: React.FC<OcopReadinessReportTabProps> = ({
  metrics,
  dossiers = [],
  isLoading,
}) => {
  const navigate = useNavigate();
  const { activeCooperative } = useTenantContextStore();
  const coopName = activeCooperative?.legal_name || 'Hợp tác xã Nông nghiệp';

  const totalProducts = metrics?.products?.total_products ?? metrics?.totalOcopProducts ?? 0;
  const statusCounts = metrics?.ocopApplications?.status_breakdown ?? metrics?.ocopStatusCounts ?? {};
  const totalApps = metrics?.ocopApplications?.total_applications ?? dossiers.length;

  const inProgressCount =
    (statusCounts['DRAFT'] || 0) +
    (statusCounts['SELF_EVALUATING'] || 0) +
    (statusCounts['SELF_ASSESSING'] || 0) +
    (statusCounts['READY_FOR_SUBMISSION'] || 0) +
    (statusCounts['NEED_REVISION'] || 0);
  const submittedCount = (statusCounts['SUBMITTED'] || 0) + (statusCounts['IN_EVALUATION'] || 0);
  const approvedCount = (statusCounts['APPROVED'] || 0) + (statusCounts['CERTIFIED'] || 0);

  const starCounts = useMemo(() => {
    const map: Record<number, number> = { 3: 0, 4: 0, 5: 0 };
    dossiers.forEach((d) => {
      const s = Number(d.targetStar);
      if (s === 3 || s === 4 || s === 5) map[s] += 1;
    });
    return map;
  }, [dossiers]);

  const handleExportExcel = () => {
    if (dossiers.length > 0) {
      exportToExcel(
        dossiers.map((d, idx) => ({
          STT: idx + 1,
          'Mã hồ sơ': d.code,
          'Sản phẩm OCOP': d.productName,
          'Bộ tiêu chí': `${d.criteriaProductGroupCode ? `${d.criteriaProductGroupCode} · ` : ''}${d.criteriaVersionCode || d.criteriaVersion || ''}`,
          'Mục tiêu sao': `${d.targetStar} sao`,
          'Điểm tự đánh giá': d.totalScore,
          'Tiến độ (%)': d.progressPercent,
          'Trạng thái': d.statusLabel,
          'Ngày trích xuất': formatDate(getVietnamDateString()),
        })),
        'bao_cao_tien_do_ocop',
        'TienDo_OCOP'
      );
      return;
    }
    exportToExcel(
      [
        {
          'Đơn vị HTX': coopName,
          'Tổng sản phẩm OCOP': totalProducts,
          'Tổng hồ sơ đánh giá': totalApps,
          'Đang lập / tự đánh giá': inProgressCount,
          'Đã nộp hội đồng (Tỉnh/TW)': submittedCount,
          'Đã phê duyệt / công nhận': approvedCount,
          'Căn cứ pháp lý': 'QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg',
          'Ngày trích xuất': formatDate(getVietnamDateString()),
        },
      ],
      'bao_cao_tien_do_ocop',
      'TienDo_OCOP'
    );
  };

  const handlePrint = () => {
    const vnDate = getVietnamDateString();
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px; color: #1e293b;">
        <div style="border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="margin: 0; color: #0f766e; font-size: 20px; text-transform: uppercase;">${escapeHtml(coopName)}</h2>
          <h1 style="margin: 6px 0 0 0; color: #0f172a; font-size: 16px;">BÁO CÁO TIẾN ĐỘ & PHÂN HẠNG SẢN PHẨM OCOP</h1>
          <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Quyết định 148/QĐ-TTg & QĐ 1489/QĐ-TTg • Ngày trích xuất: ${escapeHtml(formatDate(vnDate))}</div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px;">
          <div style="padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
            <div style="font-size: 11px; color: #64748b;">Tổng sản phẩm OCOP</div>
            <div style="font-size: 18px; font-weight: bold; color: #0f766e;">${totalProducts} sản phẩm</div>
          </div>
          <div style="padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
            <div style="font-size: 11px; color: #64748b;">Hồ sơ đã nộp thẩm định</div>
            <div style="font-size: 18px; font-weight: bold; color: #0f172a;">${submittedCount} hồ sơ</div>
          </div>
          <div style="padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
            <div style="font-size: 11px; color: #64748b;">Hồ sơ đang lập / tự đánh giá</div>
            <div style="font-size: 18px; font-weight: bold; color: #2563eb;">${inProgressCount} hồ sơ</div>
          </div>
          <div style="padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
            <div style="font-size: 11px; color: #64748b;">Đã phê duyệt / công nhận</div>
            <div style="font-size: 18px; font-weight: bold; color: #16a34a;">${approvedCount} hồ sơ</div>
          </div>
        </div>

        <div style="margin-top: 25px; padding: 15px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
          <h3 style="margin: 0 0 10px 0; font-size: 14px; color: #0f172a;">QUY CHUẨN ĐÁNH GIÁ PHÂN HẠNG SAO THEO QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg:</h3>
          <ul style="font-size: 12px; line-height: 1.6; margin: 0; padding-left: 20px; color: #334155;">
            <li><strong>Sản phẩm OCOP 5 sao (90 - 100 điểm):</strong> Sản phẩm đặc trưng tiêu biểu, chất lượng cao, có tiềm năng xuất khẩu thương mại quốc tế. Thẩm quyền: Hội đồng OCOP Trung ương.</li>
            <li><strong>Sản phẩm OCOP 4 sao (70 - 89 điểm):</strong> Sản phẩm đạt tiêu chuẩn chất lượng cao, bao bì nhãn mác hoàn thiện, có năng lực vươn ra thị trường toàn quốc. Thẩm quyền: UBND Cấp Tỉnh / TP trực thuộc Trung ương.</li>
            <li><strong>Sản phẩm OCOP 3 sao (50 - 69 điểm):</strong> Sản phẩm mang bản sắc địa phương, hoàn thiện các quy định an toàn vệ sinh thực phẩm và truy xuất nguồn gốc. Thẩm quyền: UBND Cấp Tỉnh / TP trực thuộc Trung ương (theo QĐ 1489/QĐ-TTg).</li>
          </ul>
        </div>

        <div style="display: flex; justify-content: space-between; margin-top: 40px; font-size: 12px;">
          <div style="text-align: center;">
            <strong>PHỤ TRÁCH HỒ SƠ OCOP</strong><br/><br/><br/>
            (Ký và ghi rõ họ tên)
          </div>
          <div style="text-align: center;">
            <strong>BAN KIỂM SOÁT HTX</strong><br/><br/><br/>
            (Ký và ghi rõ họ tên)
          </div>
          <div style="text-align: center;">
            <strong>GIÁM ĐỐC HTX</strong><br/><br/><br/>
            (Ký tên và đóng dấu)
          </div>
        </div>
      </div>
    `;

    openInteractivePrintWindow({
      title: `Báo Cáo Tiến Độ OCOP - ${coopName}`,
      filename: `bao_cao_tien_do_ocop_${vnDate}.html`,
      contentHtml: html,
      orientation: 'landscape',
    });
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tổng sản phẩm OCOP số hóa</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-24 mt-2" />
          ) : (
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {totalProducts} <span className="text-xs font-bold text-slate-500">sản phẩm</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Có hồ sơ số hóa trên hệ thống
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tổng số hồ sơ đánh giá</span>
            <FileText className="w-4 h-4 text-blue-600" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="text-2xl font-black text-blue-700 mt-1">
              {totalApps} <span className="text-xs font-bold text-slate-500">bộ hồ sơ</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Theo Bộ tiêu chí QĐ 148 & 1489
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Đã nộp thẩm định / Đã duyệt</span>
            <CheckCircle2 className="w-4 h-4 text-purple-600" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-20 mt-2" />
          ) : (
            <div className="text-2xl font-black text-purple-700 mt-1">
              {submittedCount} <span className="text-xs font-bold text-slate-500">chờ duyệt</span>
              <span className="text-sm font-black text-emerald-700 ml-2">/ {approvedCount} xong</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Đang lập / tự đánh giá: {inProgressCount} hồ sơ
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Cơ cấu mục tiêu sao thực tế</span>
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
          </div>
          {isLoading ? (
            <Skeleton className="h-8 w-28 mt-2" />
          ) : (
            <div className="text-xs font-black text-slate-900 mt-2 flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">3★: {starCounts[3]}</span>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">4★: {starCounts[4]}</span>
              <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-bold">5★: {starCounts[5]}</span>
            </div>
          )}
          <div className="text-[11px] text-slate-400 mt-1 font-medium">
            Tổng hợp trực tiếp từ hồ sơ OCOP hiện có
          </div>
        </div>
      </div>

      {/* Guidelines & Quick Action Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Quy chuẩn Pháp lý & Tiến trình Đánh giá Hồ sơ OCOP
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Áp dụng Quyết định số 148/QĐ-TTg ngày 24/02/2023 và Quyết định số 1489/QĐ-TTg ngày 06/07/2025 của Thủ tướng Chính phủ.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/ocop/reports')}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-emerald-600" />
              <span>Biểu đồ Radar & Doanh thu OCOP</span>
            </button>
            <button
              onClick={handleExportExcel}
              className="px-3.5 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel (.xlsx)
            </button>
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" /> In / Lưu PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          <div className="p-4 rounded-xl border border-sky-100 bg-sky-50/50 space-y-2">
            <div className="flex items-center gap-1.5 text-sky-800 font-extrabold text-xs">
              <Star className="w-4 h-4 fill-sky-600 text-sky-600" />
              <span>HẠNG 3 SAO (50 - 69 ĐIỂM)</span>
            </div>
            <p className="text-[12px] text-slate-600 leading-relaxed">
              Sản phẩm có bản sắc địa phương, hoàn thiện điều kiện cơ sở pháp lý, nguồn gốc nguyên liệu và an toàn thực phẩm.
            </p>
            <div className="text-[11px] font-bold text-sky-900 pt-1 border-t border-sky-200/60">
              Thẩm quyền: UBND Cấp Tỉnh (QĐ 1489/QĐ-TTg)
            </div>
          </div>

          <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/50 space-y-2">
            <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-xs">
              <Star className="w-4 h-4 fill-emerald-600 text-emerald-600" />
              <span>HẠNG 4 SAO (70 - 89 ĐIỂM)</span>
            </div>
            <p className="text-[12px] text-slate-600 leading-relaxed">
              Sản phẩm đạt chất lượng cao, bao bì truy xuất GS1 QR chuẩn hóa, thương hiệu ổn định và phân phối liên tỉnh.
            </p>
            <div className="text-[11px] font-bold text-emerald-900 pt-1 border-t border-emerald-200/60">
              Thẩm quyền: UBND Cấp Tỉnh
            </div>
          </div>

          <div className="p-4 rounded-xl border border-purple-100 bg-purple-50/50 space-y-2">
            <div className="flex items-center gap-1.5 text-purple-800 font-extrabold text-xs">
              <Star className="w-4 h-4 fill-purple-600 text-purple-600" />
              <span>HẠNG 5 SAO (90 - 100 ĐIỂM)</span>
            </div>
            <p className="text-[12px] text-slate-600 leading-relaxed">
              Sản phẩm tiêu biểu đặc sắc quốc gia, đạt các chứng nhận quốc tế (GlobalGAP, Organic, ISO), đủ tiêu chuẩn xuất khẩu.
            </p>
            <div className="text-[11px] font-bold text-purple-900 pt-1 border-t border-purple-200/60">
              Thẩm quyền: Hội đồng OCOP Quốc gia
            </div>
          </div>
        </div>

        {/* Live per-dossier progress table */}
        <div className="pt-2 space-y-2.5">
          <h4 className="text-xs font-black uppercase text-slate-700">
            Tiến độ chi tiết từng hồ sơ OCOP ({dossiers.length})
          </h4>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Mã hồ sơ</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Sản phẩm OCOP</th>
                  <th className="py-2.5 px-3">Bộ tiêu chí</th>
                  <th className="py-2.5 px-3 text-right">Điểm tự chấm</th>
                  <th className="py-2.5 px-3">Tiến độ</th>
                  <th className="py-2.5 px-3 text-center">Trạng thái</th>
                  <th className="py-2.5 px-3 text-right">Xem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">Đang tải danh sách hồ sơ OCOP...</td>
                  </tr>
                ) : dossiers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">Chưa có hồ sơ OCOP nào.</td>
                  </tr>
                ) : (
                  dossiers.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">{d.code}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 break-words whitespace-normal">{d.productName}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-800 whitespace-nowrap">
                        {d.criteriaProductGroupCode ? `${d.criteriaProductGroupCode} · ` : ''}
                        {d.criteriaVersionCode || d.criteriaVersion || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {d.totalScore.toFixed(1)}đ
                      </td>
                      <td className="py-2.5 px-3 min-w-[120px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                d.progressPercent >= 100
                                  ? 'bg-emerald-600'
                                  : d.progressPercent >= 60
                                  ? 'bg-sky-500'
                                  : 'bg-amber-500'
                              }`}
                              style={{ width: `${Math.min(d.progressPercent, 100)}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-[11px] text-slate-700 w-11 text-right">
                            {d.progressPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className={`pill-badge text-[10px] ${
                          d.status === 'APPROVED' || d.status === 'CERTIFIED'
                            ? 'pill-green'
                            : d.status === 'SUBMITTED' || d.status === 'IN_EVALUATION'
                            ? 'pill-blue'
                            : 'pill-amber'
                        }`}>
                          {d.statusLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/ocop/dossiers/${d.id}`)}
                          className="p-1 text-slate-500 hover:text-emerald-700 cursor-pointer"
                          title="Mở chi tiết hồ sơ"
                        >
                          <Eye className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

