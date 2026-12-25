import type { TankMixCheckResult } from '@/types/agriculture';
import { escapeHtml } from '@/utils/formatters';
import { exportSheetsToExcel } from '@/utils/exportUtils';
import { exportPdfFromElement, openInteractivePrintWindow } from '@/utils/pdfExportUtils';
import { formatVietnamDate } from '../../field/fieldActivityConfig';
import {
  type SimulatorRow,
  WALES_META,
  getTagVietnameseLabel,
  suggestSplitTanks,
} from './labPresets';

export interface MixingGuideExportPayload {
  cooperativeName: string;
  preparedBy: string;
  activityDate: string;
  plotLabel?: string;
  tankCapacityLiters: number;
  tankCount: number;
  effectiveMaxPhi: number;
  safeHarvestDate: string;
  rows: SimulatorRow[];
  result: TankMixCheckResult;
}

const SEVERITY_LABEL_VI: Record<string, string> = {
  SAFE: 'ĐÈN XANH — AN TOÀN PHA CHUNG',
  CAUTION: 'ĐÈN VÀNG — THẬN TRỌNG / CẦN JAR-TEST',
  CRITICAL_CONFLICT: 'ĐÈN ĐỎ — TƯƠNG KỴ NGHIÊM TRỌNG (KHÔNG PHA CHUNG)',
  PROHIBITED: 'ĐÌNH CHỈ — CHỨA HOẠT CHẤT CẤM LƯU HÀNH',
};

export function buildMixingGuideHtml(payload: MixingGuideExportPayload): string {
  const {
    cooperativeName,
    preparedBy,
    activityDate,
    plotLabel,
    tankCapacityLiters,
    tankCount,
    effectiveMaxPhi,
    safeHarvestDate,
    rows,
    result,
  } = payload;

  const totalLiters = tankCapacityLiters * tankCount;
  const halfWater = Math.round((tankCapacityLiters / 2) * 10) / 10;
  const severityText = SEVERITY_LABEL_VI[result.overall_severity] || result.overall_severity;
  const severityColor =
    result.overall_severity === 'SAFE'
      ? '#047857'
      : result.overall_severity === 'CAUTION'
      ? '#b45309'
      : '#b91c1c';
  const severityBg =
    result.overall_severity === 'SAFE'
      ? '#ecfdf5'
      : result.overall_severity === 'CAUTION'
      ? '#fffbeb'
      : '#fef2f2';

  const split = suggestSplitTanks(result, rows);

  const itemsRowsHtml = rows
    .map((r, i) => {
      const resolved = result.resolved_items?.[i];
      const totalQty = (r.quantity_applied || 0) * Math.max(1, tankCount);
      const tags = (resolved?.compatibility_tags || [])
        .map((t) => getTagVietnameseLabel(t))
        .join(', ');
      return `
        <tr>
          <td style="text-align:center;font-weight:700;">${i + 1}</td>
          <td style="font-weight:700;word-break:break-word;white-space:normal;">${escapeHtml(r.material_name || r.active_ingredient)}</td>
          <td style="word-break:break-word;white-space:normal;">${escapeHtml(resolved?.active_ingredient || r.active_ingredient || '—')}</td>
          <td style="text-align:center;">${escapeHtml(resolved?.formulation || r.formulation || 'N/A')}${resolved?.resistance_group ? `<br><small>${escapeHtml(resolved.resistance_group)}</small>` : ''}</td>
          <td style="text-align:right;font-weight:700;">${escapeHtml(String(r.quantity_applied))} ${escapeHtml(r.unit)}</td>
          <td style="text-align:right;font-weight:700;">${escapeHtml(String(totalQty))} ${escapeHtml(r.unit)}</td>
          <td style="text-align:center;font-weight:700;">${escapeHtml(String(resolved?.server_phi_days ?? r.phi_days ?? 0))} ngày</td>
          <td style="word-break:break-word;white-space:normal;">${escapeHtml(tags || '—')}</td>
        </tr>
      `;
    })
    .join('');

  const walesHtml =
    result.overall_severity === 'PROHIBITED'
      ? `<p style="color:#b91c1c;font-weight:700;">Đã khóa hướng dẫn pha W-A-L-E-S do công thức chứa hoạt chất cấm lưu hành.</p>`
      : `
        <ol style="margin:6px 0 0 18px;padding:0;line-height:1.55;">
          <li style="margin-bottom:4px;"><strong>Bước 1 (Nước nền):</strong> Đổ trước 1/2 bình nước sạch (${halfWater} Lít) vào bình phun.</li>
          ${(result.wales_order || [])
            .map((step, i) => {
              const meta = WALES_META[step.code];
              return `<li style="margin-bottom:4px;word-break:break-word;white-space:normal;">
                <strong>Bước ${i + 2} [${escapeHtml(step.code)} — ${escapeHtml(meta.shortName)}]:</strong>
                Đổ <strong>${escapeHtml(step.material_name)}</strong> (${escapeHtml(step.formulation)}), khuấy tan đều.
                <span style="color:#475569;">(${escapeHtml(meta.plainGuide)})</span>
              </li>`;
            })
            .join('')}
          <li><strong>Bước cuối:</strong> Châm nước sạch đủ ${tankCapacityLiters} Lít/bình, khuấy nhẹ đều và phun ngay vào sáng sớm hoặc chiều mát.</li>
        </ol>
      `;

  const warningsHtml =
    result.warnings && result.warnings.length > 0
      ? `
        <div class="section">
          <h3>III. CẢNH BÁO TƯƠNG KỴ &amp; KHUYẾN NGHỊ AN TOÀN (${result.warnings.length})</h3>
          ${result.warnings
            .map(
              (w) => `
              <div style="border:1px solid #fecdd3;border-left:4px solid ${w.severity === 'CAUTION' ? '#d97706' : '#dc2626'};background:#fff;padding:8px 10px;border-radius:6px;margin-bottom:6px;page-break-inside:avoid;">
                <div style="font-weight:700;color:#0f172a;word-break:break-word;white-space:normal;">
                  ${escapeHtml((w.pair || []).join(' + ') || w.rule_code)}
                  <span style="font-size:11px;color:#64748b;font-weight:400;"> (${escapeHtml(w.rule_code)})</span>
                </div>
                <div style="margin-top:3px;word-break:break-word;white-space:normal;"><strong>Hiện tượng / Rủi ro:</strong> ${escapeHtml(w.reason)}</div>
                ${w.recommendation ? `<div style="margin-top:2px;color:#065f46;word-break:break-word;white-space:normal;"><strong>Cách xử lý:</strong> ${escapeHtml(w.recommendation)}</div>` : ''}
                ${w.source_reference ? `<div style="margin-top:2px;font-size:11px;color:#64748b;">Căn cứ: ${escapeHtml(w.source_reference)}</div>` : ''}
              </div>
            `
            )
            .join('')}
          ${
            split
              ? `<div style="border:1px solid #6ee7b7;background:#ecfdf5;padding:8px 10px;border-radius:6px;margin-top:8px;">
                  <strong>Gợi ý tách thành 2 bình phun riêng biệt:</strong><br/>
                  • <strong>Bình #1:</strong> ${escapeHtml(split.tankA.join(', '))}<br/>
                  • <strong>Bình #2 (phun tách riêng / cách ngày):</strong> ${escapeHtml(split.tankB.join(', '))}
                </div>`
              : ''
          }
        </div>
      `
      : `
        <div class="section" style="border:1px solid #a7f3d0;background:#ecfdf5;padding:10px;border-radius:6px;">
          <strong style="color:#065f46;">✓ Không phát hiện tương kỵ hóa lý, sinh học hay hoạt chất cấm theo Thông tư hiện hành.</strong>
        </div>
      `;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Phiếu Hướng dẫn Pha bình Phun — ${escapeHtml(cooperativeName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Roboto, Arial, sans-serif;
      color: #0f172a;
      font-size: 12.5px;
      line-height: 1.45;
      margin: 0;
    }
    .print-page-wrapper {
      max-width: 820px;
      margin: 16px auto;
      background: #ffffff;
      padding: 24px 28px;
    }
    h1 { font-size: 17px; margin: 0 0 4px 0; text-transform: uppercase; letter-spacing: 0.3px; }
    h3 { font-size: 13px; margin: 0 0 8px 0; color: #0f172a; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .section { margin-top: 14px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11.5px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 7px; vertical-align: top; word-break: break-word; white-space: normal; }
    th { background: #f1f5f9; font-weight: 700; text-align: left; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; margin-top: 10px; font-size: 12px; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; text-align: center; page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="print-page-wrapper">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #0f172a;padding-bottom:10px;">
      <div>
        <div style="font-weight:800;font-size:13px;color:#065f46;text-transform:uppercase;">${escapeHtml(cooperativeName)}</div>
        <div style="font-size:11px;color:#475569;">Hệ thống Kiểm soát Nội bộ (ICS) &amp; Phòng Thí Nghiệm Phối Trộn Nông Dược</div>
      </div>
      <div style="text-align:right;font-size:11px;color:#334155;">
        <div><strong>Thông tư áp dụng:</strong> ${escapeHtml(result.catalog_version?.version_code || 'Hiện hành')}</div>
        <div><strong>Ngày lập phiếu:</strong> ${escapeHtml(formatVietnamDate(activityDate))}</div>
      </div>
    </div>

    <div style="text-align:center;margin:14px 0 10px 0;">
      <h1>PHIẾU HƯỚNG DẪN PHA BÌNH PHUN (TANK-MIX)</h1>
      <div style="font-size:11.5px;color:#475569;">(Tài liệu hướng dẫn kỹ thuật tiền kiểm cho xã viên — Không thay thế Nhật ký canh tác thực địa)</div>
    </div>

    <div style="border:2px solid ${severityColor};background:${severityBg};color:${severityColor};padding:10px 12px;border-radius:8px;font-weight:800;text-align:center;">
      KẾT LUẬN PHÒNG LAB: ${escapeHtml(severityText)}
    </div>

    <div class="meta-grid">
      <div><strong>Thửa đất áp dụng:</strong> ${escapeHtml(plotLabel || 'Áp dụng chung (chỉ kiểm tra hóa lý)')}</div>
      <div><strong>Ngày dự kiến phun:</strong> ${escapeHtml(formatVietnamDate(activityDate))}</div>
      <div><strong>Cỡ bình &amp; Tổng dung dịch:</strong> ${tankCapacityLiters} Lít × ${tankCount} bình = <strong>${totalLiters} Lít</strong></div>
      <div><strong>Cách ly an toàn (PHI):</strong> <strong>${result.overall_severity === 'PROHIBITED' ? 'KHÓA CẤM' : `${effectiveMaxPhi} ngày (Hái từ ${formatVietnamDate(safeHarvestDate)})`}</strong></div>
      <div><strong>Yêu cầu Jar-Test:</strong> ${result.requires_jar_test ? 'BẮT BUỘC pha thử ca nhỏ 1–2 phút' : 'Không yêu cầu'}</div>
      <div><strong>Yêu cầu KCS Lab:</strong> ${result.requires_kcs_lab ? 'CẦN HẬU KIỂM KCS' : 'Đạt chuẩn'}</div>
    </div>

    <div class="section">
      <h3>I. THÀNH PHẦN &amp; LIỀU LƯỢNG TRONG BÌNH PHUN (${rows.length} loại)</h3>
      <table>
        <thead>
          <tr>
            <th style="width:32px;text-align:center;">STT</th>
            <th>Tên thuốc / Vật tư</th>
            <th>Hoạt chất chuẩn</th>
            <th style="width:76px;text-align:center;">Dạng / Nhóm</th>
            <th style="width:80px;text-align:right;">Liều / bình</th>
            <th style="width:85px;text-align:right;">Tổng (${tankCount} bình)</th>
            <th style="width:65px;text-align:center;">PHI</th>
            <th>Đặc tính tương kỵ</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRowsHtml}
        </tbody>
      </table>
    </div>

    <div class="section">
      <h3>II. THỨ TỰ ĐỔ THUỐC CHUẨN W-A-L-E-S</h3>
      ${walesHtml}
    </div>

    ${warningsHtml}

    <div class="sign-grid">
      <div>
        <div style="font-weight:700;">KỸ SƯ NÔNG NGHIỆP / NGƯỜI LẬP PHIẾU</div>
        <div style="font-size:11px;color:#64748b;">(Ký, ghi rõ họ tên)</div>
        <div style="margin-top:46px;font-weight:700;">${escapeHtml(preparedBy)}</div>
      </div>
      <div>
        <div style="font-weight:700;">XÃ VIÊN TIẾP NHẬN THỰC HIỆN</div>
        <div style="font-size:11px;color:#64748b;">(Xác nhận đã đọc rõ thứ tự W-A-L-E-S &amp; ngày PHI)</div>
        <div style="margin-top:46px;color:#64748b;">................................................</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function printMixingGuide(payload: MixingGuideExportPayload): void {
  const html = buildMixingGuideHtml(payload);
  openInteractivePrintWindow({
    title: `Phiếu Hướng dẫn Pha bình — ${payload.cooperativeName}`,
    filename: `Phieu_Huong_Dan_Pha_Binh_${payload.activityDate}.html`,
    contentHtml: html,
    orientation: 'portrait',
  });
}

export async function exportMixingGuidePdf(payload: MixingGuideExportPayload): Promise<void> {
  const html = buildMixingGuideHtml(payload);
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.background = '#ffffff';
  container.innerHTML = `${styleMatch ? styleMatch[0] : ''}${bodyMatch ? bodyMatch[1] : html}`;
  document.body.appendChild(container);

  try {
    await exportPdfFromElement(
      container,
      `Phieu_Huong_Dan_Pha_Binh_${payload.activityDate}.pdf`,
      { format: 'a4', orientation: 'portrait', scale: 2, margin: [8, 8, 8, 8] }
    );
  } finally {
    document.body.removeChild(container);
  }
}

export async function exportMixingGuideExcel(payload: MixingGuideExportPayload): Promise<void> {
  const {
    cooperativeName,
    preparedBy,
    activityDate,
    plotLabel,
    tankCapacityLiters,
    tankCount,
    effectiveMaxPhi,
    safeHarvestDate,
    rows,
    result,
  } = payload;

  const summarySheetRows: Array<Array<string | number>> = [
    ['PHIẾU HƯỚNG DẪN PHA BÌNH PHUN (TANK-MIX)', ''],
    ['Hợp tác xã', cooperativeName],
    ['Người lập phiếu', preparedBy],
    ['Thông tư hiệu lực', result.catalog_version?.version_code || 'Hiện hành'],
    ['Thửa đất áp dụng', plotLabel || 'Áp dụng chung (kiểm tra hóa lý)'],
    ['Ngày dự kiến phun', formatVietnamDate(activityDate)],
    ['Cỡ bình × Số bình', `${tankCapacityLiters} Lít × ${tankCount} bình = ${tankCapacityLiters * tankCount} Lít`],
    ['Kết luận Phòng Lab', SEVERITY_LABEL_VI[result.overall_severity] || result.overall_severity],
    ['Cách ly an toàn (PHI)', result.overall_severity === 'PROHIBITED' ? 'KHÓA CẤM' : `${effectiveMaxPhi} ngày (Hái từ ${formatVietnamDate(safeHarvestDate)})`],
    ['Yêu cầu Jar-Test', result.requires_jar_test ? 'BẮT BUỘC' : 'Không'],
    ['Yêu cầu KCS Lab', result.requires_kcs_lab ? 'CẦN HẬU KIỂM' : 'Đạt chuẩn'],
    ['', ''],
    ['STT', 'Tên thuốc / Vật tư', 'Hoạt chất chuẩn', 'Dạng thuốc', 'Nhóm kháng', 'Liều / bình', `Tổng (${tankCount} bình)`, 'Đơn vị', 'PHI (ngày)'],
    ...rows.map((r, idx) => {
      const resolved = result.resolved_items?.[idx];
      return [
        idx + 1,
        r.material_name || r.active_ingredient,
        resolved?.active_ingredient || r.active_ingredient || '',
        resolved?.formulation || r.formulation || 'N/A',
        resolved?.resistance_group || r.resistance_group || '',
        r.quantity_applied || 0,
        (r.quantity_applied || 0) * Math.max(1, tankCount),
        r.unit || 'ml',
        resolved?.server_phi_days ?? r.phi_days ?? 0,
      ];
    }),
  ];

  const halfWater = Math.round((tankCapacityLiters / 2) * 10) / 10;
  const walesRows: Array<Array<string | number>> = [
    ['THỨ TỰ ĐỔ THUỐC CHUẨN W-A-L-E-S'],
    ['Bước', 'Mã', 'Thành phần', 'Hướng dẫn thao tác'],
    [1, 'H2O', `Nước sạch 1/2 bình (${halfWater} Lít)`, 'Đổ trước nước nền để làm dung môi hòa tan thuốc'],
    ...(result.wales_order || []).map((step, i) => [
      i + 2,
      step.code,
      `${step.material_name} (${step.formulation})`,
      WALES_META[step.code].plainGuide,
    ]),
    [(result.wales_order || []).length + 2, '100%', `Châm đủ ${tankCapacityLiters} Lít nước`, 'Khuấy đều và phun vào sáng sớm hoặc chiều mát'],
    [''],
    ['CẢNH BÁO TƯƠNG KỴ & KHUYẾN NGHỊ'],
    ['Mã quy tắc', 'Mức độ', 'Cặp tương tác', 'Hiện tượng / Rủi ro', 'Cách xử lý', 'Căn cứ'],
    ...(result.warnings.length > 0
      ? result.warnings.map((w) => [
          w.rule_code,
          w.severity,
          (w.pair || []).join(' + '),
          w.reason,
          w.recommendation || '',
          w.source_reference || '',
        ])
      : [['—', 'SAFE', '—', 'Không có cảnh báo tương kỵ', 'Thực hiện theo đúng thứ tự W-A-L-E-S', 'Kho Tri thức BVTV HTX']]),
  ];

  await exportSheetsToExcel(
    [
      {
        name: 'PhieuPhaBinh',
        rows: summarySheetRows,
        colWidths: [18, 36, 26, 12, 14, 14, 16, 10, 12],
      },
      {
        name: 'WALES_CanhBao',
        rows: walesRows,
        colWidths: [24, 16, 30, 42, 38, 28],
      },
    ],
    `Phieu_Huong_Dan_Pha_Binh_${activityDate}.xlsx`
  );
}
