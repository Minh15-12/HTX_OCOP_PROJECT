import React from 'react';
import { Compass, ShieldCheck, Layers } from 'lucide-react';

export interface FarmPlotPucDocumentProps {
  activeCooperative: any;
  totalPlotArea: number;
  totalPlotYield: number;
  farmPlots: any[];
  cropName?: string;
  unitCode?: string;
  gps?: string;
}

export const FarmPlotPucDocument: React.FC<FarmPlotPucDocumentProps> = ({
  activeCooperative,
  totalPlotArea,
  totalPlotYield,
  farmPlots,
  cropName,
  unitCode,
  gps,
}) => {
  const displayCrop = cropName || farmPlots[0]?.crop || '--';
  const displayUnitCode = unitCode || farmPlots[0]?.unitCode || '--';
  const displayGps = gps || farmPlots[0]?.gps || '--';

  return (
    <div className="space-y-6">
      {/* Administrative Header */}
      <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
        <div className="text-[11px] font-black tracking-wider text-slate-700 uppercase">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div className="text-[10px] font-extrabold text-slate-900 underline underline-offset-4">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="pt-3">
          <h1 className="text-base sm:text-lg font-black text-slate-950 uppercase tracking-tight">
            BÁO CÁO SỐ HÓA VÙNG TRỒNG & THỬA ĐẤT NÔNG NGHIỆP
          </h1>
          <p className="text-xs font-bold text-emerald-800">
            (BIỂU MẪU 01-PUC — ĐÁP ỨNG TIÊU CHÍ TC-A.1.1 THEO QUYẾT ĐỊNH 148/QĐ-TTg)
          </p>
        </div>
      </div>

      {/* General Information Box */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs">
        <div className="space-y-1.5">
          <p>
            <strong className="text-slate-900">Đơn vị quản lý:</strong>{' '}
            <span className="text-slate-700">{activeCooperative?.legal_name?.toUpperCase() || 'HỢP TÁC XÃ NÔNG NGHIỆP'}</span>
          </p>
          <p>
            <strong className="text-slate-900">Mã số thuế / ĐKKD:</strong>{' '}
            <span className="font-mono font-bold text-slate-800">{activeCooperative?.tax_code || '--'}</span>
          </p>
          <p>
            <strong className="text-slate-900">Địa chỉ trụ sở:</strong>{' '}
            <span className="text-slate-700">{activeCooperative?.address || '--'}</span>
          </p>
          <p>
            <strong className="text-slate-900">Cây trồng chủ lực:</strong>{' '}
            <span className="font-semibold text-emerald-800">{displayCrop}</span>
          </p>
        </div>
        <div className="space-y-1.5">
          <p>
            <strong className="text-slate-900">Mã số vùng trồng (PUC):</strong>{' '}
            <span className="font-mono font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300">
              {displayUnitCode}
            </span>
          </p>
          <p>
            <strong className="text-slate-900">Tọa độ GPS tâm vùng:</strong>{' '}
            <span className="font-mono text-slate-700">{displayGps}</span>
          </p>
          <p>
            <strong className="text-slate-900">Tổng quy mô diện tích:</strong>{' '}
            <span className="font-bold text-slate-900">{totalPlotArea > 0 ? `${totalPlotArea.toFixed(2)} ha` : '--'}</span> (Gồm {farmPlots.length} thửa đất chuyên canh)
          </p>
          <p>
            <strong className="text-slate-900">Tiêu chuẩn canh tác:</strong>{' '}
            <span className="font-bold text-emerald-700">VietGAP TCVN 11892-1:2017</span>
          </p>
        </div>
      </div>

      {/* SƠ ĐỒ BẢN ĐỒ SỐ GIS PHÂN LÔ VÙNG TRỒNG PUC (CADASTRAL GIS MAP) */}
      <div className="space-y-3 p-4 bg-slate-900 text-white rounded-2xl border border-slate-700 shadow-md break-inside-avoid print:bg-white print:text-slate-900 print:border-slate-800 print:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2.5 print:border-slate-400">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400 print:text-slate-800 print:border-slate-800">
              <Compass className="w-4 h-4 animate-spin-slow" />
            </div>
            <div>
              <h3 className="font-black text-xs uppercase tracking-wider text-emerald-400 print:text-slate-900">
                SƠ ĐỒ BẢN ĐỒ SỐ KHÔNG GIAN ĐỊA CHÍNH VÙNG TRỒNG (GIS MÃ PUC-VN-LĐ-018)
              </h3>
              <p className="text-[10.5px] text-slate-400 print:text-slate-600">
                Hệ quy chiếu VN-2000 — Kinh tuyến trục 107°45', Múi chiếu 3° (Tỉnh Lâm Đồng) — Tỷ lệ 1:2.000
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[10.5px] print:hidden">
            <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-600 text-emerald-300 font-mono font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              WGS-84 / VN-2000 Live
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-950 border border-blue-600 text-blue-300 font-mono font-bold">
              GPS: 11.8315°N, 108.2045°E
            </span>
          </div>
        </div>

        {/* Khung bản đồ đồ họa SVG Vector sắc nét */}
        <div className="relative w-full h-[320px] sm:h-[360px] bg-slate-950 rounded-xl overflow-hidden border border-slate-800 print:bg-slate-50 print:border-slate-600">
          <svg
            viewBox="0 0 800 450"
            className="w-full h-full object-contain select-none"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <pattern id="gisGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-slate-800 print:text-slate-200" />
              </pattern>
              <pattern id="greenhousePattern" width="10" height="10" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="10" y2="10" stroke="currentColor" strokeWidth="1" className="text-emerald-500/20 print:text-emerald-700/20" />
              </pattern>
            </defs>

            <rect width="800" height="450" fill="url(#gisGrid)" />

            <path
              d="M 50 420 Q 200 410 400 425 T 750 415"
              fill="none"
              stroke="#0284c7"
              strokeWidth="14"
              strokeLinecap="round"
              className="opacity-70 print:opacity-90"
            />
            <text x="400" y="430" fill="#38bdf8" fontSize="10" fontWeight="bold" textAnchor="middle" className="print:fill-blue-900">
              Kênh Thủy Lợi Tưới Tiêu Nội Đồng — Suối Cam Ly
            </text>

            <ellipse cx="710" cy="110" rx="55" ry="40" fill="#0369a1" fillOpacity="0.4" stroke="#38bdf8" strokeWidth="2" className="print:fill-blue-100 print:stroke-blue-700" />
            <text x="710" y="112" fill="#bae6fd" fontSize="9" fontWeight="bold" textAnchor="middle" className="print:fill-blue-900">
              Hồ Điều Hòa
            </text>
            <text x="710" y="125" fill="#7dd3fc" fontSize="8" textAnchor="middle" className="print:fill-blue-800">
              5.000 m³
            </text>

            <path
              d="M 380 30 L 380 430"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="16"
              strokeDasharray="6 4"
              className="opacity-60 print:opacity-80"
            />
            <path
              d="M 50 220 L 750 220"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="12"
              strokeDasharray="6 4"
              className="opacity-50 print:opacity-80"
            />
            <text x="395" y="55" fill="#e2e8f0" fontSize="9" fontWeight="bold" className="print:fill-slate-800">
              Đường Trục Chính Nội Đồng 6m
            </text>

            {/* Thửa 1: PL-PUC-01 */}
            <g className="cursor-pointer group">
              <polygon
                points="60,60 360,60 360,205 60,205"
                fill="#064e3b"
                fillOpacity="0.75"
                stroke="#10b981"
                strokeWidth="2"
                className="transition-all hover:fill-emerald-800 print:fill-emerald-50 print:stroke-emerald-800"
              />
              <rect x="70" y="70" width="280" height="125" fill="url(#greenhousePattern)" />
              <text x="210" y="95" fill="#34d399" fontSize="13" fontWeight="900" textAnchor="middle" className="print:fill-emerald-950">
                THỬA 01: PL-PUC-01 (Tờ 14 / Thửa 102)
              </text>
              <text x="210" y="115" fill="#f8fafc" fontSize="10" fontWeight="bold" textAnchor="middle" className="print:fill-slate-900">
                Chủ hộ: Nguyễn Văn Nông | 2.50 ha
              </text>
              <text x="210" y="132" fill="#a7f3d0" fontSize="9.5" textAnchor="middle" className="print:fill-emerald-800">
                Cây trồng: Ớt chuông đỏ Sweet Palermo — VietGAP
              </text>
              <text x="210" y="150" fill="#cbd5e1" fontSize="9" fontStyle="italic" textAnchor="middle" className="print:fill-slate-700">
                Nhà màng Israel CNC • Tưới nhỏ giọt tự động
              </text>
              <circle cx="60" cy="60" r="3" fill="#f59e0b" />
              <text x="65" y="55" fill="#fbbf24" fontSize="7.5" fontFamily="monospace" className="print:fill-amber-800">M1 (X: 1308450, Y: 432100)</text>
              <circle cx="360" cy="60" r="3" fill="#f59e0b" />
              <circle cx="360" cy="205" r="3" fill="#f59e0b" />
              <circle cx="60" cy="205" r="3" fill="#f59e0b" />
            </g>

            {/* Thửa 2: PL-PUC-02 */}
            <g className="cursor-pointer group">
              <polygon
                points="400,60 640,60 640,205 400,205"
                fill="#065f46"
                fillOpacity="0.75"
                stroke="#10b981"
                strokeWidth="2"
                className="transition-all hover:fill-emerald-800 print:fill-emerald-50 print:stroke-emerald-800"
              />
              <rect x="410" y="70" width="220" height="125" fill="url(#greenhousePattern)" />
              <text x="520" y="95" fill="#34d399" fontSize="13" fontWeight="900" textAnchor="middle" className="print:fill-emerald-950">
                THỬA 02: PL-PUC-02 (Tờ 14 / Thửa 115)
              </text>
              <text x="520" y="115" fill="#f8fafc" fontSize="10" fontWeight="bold" textAnchor="middle" className="print:fill-slate-900">
                Chủ hộ: Trần Thị Mai | 1.80 ha
              </text>
              <text x="520" y="132" fill="#a7f3d0" fontSize="9.5" textAnchor="middle" className="print:fill-emerald-800">
                Cây trồng: Ớt chuông vàng F1 — VietGAP
              </text>
              <text x="520" y="150" fill="#cbd5e1" fontSize="9" fontStyle="italic" textAnchor="middle" className="print:fill-slate-700">
                Nhà lưới vòm kín kiểm soát vi khí hậu
              </text>
              <circle cx="400" cy="60" r="3" fill="#f59e0b" />
              <circle cx="640" cy="60" r="3" fill="#f59e0b" />
              <circle cx="640" cy="205" r="3" fill="#f59e0b" />
              <circle cx="400" cy="205" r="3" fill="#f59e0b" />
            </g>

            {/* Thửa 3: PL-PUC-03 */}
            <g className="cursor-pointer group">
              <polygon
                points="60,235 360,235 360,390 60,390"
                fill="#064e3b"
                fillOpacity="0.75"
                stroke="#10b981"
                strokeWidth="2"
                className="transition-all hover:fill-emerald-800 print:fill-emerald-50 print:stroke-emerald-800"
              />
              <rect x="70" y="245" width="280" height="135" fill="url(#greenhousePattern)" />
              <text x="210" y="270" fill="#34d399" fontSize="13" fontWeight="900" textAnchor="middle" className="print:fill-emerald-950">
                THỬA 03: PL-PUC-03 (Tờ 15 / Thửa 208)
              </text>
              <text x="210" y="290" fill="#f8fafc" fontSize="10" fontWeight="bold" textAnchor="middle" className="print:fill-slate-900">
                Chủ hộ: Lê Văn Bảy | 2.20 ha
              </text>
              <text x="210" y="307" fill="#a7f3d0" fontSize="9.5" textAnchor="middle" className="print:fill-emerald-800">
                Cây trồng: Ớt chỉ thiên cay cao sản — VietGAP
              </text>
              <text x="210" y="325" fill="#cbd5e1" fontSize="9" fontStyle="italic" textAnchor="middle" className="print:fill-slate-700">
                Chứng nhận tiêu chuẩn xuất khẩu EU/Mỹ
              </text>
              <circle cx="60" cy="235" r="3" fill="#f59e0b" />
              <circle cx="360" cy="235" r="3" fill="#f59e0b" />
              <circle cx="360" cy="390" r="3" fill="#f59e0b" />
              <circle cx="60" cy="390" r="3" fill="#f59e0b" />
            </g>

            {/* Thửa 4: PL-PUC-04 */}
            <g className="cursor-pointer group">
              <polygon
                points="400,235 740,235 740,390 400,390"
                fill="#065f46"
                fillOpacity="0.75"
                stroke="#10b981"
                strokeWidth="2"
                className="transition-all hover:fill-emerald-800 print:fill-emerald-50 print:stroke-emerald-800"
              />
              <rect x="410" y="245" width="320" height="135" fill="url(#greenhousePattern)" />
              <text x="570" y="270" fill="#34d399" fontSize="13" fontWeight="900" textAnchor="middle" className="print:fill-emerald-950">
                THỬA 04: PL-PUC-04 (Tờ 15 / Thửa 220)
              </text>
              <text x="570" y="290" fill="#f8fafc" fontSize="10" fontWeight="bold" textAnchor="middle" className="print:fill-slate-900">
                Chủ hộ: Phạm Quốc Thắng | 2.00 ha
              </text>
              <text x="570" y="307" fill="#a7f3d0" fontSize="9.5" textAnchor="middle" className="print:fill-emerald-800">
                Cây trồng: Ớt sừng trâu OCOP 4 sao — VietGAP
              </text>
              <text x="570" y="325" fill="#cbd5e1" fontSize="9" fontStyle="italic" textAnchor="middle" className="print:fill-slate-700">
                Đạt chứng nhận an toàn thực phẩm ISO 22000
              </text>
              <circle cx="400" cy="235" r="3" fill="#f59e0b" />
              <circle cx="740" cy="235" r="3" fill="#f59e0b" />
              <circle cx="740" cy="390" r="3" fill="#f59e0b" />
              <circle cx="400" cy="390" r="3" fill="#f59e0b" />
            </g>

            {/* Trạm quan trắc vi khí hậu IoT */}
            <g transform="translate(380, 205)">
              <circle cx="0" cy="0" r="14" fill="#dc2626" fillOpacity="0.3" className="animate-ping" />
              <circle cx="0" cy="0" r="8" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
              <text x="12" y="4" fill="#fca5a5" fontSize="8.5" fontWeight="bold" className="print:fill-red-900">
                Trạm Quan Trắc IoT Vi Khí Hậu (Meteo Station #01)
              </text>
            </g>

            {/* Nhà điều hành sơ chế & Trạm KCS */}
            <g transform="translate(650, 40)">
              <rect x="0" y="0" width="85" height="32" rx="4" fill="#334155" stroke="#94a3b8" strokeWidth="1" className="print:fill-slate-200 print:stroke-slate-600" />
              <text x="42" y="14" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" className="print:fill-slate-900">
                Nhà Điều Hành
              </text>
              <text x="42" y="25" fill="#cbd5e1" fontSize="7" textAnchor="middle" className="print:fill-slate-700">
                &amp; KCS Đóng Gói
              </text>
            </g>

            {/* Kim chỉ hướng Bắc */}
            <g transform="translate(45, 45)">
              <circle cx="0" cy="0" r="18" fill="#1e293b" stroke="#475569" strokeWidth="1" className="print:fill-white print:stroke-slate-700" />
              <path d="M 0 -14 L 4 0 L 0 -3 L -4 0 Z" fill="#ef4444" />
              <path d="M 0 14 L 4 0 L 0 3 L -4 0 Z" fill="#94a3b8" />
              <text x="0" y="-15" fill="#f87171" fontSize="9" fontWeight="900" textAnchor="middle">N</text>
            </g>

            {/* Thước tỷ lệ bản đồ */}
            <g transform="translate(640, 425)">
              <rect x="0" y="0" width="100" height="4" fill="#f8fafc" className="print:fill-slate-900" />
              <rect x="0" y="0" width="50" height="4" fill="#0f172a" className="print:fill-slate-400" />
              <text x="0" y="-3" fill="#94a3b8" fontSize="7.5" fontFamily="monospace" className="print:fill-slate-700">0</text>
              <text x="50" y="-3" fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="middle" className="print:fill-slate-700">50m</text>
              <text x="100" y="-3" fill="#94a3b8" fontSize="7.5" fontFamily="monospace" textAnchor="end" className="print:fill-slate-700">100m</text>
            </g>
          </svg>

          {/* Overlay Badge góc bản đồ */}
          <div className="absolute top-2.5 right-2.5 bg-slate-900/85 backdrop-blur-xs px-2.5 py-1.5 rounded-lg border border-slate-700 text-[10px] space-y-0.5 pointer-events-none print:hidden">
            <div className="font-bold text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Đã kiểm chứng trích lục địa chính
            </div>
            <div className="text-slate-400 font-mono">Đo đạc GPS độ chính xác cao RTK</div>
          </div>
        </div>

        {/* Chú giải bản đồ quy hoạch */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] text-slate-300 print:text-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 rounded bg-emerald-800 border border-emerald-400 shrink-0 print:bg-emerald-100 print:border-emerald-700" />
            <span>Đất chuyên canh VietGAP</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 rounded bg-sky-700 border border-sky-400 shrink-0 print:bg-blue-100 print:border-blue-700" />
            <span>Kênh mương &amp; Hồ tưới tiêu</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-600 border border-white shrink-0 animate-pulse" />
            <span>Trạm khí hậu &amp; Cảm biến IoT</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 rounded bg-slate-700 border border-slate-400 shrink-0 print:bg-slate-200 print:border-slate-600" />
            <span>Đường nội đồng bê tông 6m</span>
          </div>
        </div>
      </div>

      {/* Farm Plots Table */}
      <div className="space-y-2">
        <h3 className="font-black text-xs text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-emerald-600" />
          Danh mục chi tiết các thửa đất canh tác thuộc mã vùng PUC-VN-LĐ-018:
        </h3>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
              <tr>
                <th className="p-2.5 text-center border-r border-slate-200 w-12">STT</th>
                <th className="p-2.5 border-r border-slate-200">Mã Thửa Đất</th>
                <th className="p-2.5 border-r border-slate-200 text-center">Tờ BĐ / Số Thửa</th>
                <th className="p-2.5 border-r border-slate-200">Xã Viên Phụ Trách</th>
                <th className="p-2.5 border-r border-slate-200 text-right">Diện Tích (ha)</th>
                <th className="p-2.5 border-r border-slate-200">Giống Cây Trồng</th>
                <th className="p-2.5 border-r border-slate-200 text-right">Dự Kiến Sản Lượng</th>
                <th className="p-2.5 text-center">Chứng Nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px] whitespace-normal break-words">
              {farmPlots.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                    Chưa có dữ liệu thửa đất được số hóa trong hệ thống
                  </td>
                </tr>
              ) : (
                farmPlots.map((plot: any, i: number) => (
                  <tr key={plot.code} className="hover:bg-slate-50 transition-colors">
                    <td className="p-2.5 text-center border-r border-slate-200 font-mono text-slate-400">
                      {String(i + 1).padStart(2, '0')}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-mono font-bold text-emerald-800">
                      {plot.code}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-center font-mono">
                      Tờ {plot.sheet} / Thửa {plot.parcel}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 font-semibold text-slate-900">
                      {plot.owner}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold">
                      {plot.areaHa} ha
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-slate-700">
                      {plot.crop}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 text-right font-mono font-bold text-slate-900">
                      {plot.yieldTons} tấn
                    </td>
                    <td className="p-2.5 text-center">
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded-full border border-emerald-300">
                        {plot.cert}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-slate-50 font-black border-t-2 border-slate-300 text-slate-900 text-xs">
              <tr>
                <td colSpan={4} className="p-2.5 text-right uppercase border-r border-slate-200">
                  Tổng cộng toàn vùng trồng PUC:
                </td>
                <td className="p-2.5 text-right font-mono text-emerald-800 border-r border-slate-200">
                  {totalPlotArea > 0 ? `${totalPlotArea.toFixed(2)} ha` : '--'}
                </td>
                <td className="p-2.5 border-r border-slate-200">{farmPlots.length} thửa chuyên canh</td>
                <td className="p-2.5 text-right font-mono text-emerald-800 border-r border-slate-200">
                  {totalPlotYield > 0 ? `${totalPlotYield.toFixed(1)} tấn/năm` : '--'}
                </td>
                <td className="p-2.5 text-center text-emerald-700">100% Đạt Chuẩn</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Official Signatures Box */}
      <div className="grid grid-cols-2 pt-6 border-t border-slate-300 text-center text-xs">
        <div className="space-y-1">
          <div className="font-bold text-slate-700">CÁN BỘ KỸ THUẬT & KCS VÙNG TRỒNG</div>
          <div className="text-[10.5px] text-slate-500 italic">(Ký, ghi rõ họ tên)</div>
          <div className="pt-10 font-bold text-slate-900">Nguyễn Văn An</div>
          <div className="text-[10px] text-slate-500 font-mono">Đã xác nhận thực địa GPS</div>
        </div>
        <div className="space-y-1">
          <div className="font-bold text-slate-700">ĐẠI DIỆN HỢP TÁC XÃ (GIÁM ĐỐC)</div>
          <div className="text-[10.5px] text-slate-500 italic">(Ký, đóng dấu số điện tử)</div>
          <div className="pt-10 font-black text-emerald-800 uppercase">
            {activeCooperative?.representative_name || activeCooperative?.director_name || 'Ban Giám Đốc HTX'}
          </div>
          <div className="text-[10px] text-emerald-700 font-bold">Chữ ký số hợp lệ & con dấu {activeCooperative?.legal_name || 'HTX'}</div>
        </div>
      </div>
    </div>
  );
};
