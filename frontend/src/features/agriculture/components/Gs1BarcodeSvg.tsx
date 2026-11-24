import React, { useMemo } from 'react';

/**
 * Bảng mã hóa Code 128 (ISO/IEC 15417)
 * Mỗi ký tự gồm 6 số: lần lượt là độ rộng (tính bằng module) của Vạch-Khoảng-Vạch-Khoảng-Vạch-Khoảng
 */
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', // 0-9
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', // 10-19
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', // 20-29
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 30-39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', // 40-49
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', // 50-59
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', // 60-69
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 70-79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', // 80-89
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', // 90-99
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112', // 100-106 (106 is STOP)
];

interface Gs1BarcodeSvgProps {
  value: string;
  hriText?: string;
  height?: number;
  width?: number | string;
  showHri?: boolean;
  className?: string;
}

/**
 * Mã hóa chuỗi ký tự theo chuẩn Code 128 Subset B
 */
function encodeCode128B(text: string): { modules: boolean[]; totalWidth: number } {
  // Lọc ký tự hợp lệ trong bảng ASCII 32 - 126
  const clean = text.replace(/[^\x20-\x7E]/g, '');
  const startCode = 104; // Start B
  const codes: number[] = [startCode];

  for (let i = 0; i < clean.length; i++) {
    codes.push(clean.charCodeAt(i) - 32);
  }

  // Tính Checksum Modulo 103
  let checksum = startCode;
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop Code

  // Chuyển sang mảng các module bật/tắt (true/false)
  const modules: boolean[] = [false, false, false, false, false, false, false, false, false, false]; // Quiet zone (10 modules)
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    let isBar = true;
    for (const char of pattern) {
      const width = parseInt(char, 10);
      for (let w = 0; w < width; w++) {
        modules.push(isBar);
      }
      isBar = !isBar;
    }
  }
  // Quiet zone sau
  for (let q = 0; q < 10; q++) modules.push(false);

  return { modules, totalWidth: modules.length };
}

export const Gs1BarcodeSvg: React.FC<Gs1BarcodeSvgProps> = ({
  value,
  hriText,
  height = 42,
  width = '100%',
  showHri = true,
  className = '',
}) => {
  const { modules, totalWidth } = useMemo(() => {
    return encodeCode128B(value || '8938500000000');
  }, [value]);

  const barHeight = showHri ? height - 12 : height;

  return (
    <div className={`inline-flex flex-col items-center select-none ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="w-full"
      >
        <rect width={totalWidth} height={height} fill="#ffffff" />
        {modules.map((isBar, idx) =>
          isBar ? (
            <rect
              key={idx}
              x={idx}
              y={0}
              width={1}
              height={barHeight}
              fill="#0f172a"
            />
          ) : null
        )}
      </svg>
      {showHri && (
        <span className="font-mono text-[9px] font-black text-slate-800 tracking-wider text-center mt-0.5 break-words">
          {hriText || value}
        </span>
      )}
    </div>
  );
};
