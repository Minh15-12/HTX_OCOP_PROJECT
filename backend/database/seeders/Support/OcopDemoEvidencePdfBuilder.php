<?php

namespace Database\Seeders\Support;

use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\Storage;

/**
 * Generates publication-grade, content-rich A4 Vietnamese PDFs for non-auto-extractable
 * (external legal, lab test, certification, market contract, product story, award) OCOP evidences
 * strictly aligned with docs/42_QUY_CHUAN_NOI_DUNG_14_MINH_CHUNG_OCOP.md, QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg.
 */
final class OcopDemoEvidencePdfBuilder
{
    public static function renderPdf(string $documentType, array $ctx): string
    {
        $bodyHtml = match ($documentType) {
            'MC_01_BUSINESS_REG' => self::bodyBusinessRegistration($ctx),
            'MC_02_PRODUCTION_ELIGIBILITY' => self::bodyProductionEligibility($ctx),
            'MC_04_QUALITY_DECLARATION' => self::bodyQualitySelfDeclaration($ctx),
            'MC_05_QUATEST' => self::bodyQuatestLabReport($ctx),
            'MC_05_PASTEUR' => self::bodyPasteurPesticideReport($ctx),
            'MC_07_IP_PROTECTION' => self::bodyIpProtection($ctx),
            'MC_08_ENVIRONMENT' => self::bodyEnvironmentProtection($ctx),
            'MC_09_QUALITY_SYSTEM' => self::bodyVietgapCertificate($ctx),
            'MC_11_MARKET_PROMOTION' => self::bodyMarketDistribution($ctx),
            'MC_12_PRODUCT_STORY' => self::bodyProductStory($ctx),
            'MC_14_AWARDS' => self::bodyAwardsRecognition($ctx),
            default => self::bodyGenericLegalDocument($ctx),
        };

        $title = self::e($ctx['title'] ?? 'Minh chứng Hồ sơ OCOP');
        $html = self::wrapLayout($title, $bodyHtml, $ctx);

        $options = new Options;
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('isHtml5ParserEnabled', true);
        $options->set('isRemoteEnabled', false);

        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html, 'UTF-8');
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        return $dompdf->output();
    }

    /**
     * Store PDF bytes on both local disk (fallback) and configured evidence disk (e.g. MinIO/S3).
     */
    public static function storePdfBytes(string $storagePath, string $pdfBytes): void
    {
        Storage::disk('local')->put($storagePath, $pdfBytes);

        $evidenceDisk = (string) config('filesystems.evidence_disk', 'local');
        if ($evidenceDisk !== '' && $evidenceDisk !== 'local') {
            try {
                Storage::disk($evidenceDisk)->put($storagePath, $pdfBytes);
            } catch (\Throwable) {
                // MinIO/S3 offline — local fallback already written above
            }
        }
    }

    private static function e(mixed $value): string
    {
        return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function wrapLayout(string $title, string $bodyHtml, array $ctx): string
    {
        $docNo = self::e($ctx['document_number'] ?? '—');
        $legalBasis = self::e($ctx['legal_basis'] ?? 'QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg');
        $coopName = self::e($ctx['coop_name'] ?? 'Hợp tác xã Nông nghiệp Tân Tiến');

        return <<<HTML
<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<title>{$title}</title>
<style>
@page {
    size: A4 portrait;
    margin: 14mm 13mm 16mm 13mm;
}
* { box-sizing: border-box; }
body {
    font-family: "DejaVu Sans", sans-serif;
    font-size: 9.2pt;
    line-height: 1.48;
    color: #0f172a;
    margin: 0;
    padding: 0;
}
.gov-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 10px;
}
.gov-table td {
    vertical-align: top;
    text-align: center;
    padding: 2px 4px;
}
.agency-upper { font-size: 8.5pt; font-weight: bold; text-transform: uppercase; color: #1e293b; }
.agency-sub { font-size: 9pt; font-weight: bold; text-transform: uppercase; color: #064e3b; }
.agency-line { width: 90px; border-top: 1px solid #334155; margin: 3px auto; }
.doc-no { font-size: 8.5pt; margin-top: 4px; color: #334155; }
.country { font-size: 9pt; font-weight: bold; text-transform: uppercase; }
.motto { font-size: 9pt; font-weight: bold; }
.motto-line { width: 130px; border-top: 1px solid #0f172a; margin: 3px auto; }
.place-date { font-size: 8.5pt; font-style: italic; margin-top: 4px; color: #334155; }
.title-block {
    text-align: center;
    margin: 10px 0 12px 0;
    padding-bottom: 8px;
    border-bottom: 1.5px solid #047857;
}
.title-main {
    font-size: 12.5pt;
    font-weight: bold;
    color: #064e3b;
    text-transform: uppercase;
    margin: 0 0 4px 0;
}
.title-red {
    font-size: 12.5pt;
    font-weight: bold;
    color: #991b1b;
    text-transform: uppercase;
    margin: 0 0 4px 0;
}
.title-sub {
    font-size: 8.8pt;
    color: #334155;
    font-style: italic;
    margin: 0;
}
.section-title {
    font-size: 9.6pt;
    font-weight: bold;
    color: #065f46;
    text-transform: uppercase;
    margin: 11px 0 5px 0;
    padding-left: 7px;
    border-left: 3px solid #059669;
}
.info-box {
    background-color: #f8fafc;
    border: 1px solid #cbd5e1;
    padding: 8px 10px;
    margin: 6px 0 10px 0;
}
.cert-frame {
    border: 2.5px double #b45309;
    padding: 12px 14px;
    background-color: #fffef9;
    margin: 6px 0 10px 0;
}
table.kv-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin: 4px 0 8px 0;
}
table.kv-table td {
    padding: 3.5px 5px;
    vertical-align: top;
    word-wrap: break-word;
    overflow-wrap: break-word;
    border-bottom: 1px dotted #e2e8f0;
}
table.kv-table td.k {
    width: 34%;
    font-weight: bold;
    color: #334155;
}
table.kv-table td.v {
    width: 66%;
    color: #0f172a;
}
table.data-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin: 6px 0 10px 0;
    font-size: 8.2pt;
}
table.data-table thead { display: table-header-group; }
table.data-table tr { page-break-inside: avoid; break-inside: avoid; }
table.data-table th {
    background-color: #065f46;
    color: #ffffff;
    border: 1px solid #047857;
    padding: 5px 5px;
    text-align: left;
    font-weight: bold;
}
table.data-table td {
    border: 1px solid #cbd5e1;
    padding: 4.5px 5px;
    vertical-align: top;
    word-wrap: break-word;
    overflow-wrap: break-word;
}
table.data-table tbody tr:nth-child(even) { background-color: #f8fafc; }
.c { text-align: center; }
.r { text-align: right; }
.b { font-weight: bold; }
.ok { color: #047857; font-weight: bold; }
.mono { font-family: "DejaVu Sans Mono", monospace; font-size: 8pt; }
p { margin: 4px 0 6px 0; text-align: justify; }
ul { margin: 4px 0 8px 18px; padding: 0; }
li { margin-bottom: 3px; }
.sig-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 14px;
    page-break-inside: avoid;
    break-inside: avoid;
}
.sig-table td {
    width: 50%;
    text-align: center;
    vertical-align: top;
    padding: 4px 8px;
}
.stamp-box {
    display: inline-block;
    border: 1.5px solid #b91c1c;
    color: #b91c1c;
    padding: 4px 10px;
    font-size: 7.8pt;
    font-weight: bold;
    text-transform: uppercase;
    margin: 8px 0 6px 0;
    line-height: 1.3;
}
.story-chapter {
    margin: 8px 0 10px 0;
    page-break-inside: avoid;
}
.story-quote {
    background-color: #ecfdf5;
    border-left: 3px solid #059669;
    padding: 7px 10px;
    font-style: italic;
    color: #064e3b;
    margin: 8px 0;
}
.footer-seal {
    margin-top: 12px;
    padding-top: 6px;
    border-top: 1px solid #cbd5e1;
    font-size: 7.4pt;
    color: #64748b;
}
</style>
</head>
<body>
{$bodyHtml}
<div class="footer-seal">
    <strong>Hồ sơ minh chứng số hóa OCOP:</strong> {$coopName} &nbsp;|&nbsp;
    <strong>Số hiệu văn bản:</strong> {$docNo} &nbsp;|&nbsp;
    <strong>Căn cứ:</strong> {$legalBasis}
</div>
</body>
</html>
HTML;
    }

    private static function govHeader(string $leftUpper, string $leftSub, string $docNo, string $placeDate): string
    {
        return '<table class="gov-table"><tr>'
            .'<td style="width:48%;">'
            .'<div class="agency-upper">'.self::e($leftUpper).'</div>'
            .'<div class="agency-sub">'.self::e($leftSub).'</div>'
            .'<div class="agency-line"></div>'
            .'<div class="doc-no">Số: <strong>'.self::e($docNo).'</strong></div>'
            .'</td>'
            .'<td style="width:52%;">'
            .'<div class="country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>'
            .'<div class="motto">Độc lập - Tự do - Hạnh phúc</div>'
            .'<div class="motto-line"></div>'
            .'<div class="place-date">'.self::e($placeDate).'</div>'
            .'</td>'
            .'</tr></table>';
    }

    private static function bodyBusinessRegistration(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $taxCode = self::e($ctx['tax_code']);
        $regNo = self::e($ctx['registration_number']);
        $address = self::e($ctx['address']);
        $repName = self::e($ctx['representative_name']);
        $repTitle = self::e($ctx['representative_title']);
        $capital = number_format((float) ($ctx['charter_capital'] ?? 2500000000), 0, ',', '.').' đồng';
        $memberCount = (int) ($ctx['member_count'] ?? 24);
        $sectors = (array) ($ctx['business_sectors'] ?? []);
        $sectorRows = '';
        $codes = ['0118', '0161', '1030', '4620'];
        foreach ($sectors as $i => $sector) {
            $code = $codes[$i] ?? ('011'.($i + 1));
            $mainTag = $i === 0 ? ' (Ngành chính)' : '';
            $sectorRows .= '<tr><td class="c">'.($i + 1).'</td><td class="c mono">'.$code.'</td><td>'.self::e($sector.$mainTag).'</td></tr>';
        }

        return self::govHeader(
            'ỦY BAN NHÂN DÂN THÀNH PHỐ ĐÀ LẠT',
            'PHÒNG TÀI CHÍNH - KẾ HOẠCH',
            $regNo,
            'Đà Lạt, ngày 15 tháng 04 năm 2025'
        )
        .'<div class="cert-frame">'
        .'<div class="title-block">'
        .'<div class="title-red">GIẤY CHỨNG NHẬN ĐĂNG KÝ HỢP TÁC XÃ</div>'
        .'<div class="title-sub">Mã số Hợp tác xã / Mã số thuế: <strong>'.$taxCode.'</strong> — Đăng ký lần đầu: 15/04/2018; Đăng ký thay đổi lần thứ 03: 15/04/2025</div>'
        .'</div>'
        .'<p>Căn cứ Luật Hợp tác xã số 17/2023/QH15 ngày 20/06/2023 (có hiệu lực từ ngày 01/07/2024) và Nghị định số 92/2024/NĐ-CP của Chính phủ về đăng ký tổ hợp tác, hợp tác xã, liên hiệp hợp tác xã; Cơ quan Đăng ký kinh doanh chứng nhận:</p>'
        .'<table class="kv-table">'
        .'<tr><td class="k">1. Tên Hợp tác xã viết bằng tiếng Việt:</td><td class="v b">'.mb_strtoupper($coopName, 'UTF-8').'</td></tr>'
        .'<tr><td class="k">2. Tên viết tắt / Mã định danh hệ thống:</td><td class="v">'.self::e($ctx['coop_short_name'] ?? 'HTX Nông nghiệp Tân Tiến').' ('.self::e($ctx['coop_code'] ?? 'HTX-TANTIEN-01').')</td></tr>'
        .'<tr><td class="k">3. Mã số Hợp tác xã / Mã số thuế:</td><td class="v mono b">'.$taxCode.' (Số ĐK cũ: '.$regNo.')</td></tr>'
        .'<tr><td class="k">4. Địa chỉ trụ sở chính:</td><td class="v">'.$address.'</td></tr>'
        .'<tr><td class="k">5. Thông tin liên hệ chính thức:</td><td class="v">Điện thoại: '.self::e($ctx['phone']).' — Email: '.self::e($ctx['email']).' — Website: '.self::e($ctx['website']).'</td></tr>'
        .'<tr><td class="k">6. Vốn điều lệ đăng ký:</td><td class="v b">'.$capital.' (Hai tỷ năm trăm triệu đồng chẵn)</td></tr>'
        .'<tr><td class="k">7. Số lượng thành viên chính thức:</td><td class="v">'.$memberCount.' thành viên chính thức (tỷ lệ góp vốn cá nhân tối đa ≤ 30% vốn điều lệ theo Điều 74 Luật HTX 2023)</td></tr>'
        .'<tr><td class="k">8. Người đại diện theo pháp luật:</td><td class="v b">Ông '.$repName.' — Chức danh: '.$repTitle.'</td></tr>'
        .'</table>'
        .'<div class="section-title">9. Ngành, nghề kinh doanh chính đã đăng ký</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:9%;" class="c">STT</th><th style="width:16%;" class="c">Mã ngành</th><th style="width:75%;">Tên ngành, nghề kinh doanh (VSIC 2018)</th></tr></thead>'
        .'<tbody>'.$sectorRows.'</tbody>'
        .'</table>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">NƠI NHẬN</div><div style="font-size:8pt;text-align:left;padding-left:18px;">- '.$coopName.';<br>- Chi cục Thuế TP. Đà Lạt;<br>- Liên minh HTX tỉnh Lâm Đồng;<br>- Lưu: VT, ĐKKD.</div></td>'
        .'<td><div class="b">TRƯỞNG PHÒNG TÀI CHÍNH - KẾ HOẠCH</div><div style="font-size:8pt;font-style:italic;">(Ký tên, đóng dấu)</div><div class="stamp-box">PHÒNG TÀI CHÍNH - KẾ HOẠCH<br>TP. ĐÀ LẠT — ĐÃ ĐĂNG KÝ</div><div class="b">Nguyễn Hoàng Minh</div></td>'
        .'</tr></table>'
        .'</div>';
    }

    private static function bodyProductionEligibility(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $taxCode = self::e($ctx['tax_code']);
        $address = self::e($ctx['address']);
        $repName = self::e($ctx['representative_name']);
        $docNo = self::e($ctx['document_number'] ?? 'ATTP-LDO-2025-0148');
        $totalArea = number_format((float) ($ctx['total_area_ha'] ?? 65.0), 1, ',', '.');

        return self::govHeader(
            'SỞ NÔNG NGHIỆP VÀ MÔI TRƯỜNG TỈNH LÂM ĐỒNG',
            'CHI CỤC QUẢN LÝ CHẤT LƯỢNG NÔNG LÂM SẢN & THỦY SẢN',
            $docNo,
            'Lâm Đồng, ngày 01 tháng 03 năm 2025'
        )
        .'<div class="cert-frame">'
        .'<div class="title-block">'
        .'<div class="title-main">GIẤY CHỨNG NHẬN CƠ SỞ ĐỦ ĐIỀU KIỆN AN TOÀN THỰC PHẨM</div>'
        .'<div class="title-sub">(Ban hành theo Nghị định số 15/2018/NĐ-CP và Thông tư số 38/2018/TT-BNNPTNT)</div>'
        .'</div>'
        .'<p>Căn cứ Luật An toàn thực phẩm số 55/2010/QH12; Nghị định số 15/2018/NĐ-CP ngày 02/02/2018 của Chính phủ quy định chi tiết thi hành một số điều của Luật An toàn thực phẩm; xét Biên bản thẩm định điều kiện đảm bảo an toàn thực phẩm số 22/BB-QLCL ngày 24/02/2025 (xếp loại <strong>A — Đạt chuẩn</strong>), Chi cục Quản lý chất lượng Nông lâm sản và Thủy sản chứng nhận:</p>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Tên cơ sở sản xuất, sơ chế:</td><td class="v b">XƯỞNG SƠ CHẾ & ĐÓNG GÓI NÔNG SẢN — '.mb_strtoupper($coopName, 'UTF-8').'</td></tr>'
        .'<tr><td class="k">Mã số thuế / ĐK HTX:</td><td class="v mono b">'.$taxCode.'</td></tr>'
        .'<tr><td class="k">Chủ cơ sở / Đại diện pháp luật:</td><td class="v">Ông '.$repName.'</td></tr>'
        .'<tr><td class="k">Địa điểm cơ sở sơ chế, đóng gói:</td><td class="v">'.$address.' (Diện tích nhà xưởng 850 m², kho mát 220 m²)</td></tr>'
        .'<tr><td class="k">Loại hình & Sản phẩm áp dụng:</td><td class="v b">Sơ chế, phân loại, đóng gói và bảo quản lạnh rau củ quả tươi (Ớt chuông ngọt Sweet Palermo Đỏ, Vàng, Cam và Hộp quà nông sản)</td></tr>'
        .'<tr><td class="k">Nguồn nguyên liệu liên kết:</td><td class="v">Vùng trồng tập trung '.$totalArea.' ha đạt chứng nhận VietGAP TCVN 11892-1:2017 của Hợp tác xã</td></tr>'
        .'<tr><td class="k">Thời hạn hiệu lực Giấy chứng nhận:</td><td class="v b ok">03 năm — Từ ngày 01/03/2025 đến hết ngày 01/03/2028</td></tr>'
        .'</table>'
        .'<div class="section-title">Kết quả thẩm định 06 hạng mục điều kiện ATTP tại cơ sở</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:8%;" class="c">STT</th><th style="width:36%;">Hạng mục kiểm tra</th><th style="width:42%;">Tình trạng thực tế ghi nhận</th><th style="width:14%;" class="c">Đánh giá</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c">1</td><td>Bố trí mặt bằng quy trình một chiều</td><td>Tách biệt khu tiếp nhận nguyên liệu — rửa ozon — phân loại cảm quan Brix — đóng gói — kho lạnh 8–10°C.</td><td class="c ok">ĐẠT</td></tr>'
        .'<tr><td class="c">2</td><td>Nguồn nước sơ chế & đá làm mát</td><td>Nước cấp đạt QCVN 01-1:2018/BYT, có phiếu xét nghiệm định kỳ 06 tháng/lần.</td><td class="c ok">ĐẠT</td></tr>'
        .'<tr><td class="c">3</td><td>Trang thiết bị, dụng cụ tiếp xúc thực phẩm</td><td>Bàn phân loại inox 304, khay nhựa thực phẩm HDPE, cân điện tử hiệu chuẩn định kỳ.</td><td class="c ok">ĐẠT</td></tr>'
        .'<tr><td class="c">4</td><td>Nhân sự trực tiếp sơ chế đóng gói</td><td>100% nhân viên đã tập huấn kiến thức ATTP và có giấy khám sức khỏe định kỳ còn hạn.</td><td class="c ok">ĐẠT</td></tr>'
        .'<tr><td class="c">5</td><td>Kiểm soát sinh vật gây hại & vệ sinh nhà xưởng</td><td>Cửa lưới chắn côn trùng, đèn bẫy côn trùng UV, nhật ký vệ sinh khử khuẩn hằng ngày.</td><td class="c ok">ĐẠT</td></tr>'
        .'<tr><td class="c">6</td><td>Truy xuất nguồn gốc & lưu mẫu KCS</td><td>Gắn mã lô GS1 cho 100% thùng hàng xuất xưởng; miễn trừ mở rộng theo Điều 12 NĐ 15/2018 nhờ VietGAP còn hiệu lực.</td><td class="c ok">ĐẠT</td></tr>'
        .'</tbody></table>'
        .'<table class="sig-table"><tr>'
        .'<td><div style="font-size:8pt;text-align:left;padding-top:10px;"><strong>Ghi chú pháp lý:</strong> Cơ sở phải duy trì đầy đủ điều kiện ATTP trong suốt thời gian hiệu lực và chịu sự kiểm tra giám sát định kỳ theo quy định.</div></td>'
        .'<td><div class="b">CHI CỤC TRƯỞNG</div><div style="font-size:8pt;font-style:italic;">(Ký tên, đóng dấu)</div><div class="stamp-box">CHI CỤC QLCL NÔNG LÂM SẢN<br>VÀ THỦY SẢN LÂM ĐỒNG</div><div class="b">Trần Quốc Bảo</div></td>'
        .'</tr></table>'
        .'</div>';
    }

    private static function bodyQualitySelfDeclaration(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $taxCode = self::e($ctx['tax_code']);
        $address = self::e($ctx['address']);
        $repName = self::e($ctx['representative_name']);
        $productName = self::e($ctx['product_name']);
        $productCode = self::e($ctx['product_code']);
        $docNo = self::e($ctx['document_number']);
        $tccsNo = self::e($ctx['tccs_number']);
        $packaging = self::e($ctx['packaging']);
        $weight = self::e($ctx['weight']);
        $brixMin = self::e($ctx['brix_spec']);
        $colorDesc = self::e($ctx['color_desc']);
        $gtin = self::e($ctx['gtin'] ?: 'Đang cập nhật');
        $labRef = self::e($ctx['lab_ref']);

        return self::govHeader(
            mb_strtoupper($ctx['coop_name'], 'UTF-8'),
            'BỘ PHẬN QUẢN LÝ CHẤT LƯỢNG & KCS',
            $docNo,
            'Đà Lạt, ngày 10 tháng 01 năm 2026'
        )
        .'<div class="title-block">'
        .'<div class="title-main">BẢN TỰ CÔNG BỐ SẢN PHẨM & TIÊU CHUẨN CƠ SỞ ('.$tccsNo.')</div>'
        .'<div class="title-sub">(Mẫu số 01 — Phụ lục I ban hành kèm theo Nghị định số 15/2018/NĐ-CP ngày 02/02/2018 của Chính phủ)</div>'
        .'</div>'
        .'<div class="section-title">I. Thông tin về tổ chức tự công bố sản phẩm</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Tên tổ chức:</td><td class="v b">'.$coopName.'</td></tr>'
        .'<tr><td class="k">Địa chỉ trụ sở & cơ sở đóng gói:</td><td class="v">'.$address.'</td></tr>'
        .'<tr><td class="k">Mã số doanh nghiệp / HTX:</td><td class="v mono b">'.$taxCode.'</td></tr>'
        .'<tr><td class="k">Điện thoại / Email:</td><td class="v">'.self::e($ctx['phone']).' — '.self::e($ctx['email']).'</td></tr>'
        .'<tr><td class="k">Giấy chứng nhận cơ sở đủ điều kiện ATTP:</td><td class="v">ATTP-LDO-2025-0148 (Sở NN&MT Lâm Đồng) &amp; VietGAP-TT-2025-0988/VNC</td></tr>'
        .'</table>'
        .'<div class="section-title">II. Thông tin chi tiết về sản phẩm tự công bố</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">1. Tên sản phẩm:</td><td class="v b">'.$productName.' (Mã SKU: '.$productCode.')</td></tr>'
        .'<tr><td class="k">2. Thành phần:</td><td class="v">100% ớt chuông ngọt tươi giống Sweet Palermo F1 canh tác nhà màng chuẩn VietGAP tại Lâm Đồng, không sử dụng chất bảo quản.</td></tr>'
        .'<tr><td class="k">3. Thời hạn sử dụng & Bảo quản:</td><td class="v">14 ngày kể từ ngày đóng gói khi bảo quản mát ở nhiệt độ 8°C – 10°C, độ ẩm 85–90%.</td></tr>'
        .'<tr><td class="k">4. Quy cách đóng gói & Bao bì:</td><td class="v">'.$packaging.' ('.$weight.'); màng sinh học tự hủy đạt QCVN 12-1:2011/BYT, gắn mã GTIN <span class="mono">'.$gtin.'</span> &amp; tem QR truy xuất TCVN 12850:2019.</td></tr>'
        .'<tr><td class="k">5. Phiếu kiểm nghiệm đính kèm:</td><td class="v">Phiếu kết quả thử nghiệm ISO/IEC 17025 số <strong>'.$labRef.'</strong> (QUATEST 3) &amp; Phiếu đa dư lượng BVTV Viện Pasteur.</td></tr>'
        .'</table>'
        .'<div class="section-title">III. Bảng Tiêu chuẩn cơ sở ('.$tccsNo.') — Chỉ tiêu cảm quan & ATTP</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:7%;" class="c">STT</th><th style="width:28%;">Tên chỉ tiêu</th><th style="width:18%;" class="c">Đơn vị tính</th><th style="width:25%;">Mức chất lượng công bố</th><th style="width:22%;">Căn cứ quy chuẩn</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c">1</td><td>Màu sắc &amp; Hình thái cảm quan</td><td class="c">Cảm quan</td><td>'.$colorDesc.'; vỏ bóng, cuống xanh tươi, không dập nát, không sâu bệnh.</td><td>'.$tccsNo.'</td></tr>'
        .'<tr><td class="c">2</td><td>Độ ngọt tự nhiên (Hàm lượng chất khô hòa tan)</td><td class="c">°Brix</td><td class="b ok">≥ '.$brixMin.' °Bx</td><td>Quy chuẩn KCS Grade A HTX</td></tr>'
        .'<tr><td class="c">3</td><td>Hàm lượng Chì (Pb)</td><td class="c">mg/kg</td><td>≤ 0,10 (Thực tế: KPH)</td><td>QCVN 8-2:2011/BYT</td></tr>'
        .'<tr><td class="c">4</td><td>Hàm lượng Cadimi (Cd)</td><td class="c">mg/kg</td><td>≤ 0,05 (Thực tế: KPH)</td><td>QCVN 8-2:2011/BYT</td></tr>'
        .'<tr><td class="c">5</td><td>Dư lượng thuốc BVTV (45 hoạt chất)</td><td class="c">mg/kg</td><td>Không vượt ngưỡng MRL (Thực tế: KPH)</td><td>Thông tư 50/2016/TT-BYT</td></tr>'
        .'<tr><td class="c">6</td><td>Vi sinh vật (E.coli / Salmonella)</td><td class="c">CFU/g</td><td>E.coli ≤ 10²; Salmonella: Không phát hiện / 25g</td><td>QCVN 8-3:2012/BYT</td></tr>'
        .'</tbody></table>'
        .'<p>Chúng tôi xin cam kết thực hiện đầy đủ các quy định của pháp luật về an toàn thực phẩm và hoàn toàn chịu trách nhiệm về tính pháp lý của hồ sơ công bố và chất lượng, an toàn thực phẩm đối với sản phẩm đã công bố.</p>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">TIẾP NHẬN THÔNG BÁO TỰ CÔNG BỐ</div><div style="font-size:8pt;">Đã đăng tải trên Cổng thông tin điện tử<br>Sở Nông nghiệp và Môi trường tỉnh Lâm Đồng</div></td>'
        .'<td><div class="b">ĐẠI DIỆN TỔ CHỨC TỰ CÔNG BỐ</div><div style="font-size:8pt;font-style:italic;">(Ký tên, đóng dấu)</div><div class="stamp-box">'.mb_strtoupper($coopName, 'UTF-8').'<br>MST: '.$taxCode.'</div><div class="b">'.$repName.'</div></td>'
        .'</tr></table>';
    }

    private static function bodyQuatestLabReport(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $address = self::e($ctx['address']);
        $productName = self::e($ctx['product_name']);
        $docNo = self::e($ctx['document_number']);
        $sampleCode = self::e($ctx['sample_code']);
        $brixVal = self::e($ctx['brix_actual']);
        $vitC = self::e($ctx['vitamin_c']);
        $betaCarotene = self::e($ctx['beta_carotene']);
        $testDate = self::e($ctx['test_date'] ?? '12/11/2025');
        $issueDate = self::e($ctx['issue_date'] ?? '20/11/2025');

        return self::govHeader(
            'ỦY BAN TIÊU CHUẨN ĐO LƯỜNG CHẤT LƯỢNG QUỐC GIA',
            'TRUNG TÂM KỸ THUẬT TIÊU CHUẨN ĐO LƯỜNG CHẤT LƯỢNG 3 (QUATEST 3)',
            $docNo,
            'TP. Hồ Chí Minh, ngày '.$issueDate
        )
        .'<div class="title-block">'
        .'<div class="title-main">PHIẾU KẾT QUẢ THỬ NGHIỆM (TEST REPORT)</div>'
        .'<div class="title-sub">Phòng thử nghiệm được công nhận phù hợp ISO/IEC 17025:2017 — Mã số VILAS 004 &amp; Chỉ định ATTP Bộ Nông nghiệp</div>'
        .'</div>'
        .'<div class="info-box"><table class="kv-table">'
        .'<tr><td class="k">1. Tên mẫu thử nghiệm:</td><td class="v b">'.$productName.' (Trạng thái mẫu: Quả tươi nguyên vẹn, niêm phong lạnh 8°C)</td></tr>'
        .'<tr><td class="k">2. Mã số mẫu phòng thí nghiệm:</td><td class="v mono b">'.$sampleCode.'</td></tr>'
        .'<tr><td class="k">3. Đơn vị gửi mẫu:</td><td class="v b">'.$coopName.' — '.$address.'</td></tr>'
        .'<tr><td class="k">4. Ngày nhận mẫu / Thời gian thử nghiệm:</td><td class="v">Nhận mẫu: '.$testDate.' — Hoàn tất thử nghiệm: '.$issueDate.' (Còn hiệu lực ≤ 12 tháng theo QĐ 148)</td></tr>'
        .'<tr><td class="k">5. Lượng mẫu lưu kiểm:</td><td class="v">2,5 kg (05 khay nguyên bao bì nhãn mác thương mại)</td></tr>'
        .'</table></div>'
        .'<div class="section-title">KẾT QUẢ PHÂN TÍCH CHỈ TIÊU DINH DƯỠNG, KIM LOẠI NẶNG & VI SINH</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:6%;" class="c">STT</th><th style="width:27%;">Chỉ tiêu thử nghiệm</th><th style="width:12%;" class="c">Đơn vị</th><th style="width:18%;" class="c">Kết quả thực tế</th><th style="width:15%;" class="c">Giới hạn cho phép</th><th style="width:22%;">Phương pháp thử</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c">1</td><td>Độ ngọt (Tổng chất rắn hòa tan Brix)</td><td class="c">°Bx</td><td class="c ok">'.$brixVal.' °Bx</td><td class="c">≥ 8,0 °Bx</td><td>TCVN 4414:1987 (Khúc xạ kế)</td></tr>'
        .'<tr><td class="c">2</td><td>Hàm lượng Vitamin C (Acid Ascorbic)</td><td class="c">mg/100g</td><td class="c ok">'.$vitC.'</td><td class="c">Công bố TCCS</td><td>AOAC 967.21 (HPLC-UV)</td></tr>'
        .'<tr><td class="c">3</td><td>Hàm lượng Beta-Carotene tự nhiên</td><td class="c">µg/100g</td><td class="c ok">'.$betaCarotene.'</td><td class="c">Công bố TCCS</td><td>AOAC 2005.07 (HPLC)</td></tr>'
        .'<tr><td class="c">4</td><td>Độ ẩm (Hàm lượng nước tự do)</td><td class="c">%</td><td class="c">89,4</td><td class="c">85 – 92</td><td>TCVN 4415:1987</td></tr>'
        .'<tr><td class="c">5</td><td>Hàm lượng Chì (Pb)</td><td class="c">mg/kg</td><td class="c ok">KPH (LOD 0,01)</td><td class="c">≤ 0,10</td><td>AOAC 2015.01 (ICP-MS)</td></tr>'
        .'<tr><td class="c">6</td><td>Hàm lượng Cadimi (Cd)</td><td class="c">mg/kg</td><td class="c ok">KPH (LOD 0,005)</td><td class="c">≤ 0,05</td><td>AOAC 2015.01 (ICP-MS)</td></tr>'
        .'<tr><td class="c">7</td><td>Hàm lượng Asen tổng (As)</td><td class="c">mg/kg</td><td class="c ok">KPH (LOD 0,01)</td><td class="c">≤ 1,00</td><td>AOAC 2015.01 (ICP-MS)</td></tr>'
        .'<tr><td class="c">8</td><td>Hàm lượng Thủy ngân (Hg)</td><td class="c">mg/kg</td><td class="c ok">KPH (LOD 0,005)</td><td class="c">≤ 0,05</td><td>AOAC 2015.01 (ICP-MS)</td></tr>'
        .'<tr><td class="c">9</td><td>Hàm lượng Nitrat (NO₃⁻)</td><td class="c">mg/kg</td><td class="c ok">42,5</td><td class="c">≤ 200,0</td><td>TCVN 8742:2011</td></tr>'
        .'<tr><td class="c">10</td><td>Vi khuẩn Escherichia coli (E.coli)</td><td class="c">CFU/g</td><td class="c ok">KPH (&lt; 10)</td><td class="c">≤ 10²</td><td>ISO 16649-2:2001</td></tr>'
        .'<tr><td class="c">11</td><td>Vi khuẩn Salmonella spp.</td><td class="c">/25g</td><td class="c ok">Âm tính (KPH)</td><td class="c">KPH / 25g</td><td>ISO 6579-1:2017</td></tr>'
        .'<tr><td class="c">12</td><td>Coliforms tổng số</td><td class="c">CFU/g</td><td class="c ok">KPH (&lt; 10)</td><td class="c">≤ 10²</td><td>ISO 4832:2006</td></tr>'
        .'</tbody></table>'
        .'<p><strong>KẾT LUẬN:</strong> Mẫu thử nghiệm <strong>'.$productName.'</strong> có toàn bộ chỉ tiêu an toàn thực phẩm (kim loại nặng, Nitrat, vi sinh vật) <strong>ĐẠT YÊU CẦU</strong> theo QCVN 8-2:2011/BYT, QCVN 8-3:2012/BYT và vượt chuẩn cảm quan độ ngọt Brix &amp; Vitamin C theo TCCS công bố.</p>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">TRƯỞNG PHÒNG THỬ NGHIỆM THỰC PHẨM</div><div style="font-size:8pt;font-style:italic;">(Đã ký kiểm duyệt kỹ thuật)</div><div style="margin-top:26px;" class="b">ThS. Phạm Thị Thanh Hà</div></td>'
        .'<td><div class="b">TL. GIÁM ĐỐC TRUNG TÂM QUATEST 3</div><div style="font-size:8pt;font-style:italic;">(Ký tên, đóng dấu công nhận VILAS 004)</div><div class="stamp-box">TRUNG TÂM KỸ THUẬT TCĐLCL 3<br>ISO/IEC 17025 — VILAS 004</div><div class="b">TS. Lê Văn Hùng</div></td>'
        .'</tr></table>';
    }

    private static function bodyPasteurPesticideReport(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $productName = self::e($ctx['product_name']);
        $docNo = self::e($ctx['document_number']);
        $sampleCode = self::e($ctx['sample_code']);
        $issueDate = self::e($ctx['issue_date'] ?? '05/12/2025');

        return self::govHeader(
            'BỘ Y TẾ — VIỆN PASTEUR',
            'TRUNG TÂM KIỂM NGHIỆM AN TOÀN THỰC PHẨM (ISO/IEC 17025)',
            $docNo,
            'Đà Lạt, ngày '.$issueDate
        )
        .'<div class="title-block">'
        .'<div class="title-main">PHIẾU PHÂN TÍCH ĐA DƯ LƯỢNG THUỐC BẢO VỆ THỰC VẬT (45 HOẠT CHẤT)</div>'
        .'<div class="title-sub">Kiểm định bằng hệ thống sắc ký khối phổ hai lần GC-MS/MS &amp; LC-MS/MS theo Thông tư 50/2016/TT-BYT</div>'
        .'</div>'
        .'<div class="info-box"><table class="kv-table">'
        .'<tr><td class="k">Tên mẫu phân tích:</td><td class="v b">'.$productName.' (Mẫu thu ngẫu nhiên sau hết thời gian cách ly PHI ≥ 14 ngày)</td></tr>'
        .'<tr><td class="k">Mã số mẫu / Ngày trả kết quả:</td><td class="v mono b">'.$sampleCode.' &nbsp;|&nbsp; Ngày cấp: '.$issueDate.'</td></tr>'
        .'<tr><td class="k">Đơn vị yêu cầu thử nghiệm:</td><td class="v b">'.$coopName.'</td></tr>'
        .'<tr><td class="k">Phạm vi sàng lọc:</td><td class="v">45 hoạt chất thuộc 05 nhóm hóa học (Lân hữu cơ, Cúc tổng hợp, Neonicotinoid, Carbamate, Triazole/Strobilurin)</td></tr>'
        .'</table></div>'
        .'<div class="section-title">TỔNG HỢP KẾT QUẢ PHÂN TÍCH CÁC NHÓM HOẠT CHẤT TRỌNG ĐIỂM</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:7%;" class="c">STT</th><th style="width:24%;">Nhóm hoạt chất</th><th style="width:33%;">Các hoạt chất đại diện kiểm tra</th><th style="width:12%;" class="c">LOD (mg/kg)</th><th style="width:12%;" class="c">MRL TT50</th><th style="width:12%;" class="c">Kết quả</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c">1</td><td>Lân hữu cơ (12 hoạt chất)</td><td>Chlorpyrifos, Profenofos, Diazinon, Dimethoate, Malathion, Methamidophos...</td><td class="c">0,01</td><td class="c">0,01 – 0,5</td><td class="c ok">KPH (12/12)</td></tr>'
        .'<tr><td class="c">2</td><td>Cúc tổng hợp (10 hoạt chất)</td><td>Cypermethrin, Permethrin, Deltamethrin, Lambda-Cyhalothrin, Bifenthrin...</td><td class="c">0,01</td><td class="c">0,1 – 1,0</td><td class="c ok">KPH (10/10)</td></tr>'
        .'<tr><td class="c">3</td><td>Neonicotinoid (08 hoạt chất)</td><td>Imidacloprid, Thiamethoxam, Acetamiprid, Clothianidin, Dinotefuran...</td><td class="c">0,01</td><td class="c">0,3 – 1,0</td><td class="c ok">KPH (08/08)</td></tr>'
        .'<tr><td class="c">4</td><td>Carbamate &amp; Avermectin (07 hoạt chất)</td><td>Carbofuran, Methomyl, Carbaryl, Abamectin, Emamectin benzoate...</td><td class="c">0,005</td><td class="c">0,01 – 0,05</td><td class="c ok">KPH (07/07)</td></tr>'
        .'<tr><td class="c">5</td><td>Thuốc trừ nấm &amp; Điều hòa ST (08 hoạt chất)</td><td>Metalaxyl, Azoxystrobin, Difenoconazole, Mancozeb (CS₂), Chlorothalonil...</td><td class="c">0,01</td><td class="c">0,5 – 3,0</td><td class="c ok">KPH (08/08)</td></tr>'
        .'</tbody></table>'
        .'<p><strong>ĐÁNH GIÁ CHUYÊN MÔN:</strong> 100% (45/45) hoạt chất thuốc bảo vệ thực vật trong danh mục sàng lọc đều <strong>KHÔNG PHÁT HIỆN (KPH)</strong> dưới ngưỡng giới hạn phát hiện (LOD). Sản phẩm đáp ứng hoàn toàn quy chuẩn an toàn dư lượng nông dược theo Thông tư 50/2016/TT-BYT và đủ điều kiện phân phối vào hệ thống siêu thị hiện đại và xuất khẩu.</p>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">PHỤ TRÁCH PHÒNG SẮC KÝ</div><div style="margin-top:26px;" class="b">KS. Nguyễn Minh Đức</div></td>'
        .'<td><div class="b">GIÁM ĐỐC TRUNG TÂM KIỂM NGHIỆM</div><div class="stamp-box">VIỆN PASTEUR — KIỂM NGHIỆM ATTP<br>VILAS 029 — ĐÃ KIỂM ĐỊNH</div><div class="b">PGS.TS. Hoàng Gia Bảo</div></td>'
        .'</tr></table>';
    }

    private static function bodyIpProtection(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $address = self::e($ctx['address']);
        $docNo = self::e($ctx['document_number'] ?? '42819/QĐ-SHTT');
        $certNo = self::e($ctx['cert_number'] ?? '4-0512894');

        return self::govHeader(
            'BỘ KHOA HỌC VÀ CÔNG NGHỆ',
            'CỤC SỞ HỮU TRÍ TUỆ',
            $docNo,
            'Hà Nội, ngày 18 tháng 08 năm 2025'
        )
        .'<div class="cert-frame">'
        .'<div class="title-block">'
        .'<div class="title-red">QUYẾT ĐỊNH CHẤP NHẬN ĐƠN HỢP LỆ &amp; CẤP QUYỀN SỬ DỤNG NHÃN HIỆU CHỨNG NHẬN</div>'
        .'<div class="title-sub">(Căn cứ Luật Sở hữu trí tuệ số 50/2005/QH11, sửa đổi bổ sung bởi Luật số 07/2022/QH15)</div>'
        .'</div>'
        .'<div class="section-title">I. Bảo hộ Nhãn hiệu Tập thể tại Cục Sở hữu Trí tuệ</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Số Quyết định / Số Đơn đăng ký:</td><td class="v mono b">'.$docNo.' — Số đơn: VN-4-2025-21894 (Mã văn bằng dự kiến: '.$certNo.')</td></tr>'
        .'<tr><td class="k">Tên nhãn hiệu đăng ký bảo hộ:</td><td class="v b">SWEET PALERMO TÂN TIẾN — ĐÀ LẠT (Logo hình giọt ngọt 3 sắc Đỏ - Vàng - Cam)</td></tr>'
        .'<tr><td class="k">Chủ đơn / Chủ sở hữu nhãn hiệu:</td><td class="v b">'.$coopName.'</td></tr>'
        .'<tr><td class="k">Địa chỉ chủ sở hữu:</td><td class="v">'.$address.'</td></tr>'
        .'<tr><td class="k">Nhóm sản phẩm/dịch vụ (Bảng Nice 12):</td><td class="v"><strong>Nhóm 31:</strong> Rau, củ, quả tươi; ớt chuông ngọt tươi; nông sản tươi chưa qua chế biến.<br><strong>Nhóm 35:</strong> Mua bán, phân phối, trưng bày và quảng bá nông sản OCOP.</td></tr>'
        .'<tr><td class="k">Tình trạng pháp lý &amp; Thời hạn:</td><td class="v ok">Đã chấp nhận đơn hợp lệ, công bố Công báo SHCN tập A kỳ 450; thời hạn bảo hộ 10 năm kể từ ngày nộp đơn (2025 – 2035).</td></tr>'
        .'</table>'
        .'<div class="section-title">II. Quyền sử dụng Nhãn hiệu Chứng nhận Địa phương (Tỉnh Lâm Đồng)</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Giấy chứng nhận quyền sử dụng số:</td><td class="v mono b">118/GCN-ĐL (Do UBND TP. Đà Lạt &amp; Sở KH&amp;CN Lâm Đồng cấp)</td></tr>'
        .'<tr><td class="k">Nhãn hiệu chứng nhận được cấp quyền:</td><td class="v b">"ĐÀ LẠT – KẾT TINH KỲ DIỆU TỪ ĐẤT LÀNH" (Văn bằng bảo hộ số 297044)</td></tr>'
        .'<tr><td class="k">Sản phẩm mang nhãn hiệu chứng nhận:</td><td class="v">Ớt chuông ngọt Sweet Palermo (Đỏ, Vàng, Cam) và Hộp quà biếu Nông sản Sweet Palermo Trio</td></tr>'
        .'<tr><td class="k">Thời hạn quyền sử dụng:</td><td class="v ok">Từ 01/09/2025 đến 01/09/2028 (Gia hạn định kỳ theo kết quả kiểm tra chất lượng)</td></tr>'
        .'</table>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">CHỦ SỞ HỮU NHÃN HIỆU</div><div style="font-size:8pt;margin-top:26px;">'.$coopName.'</div></td>'
        .'<td><div class="b">KT. CỤC TRƯỞNG CỤC SỞ HỮU TRÍ TUỆ<br>PHÓ CỤC TRƯỞNG</div><div class="stamp-box">CỤC SỞ HỮU TRÍ TUỆ<br>BỘ KHOA HỌC VÀ CÔNG NGHỆ</div><div class="b">Trần Lê Hồng</div></td>'
        .'</tr></table>'
        .'</div>';
    }

    private static function bodyEnvironmentProtection(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $address = self::e($ctx['address']);
        $docNo = self::e($ctx['document_number'] ?? '09/ĐKMT-P12');
        $totalArea = number_format((float) ($ctx['total_area_ha'] ?? 65.0), 1, ',', '.');
        $unitCount = (int) ($ctx['unit_count'] ?? 6);

        return self::govHeader(
            'ỦY BAN NHÂN DÂN PHƯỜNG 12 — TP. ĐÀ LẠT',
            'XÁC NHẬN ĐĂNG KÝ MÔI TRƯỜNG & THU GOM BAO GÓI BVTV',
            $docNo,
            'Đà Lạt, ngày 20 tháng 05 năm 2025'
        )
        .'<div class="title-block">'
        .'<div class="title-main">HỒ SƠ ĐĂNG KÝ BẢO VỆ MÔI TRƯỜNG &amp; BIÊN BẢN THU GOM VỎ BAO GÓI THUỐC BVTV</div>'
        .'<div class="title-sub">(Theo Luật Bảo vệ môi trường 72/2020/QH14, Nghị định 08/2022/NĐ-CP và Thông tư liên tịch 05/2016/TTLT-BNNPTNT-BTNMT)</div>'
        .'</div>'
        .'<div class="section-title">I. Thông tin Đăng ký Môi trường tại địa phương</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Chủ cơ sở đăng ký:</td><td class="v b">'.$coopName.' (MST: '.self::e($ctx['tax_code']).')</td></tr>'
        .'<tr><td class="k">Địa điểm hoạt động &amp; vùng trồng:</td><td class="v">'.$address.' và '.$unitCount.' vùng sản xuất tập trung (Tổng diện tích '.$totalArea.' ha)</td></tr>'
        .'<tr><td class="k">Hạ tầng bảo vệ môi trường:</td><td class="v">12 bể chứa vỏ bao gói thuốc BVTV bằng bê tông có nắp đậy chống thấm nước mưa (đạt chuẩn TTLT 05/2016); 03 khu ủ phân compost sinh học xử lý 100% thân lá, quả loại; hệ thống tưới nhỏ giọt hồi lưu tiết kiệm 45% nước tưới.</td></tr>'
        .'<tr><td class="k">Đơn vị thu gom xử lý chất thải nguy hại:</td><td class="v b">Công ty Cổ phần Dịch vụ Đô thị Đà Lạt (Hợp đồng xử lý CTNH số 112/2025/HĐ-CTNH — Mã CTNH 19 08 01)</td></tr>'
        .'</table>'
        .'<div class="section-title">II. Nhật ký bàn giao vỏ bao gói thuốc BVTV sau sử dụng (4 quý gần nhất)</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:10%;" class="c">Đợt</th><th style="width:18%;" class="c">Ngày bàn giao</th><th style="width:24%;">Số chứng từ CTNH</th><th style="width:14%;" class="r">Khối lượng (kg)</th><th style="width:34%;">Phương thức xử lý &amp; Xác nhận</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c">Quý I/2025</td><td class="c">28/03/2025</td><td class="mono">CTNH-DL-2025-0114</td><td class="r">34,5</td><td>Đốt lò nhiệt phân đạt QCVN 30:2012/BTNMT — Đã nghiệm thu</td></tr>'
        .'<tr><td class="c">Quý II/2025</td><td class="c">27/06/2025</td><td class="mono">CTNH-DL-2025-0289</td><td class="r">38,2</td><td>Đốt lò nhiệt phân đạt QCVN 30:2012/BTNMT — Đã nghiệm thu</td></tr>'
        .'<tr><td class="c">Quý III/2025</td><td class="c">29/09/2025</td><td class="mono">CTNH-DL-2025-0412</td><td class="r">31,8</td><td>Đốt lò nhiệt phân đạt QCVN 30:2012/BTNMT — Đã nghiệm thu</td></tr>'
        .'<tr><td class="c">Quý IV/2025</td><td class="c">26/12/2025</td><td class="mono">CTNH-DL-2025-0576</td><td class="r">29,4</td><td>Đốt lò nhiệt phân đạt QCVN 30:2012/BTNMT — Đã nghiệm thu</td></tr>'
        .'<tr><td colspan="3" class="r b">Tổng cộng năm 2025 (100% không tồn đọng ngoài đồng ruộng)</td><td class="r b ok">133,9 kg</td><td class="ok">Tuân thủ tuyệt đối TTLT 05/2016</td></tr>'
        .'</tbody></table>'
        .'<p><strong>Cam kết tuần hoàn phụ phẩm:</strong> 100% phế phụ phẩm hữu cơ sau tỉa cành, thu hoạch (ước tính ~42 tấn/năm) được băm nhỏ, ủ men vi sinh Trichoderma tạo phân hữu cơ bón lót trở lại vùng trồng; bao bì thương phẩm sử dụng khay sinh học phân hủy và hộp giấy Kraft tái chế.</p>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">ĐẠI DIỆN ĐƠN VỊ THU GOM CTNH</div><div style="font-size:8pt;">Công ty CP Dịch vụ Đô thị Đà Lạt</div><div style="margin-top:24px;" class="b">Lê Đình Thắng</div></td>'
        .'<td><div class="b">XÁC NHẬN CỦA UBND PHƯỜNG 12</div><div class="stamp-box">UBND PHƯỜNG 12 — TP. ĐÀ LẠT<br>ĐÃ TIẾP NHẬN ĐKMT SỐ 09/2025</div><div class="b">Phạm Quang Vinh</div></td>'
        .'</tr></table>';
    }

    private static function bodyVietgapCertificate(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $taxCode = self::e($ctx['tax_code']);
        $address = self::e($ctx['address']);
        $docNo = self::e($ctx['document_number'] ?? 'VietGAP-TT-2025-0988/VNC');
        $totalArea = number_format((float) ($ctx['total_area_ha'] ?? 65.0), 1, ',', '.');
        $plotCount = (int) ($ctx['plot_count'] ?? 15);
        $memberCount = (int) ($ctx['member_count'] ?? 24);
        $units = (array) ($ctx['production_units'] ?? []);

        $unitRows = '';
        foreach ($units as $i => $u) {
            $unitRows .= '<tr>'
                .'<td class="c">'.($i + 1).'</td>'
                .'<td class="mono">'.self::e($u['unit_code']).'</td>'
                .'<td>'.self::e($u['name']).'</td>'
                .'<td class="c">'.(int) ($u['plots'] ?? 0).'</td>'
                .'<td class="r">'.number_format((float) ($u['area_ha'] ?? 0), 1, ',', '.').'</td>'
                .'<td class="c ok">ĐẠT</td>'
                .'</tr>';
        }

        return self::govHeader(
            'TỔNG CÔNG TY CP CHỨNG NHẬN & GIÁM ĐỊNH VINACERT',
            'TỔ CHỨC CHỨNG NHẬN VIETGAP ĐƯỢC CHỈ ĐỊNH (MÃ SỐ: VNC-TT-01)',
            $docNo,
            'Hà Nội, ngày 18 tháng 02 năm 2025'
        )
        .'<div class="cert-frame">'
        .'<div class="title-block">'
        .'<div class="title-main">GIẤY CHỨNG NHẬN VIETGAP TRỒNG TRỌT</div>'
        .'<div class="title-sub">Chứng nhận phù hợp Tiêu chuẩn Quốc gia <strong>TCVN 11892-1:2017</strong> (Thực hành nông nghiệp tốt — Phần 1: Trồng trọt)</div>'
        .'</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Tổ chức được chứng nhận:</td><td class="v b">'.mb_strtoupper($coopName, 'UTF-8').' (MST: '.$taxCode.')</td></tr>'
        .'<tr><td class="k">Địa chỉ trụ sở chính:</td><td class="v">'.$address.'</td></tr>'
        .'<tr><td class="k">Sản phẩm trong phạm vi chứng nhận:</td><td class="v b">Ớt chuông ngọt Sweet Palermo (Đỏ, Vàng, Cam — <em>Capsicum annuum</em>) canh tác nhà màng công nghệ cao</td></tr>'
        .'<tr><td class="k">Quy mô diện tích &amp; Thành viên:</td><td class="v b">'.$totalArea.' ha gồm '.$plotCount.' thửa đất của '.$memberCount.' xã viên thuộc 06 vùng sản xuất tập trung</td></tr>'
        .'<tr><td class="k">Sản lượng dự kiến chứng nhận:</td><td class="v">1.650 tấn/năm (Kiểm soát 100% qua Nhật ký canh tác điện tử &amp; Khóa thời gian cách ly PHI)</td></tr>'
        .'<tr><td class="k">Thời hạn hiệu lực chứng nhận:</td><td class="v b ok">03 năm — Từ 18/02/2025 đến hết 17/02/2028 (Đánh giá giám sát định kỳ 12 tháng/lần)</td></tr>'
        .'</table>'
        .'<div class="section-title">Phụ lục danh sách vùng trồng thuộc phạm vi chứng nhận VietGAP</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:7%;" class="c">STT</th><th style="width:17%;">Mã vùng</th><th style="width:46%;">Tên vùng sản xuất thực tế</th><th style="width:10%;" class="c">Số thửa</th><th style="width:11%;" class="r">Diện tích (ha)</th><th style="width:9%;" class="c">Kết quả</th></tr></thead>'
        .'<tbody>'.$unitRows.'</tbody>'
        .'</table>'
        .'<p><strong>Kết quả đánh giá 12 nội dung TCVN 11892-1:2017:</strong> Đánh giá địa điểm &amp; đất trồng (Đạt), Phân bón &amp; hóa chất BVTV theo danh mục cho phép (Đạt), Quản lý nước tưới nhỏ giọt (Đạt), Kiểm soát thời gian cách ly PHI và hệ thống kiểm soát nội bộ ICS (Đạt 100%), Truy xuất nguồn gốc lô hàng (Đạt).</p>'
        .'<table class="sig-table"><tr>'
        .'<td><div style="font-size:8pt;text-align:left;"><strong>Tra cứu trực tuyến:</strong><br>vietgap.gov.vn/cert/0988-VNC<br>Đợt đánh giá giám sát kỳ 1 (02/2026): <strong>ĐẠT — DUY TRÌ HIỆU LỰC</strong></div></td>'
        .'<td><div class="b">TỔNG GIÁM ĐỐC VINACERT</div><div class="stamp-box">VINACERT — VIETGAP CERTIFICATION<br>TCVN 11892-1:2017 — HIỆU LỰC 2028</div><div class="b">TS. Nguyễn Hữu Dũng</div></td>'
        .'</tr></table>'
        .'</div>';
    }

    private static function bodyMarketDistribution(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $taxCode = self::e($ctx['tax_code']);
        $productName = self::e($ctx['product_name']);
        $docNo = self::e($ctx['document_number']);
        $partnerPrimary = self::e($ctx['partner_primary']);
        $partnerSecondary = self::e($ctx['partner_secondary']);
        $monthlyCommit = self::e($ctx['monthly_commit']);
        $floorPrice = self::e($ctx['floor_price']);
        $channels = (array) ($ctx['channels'] ?? []);

        $channelRows = '';
        foreach ($channels as $i => $ch) {
            $channelRows .= '<tr>'
                .'<td class="c">'.($i + 1).'</td>'
                .'<td class="b">'.self::e($ch['channel']).'</td>'
                .'<td>'.self::e($ch['partner']).'</td>'
                .'<td class="c">'.self::e($ch['coverage']).'</td>'
                .'<td class="r">'.self::e($ch['volume']).'</td>'
                .'</tr>';
        }

        return self::govHeader(
            mb_strtoupper($ctx['coop_name'], 'UTF-8'),
            'PHÒNG KINH DOANH & PHÁT TRIỂN THỊ TRƯỜNG',
            $docNo,
            'Đà Lạt, ngày 05 tháng 01 năm 2026'
        )
        .'<div class="title-block">'
        .'<div class="title-main">HỒ SƠ PHÁT TRIỂN THỊ TRƯỜNG, HỢP ĐỒNG BAO TIÊU &amp; XÚC TIẾN THƯƠNG MẠI</div>'
        .'<div class="title-sub">Sản phẩm áp dụng: <strong>'.$productName.'</strong> — Kèm trích lục hóa đơn GTGT điện tử theo Nghị định 123/2020/NĐ-CP</div>'
        .'</div>'
        .'<div class="section-title">I. Thông tin Hợp đồng liên kết bao tiêu nông sản dài hạn</div>'
        .'<table class="kv-table">'
        .'<tr><td class="k">Bên bán (Chủ thể OCOP):</td><td class="v b">'.$coopName.' (MST: '.$taxCode.')</td></tr>'
        .'<tr><td class="k">Đối tác bao tiêu chiến lược:</td><td class="v b">'.$partnerPrimary.' &amp; '.$partnerSecondary.'</td></tr>'
        .'<tr><td class="k">Số hợp đồng &amp; Thời hạn hiệu lực:</td><td class="v mono b">'.$docNo.' (Thời hạn 03 năm: 01/01/2025 – 31/12/2027)</td></tr>'
        .'<tr><td class="k">Sản lượng cam kết tối thiểu:</td><td class="v b ok">'.$monthlyCommit.'</td></tr>'
        .'<tr><td class="k">Cơ chế giá sàn bảo vệ xã viên:</td><td class="v">'.$floorPrice.' (Thanh toán chuyển khoản định kỳ 15 ngày/lần qua Agribank Chi nhánh Lâm Đồng)</td></tr>'
        .'</table>'
        .'<div class="section-title">II. Ma trận Hệ thống Kênh phân phối &amp; Thương mại điện tử</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:7%;" class="c">STT</th><th style="width:22%;">Loại kênh</th><th style="width:31%;">Đối tác / Điểm bán</th><th style="width:22%;" class="c">Phạm vi địa lý</th><th style="width:18%;" class="r">Sản lượng/năm</th></tr></thead>'
        .'<tbody>'.$channelRows.'</tbody>'
        .'</table>'
        .'<div class="section-title">III. Bảng kê Hóa đơn GTGT điện tử mẫu &amp; Hoạt động Xúc tiến thương mại</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:18%;" class="c">Ký hiệu / Số HĐĐT</th><th style="width:14%;" class="c">Ngày lập</th><th style="width:30%;">Khách hàng nhận hàng</th><th style="width:16%;" class="r">Khối lượng (kg)</th><th style="width:22%;" class="r">Giá trị thanh toán (VNĐ)</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c mono">1C25TTT / 0000182</td><td class="c">15/10/2025</td><td>'.$partnerPrimary.'</td><td class="r">4.200</td><td class="r">315.000.000</td></tr>'
        .'<tr><td class="c mono">1C25TTT / 0000219</td><td class="c">18/11/2025</td><td>'.$partnerSecondary.'</td><td class="r">3.850</td><td class="r">288.750.000</td></tr>'
        .'<tr><td class="c mono">1C25TTT / 0000264</td><td class="c">22/12/2025</td><td>'.$partnerPrimary.'</td><td class="r">4.600</td><td class="r">345.000.000</td></tr>'
        .'</tbody></table>'
        .'<ul>'
        .'<li>Tham gia <strong>Hội chợ OCOP và Nông sản đặc trưng tỉnh Lâm Đồng 2025</strong> (Gian hàng tiêu biểu A08 — Quảng trường Lâm Viên Đà Lạt).</li>'
        .'<li>Vận hành gian hàng chính hãng được Sở Công Thương Lâm Đồng bảo trợ trên sàn TMĐT <strong>PostMart.vn, ShopeeFarm</strong> và website truy xuất nguồn gốc <strong>htxtantien.vn</strong>.</li>'
        .'</ul>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">ĐẠI DIỆN ĐỐI TÁC PHÂN PHỐI</div><div style="font-size:8pt;">'.$partnerPrimary.'</div><div style="margin-top:24px;" class="b">Phòng Thu mua Nông sản Tươi</div></td>'
        .'<td><div class="b">ĐẠI DIỆN CHỦ THỂ HTX</div><div class="stamp-box">'.mb_strtoupper($coopName, 'UTF-8').'<br>CHỨNG THỰC HỒ SƠ THỊ TRƯỜNG</div><div class="b">'.self::e($ctx['representative_name']).'</div></td>'
        .'</tr></table>';
    }

    private static function bodyProductStory(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $productName = self::e($ctx['product_name']);
        $storyTitle = self::e($ctx['story_title']);
        $storySubtitle = self::e($ctx['story_subtitle']);
        $chapter1 = self::e($ctx['chapter_1']);
        $chapter2 = self::e($ctx['chapter_2']);
        $chapter3 = self::e($ctx['chapter_3']);
        $chapter4 = self::e($ctx['chapter_4']);
        $englishSummary = self::e($ctx['english_summary']);
        $docNo = self::e($ctx['document_number']);

        return self::govHeader(
            mb_strtoupper($ctx['coop_name'], 'UTF-8'),
            'BẢN THUYẾT MINH CÂU CHUYỆN SẢN PHẨM OCOP',
            $docNo,
            'Đà Lạt, tháng 01 năm 2026'
        )
        .'<div class="title-block">'
        .'<div class="title-main">'.$storyTitle.'</div>'
        .'<div class="title-sub">Sản phẩm: <strong>'.$productName.'</strong> — '.$storySubtitle.'</div>'
        .'</div>'
        .'<div class="story-quote">"Từ độ cao 1.500 mét trên cao nguyên Lâm Viên, nơi sương sớm ôm ấp từng nhà màng công nghệ cao, những người nông dân '.$coopName.' đã chắt chiu khí trời ôn đới và tri thức canh tác sạch để làm nên vị ngọt thanh khiết đặc trưng của '.$productName.'."</div>'
        .'<div class="story-chapter"><div class="section-title">1. Nguồn gốc địa lý &amp; Bản sắc thổ nhưỡng cao nguyên Đà Lạt</div><p>'.$chapter1.'</p></div>'
        .'<div class="story-chapter"><div class="section-title">2. Hành trình xây dựng thương hiệu tập thể &amp; Liên kết xã viên</div><p>'.$chapter2.'</p></div>'
        .'<div class="story-chapter"><div class="section-title">3. Bí quyết canh tác sạch, kiểm soát PHI &amp; Giá trị dinh dưỡng nổi bật</div><p>'.$chapter3.'</p></div>'
        .'<div class="story-chapter"><div class="section-title">4. Giá trị cộng đồng, sinh kế bền vững &amp; Nông nghiệp tuần hoàn</div><p>'.$chapter4.'</p></div>'
        .'<div class="story-chapter"><div class="section-title">5. English Product Story Summary (Phục vụ du lịch &amp; xuất khẩu)</div><div class="info-box"><p style="font-style:italic;margin:0;">'.$englishSummary.'</p></div></div>'
        .'<table class="sig-table"><tr>'
        .'<td><div class="b">XÁC NHẬN GIÁ TRỊ BẢN ĐỊA</div><div style="font-size:8pt;">UBND Phường 12 — TP. Đà Lạt<br>(Kèm Biểu số 03 đánh giá cấp xã)</div></td>'
        .'<td><div class="b">CHỦ THỂ BIÊN SOẠN &amp; CAM KẾT</div><div class="stamp-box">'.mb_strtoupper($coopName, 'UTF-8').'<br>CÂU CHUYỆN SẢN PHẨM OCOP</div><div class="b">'.self::e($ctx['representative_name']).'</div></td>'
        .'</tr></table>';
    }

    private static function bodyAwardsRecognition(array $ctx): string
    {
        $coopName = self::e($ctx['coop_name']);
        $address = self::e($ctx['address']);
        $docNo = self::e($ctx['document_number'] ?? '2188/QĐ-UBND');

        return self::govHeader(
            'ỦY BAN NHÂN DÂN TỈNH LÂM ĐỒNG',
            'HỘI ĐỒNG THI ĐUA KHEN THƯỞNG & XÚC TIẾN NÔNG NGHIỆP',
            $docNo,
            'Lâm Đồng, ngày 12 tháng 12 năm 2025'
        )
        .'<div class="cert-frame">'
        .'<div class="title-block">'
        .'<div class="title-red">GIẤY CHỨNG NHẬN SẢN PHẨM NÔNG NGHIỆP TIÊU BIỂU &amp; BẰNG KHEN</div>'
        .'<div class="title-sub">(Ban hành kèm theo Quyết định số '.$docNo.' của Chủ tịch Ủy ban nhân dân tỉnh Lâm Đồng)</div>'
        .'</div>'
        .'<p style="text-align:center;"><strong>CHỦ TỊCH ỦY BAN NHÂN DÂN TỈNH LÂM ĐỒNG CHỨNG NHẬN VÀ TẶNG BẰNG KHEN:</strong></p>'
        .'<p style="text-align:center;font-size:11.5pt;font-weight:bold;color:#064e3b;margin:8px 0;">'.mb_strtoupper($coopName, 'UTF-8').'</p>'
        .'<p style="text-align:center;font-size:8.8pt;color:#475569;">Địa chỉ: '.$address.'</p>'
        .'<div class="section-title">Danh mục Giải thưởng &amp; Danh hiệu uy tín đã đạt được</div>'
        .'<table class="data-table">'
        .'<thead><tr><th style="width:7%;" class="c">STT</th><th style="width:13%;" class="c">Năm</th><th style="width:36%;">Tên giải thưởng / Danh hiệu</th><th style="width:24%;">Cơ quan trao tặng</th><th style="width:20%;">Số quyết định</th></tr></thead>'
        .'<tbody>'
        .'<tr><td class="c">1</td><td class="c b">2025</td><td>Bằng khen Mô hình Hợp tác xã Nông nghiệp công nghệ cao &amp; chuyển đổi số tiêu biểu</td><td>Chủ tịch UBND tỉnh Lâm Đồng</td><td class="mono">'.$docNo.'</td></tr>'
        .'<tr><td class="c">2</td><td class="c b">2025</td><td>Chứng nhận "Sản phẩm Nông nghiệp tiêu biểu tỉnh Lâm Đồng" — Dòng Ớt chuông ngọt Sweet Palermo</td><td>Sở Nông nghiệp &amp; Môi trường Lâm Đồng</td><td class="mono">486/GCN-SNN</td></tr>'
        .'<tr><td class="c">3</td><td class="c b">2024</td><td>Giải thưởng "Ngôi sao Hợp tác xã — CoopStar Awards" khối nông nghiệp ứng dụng công nghệ cao</td><td>Liên minh Hợp tác xã Việt Nam</td><td class="mono">109/QĐ-LMHTXVN</td></tr>'
        .'</tbody></table>'
        .'<table class="sig-table"><tr>'
        .'<td><div style="font-size:8pt;text-align:left;padding-top:10px;">Vào sổ khen thưởng số: <strong>89/KT-2025</strong><br>Bản số hóa lưu trữ phục vụ minh chứng MC_14 trong hồ sơ đánh giá, phân hạng sản phẩm OCOP.</div></td>'
        .'<td><div class="b">TM. ỦY BAN NHÂN DÂN TỈNH LÂM ĐỒNG<br>KT. CHỦ TỊCH — PHÓ CHỦ TỊCH</div><div class="stamp-box">UBND TỈNH LÂM ĐỒNG<br>CHỨNG NHẬN TIÊU BIỂU 2025</div><div class="b">Nguyễn Văn Yên</div></td>'
        .'</tr></table>'
        .'</div>';
    }

    private static function bodyGenericLegalDocument(array $ctx): string
    {
        return self::govHeader(
            mb_strtoupper($ctx['coop_name'] ?? 'Hợp tác xã Nông nghiệp Tân Tiến', 'UTF-8'),
            'HỒ SƠ MINH CHỨNG SỐ HÓA OCOP',
            (string) ($ctx['document_number'] ?? 'MC-OCOP-2026'),
            'Đà Lạt, năm 2026'
        )
        .'<div class="title-block"><div class="title-main">'.self::e($ctx['title'] ?? 'Tài liệu minh chứng').'</div></div>'
        .'<p>'.self::e($ctx['note'] ?? 'Tài liệu minh chứng phục vụ đánh giá phân hạng sản phẩm OCOP.').'</p>';
    }
}
