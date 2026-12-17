import { Member, CapitalTransaction } from '@/types/memberTypes';
import { openInteractivePrintWindow } from '@/utils/pdfExportUtils';
import { escapeHtml, getVietnamDateString, numberToVietnameseWords } from '@/utils/formatters';
import { tokenStorage } from '@/services/tokenStorage';

export { escapeHtml };

/**
 * Common Content-Security-Policy meta tag for print documents to disallow script execution.
 */
const CSP_META = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:;">`;

const getCoopMeta = () => {
  const coop = tokenStorage.getCooperative();
  return {
    name: coop?.legal_name || coop?.display_name || 'HỢP TÁC XÃ NÔNG NGHIỆP',
    address: coop?.address || '---',
    tax: coop?.tax_code || coop?.cooperative_code || '---',
    province: coop?.province || 'Việt Nam',
    representative: coop?.representative_name || '(Ký tên, đóng dấu)',
  };
};

const parseVoucherParts = (member: Partial<Member>, tx?: Partial<CapitalTransaction>, fallbackPrefix = 'PT') => {
  const code = tx?.receipt_number || tx?.transaction_code || `${fallbackPrefix}-${member.member_code || '001'}`;
  const amount = Number(tx?.amount ?? member.contributed_capital ?? member.committed_capital ?? 0);
  const committed = Number(member.committed_capital ?? amount);
  const inWords = member.capital_in_words || numberToVietnameseWords(amount);
  const dateStr = (tx?.contribution_date || getVietnamDateString()).slice(0, 10);
  const [year = '----', month = '--', day = '--'] = dateStr.split('-');
  return { code, amount, committed, inWords, day, month, year };
};

export const generateCashReceiptHTML = (member: Partial<Member>, tx?: Partial<CapitalTransaction>): string => {
  const coop = getCoopMeta();
  const { code, amount, committed, inWords, day, month, year } = parseVoucherParts(member, tx, 'PT');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  ${CSP_META}
  <title>Giấy biên nhận nộp tiền - ${escapeHtml(code)}</title>
  <style>
    @media print {
      @page { size: A4 portrait; margin: 15mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    .htx-voucher-sheet {
      font-family: 'Times New Roman', Times, serif;
      font-size: 13pt;
      line-height: 1.5;
      color: #000;
      background: #fff;
      padding: 20px;
      max-width: 800px;
      margin: 0 auto;
    }
    .header-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
    .header-table td { vertical-align: top; }
    .org-title { font-weight: bold; font-size: 11pt; text-transform: uppercase; }
    .doc-code { font-weight: bold; font-size: 11pt; }
    .national-title { font-weight: bold; font-size: 11pt; text-align: center; }
    .doc-header { text-align: center; margin: 20px 0 15px 0; }
    .doc-header h2 { font-size: 16pt; font-weight: bold; text-transform: uppercase; margin: 0; }
    .doc-header p { font-style: italic; font-size: 11pt; margin-top: 3px; }
    .section-head { font-weight: bold; margin-top: 12px; }
    .content-list { margin-left: 15px; }
    .sig-table { width: 100%; margin-top: 35px; border-collapse: collapse; page-break-inside: avoid; }
    .sig-table td { text-align: center; vertical-align: top; width: 50%; font-size: 11pt; }
    .sig-title { font-weight: bold; text-transform: uppercase; }
    .sig-space { height: 80px; }
  </style>
</head>
<body>
<div class="htx-voucher-sheet">
  <table class="header-table">
    <tr>
      <td style="width: 50%;">
        <div class="org-title">${escapeHtml(coop.name)}</div>
        <div>Địa chỉ: ${escapeHtml(coop.address)}</div>
        <div>Mã số thuế: ${escapeHtml(coop.tax)}</div>
        <div class="doc-code">Số: ${escapeHtml(code)}/PT-VG</div>
      </td>
      <td style="width: 50%; text-align: center;">
        <div class="national-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div style="font-weight: bold;">Độc lập - Tự do - Hạnh phúc</div>
        <div>---------***---------</div>
      </td>
    </tr>
  </table>

  <div class="doc-header">
    <h2>GIẤY BIÊN NHẬN NỘP TIỀN GÓP VỐN</h2>
    <p>(Kiêm Phiếu thu tiền góp vốn điều lệ)</p>
  </div>

  <p style="text-indent: 20px;">Hôm nay, ngày ${escapeHtml(day)} tháng ${escapeHtml(month)} năm ${escapeHtml(year)}, tại Văn phòng ${escapeHtml(coop.name)}, chúng tôi gồm có:</p>

  <div class="section-head">I. BÊN NỘP TIỀN (XÃ VIÊN / NGƯỜI ĐĂNG KÝ GIA NHẬP):</div>
  <div class="content-list">
    <div>• Họ và tên: <strong>${escapeHtml(member.full_name || '---')}</strong></div>
    <div>• Số CCCD/Định danh: <strong>${escapeHtml(member.cccd || '---')}</strong> &nbsp;&nbsp; Ngày cấp: ${escapeHtml(member.cccd_issue_date || '---')} &nbsp;&nbsp; Nơi cấp: ${escapeHtml(member.cccd_issue_place || '---')}</div>
    <div>• Số điện thoại: ${escapeHtml(member.phone || '---')}</div>
    <div>• Địa chỉ thường trú: ${escapeHtml(member.address || '---')}</div>
    <div>• Loại thành viên: <strong>${member.member_type === 'CHINH_THUC' ? 'Thành viên chính thức' : 'Thành viên liên kết góp vốn'}</strong></div>
  </div>

  <div class="section-head">II. BÊN NHẬN TIỀN (ĐẠI DIỆN HỢP TÁC XÃ):</div>
  <div class="content-list">
    <div>• Họ và tên người nhận: <strong>${escapeHtml(tx?.recorded_by || 'Đại diện Kế toán / Thủ quỹ HTX')}</strong></div>
    <div>• Chức vụ: Kế toán trưởng / Thủ quỹ HTX</div>
  </div>

  <div class="section-head">III. NỘI DUNG NỘP TIỀN:</div>
  <div class="content-list">
    <div>• Tổng số vốn cam kết góp: <strong>${committed.toLocaleString('vi-VN')} VNĐ</strong></div>
    <div>• Phương thức góp: <strong>${escapeHtml(member.contribution_method || 'Góp vốn điều lệ')}</strong></div>
    <div>• Số tiền nộp đợt này: <strong style="font-size: 14pt; color: #15803d;">${amount.toLocaleString('vi-VN')} VNĐ</strong></div>
    <div>• Bằng chữ: <em>${escapeHtml(inWords)}</em></div>
    <div>• Lý do nộp: ${escapeHtml(tx?.content || 'Nộp vốn điều lệ theo quy định của Luật HTX 2023.')}</div>
    <div>• Tình trạng công nợ vốn còn lại: <strong>${Math.max(0, Number(member.remaining_capital ?? committed - amount)).toLocaleString('vi-VN')} VNĐ</strong></div>
  </div>

  <p style="font-style: italic; margin-top: 15px; font-size: 11pt;">Giấy biên nhận này được lập thành 02 bản (mỗi bên giữ 01 bản) và được lưu trữ trên phần mềm quản lý HTX làm căn cứ xác nhận phần vốn góp.</p>

  <table class="sig-table">
    <tr>
      <td style="width: 50%;">
        <div class="sig-title">NGƯỜI NỘP TIỀN</div>
        <div style="font-style: italic; font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div><strong>${escapeHtml(member.full_name || '---')}</strong></div>
      </td>
      <td style="width: 50%;">
        <div class="sig-title">NGƯỜI THU TIỀN (KẾ TOÁN/THỦ QUỸ)</div>
        <div style="font-style: italic; font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
        <div class="sig-space"></div>
        <div><strong>${escapeHtml(tx?.recorded_by || '(Ký, ghi rõ họ tên)')}</strong></div>
      </td>
    </tr>
  </table>
</div>
</body>
</html>`;
};

export const generateBankTransferConfirmHTML = (member: Partial<Member>, tx?: Partial<CapitalTransaction>): string => {
  const coop = getCoopMeta();
  const { code, amount, inWords, day, month, year } = parseVoucherParts(member, tx, 'UNC');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  ${CSP_META}
  <title>Giấy xác nhận chuyển khoản - ${escapeHtml(code)}</title>
  <style>
    @media print {
      @page { size: A4 portrait; margin: 15mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    .htx-voucher-sheet {
      font-family: 'Times New Roman', Times, serif;
      font-size: 13pt;
      line-height: 1.5;
      color: #000;
      background: #fff;
      padding: 20px;
      max-width: 800px;
      margin: 0 auto;
    }
    .national-title { font-weight: bold; font-size: 12pt; text-align: center; }
    .doc-header { text-align: center; margin: 25px 0 20px 0; }
    .doc-header h2 { font-size: 16pt; font-weight: bold; text-transform: uppercase; margin: 0; }
    .info-block { margin-left: 15px; margin-bottom: 15px; }
    .sig-table { width: 100%; margin-top: 40px; border-collapse: collapse; page-break-inside: avoid; }
    .sig-table td { text-align: center; vertical-align: top; width: 100%; font-size: 11pt; }
  </style>
</head>
<body>
<div class="htx-voucher-sheet">
  <div class="national-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
  <div style="font-weight: bold; text-align: center;">Độc lập - Tự do - Hạnh phúc</div>
  <div style="text-align: center;">---------***---------</div>

  <div class="doc-header">
    <h2>GIẤY XÁC NHẬN CHUYỂN KHOẢN GÓP VỐN ĐIỀU LỆ</h2>
  </div>

  <p style="text-align: center; font-style: italic;">Kính gửi: Ban Quản trị / Kế toán ${escapeHtml(coop.name)}</p>

  <p>Tôi tên là: <strong>${escapeHtml(member.full_name || '---')}</strong></p>
  <p>Số CCCD: <strong>${escapeHtml(member.cccd || '---')}</strong> &nbsp;&nbsp; Ngày cấp: ${escapeHtml(member.cccd_issue_date || '---')} &nbsp;&nbsp; Nơi cấp: ${escapeHtml(member.cccd_issue_place || '---')}</p>
  <p>Địa chỉ: ${escapeHtml(member.address || '---')}</p>
  <p>Số điện thoại: ${escapeHtml(member.phone || '---')}</p>

  <p>Tôi đã thực hiện giao dịch chuyển khoản góp vốn gia nhập Hợp tác xã với thông tin chi tiết như sau:</p>

  <div class="info-block">
    <div>1. Số tiền đã chuyển: <strong style="font-size: 13.5pt; color: #0284c7;">${amount.toLocaleString('vi-VN')} VNĐ</strong> (Bằng chữ: <em>${escapeHtml(inWords)}</em>)</div>
    <div>2. Chuyển vào tài khoản số: <strong>${escapeHtml((tx as any)?.bank_account || member.bank_account || '---')}</strong> tại Ngân hàng <strong>${escapeHtml((tx as any)?.bank_name || member.bank_name || '---')}</strong></div>
    <div>3. Đơn vị thụ hưởng: <strong>${escapeHtml(coop.name)}</strong></div>
    <div>4. Mã giao dịch ngân hàng / Số chứng từ: <strong style="font-family: monospace; font-weight: bold;">${escapeHtml(code)}</strong></div>
    <div>5. Ngày lập chứng từ: ${escapeHtml(day)}/${escapeHtml(month)}/${escapeHtml(year)}</div>
    <div>6. Nội dung chuyển tiền: <em>"${escapeHtml(tx?.content || `${member.full_name || ''} ${member.member_code || ''} nop tien gop von HTX`)}"</em></div>
  </div>

  <p style="text-indent: 20px;">Kính đề nghị Ban Quản trị Hợp tác xã kiểm tra tài khoản, đối soát hệ thống và xác nhận hồ sơ nộp vốn để hoàn thành thủ tục ghi nhận vốn góp.</p>

  <table class="sig-table">
    <tr>
      <td style="text-align: right; padding-right: 40px;">
        <div style="font-style: italic;">${escapeHtml(coop.province)}, ngày ${escapeHtml(day)} tháng ${escapeHtml(month)} năm ${escapeHtml(year)}</div>
        <div style="font-weight: bold; margin-top: 5px; text-transform: uppercase;">NGƯỜI LẬP GIẤY</div>
        <div style="font-style: italic; font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
        <div style="height: 70px;"></div>
        <div><strong>${escapeHtml(member.full_name || '---')}</strong></div>
      </td>
    </tr>
  </table>
</div>
</body>
</html>`;
};

export const generateAssetValuationHTML = (member: Partial<Member>, tx?: Partial<CapitalTransaction>): string => {
  const coop = getCoopMeta();
  const { code, amount, inWords, day, month, year } = parseVoucherParts(member, tx, 'BB');
  const assetDescription = tx?.content || 'Tài sản góp vốn theo hồ sơ định giá được Hội đồng thông qua';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  ${CSP_META}
  <title>Biên bản định giá tài sản - ${escapeHtml(code)}</title>
  <style>
    @media print {
      @page { size: A4 portrait; margin: 12mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    .htx-voucher-sheet {
      font-family: 'Times New Roman', Times, serif;
      font-size: 12pt;
      line-height: 1.45;
      color: #000;
      background: #fff;
      padding: 20px;
      max-width: 800px;
      margin: 0 auto;
    }
    .header-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    .header-table td { vertical-align: top; }
    .org-title { font-weight: bold; font-size: 10.5pt; text-transform: uppercase; }
    .doc-header { text-align: center; margin: 15px 0 10px 0; }
    .doc-header h2 { font-size: 15pt; font-weight: bold; text-transform: uppercase; margin: 0; }
    .doc-header p { font-style: italic; font-size: 10.5pt; margin-top: 2px; }
    .section-head { font-weight: bold; margin-top: 10px; text-transform: uppercase; }
    .sig-table { width: 100%; margin-top: 30px; border-collapse: collapse; page-break-inside: avoid; }
    .sig-table td { text-align: center; vertical-align: top; width: 50%; font-size: 10.5pt; }
  </style>
</head>
<body>
<div class="htx-voucher-sheet">
  <table class="header-table">
    <tr>
      <td style="width: 50%;">
        <div class="org-title">${escapeHtml(coop.name)}</div>
        <div>Địa chỉ: ${escapeHtml(coop.address)}</div>
        <div>Mã số thuế: ${escapeHtml(coop.tax)}</div>
        <div><strong>Số: ${escapeHtml(code)}/BBĐG-HTX</strong></div>
      </td>
      <td style="width: 50%; text-align: center;">
        <div style="font-weight: bold; font-size: 11pt;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div style="font-weight: bold;">Độc lập - Tự do - Hạnh phúc</div>
        <div>---------***---------</div>
      </td>
    </tr>
  </table>

  <div class="doc-header">
    <h2>BIÊN BẢN ĐỊNH GIÁ TÀI SẢN GÓP VỐN VÀO HỢP TÁC XÃ</h2>
    <p>(Theo quy định tại Điều 73 và Điều 77 Luật Hợp tác xã năm 2023)</p>
  </div>

  <p style="text-indent: 20px;">Hôm nay, ngày ${escapeHtml(day)} tháng ${escapeHtml(month)} năm ${escapeHtml(year)}, tại Văn phòng ${escapeHtml(coop.name)}, chúng tôi gồm có:</p>

  <div class="section-head">I. THÀNH PHẦN HỘI ĐỒNG ĐỊNH GIÁ:</div>
  <div>1. <strong>Đại diện Hợp tác xã:</strong> ${escapeHtml(coop.representative)} &amp; Hội đồng thẩm định giá tài sản HTX.</div>
  <div>2. <strong>Thành viên góp vốn bằng tài sản:</strong></div>
  <div style="margin-left: 15px;">
    <div>• Họ và tên: <strong>${escapeHtml(member.full_name || '---')}</strong></div>
    <div>• Số CCCD: <strong>${escapeHtml(member.cccd || '---')}</strong> &nbsp;&nbsp; SĐT: ${escapeHtml(member.phone || '---')}</div>
    <div>• Địa chỉ: ${escapeHtml(member.address || '---')}</div>
  </div>

  <div class="section-head">II. NỘI DUNG VÀ KẾT QUẢ ĐỊNH GIÁ TÀI SẢN:</div>
  <p>Các bên đã tiến hành kiểm tra thực tế tình trạng kỹ thuật, tính pháp lý của tài sản và nhất trí định giá tài sản góp vốn như sau:</p>
  <div style="margin-left: 15px;">
    <div>1. Tài sản / nội dung định giá: <strong>${escapeHtml(assetDescription)}</strong></div>
    <div>2. Thỏa thuận giá trị định giá quy đổi: <strong style="font-size: 13pt; color: #15803d;">${amount.toLocaleString('vi-VN')} VNĐ</strong></div>
    <div>3. Bằng chữ: <em>${escapeHtml(inWords)}</em></div>
  </div>

  <div class="section-head">III. CAM KẾT VÀ BÀN GIAO:</div>
  <p>Thành viên góp vốn cam kết tài sản trên thuộc quyền sở hữu hợp pháp, không tranh chấp, không thế chấp. Biên bản này được lập thành 03 bản làm căn cứ xác nhận phần vốn góp.</p>

  <table class="sig-table">
    <tr>
      <td>
        <div style="font-weight: bold;">THÀNH VIÊN GÓP VỐN</div>
        <div style="font-style: italic; font-size: 9.5pt;">(Ký và ghi rõ họ tên)</div>
        <div style="height: 60px;"></div>
        <div><strong>${escapeHtml(member.full_name || '---')}</strong></div>
      </td>
      <td>
        <div style="font-weight: bold;">ĐẠI DIỆN HỘI ĐỒNG ĐỊNH GIÁ HTX</div>
        <div style="font-style: italic; font-size: 9.5pt;">(Ký, đóng dấu xác nhận)</div>
        <div style="height: 60px;"></div>
        <div><strong>${escapeHtml(coop.representative)}</strong></div>
      </td>
    </tr>
  </table>
</div>
</body>
</html>`;
};

export const getVoucherHtml = (member: Partial<Member>, tx?: Partial<CapitalTransaction>): string => {
  if (member.capital_form === 'HIEN_VAT' || tx?.payment_method === 'ASSET') {
    return generateAssetValuationHTML(member, tx);
  } else if (member.payout_method === 'BANK_TRANSFER' || tx?.payment_method === 'BANK_TRANSFER') {
    return generateBankTransferConfirmHTML(member, tx);
  } else {
    return generateCashReceiptHTML(member, tx);
  }
};

/**
 * Returns only the scoped style + voucher body markup so embedding in React JSX
 * never injects <html>/<head> or global body CSS into the host application.
 */
export const getVoucherFragmentHtml = (member: Partial<Member>, tx?: Partial<CapitalTransaction>): string => {
  const fullHtml = getVoucherHtml(member, tx);
  const styleMatch = fullHtml.match(/<style[^>]*>[\s\S]*?<\/style>/i)?.[0] || '';
  const bodyMatch = fullHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || fullHtml;
  return `${styleMatch}${bodyMatch}`;
};

export const getVoucherDocumentBlobUrl = (member: Partial<Member>, tx?: Partial<CapitalTransaction>): string => {
  const html = getVoucherHtml(member, tx);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  return URL.createObjectURL(blob);
};

export const openVoucherPrintWindow = (member: Partial<Member>, tx?: Partial<CapitalTransaction>) => {
  let html = '';
  let docTitle = 'Giấy biên nhận nộp tiền';
  let filename = 'bien_nhan_gop_von.html';

  if (member.capital_form === 'HIEN_VAT' || tx?.payment_method === 'ASSET') {
    html = generateAssetValuationHTML(member, tx);
    docTitle = 'Biên bản định giá tài sản';
    filename = 'bien_ban_dinh_gia.html';
  } else if (member.payout_method === 'BANK_TRANSFER' || tx?.payment_method === 'BANK_TRANSFER') {
    html = generateBankTransferConfirmHTML(member, tx);
    docTitle = 'Giấy xác nhận chuyển khoản ngân hàng';
    filename = 'xac_nhan_chuyen_khoan.html';
  } else {
    html = generateCashReceiptHTML(member, tx);
    docTitle = 'Giấy biên nhận nộp tiền mặt';
    filename = 'bien_nhan_tien_mat.html';
  }

  openInteractivePrintWindow(html, docTitle, filename);
};

