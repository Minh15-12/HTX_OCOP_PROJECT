<?php

namespace Modules\Ocop\Evidence\Domain\Support;

use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;

/**
 * Policy-Agnostic Evidence Checklist & Taxonomy Registry.
 *
 * Resolves the required evidence checklist dynamically from CriteriaVersionModel::evidence_checklist_schema
 * so decree/policy structural changes (e.g. QĐ 148 -> QĐ 1489 -> future decrees) require only DB configuration,
 * while safely falling back to the verified 14-item standard in docs/42.
 */
final class EvidenceChecklistSchemaRegistry
{
    public const ALLOWED_EVIDENCE_TYPES = [
        'CERTIFICATE',
        'LAB_REPORT',
        'PROCESS_PHOTO',
        'LEGAL_DOCUMENT',
        'TEST_REPORT',
        'LOGBOOK',
        'PHOTO',
        'INVOICE',
        'CONTRACT',
        'ENVIRONMENTAL',
        'MARKET_CONTRACT',
        'PACKAGING_LABEL',
        'PRODUCT_STORY',
        'LAB_TEST',
        'IP_CERTIFICATE',
        'ACCOUNTING_RECORD',
        'ICS_RECORD',
        'AWARD_CERTIFICATE',
        'OTHER',
    ];

    /**
     * Baseline 14 evidence items per Phụ lục II Biểu 02 (QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg, docs/42).
     */
    public const DEFAULT_CHECKLIST_ITEMS = [
        [
            'code' => 'MC_01_BUSINESS_REG',
            'stt' => 1,
            'label' => 'Giấy đăng ký kinh doanh (Giấy CN ĐK HTX)',
            'group' => 'LEGAL',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'Luật HTX 17/2023/QH15 & NĐ 92/2024/NĐ-CP',
            'issuing_authority' => 'Cơ quan Đăng ký kinh doanh (Phòng Tài chính - Kế hoạch)',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['BUSINESS_REGISTRATION', 'COOP_REGISTRATION', 'MC_01_BUSINESS_REG'],
            'auto_extract_source' => 'MEMBER_LIST',
            'keywords' => ['đăng ký kinh doanh', 'đk htx', 'giấy phép', 'mc_01', 'member_list', 'capital_equity'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Mã số HTX / Số GCN', 'type' => 'text', 'required' => false],
                ['key' => 'issuing_agency', 'label' => 'Cơ quan cấp', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_02_PRODUCTION_ELIGIBILITY',
            'stt' => 2,
            'label' => 'Giấy đủ điều kiện sản xuất / ATTP cơ sở sơ chế',
            'group' => 'LEGAL',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'Nghị định 15/2018/NĐ-CP (hoặc miễn trừ Điều 12 khi có VietGAP/HACCP)',
            'issuing_authority' => 'Sở Nông nghiệp và Môi trường / Chi cục QLCL',
            'max_validity_months' => 36,
            'recommended_evidence_type' => 'CERTIFICATE',
            'required_semantic_tags' => ['FOOD_SAFETY_CERTIFICATE', 'PRODUCTION_ELIGIBILITY', 'MC_02_PRODUCTION_ELIGIBILITY'],
            'auto_extract_source' => null,
            'keywords' => ['đủ điều kiện', 'attp', 'an toàn thực phẩm', 'cơ sở sơ chế', 'mc_02'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Số Giấy chứng nhận ATTP', 'type' => 'text', 'required' => false],
                ['key' => 'issuing_agency', 'label' => 'Cơ quan cấp', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_03_RAW_MATERIAL',
            'stt' => 3,
            'label' => 'Nguồn gốc nguyên liệu, vùng trồng & liên kết chuỗi',
            'group' => 'PROCESS',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'Nghị định 98/2018/NĐ-CP & TCCS 774:2020/BVTV',
            'issuing_authority' => 'HTX & Xã viên / UBND cấp xã',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['FARM_PLOT_OR_LAND_USE', 'SUPPLY_CONTRACT', 'RAW_MATERIAL_ORIGIN', 'MC_03_RAW_MATERIAL'],
            'auto_extract_source' => 'FARM_PLOT',
            'keywords' => ['nguyên liệu', 'vùng trồng', 'liên kết', 'farm_plot', 'member_chain', 'puc', 'thửa đất', 'mc_03'],
            'extra_fields_schema' => [
                ['key' => 'puc_code', 'label' => 'Mã số vùng trồng (PUC)', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_04_QUALITY_DECLARATION',
            'stt' => 4,
            'label' => 'Công bố chất lượng sản phẩm (Tự công bố + TCCS)',
            'group' => 'QUALITY',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'Mẫu số 01 Phụ lục I NĐ 15/2018/NĐ-CP & TCCS',
            'issuing_authority' => 'Chủ thể HTX tự công bố & nộp cơ quan quản lý địa phương',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['QUALITY_DECLARATION', 'SELF_DECLARATION', 'MC_04_QUALITY_DECLARATION'],
            'auto_extract_source' => null,
            'keywords' => ['công bố', 'tccs', 'tiêu chuẩn cơ sở', 'mc_04'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Số bản Tự công bố / TCCS', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_05_LAB_TEST',
            'stt' => 5,
            'label' => 'Phiếu kết quả kiểm nghiệm chỉ tiêu ATTP (ISO/IEC 17025)',
            'group' => 'QUALITY',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'TT 50/2016/TT-BYT & QCVN (hiệu lực phiếu ≤ 12 tháng)',
            'issuing_authority' => 'Phòng thử nghiệm ISO/IEC 17025 (QUATEST 3, Viện Pasteur, Eurofins...)',
            'max_validity_months' => 12,
            'recommended_evidence_type' => 'LAB_REPORT',
            'required_semantic_tags' => ['LAB_TEST_RESULT', 'TEST_RESULT_CERTIFICATE', 'MC_05_LAB_TEST'],
            'auto_extract_source' => null,
            'keywords' => ['kiểm nghiệm', 'iso 17025', 'quatest', 'pasteur', 'brix', 'dư lượng', 'mc_05'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Số phiếu thử nghiệm', 'type' => 'text', 'required' => false],
                ['key' => 'lab_name', 'label' => 'Phòng thử nghiệm ISO 17025', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_06_BARCODE_QR',
            'stt' => 6,
            'label' => 'Mã số mã vạch GS1, nhãn hàng hóa & tem QR truy xuất',
            'group' => 'PROCESS',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'TCVN 12850:2019, TT 17/2021/TT-BNNPTNT, NĐ 43/2017 & NĐ 111/2021',
            'issuing_authority' => 'Ủy ban Tiêu chuẩn Đo lường Chất lượng Quốc gia (GS1 Việt Nam)',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'PROCESS_PHOTO',
            'required_semantic_tags' => ['PACKAGING_AND_QR_LABEL', 'GS1_BARCODE', 'MC_06_BARCODE_QR'],
            'auto_extract_source' => 'LOT_TRACEABILITY',
            'keywords' => ['mã vạch', 'qr', 'gs1', 'truy xuất', 'bao bì', 'nhãn', 'mc_06'],
            'extra_fields_schema' => [
                ['key' => 'gtin_prefix', 'label' => 'Mã doanh nghiệp / GTIN GS1', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_07_IP_PROTECTION',
            'stt' => 7,
            'label' => 'Sở hữu trí tuệ (Nhãn hiệu / Chỉ dẫn địa lý)',
            'group' => 'LEGAL',
            'mandatory_level' => 'CONDITIONAL',
            'legal_basis' => 'Luật Sở hữu trí tuệ 07/2022/QH15',
            'issuing_authority' => 'Cục Sở hữu trí tuệ (Bộ KH&CN)',
            'max_validity_months' => 120,
            'recommended_evidence_type' => 'CERTIFICATE',
            'required_semantic_tags' => ['IP_TRADEMARK_CERTIFICATE', 'IP_CERTIFICATE', 'MC_07_IP_PROTECTION'],
            'auto_extract_source' => null,
            'keywords' => ['sở hữu trí tuệ', 'nhãn hiệu', 'shtt', 'văn bằng', 'mc_07'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Số văn bằng / Số đơn SHTT', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_08_ENVIRONMENT',
            'stt' => 8,
            'label' => 'Bảo vệ môi trường & thu gom bao bì thuốc BVTV',
            'group' => 'PROCESS',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'Luật BVMT 2020, NĐ 08/2022/NĐ-CP & TTLT 05/2016',
            'issuing_authority' => 'Sở Nông nghiệp và Môi trường / UBND cấp xã',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['ENVIRONMENTAL_COMMITMENT', 'ENVIRONMENT_PERMIT', 'MC_08_ENVIRONMENT'],
            'auto_extract_source' => null,
            'keywords' => ['môi trường', 'bvmt', 'bao bì bvtv', 'cam kết môi trường', 'mc_08'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Số Giấy phép / Đăng ký MT', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_09_QUALITY_SYSTEM',
            'stt' => 9,
            'label' => 'Hệ thống quản lý chất lượng tiên tiến (VietGAP / HACCP / ISO)',
            'group' => 'QUALITY',
            'mandatory_level' => 'CONDITIONAL',
            'legal_basis' => 'TCVN 11892-1:2017 (VietGAP), GlobalGAP, HACCP, ISO 22000',
            'issuing_authority' => 'Tổ chức chứng nhận được chỉ định (Vinacert, VICB, SGS...)',
            'max_validity_months' => 36,
            'recommended_evidence_type' => 'CERTIFICATE',
            'required_semantic_tags' => ['VIETGAP_CERTIFICATE', 'QUALITY_CERTIFICATE', 'MC_09_QUALITY_SYSTEM'],
            'auto_extract_source' => null,
            'keywords' => ['vietgap', 'globalgap', 'haccp', 'iso 22000', 'chứng nhận chất lượng', 'mc_09'],
            'extra_fields_schema' => [
                ['key' => 'document_number', 'label' => 'Mã số Chứng nhận VietGAP/ISO', 'type' => 'text', 'required' => false],
                ['key' => 'issuing_agency', 'label' => 'Tổ chức chứng nhận', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_10_ACCOUNTING',
            'stt' => 10,
            'label' => 'Hồ sơ Kế toán & Báo cáo tài chính HTX (TT 71/2024/TT-BTC)',
            'group' => 'LEGAL',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'Thông tư 71/2024/TT-BTC (hiệu lực 01/01/2025) & Luật HTX 2023',
            'issuing_authority' => 'HTX lập theo Chế độ kế toán HTX',
            'max_validity_months' => 12,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['ACCOUNTING_REPORT', 'ACCOUNTING_LEDGER', 'FINANCIAL_STATEMENT', 'MC_10_ACCOUNTING'],
            'auto_extract_source' => 'ACCOUNTING_REPORT',
            'keywords' => ['kế toán', '71/2024', 'báo cáo tài chính', 'sổ quỹ', 'thặng dư', 'mc_10'],
            'extra_fields_schema' => [
                ['key' => 'fiscal_year', 'label' => 'Niên độ tài chính', 'type' => 'text', 'required' => false],
            ],
        ],
        [
            'code' => 'MC_11_MARKET_PROMOTION',
            'stt' => 11,
            'label' => 'Phát triển thị trường, hợp đồng bao tiêu & XTTM',
            'group' => 'PROCESS',
            'mandatory_level' => 'CONDITIONAL',
            'legal_basis' => 'NĐ 123/2020/NĐ-CP về hóa đơn điện tử & Hồ sơ phân phối',
            'issuing_authority' => 'HTX & Đối tác phân phối / Siêu thị',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['MARKET_DISTRIBUTION', 'SALES_CONTRACT', 'MC_11_MARKET_PROMOTION'],
            'auto_extract_source' => null,
            'keywords' => ['thị trường', 'bao tiêu', 'siêu thị', 'xúc tiến', 'hợp đồng mua bán', 'phân phối', 'mc_11'],
            'extra_fields_schema' => [],
        ],
        [
            'code' => 'MC_12_PRODUCT_STORY',
            'stt' => 12,
            'label' => 'Câu chuyện về sản phẩm & Giá trị bản địa',
            'group' => 'PROCESS',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg (Tiêu chí Phần B)',
            'issuing_authority' => 'Chủ thể HTX biên soạn & xác nhận',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['PRODUCT_STORY', 'MC_12_PRODUCT_STORY'],
            'auto_extract_source' => null,
            'keywords' => ['câu chuyện', 'thuyết minh', 'story', 'bản sắc', 'mc_12'],
            'extra_fields_schema' => [],
        ],
        [
            'code' => 'MC_13_INTERNAL_CONTROL',
            'stt' => 13,
            'label' => 'Kế hoạch kiểm soát nội bộ (ICS), KCS & Nhật ký PHI',
            'group' => 'QUALITY',
            'mandatory_level' => 'REQUIRED',
            'legal_basis' => 'TCVN 12850:2019 & TCVN 11892-1:2017 (VietGAP)',
            'issuing_authority' => 'Ban Kiểm soát / Tổ KCS HTX',
            'max_validity_months' => 12,
            'recommended_evidence_type' => 'LEGAL_DOCUMENT',
            'required_semantic_tags' => ['PHI_LOG', 'PROCESS_RECORD', 'ICS_CONTROL_PLAN', 'MC_13_INTERNAL_CONTROL'],
            'auto_extract_source' => 'PHI_JOURNAL',
            'keywords' => ['kiểm soát nội bộ', 'ics', 'kcs', 'phi', 'nhật ký canh tác', 'phi_journal', 'mc_13'],
            'extra_fields_schema' => [],
        ],
        [
            'code' => 'MC_14_AWARDS',
            'stt' => 14,
            'label' => 'Giải thưởng, bình chọn uy tín (nếu có)',
            'group' => 'LEGAL',
            'mandatory_level' => 'OPTIONAL',
            'legal_basis' => 'QĐ 148/QĐ-TTg (Không bắt buộc cho sản phẩm tham gia lần đầu)',
            'issuing_authority' => 'Cơ quan nhà nước / Tổ chức bình chọn uy tín',
            'max_validity_months' => null,
            'recommended_evidence_type' => 'CERTIFICATE',
            'required_semantic_tags' => ['AWARD_RECOGNITION', 'MC_14_AWARDS'],
            'auto_extract_source' => null,
            'keywords' => ['giải thưởng', 'bằng khen', 'tiêu biểu', 'mc_14'],
            'extra_fields_schema' => [],
        ],
    ];

    /**
     * Resolve checklist items dynamically for a criteria version (supports custom decree schemas).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function resolveForVersion(?CriteriaVersionModel $version): array
    {
        $custom = $version?->evidence_checklist_schema;
        if (is_array($custom) && count($custom) > 0) {
            return array_values(array_map(function ($item, $idx) {
                $item = is_array($item) ? $item : [];

                return [
                    'code' => (string) ($item['code'] ?? 'MC_CUSTOM_'.($idx + 1)),
                    'stt' => (int) ($item['stt'] ?? ($idx + 1)),
                    'label' => (string) ($item['label'] ?? 'Đầu mục minh chứng '.($idx + 1)),
                    'group' => (string) ($item['group'] ?? 'LEGAL'),
                    'mandatory_level' => strtoupper((string) ($item['mandatory_level'] ?? 'REQUIRED')),
                    'legal_basis' => (string) ($item['legal_basis'] ?? ''),
                    'issuing_authority' => (string) ($item['issuing_authority'] ?? ''),
                    'max_validity_months' => isset($item['max_validity_months']) && $item['max_validity_months'] !== ''
                        ? (int) $item['max_validity_months']
                        : null,
                    'recommended_evidence_type' => (string) ($item['recommended_evidence_type'] ?? 'LEGAL_DOCUMENT'),
                    'required_semantic_tags' => is_array($item['required_semantic_tags'] ?? null)
                        ? array_values($item['required_semantic_tags'])
                        : [],
                    'auto_extract_source' => $item['auto_extract_source'] ?? null,
                    'keywords' => is_array($item['keywords'] ?? null) ? array_values($item['keywords']) : [],
                    'extra_fields_schema' => is_array($item['extra_fields_schema'] ?? null)
                        ? array_values($item['extra_fields_schema'])
                        : [],
                ];
            }, $custom, array_keys($custom)));
        }

        return self::DEFAULT_CHECKLIST_ITEMS;
    }

    /**
     * Match an evidence record against a dynamic checklist item via semantic tags first,
     * then linked indicator tags, then keyword fallback for legacy records.
     */
    public static function matchesItem(array $item, EvidenceModel $evidence): bool
    {
        $requiredTags = array_map('strtoupper', (array) ($item['required_semantic_tags'] ?? []));
        $itemCode = strtoupper((string) ($item['code'] ?? ''));
        $evTag = strtoupper((string) ($evidence->semantic_tag ?? ''));
        $evType = strtoupper((string) ($evidence->evidence_type ?? ''));

        if ($evTag !== '' && (in_array($evTag, $requiredTags, true) || $evTag === $itemCode)) {
            return true;
        }

        if ($evType !== '' && $evType === $itemCode) {
            return true;
        }

        if ($evidence->relationLoaded('indicators') && $evidence->indicators->isNotEmpty() && !empty($requiredTags)) {
            foreach ($evidence->indicators as $ind) {
                $indTags = array_map('strtoupper', (array) ($ind->required_evidence_tags ?? []));
                if (!empty(array_intersect($requiredTags, $indTags))) {
                    return true;
                }
            }
        }

        $haystack = mb_strtolower(trim(
            ($evidence->title ?? '').' '.
            ($evidence->source_type ?? '').' '.
            ($evidence->semantic_tag ?? '').' '.
            ($evidence->legal_reference ?? '')
        ));

        foreach ((array) ($item['keywords'] ?? []) as $kw) {
            $needle = mb_strtolower((string) $kw);
            if ($needle !== '' && str_contains($haystack, $needle)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Detect if an evidence record has regulatory drift (e.g. outdated circular or exceeds max validity window).
     */
    public static function detectRegulatoryDrift(array $item, EvidenceModel $evidence): ?string
    {
        $legalRef = mb_strtolower((string) ($evidence->legal_reference ?? ''));
        $titleLower = mb_strtolower((string) ($evidence->title ?? ''));
        $combined = $legalRef.' '.$titleLower;

        if (str_contains($combined, '24/2017/tt-btc') || str_contains($combined, 'tt 24/2017')) {
            return 'Tài liệu viện dẫn Thông tư 24/2017/TT-BTC đã được thay thế bởi Thông tư 71/2024/TT-BTC từ 01/01/2025.';
        }

        if (str_contains($combined, '02/2024/tt-bnnptnt')) {
            return 'Cần chuẩn hóa viện dẫn theo TCVN 12850:2019 & VietGAP TCVN 11892-1:2017 thay cho TT 02/2024.';
        }

        $maxMonths = $item['max_validity_months'] ?? null;
        if ($maxMonths && $evidence->valid_from && !$evidence->valid_to) {
            $maxAllowedDate = $evidence->valid_from->copy()->addMonths((int) $maxMonths);
            if ($maxAllowedDate->isPast()) {
                return "Tài liệu vượt quá chu kỳ hiệu lực tối đa {$maxMonths} tháng theo quy chuẩn hiện hành.";
            }
        }

        return null;
    }
}
