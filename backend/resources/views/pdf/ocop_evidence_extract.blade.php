<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>{{ $title }}</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 14mm 12mm 16mm 12mm;
        }
        * {
            box-sizing: border-box;
        }
        body {
            font-family: 'DejaVu Sans', sans-serif;
            font-size: 9.5pt;
            line-height: 1.4;
            color: #0f172a;
            margin: 0;
            padding: 0;
        }
        .header-gov {
            text-align: center;
            margin-bottom: 10px;
            border-bottom: 1.5px solid #047857;
            padding-bottom: 8px;
        }
        .header-gov .country {
            font-size: 9.5pt;
            font-weight: bold;
            text-transform: uppercase;
        }
        .header-gov .motto {
            font-size: 9pt;
            font-weight: bold;
            margin-bottom: 6px;
        }
        .doc-title {
            font-size: 11.5pt;
            font-weight: bold;
            color: #064e3b;
            text-transform: uppercase;
            margin: 4px 0;
        }
        .doc-subtitle {
            font-size: 8.5pt;
            color: #475569;
        }
        .meta-box {
            background-color: #f8fafc;
            border: 1px solid #cbd5e1;
            padding: 8px 10px;
            margin-bottom: 10px;
            font-size: 8.5pt;
        }
        .meta-table {
            width: 100%;
            border-collapse: collapse;
        }
        .meta-table td {
            padding: 2px 4px;
            vertical-align: top;
        }
        .scope-badge {
            background-color: #ecfdf5;
            border: 1px solid #a7f3d0;
            color: #065f46;
            padding: 5px 8px;
            margin-bottom: 10px;
            font-size: 8.5pt;
        }
        .summary-grid {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 12px;
        }
        .summary-grid td {
            border: 1px solid #cbd5e1;
            padding: 6px 8px;
            background-color: #f1f5f9;
            font-size: 8.5pt;
        }
        .summary-label {
            color: #475569;
            font-size: 7.5pt;
            text-transform: uppercase;
        }
        .summary-val {
            font-size: 10pt;
            font-weight: bold;
            color: #0f172a;
            margin-top: 2px;
        }
        .section-heading {
            font-size: 9.5pt;
            font-weight: bold;
            color: #064e3b;
            margin: 10px 0 6px 0;
            text-transform: uppercase;
        }
        table.data-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 12px;
            font-size: 8pt;
        }
        table.data-table thead {
            display: table-header-group;
        }
        table.data-table tr {
            page-break-inside: avoid;
            break-inside: avoid;
        }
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
        table.data-table tbody tr:nth-child(even) {
            background-color: #f8fafc;
        }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
        .mono { font-family: 'DejaVu Sans Mono', monospace; font-size: 7.5pt; }
        .badge-ok { color: #065f46; font-weight: bold; }
        .badge-warn { color: #b45309; font-weight: bold; }
        .badge-err { color: #be123c; font-weight: bold; }
        .empty-note {
            border: 1px dashed #94a3b8;
            background-color: #fffbeb;
            color: #92400e;
            padding: 10px;
            font-size: 8.5pt;
            margin-bottom: 12px;
        }
        .signature-block {
            page-break-inside: avoid;
            break-inside: avoid;
            margin-top: 14px;
            border-top: 1px solid #cbd5e1;
            padding-top: 10px;
        }
        .sig-table {
            width: 100%;
            border-collapse: collapse;
        }
        .sig-table td {
            width: 50%;
            text-align: center;
            vertical-align: top;
            font-size: 8.5pt;
            padding: 4px;
        }
        .audit-footer {
            margin-top: 10px;
            font-size: 7.5pt;
            color: #475569;
            border-top: 1px dashed #cbd5e1;
            padding-top: 6px;
        }
    </style>
</head>
<body>
    <div class="header-gov">
        <div class="country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div class="motto">Độc lập - Tự do - Hạnh phúc</div>
        <div class="doc-title">{{ $title }}</div>
        <div class="doc-subtitle">
            Căn cứ: Quyết định 148/QĐ-TTg &amp; QĐ 1489/QĐ-TTg • TCVN 12850:2019 • TCVN 11892-1:2017 • Luật HTX số 17/2023/QH15
        </div>
    </div>

    <div class="meta-box">
        <table class="meta-table">
            <tr>
                <td style="width: 55%;"><strong>Chủ thể HTX:</strong> {{ $coopName }}</td>
                <td style="width: 45%;"><strong>Mã số / MST:</strong> {{ $coopCode }}</td>
            </tr>
            <tr>
                <td><strong>Sản phẩm OCOP:</strong> {{ $prodName }}</td>
                <td><strong>Mã hồ sơ OCOP:</strong> {{ $appNo }}</td>
            </tr>
            <tr>
                <td><strong>Chỉ tiêu liên kết:</strong> {{ $indicatorCode }}</td>
                <td><strong>Thời điểm trích xuất:</strong> {{ $extractedAtDisplay }}</td>
            </tr>
        </table>
    </div>

    <div class="scope-badge">
        <strong>Phạm vi dữ liệu trích xuất:</strong> {{ $scopeLabel }}
        @if(!empty($scope['date_from']) || !empty($scope['date_to']))
            | Khoảng thời gian: {{ $scope['date_from'] ?: 'Khởi đầu' }} đến {{ $scope['date_to'] ?: 'Hiện tại' }}
        @endif
        | Mốc khóa dữ liệu (Cutoff): {{ $scope['cutoff_at'] ?? $extractedAtDisplay }}
    </div>

    @if(!empty($summaryItems))
        <table class="summary-grid">
            <tr>
                @foreach($summaryItems as $sItem)
                    <td>
                        <div class="summary-label">{{ $sItem['label'] }}</div>
                        <div class="summary-val">{{ $sItem['value'] }}</div>
                    </td>
                @endforeach
            </tr>
        </table>
    @endif

    @if($type === 'FARM_PLOT')
        <div class="section-heading">I. Danh mục Vùng sản xuất (PUC) &amp; Thửa đất canh tác</div>
        @if(empty($rows))
            <div class="empty-note">Chưa có dữ liệu vùng trồng hoặc thửa đất phù hợp trong phạm vi trích xuất.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;" class="text-center">STT</th>
                        <th style="width: 15%;">Mã Thửa / PUC</th>
                        <th style="width: 10%;" class="text-center">Tờ / Thửa</th>
                        <th style="width: 22%;">Vùng trồng &amp; Địa điểm</th>
                        <th style="width: 18%;">Xã viên phụ trách</th>
                        <th style="width: 12%;" class="text-right">Diện tích</th>
                        <th style="width: 18%;" class="text-right">Sản lượng trần</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">
                                <strong>{{ $row['plot_code'] }}</strong><br>
                                <span>{{ $row['unit_code'] }}</span>
                            </td>
                            <td class="text-center">Tờ {{ $row['sheet'] }}<br>Thửa {{ $row['parcel'] }}</td>
                            <td>
                                <strong>{{ $row['unit_name'] }}</strong><br>
                                <span>{{ $row['crop'] }} • {{ $row['address'] }}</span>
                            </td>
                            <td>{{ $row['owner_name'] }}</td>
                            <td class="text-right">{{ $row['area_ha'] }} ha<br>({{ $row['area_m2'] }} m²)</td>
                            <td class="text-right">{{ $row['quota_kg'] }} kg/vụ<br>({{ $row['rate'] }} kg/m²)</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

    @elseif($type === 'MEMBER_LIST')
        <div class="section-heading">I. Đánh giá Tỷ lệ Lao động Địa phương (Chỉ tiêu {{ $indicatorCode }})</div>
        <div class="meta-box">
            <strong>Kết quả đối soát thực tế từ sổ xã viên (trạng thái ACTIVE):</strong>
            {{ $summary['local_count'] ?? 0 }}/{{ $summary['total'] ?? 0 }} thành viên thường trú tại địa phương
            (<strong>{{ $summary['local_ratio'] ?? 0 }}%</strong>) |
            Ngoài tỉnh/huyện: {{ $summary['non_local_count'] ?? 0 }} |
            Chưa đủ thông tin địa chỉ: {{ $summary['missing_address_count'] ?? 0 }}<br>
            <strong>Mức đánh giá QĐ 148:</strong> {{ $summary['qd148_assessment'] ?? '' }}
        </div>

        <div class="section-heading">II. Danh bạ Thành viên &amp; Lao động HTX ({{ count($rows) }} thành viên)</div>
        @if(empty($rows))
            <div class="empty-note">Chưa có thành viên hoạt động (ACTIVE) trong phạm vi trích xuất.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;" class="text-center">STT</th>
                        <th style="width: 14%;">Mã TV</th>
                        <th style="width: 24%;">Họ và tên</th>
                        <th style="width: 15%;">CCCD / Định danh</th>
                        <th style="width: 26%;">Địa chỉ cư trú</th>
                        <th style="width: 16%;" class="text-center">Phân loại cư trú</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">{{ $row['member_code'] }}</td>
                            <td><strong>{{ $row['full_name'] }}</strong><br><span>{{ $row['member_type_label'] }}</span></td>
                            <td class="mono">{{ $row['citizen_id'] }}</td>
                            <td>{{ $row['address_display'] }}</td>
                            <td class="text-center">
                                @if($row['residency_status'] === 'LOCAL')
                                    <span class="badge-ok">Địa phương</span>
                                @elseif($row['residency_status'] === 'MISSING')
                                    <span class="badge-warn">Thiếu địa chỉ</span>
                                @else
                                    <span>Ngoại vùng</span>
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

    @elseif($type === 'MEMBER_CHAIN')
        <div class="section-heading">I. Danh sách Hộ nông dân Liên kết Chuỗi giá trị &amp; Giao khoán</div>
        @if(empty($rows))
            <div class="empty-note">Chưa có hộ nông dân nào được giao khoán thửa đất trong vùng nguyên liệu đã chọn.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;" class="text-center">STT</th>
                        <th style="width: 14%;">Mã TV / HĐ</th>
                        <th style="width: 23%;">Họ tên &amp; CCCD</th>
                        <th style="width: 24%;">Địa chỉ &amp; Thửa giao khoán</th>
                        <th style="width: 14%;" class="text-right">Diện tích</th>
                        <th style="width: 20%;" class="text-right">Định mức / Thu hoạch thực</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">{{ $row['member_code'] }}<br>{{ $row['contract_code'] }}</td>
                            <td><strong>{{ $row['full_name'] }}</strong><br>CCCD: {{ $row['citizen_id'] }}</td>
                            <td>{{ $row['address'] }}<br><span class="mono">{{ $row['plot_codes_label'] }} ({{ $row['plot_count'] }} thửa)</span></td>
                            <td class="text-right">{{ $row['total_area_ha'] }} ha</td>
                            <td class="text-right">Trần: {{ $row['total_quota_kg'] }} kg<br>Thực thu: {{ $row['actual_harvested_kg'] }} kg</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

        @if(!empty($extraRows))
            <div class="section-heading">II. Bảng kê Thu hoạch &amp; Sản lượng Thực tế trong kỳ ({{ count($extraRows) }} phiếu)</div>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;" class="text-center">STT</th>
                        <th style="width: 15%;">Ngày thu</th>
                        <th style="width: 18%;">Mã phiếu / Thửa</th>
                        <th style="width: 24%;">Hộ thực hiện</th>
                        <th style="width: 18%;" class="text-right">Sản lượng (kg)</th>
                        <th style="width: 20%;" class="text-center">Trạng thái KCS / Audit</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($extraRows as $hIdx => $hRow)
                        <tr>
                            <td class="text-center">{{ $hIdx + 1 }}</td>
                            <td>{{ $hRow['harvest_date'] }}</td>
                            <td class="mono">{{ $hRow['slip_code'] }}<br>{{ $hRow['plot_code'] }}</td>
                            <td>{{ $hRow['member_name'] }}</td>
                            <td class="text-right"><strong>{{ $hRow['quantity_kg'] }} kg</strong></td>
                            <td class="text-center">{{ $hRow['kcs_status'] }} / {{ $hRow['audit_status'] }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

    @elseif($type === 'CAPITAL_EQUITY')
        <div class="section-heading">I. Cơ cấu Vốn góp &amp; Tuân thủ Luật HTX số 17/2023/QH15</div>
        <div class="meta-box">
            Tỷ lệ góp vốn tối đa của 1 thành viên chính thức: <strong>{{ $summary['max_individual_ratio'] ?? 0 }}%</strong>
            (Giới hạn Luật HTX 2023: &le; 30%) •
            Nhóm thành viên liên kết góp vốn: <strong>{{ $summary['associate_ratio'] ?? 0 }}%</strong>
            (Giới hạn Luật HTX 2023: &le; 30%) •
            Kết luận tuân thủ: <strong>{{ $summary['compliance_label'] ?? '' }}</strong>
        </div>

        <div class="section-heading">II. Chi tiết Vốn thực góp theo Thành viên ({{ count($rows) }} thành viên)</div>
        @if(empty($rows))
            <div class="empty-note">Chưa ghi nhận thành viên hoặc khoản góp vốn hợp lệ (PAID) trong phạm vi trích xuất.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;" class="text-center">STT</th>
                        <th style="width: 14%;">Mã TV</th>
                        <th style="width: 25%;">Họ và tên</th>
                        <th style="width: 16%;">Loại thành viên</th>
                        <th style="width: 18%;" class="text-right">Vốn thực góp (PAID)</th>
                        <th style="width: 10%;" class="text-right">Tỷ lệ</th>
                        <th style="width: 12%;" class="text-right">Hạn mức TD</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">{{ $row['member_code'] }}</td>
                            <td><strong>{{ $row['full_name'] }}</strong></td>
                            <td>{{ $row['member_type'] }}</td>
                            <td class="text-right">{{ $row['paid_formatted'] }}</td>
                            <td class="text-right">{{ $row['ratio_percent'] }}%</td>
                            <td class="text-right">{{ $row['credit_formatted'] }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

    @elseif($type === 'PHI_JOURNAL')
        <div class="section-heading">I. Tổng hợp Hậu kiểm Nhật ký Canh tác &amp; Cách ly An toàn PHI</div>
        <div class="meta-box">
            <strong>Hợp lệ đưa vào sổ ({{ $summary['total_valid_logs'] ?? 0 }} lượt):</strong>
            Đã thẩm định ICS (VERIFIED): <strong>{{ $summary['verified_count'] ?? 0 }}</strong> |
            Chờ duyệt (SUBMITTED): <strong>{{ $summary['submitted_count'] ?? 0 }}</strong> |
            Đã loại bỏ do từ chối (REJECTED): <strong>{{ $summary['rejected_excluded_count'] ?? 0 }}</strong><br>
            <strong>Giám sát PHI &amp; Thu hoạch:</strong>
            Lượt xử lý BVTV/Phân có PHI: <strong>{{ $summary['phi_logs_count'] ?? 0 }}</strong> |
            Đang cách ly hiện hành: <strong>{{ $summary['active_quarantine_count'] ?? 0 }}</strong> |
            Vi phạm thu hoạch non ngày PHI: <strong class="{{ ($summary['phi_violation_harvests_count'] ?? 0) > 0 ? 'badge-err' : 'badge-ok' }}">{{ $summary['phi_violation_harvests_count'] ?? 0 }}</strong><br>
            <strong>Kết luận kiểm soát:</strong> {{ $summary['compliance_conclusion'] ?? '' }}
        </div>

        <div class="section-heading">II. Chi tiết Nhật ký Canh tác &amp; Thời gian Cách ly PHI ({{ count($rows) }} lượt hợp lệ)</div>
        @if(empty($rows))
            <div class="empty-note">Không có bản ghi nhật ký canh tác hợp lệ (khác REJECTED) trong phạm vi mùa vụ / thời gian đã chọn.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 5%;" class="text-center">STT</th>
                        <th style="width: 11%;">Ngày</th>
                        <th style="width: 14%;">Mã thửa</th>
                        <th style="width: 16%;">Hoạt động</th>
                        <th style="width: 24%;">Vật tư &amp; Hoạt chất</th>
                        <th style="width: 15%;" class="text-center">PHI &amp; Ngày an toàn</th>
                        <th style="width: 15%;" class="text-center">Thẩm định ICS</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">{{ $row['activity_date'] }}</td>
                            <td class="mono">{{ $row['plot_code'] }}</td>
                            <td>{{ $row['activity_label'] }}</td>
                            <td>
                                <strong>{{ $row['material_name'] }}</strong>
                                @if(!empty($row['active_ingredient']))
                                    <br><span>HC: {{ $row['active_ingredient'] }}</span>
                                @endif
                            </td>
                            <td class="text-center">
                                @if(($row['phi_days'] ?? 0) > 0)
                                    <strong>{{ $row['phi_days'] }} ngày</strong><br>
                                    <span class="mono">→ {{ $row['safe_harvest_date'] }}</span>
                                @else
                                    <span class="badge-ok">0 ngày (An toàn)</span>
                                @endif
                            </td>
                            <td class="text-center">
                                @if($row['status'] === 'VERIFIED')
                                    <span class="badge-ok">Đã thẩm định</span>
                                @else
                                    <span class="badge-warn">Chờ duyệt</span>
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

    @elseif($type === 'MC_10_ACCOUNTING')
        <div class="section-heading">I. Báo cáo Tài chính HTX theo Thông tư 71/2024/TT-BTC (Niên độ {{ $summary['fiscal_year'] ?? date('Y') }})</div>
        <div class="meta-box">
            <strong>B01-HTX (Tình hình tài chính):</strong>
            TK 111: <strong>{{ number_format((float) ($summary['cash_111'] ?? 0), 0, ',', '.') }} đ</strong> |
            TK 112: <strong>{{ number_format((float) ($summary['bank_112'] ?? 0), 0, ',', '.') }} đ</strong> |
            Tổng Tài sản: <strong>{{ number_format((float) ($summary['total_assets'] ?? 0), 0, ',', '.') }} đ</strong><br>
            <strong>B02-HTX (Kết quả hoạt động):</strong>
            Doanh thu Nội bộ: <strong>{{ number_format((float) ($summary['internal_revenue'] ?? 0), 0, ',', '.') }} đ</strong> |
            Doanh thu Bên ngoài: <strong>{{ number_format((float) ($summary['external_revenue'] ?? 0), 0, ',', '.') }} đ</strong> |
            Thặng dư: <strong>{{ number_format((float) ($summary['total_surplus'] ?? 0), 0, ',', '.') }} đ</strong>
        </div>
        <div class="section-heading">II. Nhật ký Bút toán Sổ cái TT 71/2024 ({{ count($rows) }} bút toán gần nhất)</div>
        @if(empty($rows))
            <div class="empty-note">Chưa phát sinh bút toán kế toán POSTED hoặc chứng từ thu/chi APPROVED trong niên độ.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 6%;" class="text-center">STT</th>
                        <th style="width: 16%;">Số chứng từ</th>
                        <th style="width: 14%;">Ngày ghi sổ</th>
                        <th style="width: 36%;">Diễn giải nghiệp vụ</th>
                        <th style="width: 14%;" class="text-right">Tổng Nợ</th>
                        <th style="width: 14%;" class="text-right">Tổng Có</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">{{ $row['entry_number'] }}</td>
                            <td class="mono">{{ $row['entry_date'] }}</td>
                            <td>{{ $row['description'] }}</td>
                            <td class="text-right">{{ $row['total_debit_formatted'] }}</td>
                            <td class="text-right">{{ $row['total_credit_formatted'] }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif

    @elseif($type === 'MC_06_BARCODE_QR')
        <div class="section-heading">I. Thông tin Mã số Mã vạch GS1 &amp; Tem QR Truy xuất Nguồn gốc (TCVN 12850:2019)</div>
        <div class="meta-box">
            <strong>Mã sản phẩm:</strong> <span class="mono">{{ $summary['product_code'] ?? '' }}</span> |
            <strong>Mã GTIN GS1:</strong> <span class="mono">{{ $summary['gtin_barcode'] ?? 'Chưa cập nhật' }}</span> |
            <strong>Quy cách bao bì:</strong> {{ $summary['packaging'] ?? 'Theo TCCS công bố' }}<br>
            <strong>Tổng số lô truy xuất:</strong> <strong>{{ $summary['lots_count'] ?? 0 }} lô</strong> |
            <strong>Tổng sản lượng truy xuất:</strong> <strong>{{ number_format((float) ($summary['total_lot_qty_kg'] ?? 0), 1, ',', '.') }} kg</strong>
        </div>
        <div class="section-heading">II. Danh sách Lô sản phẩm gắn Tem QR Truy xuất nguồn gốc ({{ count($rows) }} lô)</div>
        @if(empty($rows))
            <div class="empty-note">Chưa phát sinh lô hàng đóng gói gắn tem QR cho sản phẩm này.</div>
        @else
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 6%;" class="text-center">STT</th>
                        <th style="width: 22%;">Mã lô (Lot Code)</th>
                        <th style="width: 14%;">Ngày thu hoạch</th>
                        <th style="width: 14%;" class="text-right">Khối lượng (kg)</th>
                        <th style="width: 14%;" class="text-center">Trạng thái</th>
                        <th style="width: 30%;">Đường dẫn Truy xuất QR</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($rows as $idx => $row)
                        <tr>
                            <td class="text-center">{{ $idx + 1 }}</td>
                            <td class="mono">{{ $row['lot_code'] }}</td>
                            <td class="mono">{{ $row['harvest_date'] }}</td>
                            <td class="text-right">{{ $row['quantity_kg'] }}</td>
                            <td class="text-center">{{ $row['status'] }}</td>
                            <td class="mono">{{ $row['trace_url'] }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    @endif

    <div class="signature-block">
        <table class="sig-table">
            <tr>
                <td>
                    <strong>CÁN BỘ TRÍCH XUẤT / KỸ THUẬT HTX</strong><br>
                    <em>(Dữ liệu truy xuất trực tiếp từ CSDL vận hành HTX)</em>
                </td>
                <td>
                    <strong>ĐẠI DIỆN HỢP TÁC XÃ</strong><br>
                    <em>{{ $coopName }}</em>
                </td>
            </tr>
        </table>
        <div class="audit-footer">
            Chứng từ điện tử trích xuất tự động từ Hệ thống HTX-OCOP • Chỉ tiêu liên kết: {{ $indicatorCode }} • Toàn vẹn nội dung được kiểm chứng bằng mã băm SHA-256 lưu tại bảng <code>evidence_versions</code>.
        </div>
    </div>
</body>
</html>
