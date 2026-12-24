import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  FlaskConical,
  Droplets,
  Sparkles,
  AlertTriangle,
  Ban,
  Flame,
  Snowflake,
  Biohazard,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type { TankMixCheckResult } from '@/types/agriculture';
import {
  type BeakerPhenomenon,
  type SimulatorRow,
  getReagentVisualStyle,
  WALES_META,
} from './labPresets';

interface LabReactionBeakerProps {
  rows: SimulatorRow[];
  result: TankMixCheckResult | null;
  phenomenon: BeakerPhenomenon;
  isChecking: boolean;
  tankCapacityLiters: number;
  tankCount: number;
  onRunSimulation: () => void;
}

const PHENOMENON_VISUALS: Record<
  BeakerPhenomenon,
  {
    liquidTop: string;
    liquidBottom: string;
    glowColor: string;
    badgeText: string;
    badgeClass: string;
    caption: string;
    stirSpeed: 'none' | 'idle' | 'spin';
  }
> = {
  idle: {
    liquidTop: '#38bdf8',
    liquidBottom: '#0284c7',
    glowColor: 'rgba(56, 189, 248, 0.20)',
    badgeText: 'CHỜ MẪU THỬ',
    badgeClass: 'bg-slate-800 text-sky-300 border-sky-500/40',
    caption: 'Cốc đong đang chứa sẵn 1/2 thể tích nước sạch theo chuẩn pha thuốc.',
    stirSpeed: 'idle',
  },
  mixing: {
    liquidTop: '#22d3ee',
    liquidBottom: '#0891b2',
    glowColor: 'rgba(34, 211, 238, 0.32)',
    badgeText: 'ĐANG KHUẤY & PHÂN TÍCH...',
    badgeClass: 'bg-cyan-950 text-cyan-200 border-cyan-400/60',
    caption: 'Đang đối chiếu Thông tư hiện hành, ma trận hóa lý, sinh học & lịch sử thửa đất...',
    stirSpeed: 'spin',
  },
  safe: {
    liquidTop: '#34d399',
    liquidBottom: '#059669',
    glowColor: 'rgba(16, 185, 129, 0.30)',
    badgeText: 'DUNG DỊCH ĐỒNG NHẤT • AN TOÀN',
    badgeClass: 'bg-emerald-950 text-emerald-200 border-emerald-400/60',
    caption: 'Các hoạt chất hòa tan ổn định, không kết tủa, không tương kỵ — sẵn sàng pha theo W-A-L-E-S.',
    stirSpeed: 'idle',
  },
  caution: {
    liquidTop: '#fbbf24',
    liquidBottom: '#b45309',
    glowColor: 'rgba(245, 158, 11, 0.30)',
    badgeText: 'ĐỤC NHẸ / PHÂN TÁCH • CẦN JAR-TEST',
    badgeClass: 'bg-amber-950 text-amber-200 border-amber-400/60',
    caption: 'Có cảnh báo thận trọng — cần pha thử trong ca nhỏ 1–2 phút và đổ đúng thứ tự W-A-L-E-S.',
    stirSpeed: 'idle',
  },
  precipitate: {
    liquidTop: '#e2e8f0',
    liquidBottom: '#b91c1c',
    glowColor: 'rgba(244, 63, 94, 0.38)',
    badgeText: 'PHẢN ỨNG KẾT TỦA TRẮNG • NGHẸT BÉC',
    badgeClass: 'bg-rose-950 text-rose-200 border-rose-500/70',
    caption: 'Ion phản ứng tạo tinh thể trắng không tan lắng xuống đáy cốc — TUYỆT ĐỐI KHÔNG PHA CHUNG!',
    stirSpeed: 'none',
  },
  burn: {
    liquidTop: '#fb923c',
    liquidBottom: '#991b1b',
    glowColor: 'rgba(239, 68, 68, 0.42)',
    badgeText: 'PHẢN ỨNG ĐỘC TẾ BÀO • GÂY CHÁY LÁ',
    badgeClass: 'bg-rose-950 text-orange-200 border-orange-500/70',
    caption: 'Lớp dầu tách pha + phản ứng nhiệt gây bỏng biểu bì lá và rụng hoa — CẤM TRỘN CHUNG!',
    stirSpeed: 'none',
  },
  biocide: {
    liquidTop: '#f43f5e',
    liquidBottom: '#881337',
    glowColor: 'rgba(225, 29, 72, 0.38)',
    badgeText: 'BẤT HOẠT VI SINH • CHẾT BÀO TỬ SỐNG',
    badgeClass: 'bg-rose-950 text-rose-200 border-rose-500/70',
    caption: 'Thuốc hóa học / gốc đồng tiêu diệt hoàn toàn chế phẩm sinh học ngay trong cốc pha!',
    stirSpeed: 'none',
  },
  critical: {
    liquidTop: '#ef4444',
    liquidBottom: '#7f1d1d',
    glowColor: 'rgba(220, 38, 38, 0.40)',
    badgeText: 'TƯƠNG KỴ NGHIÊM TRỌNG • CẤM PHA CHUNG',
    badgeClass: 'bg-rose-950 text-rose-200 border-rose-500/70',
    caption: 'Hai thành phần xung đột nghiêm trọng — bắt buộc tách làm 2 bình phun riêng biệt.',
    stirSpeed: 'none',
  },
  prohibited: {
    liquidTop: '#991b1b',
    liquidBottom: '#450a0a',
    glowColor: 'rgba(220, 38, 38, 0.48)',
    badgeText: 'KHÓA PHÁP LÝ • HOẠT CHẤT CẤM LƯU HÀNH',
    badgeClass: 'bg-red-950 text-red-200 border-red-500',
    caption: 'Phát hiện hoạt chất thuộc Danh mục CẤM theo Thông tư hiện hành — đình chỉ thí nghiệm ngay!',
    stirSpeed: 'none',
  },
};

export const LabReactionBeaker: React.FC<LabReactionBeakerProps> = ({
  rows,
  result,
  phenomenon,
  isChecking,
  tankCapacityLiters,
  tankCount,
  onRunSimulation,
}) => {
  const [isPlayingWales, setIsPlayingWales] = useState(false);
  const [activeWalesStepIdx, setActiveWalesStepIdx] = useState<number>(-1);

  const walesTimeline = useMemo(() => {
    const order = result?.wales_order || [];
    if (order.length === 0) return [];
    const halfWater = Math.round((tankCapacityLiters / 2) * 10) / 10;
    return [
      {
        key: 'water-half',
        code: 'H₂O',
        title: `Đổ 1/2 bình nước sạch (${halfWater} Lít)`,
        subtitle: 'Tạo dung môi nền trước khi cho bất kỳ loại thuốc nào vào bình.',
        liquidHex: '#38bdf8',
        fillPct: 50,
      },
      ...order.map((step, i) => {
        const meta = WALES_META[step.code];
        const matchingRow = rows.find(
          (r) =>
            r.material_name.toLowerCase() === step.material_name.toLowerCase() ||
            r.active_ingredient.toLowerCase() === step.active_ingredient.toLowerCase()
        );
        const doseText = matchingRow ? `${matchingRow.quantity_applied} ${matchingRow.unit}/bình` : null;
        return {
          key: `wales-${i}-${step.material_name}`,
          code: step.code,
          title: step.material_name,
          subtitle: `${meta.shortName}${doseText ? ` • Liều ${doseText}` : ''} — ${meta.plainGuide}`,
          liquidHex: meta.liquidHex,
          fillPct: Math.min(88, 52 + Math.round(((i + 1) / order.length) * 34)),
        };
      }),
      {
        key: 'water-full',
        code: '100%',
        title: `Châm đủ ${tankCapacityLiters} Lít nước sạch & khuấy đều`,
        subtitle:
          tankCount > 1
            ? `Lặp lại quy trình tương tự cho ${tankCount} bình (Tổng ${tankCapacityLiters * tankCount} Lít dung dịch).`
            : 'Kiểm tra béc phun và phun ngay vào sáng sớm hoặc chiều mát.',
        liquidHex: '#0ea5e9',
        fillPct: 92,
      },
    ];
  }, [result?.wales_order, rows, tankCapacityLiters, tankCount]);

  // Reset playback whenever result changes
  useEffect(() => {
    setIsPlayingWales(false);
    setActiveWalesStepIdx(-1);
  }, [result]);

  // Auto-advance W-A-L-E-S step player
  useEffect(() => {
    if (!isPlayingWales || walesTimeline.length === 0) return;
    const timer = window.setInterval(() => {
      setActiveWalesStepIdx((prev) => {
        if (prev >= walesTimeline.length - 1) {
          setIsPlayingWales(false);
          return walesTimeline.length - 1;
        }
        return prev + 1;
      });
    }, 1700);
    return () => window.clearInterval(timer);
  }, [isPlayingWales, walesTimeline.length]);

  const handleToggleWalesPlay = () => {
    if (walesTimeline.length === 0) return;
    if (isPlayingWales) {
      setIsPlayingWales(false);
    } else {
      setActiveWalesStepIdx(0);
      setIsPlayingWales(true);
    }
  };

  const visual = PHENOMENON_VISUALS[phenomenon];
  const currentStep = activeWalesStepIdx >= 0 ? walesTimeline[activeWalesStepIdx] : null;

  // Determine liquid fill percentage (0-100 inside glass area y=58..224 -> height 166px)
  const fillPct = currentStep
    ? currentStep.fillPct
    : rows.length === 0
    ? 44
    : Math.min(86, 52 + rows.length * 8);
  const liquidTopY = Math.round(224 - (fillPct / 100) * 156);
  const liquidHeight = 224 - liquidTopY;

  const isPouring = isChecking || (isPlayingWales && activeWalesStepIdx >= 0);
  const pourColor = currentStep ? currentStep.liquidHex : visual.liquidTop;

  const capMarks = [
    { pct: 100, y: 68, label: `${tankCapacityLiters}L` },
    { pct: 75, y: 107, label: `${Math.round(tankCapacityLiters * 0.75 * 10) / 10}L` },
    { pct: 50, y: 146, label: `${Math.round(tankCapacityLiters * 0.5 * 10) / 10}L` },
    { pct: 25, y: 185, label: `${Math.round(tankCapacityLiters * 0.25 * 10) / 10}L` },
  ];

  const PhenomenonIcon =
    phenomenon === 'mixing'
      ? Loader2
      : phenomenon === 'safe'
      ? CheckCircle2
      : phenomenon === 'caution'
      ? AlertTriangle
      : phenomenon === 'precipitate'
      ? Snowflake
      : phenomenon === 'burn'
      ? Flame
      : phenomenon === 'biocide'
      ? Biohazard
      : phenomenon === 'prohibited'
      ? Ban
      : phenomenon === 'critical'
      ? AlertTriangle
      : FlaskConical;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 overflow-hidden shadow-panel flex flex-col h-full">
      {/* Optical Lab Chamber Top Bar */}
      <div className="px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              phenomenon === 'safe'
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : phenomenon === 'caution'
                ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                : phenomenon === 'idle'
                ? 'bg-sky-400'
                : phenomenon === 'mixing'
                ? 'bg-cyan-400 animate-ping'
                : 'bg-rose-500 shadow-[0_0_10px_#f43f5e] animate-pulse'
            }`}
          />
          <span className="font-mono font-bold text-[11px] tracking-wider uppercase text-slate-300">
            BUỒNG PHẢN ỨNG TRỰC QUAN • BÌNH {tankCapacityLiters} LÍT
          </span>
        </div>

        <button
          type="button"
          disabled={isChecking || rows.length === 0}
          onClick={onRunSimulation}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11.5px] transition cursor-pointer disabled:opacity-40 active:scale-[0.98]"
        >
          {isChecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{isChecking ? 'Đang khuấy phân tích...' : 'Khuấy & Phân tích ngay'}</span>
        </button>
      </div>

      {/* Chamber Body: Left Glass Beaker Visual + Right W-A-L-E-S Interactive Stepper */}
      <div
        className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center relative flex-1"
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 45%, ' +
            visual.glowColor +
            ', transparent 60%), linear-gradient(to right, rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.06) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 24px 24px, 24px 24px',
        }}
      >
        {/* BEAKER COLUMN (6 cols) */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center space-y-3">
          {/* Reagent Pills hovering above the beaker */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-[26px]">
            {rows.length === 0 ? (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-900/90 border border-slate-700 text-[10.5px] text-slate-400 font-mono">
                H₂O • Nước sạch ban đầu
              </span>
            ) : (
              rows.map((row, idx) => {
                const st = getReagentVisualStyle(row.category, row.regulatory_status);
                const isActivePour =
                  currentStep &&
                  currentStep.title.toLowerCase() === (row.material_name || row.active_ingredient).toLowerCase();
                return (
                  <span
                    key={row.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition ${
                      isActivePour
                        ? 'bg-white text-slate-950 border-white scale-105 shadow-md'
                        : 'bg-slate-900/90 text-slate-200 border-slate-700'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: st.liquidHex }}
                    />
                    <span>
                      #{idx + 1} {row.material_name || row.active_ingredient}
                    </span>
                  </span>
                );
              })
            )}
          </div>

          {/* BOROSILICATE GLASS BEAKER SVG */}
          <div className="relative w-full max-w-[270px] mx-auto select-none">
            <svg viewBox="0 0 260 280" className="w-full h-auto drop-shadow-[0_14px_26px_rgba(0,0,0,0.55)]">
              <defs>
                <linearGradient id="labLiquidGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={visual.liquidTop} stopOpacity="0.88" />
                  <stop offset="100%" stopColor={visual.liquidBottom} stopOpacity="0.96" />
                </linearGradient>
                <linearGradient id="glassReflection" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
                  <stop offset="20%" stopColor="#ffffff" stopOpacity="0.06" />
                  <stop offset="85%" stopColor="#ffffff" stopOpacity="0.02" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0.18" />
                </linearGradient>
                <clipPath id="beakerInteriorClip">
                  <path d="M56 54 L204 54 L204 214 Q204 230 188 230 L72 230 Q56 230 56 214 Z" />
                </clipPath>
              </defs>

              {/* Magnetic Stirrer Hotplate Base */}
              <rect x="34" y="232" width="192" height="32" rx="8" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
              <rect x="48" y="227" width="164" height="7" rx="3" fill="#334155" stroke="#64748b" strokeWidth="1" />
              {/* Stirrer Control Dial & LED */}
              <circle cx="64" cy="248" r="6" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
              <line x1="64" y1="248" x2="67" y2="244" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="82" y="241" width="96" height="14" rx="3" fill="#020617" stroke="#334155" strokeWidth="1" />
              <text
                x="130"
                y="251"
                textAnchor="middle"
                fill={phenomenon === 'prohibited' || phenomenon === 'critical' || phenomenon === 'precipitate' || phenomenon === 'burn' || phenomenon === 'biocide' ? '#fb7185' : '#34d399'}
                fontSize="8.5"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="700"
              >
                {visual.stirSpeed === 'spin'
                  ? 'RPM 900 • MIX'
                  : visual.stirSpeed === 'idle'
                  ? 'RPM 320 • STIR'
                  : 'HALT • ALERT'}
              </text>
              <circle
                cx="198"
                cy="248"
                r="4"
                fill={
                  phenomenon === 'safe'
                    ? '#10b981'
                    : phenomenon === 'caution'
                    ? '#f59e0b'
                    : phenomenon === 'idle' || phenomenon === 'mixing'
                    ? '#38bdf8'
                    : '#ef4444'
                }
              />

              {/* Pour stream from pipette/funnel when pouring */}
              {isPouring && (
                <g>
                  <path
                    d="M122 6 L138 6 L134 22 L126 22 Z"
                    fill="#334155"
                    stroke="#94a3b8"
                    strokeWidth="1.2"
                  />
                  <line
                    x1="130"
                    y1="22"
                    x2="130"
                    y2={liquidTopY + 6}
                    stroke={pourColor}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    className="lab-pour"
                  />
                </g>
              )}

              {/* Thermal vapor wisps above rim for leaf burn / critical */}
              {(phenomenon === 'burn' || phenomenon === 'critical') && (
                <g opacity="0.75">
                  <path
                    d="M95 48 Q88 34 97 22"
                    fill="none"
                    stroke="#fb923c"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="lab-vapor"
                  />
                  <path
                    d="M130 44 Q138 28 128 14"
                    fill="none"
                    stroke="#f87171"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="lab-vapor"
                    style={{ animationDelay: '0.7s' }}
                  />
                  <path
                    d="M164 48 Q157 34 166 20"
                    fill="none"
                    stroke="#fb923c"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="lab-vapor"
                    style={{ animationDelay: '1.3s' }}
                  />
                </g>
              )}

              {/* LIQUID & CHEMICAL REACTION PHENOMENA CLIPPED INSIDE BEAKER */}
              <g clipPath="url(#beakerInteriorClip)">
                {/* Main liquid body */}
                <rect
                  x="52"
                  y={liquidTopY}
                  width="156"
                  height={liquidHeight + 12}
                  fill="url(#labLiquidGrad)"
                  style={{ transition: 'y 0.55s ease, height 0.55s ease' }}
                />

                {/* Animated surface meniscus wave */}
                <g
                  className={phenomenon === 'mixing' ? 'lab-wave-fast' : 'lab-wave'}
                  style={{ transition: 'transform 0.4s ease' }}
                >
                  <path
                    d={`M 50 ${liquidTopY} Q 88 ${liquidTopY - 6} 126 ${liquidTopY} T 202 ${liquidTopY} T 278 ${liquidTopY} T 354 ${liquidTopY} L 354 ${liquidTopY + 18} L 50 ${liquidTopY + 18} Z`}
                    fill={visual.liquidTop}
                    fillOpacity="0.65"
                  />
                </g>

                {/* CAUTION / BURN: Separated oil / emulsion slick layer on surface */}
                {(phenomenon === 'caution' || phenomenon === 'burn') && (
                  <g>
                    <rect
                      x="54"
                      y={liquidTopY - 2}
                      width="152"
                      height="11"
                      fill={phenomenon === 'burn' ? '#f97316' : '#fde047'}
                      fillOpacity="0.72"
                    />
                    <ellipse cx="86" cy={liquidTopY + 4} rx="14" ry="3.2" fill="#fef08a" fillOpacity="0.8" />
                    <ellipse cx="142" cy={liquidTopY + 3} rx="18" ry="3.5" fill="#fed7aa" fillOpacity="0.8" />
                    <ellipse cx="180" cy={liquidTopY + 5} rx="9" ry="2.5" fill="#fef08a" fillOpacity="0.7" />
                  </g>
                )}

                {/* PRECIPITATE: White crystalline chunks falling & thick white sludge bed at bottom */}
                {(phenomenon === 'precipitate' || phenomenon === 'critical') && (
                  <g>
                    {/* Heavy settled sediment layer */}
                    <path
                      d="M56 210 Q90 202 128 209 T204 207 L204 232 L56 232 Z"
                      fill={phenomenon === 'precipitate' ? '#f8fafc' : '#fecdd3'}
                      fillOpacity="0.92"
                    />
                    {/* Falling precipitate crystals */}
                    {[78, 104, 126, 152, 176].map((cx, i) => (
                      <circle
                        key={cx}
                        cx={cx}
                        cy={Math.min(204, liquidTopY + 58 + (i % 3) * 14)}
                        r={i % 2 === 0 ? 4.2 : 3}
                        fill="#ffffff"
                        fillOpacity="0.92"
                        className="lab-precipitate"
                        style={{ animationDelay: `${i * 0.42}s` }}
                      />
                    ))}
                  </g>
                )}

                {/* BIOCIDE: Deactivated bio-spore markers sinking */}
                {phenomenon === 'biocide' && (
                  <g>
                    <path
                      d="M56 216 Q130 209 204 216 L204 232 L56 232 Z"
                      fill="#4c0519"
                      fillOpacity="0.7"
                    />
                    {[82, 114, 146, 174].map((cx, i) => (
                      <g
                        key={cx}
                        className="lab-precipitate"
                        style={{ animationDelay: `${i * 0.55}s` }}
                      >
                        <circle cx={cx} cy={liquidTopY + 52} r="4.5" fill="#fda4af" fillOpacity="0.85" />
                        <path
                          d={`M${cx - 2.2} ${liquidTopY + 49.8} L${cx + 2.2} ${liquidTopY + 54.2} M${cx + 2.2} ${liquidTopY + 49.8} L${cx - 2.2} ${liquidTopY + 54.2}`}
                          stroke="#881337"
                          strokeWidth="1.2"
                        />
                      </g>
                    ))}
                  </g>
                )}

                {/* Rising bubbles for active / safe / mixing / caution */}
                {phenomenon !== 'prohibited' && (
                  <g>
                    {[
                      { cx: 84, r: 3, delay: '0s' },
                      { cx: 112, r: 4.5, delay: '0.6s' },
                      { cx: 136, r: 2.8, delay: '1.1s' },
                      { cx: 162, r: 4, delay: '0.3s' },
                      { cx: 180, r: 2.5, delay: '1.7s' },
                    ].map((b, i) => (
                      <circle
                        key={i}
                        cx={b.cx}
                        cy={214}
                        r={b.r}
                        fill="#ffffff"
                        fillOpacity="0.55"
                        className="lab-bubble"
                        style={{ animationDelay: b.delay }}
                      />
                    ))}
                  </g>
                )}

                {/* PROHIBITED: Diagonal quarantine stripes inside vessel */}
                {phenomenon === 'prohibited' && (
                  <g opacity="0.82">
                    <rect x="56" y="54" width="148" height="176" fill="#450a0a" fillOpacity="0.52" />
                    <circle cx="130" cy="142" r="36" fill="#7f1d1d" stroke="#fca5a5" strokeWidth="4" />
                    <line x1="104" y1="116" x2="156" y2="168" stroke="#fca5a5" strokeWidth="5" strokeLinecap="round" />
                    <text
                      x="130"
                      y="196"
                      textAnchor="middle"
                      fill="#fecaca"
                      fontSize="11"
                      fontWeight="900"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      CẤM SỬ DỤNG
                    </text>
                  </g>
                )}

                {/* Magnetic Stir Bar (Teflon pill) at the bottom */}
                <rect
                  x="110"
                  y="216"
                  width="40"
                  height="8"
                  rx="4"
                  fill="#f8fafc"
                  stroke="#94a3b8"
                  strokeWidth="1"
                  className={
                    visual.stirSpeed === 'spin'
                      ? 'lab-stir-spin'
                      : visual.stirSpeed === 'idle'
                      ? 'lab-stir-idle'
                      : ''
                  }
                />
              </g>

              {/* Borosilicate Beaker Outer Glass Outline + Spout Lip */}
              <path
                d="M44 46 L56 54 L56 214 Q56 230 72 230 L188 230 Q204 230 204 214 L204 54 L212 46"
                fill="url(#glassReflection)"
                stroke="#cbd5e1"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Beaker Top Rim */}
              <ellipse cx="130" cy="50" rx="74" ry="5.5" fill="none" stroke="#e2e8f0" strokeWidth="2" />

              {/* Volumetric Graduation Marks */}
              {capMarks.map((m) => (
                <g key={m.pct}>
                  <line x1="60" y1={m.y} x2="76" y2={m.y} stroke="#e2e8f0" strokeWidth="1.5" strokeOpacity="0.85" />
                  <text
                    x="81"
                    y={m.y + 3}
                    fill="#e2e8f0"
                    fillOpacity="0.88"
                    fontSize="9"
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="700"
                  >
                    {m.label}
                  </text>
                </g>
              ))}
              {/* Sub-ticks */}
              {[87, 126, 165, 204].map((y) => (
                <line key={y} x1="60" y1={y} x2="69" y2={y} stroke="#cbd5e1" strokeWidth="1" strokeOpacity="0.55" />
              ))}
            </svg>
          </div>

          {/* Live Status Readout Badge under Beaker */}
          <div className="w-full space-y-1.5 text-center">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black tracking-wide ${visual.badgeClass}`}
            >
              <PhenomenonIcon className={`w-3.5 h-3.5 shrink-0 ${phenomenon === 'mixing' ? 'animate-spin' : ''}`} />
              <span>{visual.badgeText}</span>
            </div>
            <p className="text-[11.5px] text-slate-300 leading-relaxed max-w-sm mx-auto break-words whitespace-normal">
              {currentStep ? `Đang mô phỏng: ${currentStep.title}` : visual.caption}
            </p>
          </div>
        </div>

        {/* W-A-L-E-S INTERACTIVE PROCEDURE COLUMN (6 cols) */}
        <div className="lg:col-span-6 rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-3 self-stretch flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-black text-xs text-white flex items-center gap-1.5">
                  <Droplets className="w-4 h-4 text-sky-400" />
                  <span>Quy trình Đổ thuốc Chuẩn W-A-L-E-S</span>
                </h4>
                <p className="text-[10.5px] text-slate-400 mt-0.5">
                  Đổ đúng thứ tự giúp thuốc tan đều, tránh đóng cặn &amp; nghẹt béc phun.
                </p>
              </div>
              {walesTimeline.length > 0 && result?.overall_severity !== 'PROHIBITED' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleToggleWalesPlay}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-[11px] transition cursor-pointer"
                  >
                    {isPlayingWales ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isPlayingWales ? 'Tạm dừng' : 'Mô phỏng đổ'}</span>
                  </button>
                  {activeWalesStepIdx >= 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingWales(false);
                        setActiveWalesStepIdx(-1);
                      }}
                      className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Đặt lại bước mô phỏng"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Steps List */}
            {result?.overall_severity === 'PROHIBITED' ? (
              <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-[11.5px] space-y-1.5">
                <div className="font-black flex items-center gap-1.5">
                  <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>Đã khóa hướng dẫn pha W-A-L-E-S</span>
                </div>
                <p className="text-rose-200/90 leading-relaxed">
                  Công thức chứa hoạt chất bị CẤM lưu hành theo Thông tư hiện hành. Hãy loại bỏ hoạt chất cấm khỏi khay pha trước khi xem quy trình pha trộn.
                </p>
              </div>
            ) : walesTimeline.length === 0 ? (
              <div className="space-y-2 pt-1">
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 space-y-1.5">
                  <div className="font-bold text-sky-300">Nguyên tắc ghi nhớ W-A-L-E-S cho bà con:</div>
                  <div className="grid grid-cols-1 gap-1 text-[10.5px]">
                    {(['W', 'A', 'L', 'E', 'S'] as const).map((code) => (
                      <div key={code} className="flex items-start gap-2">
                        <span className="font-mono font-black text-white bg-slate-800 border border-slate-700 px-1.5 py-0.2 rounded w-6 text-center shrink-0">
                          {code}
                        </span>
                        <span className="text-slate-300">{WALES_META[code].shortName}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-[10.5px] text-slate-400">
                  Chọn ít nhất 1 lọ thuốc ở tủ bên trái để hệ thống tự sắp xếp thứ tự đổ vào bình chính xác nhất.
                </p>
              </div>
            ) : (
              <ol className="space-y-1.5">
                {walesTimeline.map((step, i) => {
                  const isCurrent = activeWalesStepIdx === i;
                  const isDone = activeWalesStepIdx > i;
                  return (
                    <li key={step.key}>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingWales(false);
                          setActiveWalesStepIdx(i);
                        }}
                        className={`w-full text-left p-2 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                          isCurrent
                            ? 'bg-sky-500/20 border-sky-400 text-white shadow-sm'
                            : isDone
                            ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-100'
                            : 'bg-slate-950/60 border-slate-800 text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded-lg font-mono font-black text-[10px] shrink-0 mt-0.5 ${
                            isCurrent
                              ? 'bg-sky-400 text-slate-950'
                              : isDone
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          B{i + 1}·{step.code}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[11.5px] leading-snug break-words whitespace-normal">
                            {step.title}
                          </div>
                          <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5 break-words whitespace-normal">
                            {step.subtitle}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Total Tank Volume Footer inside dark chamber */}
          <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            <span>
              Thể tích dự kiến:{' '}
              <strong className="text-white">{tankCapacityLiters * tankCount} Lít</strong> ({tankCount} × {tankCapacityLiters}L)
            </span>
            {result?.catalog_version?.version_code && (
              <span className="text-emerald-400 font-bold">{result.catalog_version.version_code}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
