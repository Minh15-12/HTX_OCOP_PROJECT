<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Ocop\Criteria\Application\Services\CriteriaVersionService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaFrameworkModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\MandatoryConditionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;

class OcopCriteria2025Qd1489Seeder extends Seeder
{
    public const VERSION_CODE = 'OCOP-QD1489-2025-FRESH';

    public function run(): void
    {
        $existing = CriteriaVersionModel::where('version_code', self::VERSION_CODE)->first();
        if ($existing) {
            if (DB::table('ocop_applications')->where('criteria_version_id', $existing->id)->exists()) {
                return;
            }

            $existing->mandatoryConditions()->delete();
            $existing->scoringRules()->delete();
            foreach ($existing->groups as $grp) {
                foreach ($grp->criteria as $crit) {
                    $crit->indicators()->delete();
                    $crit->delete();
                }
                $grp->delete();
            }
            $existing->delete();
        }

        // Preserve QĐ 148 (2023) version alongside QĐ 1489 (2025) with effective_to boundary
        CriteriaVersionModel::where('version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE)
            ->whereNull('effective_to')
            ->update(['effective_to' => '2025-07-05']);

        $framework = CriteriaFrameworkModel::firstOrCreate(
            ['code' => 'OCOP-QD1489-2025'],
            [
                'id' => (string) Str::uuid(),
                'name' => 'Bộ tiêu chí Quốc gia OCOP theo QĐ 1489/QĐ-TTg (2025)',
                'legal_document_number' => '1489/QĐ-TTg',
                'description' => 'Sửa đổi, bổ sung Quyết định 148/QĐ-TTg (bãi bỏ cấp Huyện, phân cấp đánh giá Tỉnh & Trung ương)',
                'effective_from' => '2025-07-06',
                'effective_to' => null,
                'status' => 'PUBLISHED',
            ]
        );

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'framework_id' => $framework->id,
            'product_group_code' => 'SP01',
            'version_code' => self::VERSION_CODE,
            'name' => 'Bộ tiêu chí OCOP QĐ 1489/QĐ-TTg (2025) - Rau, củ, quả, hạt tươi',
            'effective_from' => '2025-07-06',
            'effective_to' => null,
            'source_reference' => [
                'legal_basis' => 'Quyết định số 1489/QĐ-TTg ngày 06/07/2025 sửa đổi, bổ sung Quyết định số 148/QĐ-TTg ngày 24/02/2023',
                'submission_authority' => 'UBND cấp Tỉnh / Hội đồng đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh (bãi bỏ cấp Huyện)',
                'product_category' => 'Rau, củ, quả, hạt tươi',
                'total_max_score' => 100.0,
                'accounting_standard' => 'Thông tư 71/2024/TT-BTC',
                'traceability_standard' => 'TCVN 12850:2019 & Thông tư 17/2021/TT-BNNPTNT',
                'groups' => [
                    'GA' => 'Phần A: Sản phẩm và sức mạnh cộng đồng (40.0đ)',
                    'GB' => 'Phần B: Khả năng tiếp thị (25.0đ)',
                    'GC' => 'Phần C: Chất lượng sản phẩm (35.0đ)',
                ],
            ],
            'status' => 'DRAFT',
        ]);

        $structure = [
            [
                'group' => [
                    'code' => 'GA',
                    'name' => 'Phần A: Sản phẩm và sức mạnh cộng đồng',
                    'description' => 'Đánh giá nguồn gốc nguyên liệu địa phương, lao động tại chỗ, liên kết chuỗi, kế toán TT 71/2024 và bảo vệ môi trường',
                    'display_order' => 1,
                ],
                'criteria' => [
                    [
                        'code' => 'TC-A.1',
                        'name' => 'Nguồn nguyên liệu địa phương',
                        'description' => 'Tỷ lệ sử dụng nguyên liệu sản xuất tại địa phương trong tỉnh',
                        'max_score' => 10.0,
                        'mandatory' => true,
                        'display_order' => 1,
                        'indicator' => [
                            'code' => 'TC-A.1.1',
                            'name' => 'Tỷ lệ sử dụng nguyên liệu địa phương trong tỉnh',
                            'description' => 'Đo lường tỷ lệ diện tích và sản lượng nguyên liệu thu hoạch trực tiếp tại vùng trồng địa phương',
                            'max_score' => 10.0,
                            'mandatory' => true,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'FARM_PLOT_OR_LAND_USE',
                                'description' => 'Bản đồ số vùng trồng (PUC), danh sách thửa đất, hồ sơ liên kết nguyên liệu (MC_03_RAW_MATERIAL)',
                            ],
                            'scoring_rules' => [
                                ['score' => 10.0, 'label' => '100% nguyên liệu sản xuất tại địa phương trong tỉnh'],
                                ['score' => 7.0, 'label' => 'Từ 70% đến dưới 100% nguyên liệu sản xuất tại địa phương'],
                                ['score' => 5.0, 'label' => 'Từ 50% đến dưới 70% nguyên liệu sản xuất tại địa phương'],
                                ['score' => 1.0, 'label' => 'Dưới 50% nguyên liệu sản xuất tại địa phương'],
                                ['score' => 0.0, 'label' => 'Không sử dụng nguyên liệu tại địa phương'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-A.2',
                        'name' => 'Sử dụng lao động tại chỗ',
                        'description' => 'Tỷ lệ sử dụng lao động địa phương và xã viên HTX theo Luật HTX 17/2023/QH15',
                        'max_score' => 5.0,
                        'mandatory' => false,
                        'display_order' => 2,
                        'indicator' => [
                            'code' => 'TC-A.2.1',
                            'name' => 'Tỷ lệ lao động địa phương có hợp đồng hoặc thành viên HTX',
                            'description' => 'Số lượng và tỷ lệ thành viên, lao động thường trú tại địa phương tham gia sản xuất',
                            'max_score' => 5.0,
                            'mandatory' => false,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'MEMBER_LIST_OR_LABOR_CONTRACT',
                                'description' => 'Danh sách thành viên HTX, hồ sơ đăng ký HTX (MC_01_BUSINESS_REG) và sổ kế toán TT 71/2024 (MC_10_ACCOUNTING)',
                            ],
                            'scoring_rules' => [
                                ['score' => 5.0, 'label' => 'Từ 80% trở lên lao động địa phương có hợp đồng / thành viên HTX'],
                                ['score' => 3.0, 'label' => 'Từ 50% đến dưới 80% lao động địa phương'],
                                ['score' => 1.0, 'label' => 'Dưới 50% lao động địa phương'],
                                ['score' => 0.0, 'label' => 'Không sử dụng lao động địa phương'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-A.3',
                        'name' => 'Tổ chức sản xuất & liên kết chuỗi',
                        'description' => 'Năng lực liên kết sản xuất và tiêu thụ theo chuỗi giá trị bền vững (NĐ 98/2018/NĐ-CP)',
                        'max_score' => 10.0,
                        'mandatory' => false,
                        'display_order' => 3,
                        'indicator' => [
                            'code' => 'TC-A.3.1',
                            'name' => 'Năng lực liên kết chuỗi giá trị tiêu thụ sản phẩm',
                            'description' => 'Tỷ lệ sản lượng tiêu thụ thông qua hợp đồng bao tiêu ổn định và quản trị tài chính minh bạch',
                            'max_score' => 10.0,
                            'mandatory' => false,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'SUPPLY_CONTRACT',
                                'description' => 'Hợp đồng liên kết tiêu thụ (MC_11_MARKET_PROMOTION) & báo cáo tài chính TT 71/2024/TT-BTC (MC_10_ACCOUNTING)',
                            ],
                            'scoring_rules' => [
                                ['score' => 10.0, 'label' => 'Có hợp đồng liên kết bao tiêu ổn định ≥ 50% sản lượng'],
                                ['score' => 7.0, 'label' => 'Có hợp đồng liên kết từng vụ hoặc tiêu thụ từ 30% đến dưới 50% sản lượng'],
                                ['score' => 3.0, 'label' => 'Liên kết tiêu thụ tự do, tỷ lệ dưới 30% sản lượng'],
                                ['score' => 0.0, 'label' => 'Chưa có hợp đồng hoặc liên kết tiêu thụ chuỗi'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-A.4',
                        'name' => 'Bảo vệ môi trường trong sản xuất',
                        'description' => 'Cam kết bảo vệ môi trường, thu gom bao bì thuốc BVTV và xử lý phụ phẩm theo Luật BVMT 2020',
                        'max_score' => 15.0,
                        'mandatory' => true,
                        'display_order' => 4,
                        'indicator' => [
                            'code' => 'TC-A.4.1',
                            'name' => 'Hồ sơ BVMT, thu gom bao gói BVTV và xử lý chất thải nông nghiệp',
                            'description' => 'Đánh giá hồ sơ môi trường, bể thu gom bao bì thuốc BVTV (TTLT 05/2016) và xử lý phụ phẩm hữu cơ',
                            'max_score' => 15.0,
                            'mandatory' => true,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'ENVIRONMENTAL_COMMITMENT',
                                'description' => 'Hồ sơ bảo vệ môi trường và ảnh thực tế thu gom bao bì BVTV (MC_08_ENVIRONMENT)',
                            ],
                            'scoring_rules' => [
                                ['score' => 15.0, 'label' => 'Thực hiện đầy đủ hồ sơ BVMT, thu gom bao bì BVTV và tái sử dụng phụ phẩm'],
                                ['score' => 10.0, 'label' => 'Có đăng ký cam kết BVMT và thu gom chất thải đạt yêu cầu'],
                                ['score' => 6.0, 'label' => 'Đáp ứng mức tối thiểu theo quy định pháp luật'],
                                ['score' => 0.0, 'label' => 'Chưa có hồ sơ bảo vệ môi trường (Không đủ điều kiện nộp)'],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'group' => [
                    'code' => 'GB',
                    'name' => 'Phần B: Khả năng tiếp thị',
                    'description' => 'Đánh giá kênh phân phối, bao bì, mã số mã vạch QR và câu chuyện sản phẩm',
                    'display_order' => 2,
                ],
                'criteria' => [
                    [
                        'code' => 'TC-B.1.1',
                        'name' => 'Hệ thống kênh phân phối thương mại',
                        'description' => 'Phạm vi phân phối qua chuỗi bán lẻ, chợ đầu mối và sàn thương mại điện tử',
                        'max_score' => 8.0,
                        'mandatory' => false,
                        'display_order' => 1,
                        'indicator' => [
                            'code' => 'TC-B.1.1',
                            'name' => 'Thị trường và hệ thống kênh phân phối bán lẻ / TMĐT',
                            'description' => 'Mạng lưới tiêu thụ trong tỉnh, ngoại tỉnh và thương mại điện tử',
                            'max_score' => 8.0,
                            'mandatory' => false,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'DISTRIBUTION_CHANNEL',
                                'description' => 'Hợp đồng phân phối, hóa đơn GTGT điện tử và gian hàng TMĐT (MC_11_MARKET_PROMOTION)',
                            ],
                            'scoring_rules' => [
                                ['score' => 8.0, 'label' => 'Phân phối tại hệ thống siêu thị toàn quốc và kênh thương mại điện tử'],
                                ['score' => 5.0, 'label' => 'Phân phối tại kênh bán lẻ địa phương và liên tỉnh'],
                                ['score' => 2.0, 'label' => 'Tiêu thụ quy mô nội bộ xã/tỉnh'],
                                ['score' => 0.0, 'label' => 'Chưa hình thành kênh phân phối'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-B.1.2',
                        'name' => 'Bao bì đóng gói & Tem nhãn truy xuất nguồn gốc',
                        'description' => 'Ghi nhãn hàng hóa theo NĐ 43/2017/NĐ-CP & NĐ 111/2021/NĐ-CP và truy xuất theo TCVN 12850:2019',
                        'max_score' => 7.0,
                        'mandatory' => true,
                        'display_order' => 2,
                        'indicator' => [
                            'code' => 'TC-B.1.2',
                            'name' => 'Bao bì đạt chuẩn ghi nhãn và có mã số mã vạch / QR truy xuất lô hàng',
                            'description' => 'Kiểm tra thiết kế bao bì, mã GTIN GS1 và tem QR truy xuất đến từng lô sản phẩm (lot_id)',
                            'max_score' => 7.0,
                            'mandatory' => true,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'PACKAGING_AND_QR_LABEL',
                                'description' => 'Hồ sơ mã số mã vạch GS1 và tem QR truy xuất nguồn gốc (MC_06_BARCODE_QR)',
                            ],
                            'scoring_rules' => [
                                ['score' => 7.0, 'label' => 'Bao bì thân thiện môi trường, nhãn đúng NĐ 43/2017 & tem QR truy xuất theo lô TCVN 12850:2019'],
                                ['score' => 5.0, 'label' => 'Bao bì đúng quy định nhãn hàng hóa và có mã QR truy xuất nguồn gốc'],
                                ['score' => 0.0, 'label' => 'Chưa có tem nhãn đạt chuẩn hoặc thiếu mã truy xuất'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-B.2',
                        'name' => 'Câu chuyện về sản phẩm',
                        'description' => 'Bản sắc văn hóa địa phương, lịch sử vùng trồng và giá trị cộng đồng',
                        'max_score' => 10.0,
                        'mandatory' => false,
                        'display_order' => 3,
                        'indicator' => [
                            'code' => 'TC-B.2.1',
                            'name' => 'Nội dung & hình thức thể hiện câu chuyện sản phẩm',
                            'description' => 'Thuyết minh câu chuyện gắn liền địa danh, tri thức canh tác và bản sắc cộng đồng',
                            'max_score' => 10.0,
                            'mandatory' => false,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'PRODUCT_STORY',
                                'description' => 'Tài liệu thuyết minh và ấn phẩm truyền thông câu chuyện sản phẩm (MC_12_PRODUCT_STORY)',
                            ],
                            'scoring_rules' => [
                                ['score' => 10.0, 'label' => 'Câu chuyện đặc sắc, gắn kết lịch sử - văn hóa địa phương, truyền thông đa phương tiện'],
                                ['score' => 6.0, 'label' => 'Câu chuyện rõ ràng, thể hiện được quy trình và nguồn gốc sản phẩm'],
                                ['score' => 3.0, 'label' => 'Thông tin mô tả sản phẩm cơ bản'],
                                ['score' => 0.0, 'label' => 'Chưa có câu chuyện sản phẩm'],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'group' => [
                    'code' => 'GC',
                    'name' => 'Phần C: Chất lượng sản phẩm',
                    'description' => 'Đánh giá chỉ tiêu cảm quan/ATTP, chứng nhận VietGAP/GlobalGAP, kiểm soát dư lượng PHI và sở hữu trí tuệ',
                    'display_order' => 3,
                ],
                'criteria' => [
                    [
                        'code' => 'TC-C.1',
                        'name' => 'Chỉ tiêu cảm quan, dinh dưỡng & ATTP',
                        'description' => 'Chất lượng cảm quan, tiêu chuẩn cơ sở TCCS và kết quả thử nghiệm ISO/IEC 17025',
                        'max_score' => 10.0,
                        'mandatory' => false,
                        'display_order' => 1,
                        'indicator' => [
                            'code' => 'TC-C.1.1',
                            'name' => 'Công bố chất lượng, cảm quan & phiếu kiểm nghiệm ISO/IEC 17025',
                            'description' => 'Đánh giá bản tự công bố TCCS (MC_04) và phiếu kiểm nghiệm ATTP còn hạn <= 12 tháng (MC_05)',
                            'max_score' => 10.0,
                            'mandatory' => false,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'TEST_RESULT_CERTIFICATE',
                                'description' => 'Tự công bố TCCS (MC_04_QUALITY_DECLARATION) & Phiếu kiểm nghiệm ISO 17025 (MC_05_LAB_TEST)',
                            ],
                            'scoring_rules' => [
                                ['score' => 10.0, 'label' => 'Có TCCS và phiếu kiểm nghiệm ISO 17025 đạt mọi chỉ tiêu ATTP & dinh dưỡng đặc trưng'],
                                ['score' => 6.0, 'label' => 'Có bản tự công bố chất lượng và kết quả kiểm nghiệm ATTP cơ bản'],
                                ['score' => 0.0, 'label' => 'Chưa có công bố chất lượng và kiểm nghiệm ATTP'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-C.2.1',
                        'name' => 'Hệ thống quản lý chất lượng VietGAP / GlobalGAP / HACCP',
                        'description' => 'Điều kiện bắt buộc (*) để xét công nhận từ hạng 4 sao trở lên',
                        'max_score' => 10.0,
                        'mandatory' => true,
                        'display_order' => 2,
                        'indicator' => [
                            'code' => 'TC-C.2.1',
                            'name' => 'Giấy chứng nhận VietGAP (TCVN 11892-1:2017) hoặc tương đương còn hiệu lực',
                            'description' => 'Kiểm tra hiệu lực chứng nhận hệ thống quản lý chất lượng tiên tiến',
                            'max_score' => 10.0,
                            'mandatory' => true,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'VIETGAP_CERTIFICATE',
                                'description' => 'Giấy chứng nhận VietGAP/GlobalGAP/HACCP/ISO 22000 còn hiệu lực (MC_09_QUALITY_SYSTEM)',
                            ],
                            'scoring_rules' => [
                                ['score' => 10.0, 'label' => 'Có giấy chứng nhận VietGAP / GlobalGAP / HACCP còn hiệu lực (Điều kiện xét 4-5 sao)'],
                                ['score' => 5.0, 'label' => 'Đang trong lộ trình đánh giá chứng nhận hoặc áp dụng quy trình tương đương'],
                                ['score' => 0.0, 'label' => 'Chưa áp dụng hệ thống quản lý chất lượng tiên tiến'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-C.2.2',
                        'name' => 'Kiểm soát tồn dư thuốc BVTV & thời gian cách ly PHI',
                        'description' => 'Nhật ký canh tác điện tử & kiểm soát nội bộ ICS theo TT 17/2021/TT-BNNPTNT & TCVN 12850:2019',
                        'max_score' => 5.0,
                        'mandatory' => true,
                        'display_order' => 3,
                        'indicator' => [
                            'code' => 'TC-C.2.2',
                            'name' => 'Tuân thủ thời gian cách ly PHI và kế hoạch kiểm soát nội bộ ICS',
                            'description' => 'Đảm bảo 100% lô thu hoạch tuân thủ thời gian cách ly PHI trước thu hoạch',
                            'max_score' => 5.0,
                            'mandatory' => true,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'PHI_LOG',
                                'description' => 'Nhật ký canh tác điện tử, kiểm soát PHI và kế hoạch ICS (MC_13_INTERNAL_CONTROL)',
                            ],
                            'scoring_rules' => [
                                ['score' => 5.0, 'label' => '100% nhật ký tuân thủ PHI theo TT 17/2021/TT-BNNPTNT & TCVN 12850:2019'],
                                ['score' => 0.0, 'label' => 'Phát hiện vi phạm thời gian cách ly PHI khi thu hoạch'],
                            ],
                        ],
                    ],
                    [
                        'code' => 'TC-C.3',
                        'name' => 'Sở hữu trí tuệ & Nhãn hiệu bảo hộ',
                        'description' => 'Nhãn hiệu hàng hóa, nhãn hiệu tập thể hoặc chỉ dẫn địa lý theo Luật SHTT',
                        'max_score' => 10.0,
                        'mandatory' => false,
                        'display_order' => 4,
                        'indicator' => [
                            'code' => 'TC-C.3.1',
                            'name' => 'Văn bằng bảo hộ sở hữu trí tuệ / Nhãn hiệu chứng nhận',
                            'description' => 'Văn bằng bảo hộ hoặc quyết định chấp nhận đơn hợp lệ từ Cục SHTT',
                            'max_score' => 10.0,
                            'mandatory' => false,
                            'display_order' => 1,
                            'evidence_requirement' => [
                                'type' => 'IP_TRADEMARK_CERTIFICATE',
                                'description' => 'Văn bằng bảo hộ nhãn hiệu / chỉ dẫn địa lý (MC_07_IP_PROTECTION)',
                            ],
                            'scoring_rules' => [
                                ['score' => 10.0, 'label' => 'Có Văn bằng bảo hộ nhãn hiệu / Chỉ dẫn địa lý được cấp còn hiệu lực'],
                                ['score' => 6.0, 'label' => 'Có Quyết định chấp nhận đơn hợp lệ của Cục Sở hữu trí tuệ'],
                                ['score' => 0.0, 'label' => 'Chưa đăng ký bảo hộ sở hữu trí tuệ'],
                            ],
                        ],
                    ],
                ],
            ],
        ];

        $rulePriority = 1;
        foreach ($structure as $gData) {
            $group = CriteriaGroupModel::create([
                'id' => (string) Str::uuid(),
                'criteria_version_id' => $version->id,
                'code' => $gData['group']['code'],
                'name' => $gData['group']['name'],
                'description' => $gData['group']['description'],
                'display_order' => $gData['group']['display_order'],
            ]);

            foreach ($gData['criteria'] as $cData) {
                $criterion = CriterionModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_group_id' => $group->id,
                    'code' => $cData['code'],
                    'name' => $cData['name'],
                    'description' => $cData['description'],
                    'max_score' => $cData['max_score'],
                    'mandatory' => $cData['mandatory'],
                    'display_order' => $cData['display_order'],
                ]);

                $iData = $cData['indicator'];
                $indicator = IndicatorModel::create([
                    'id' => (string) Str::uuid(),
                    'criterion_id' => $criterion->id,
                    'code' => $iData['code'],
                    'name' => $iData['name'],
                    'description' => $iData['description'],
                    'max_score' => $iData['max_score'],
                    'mandatory' => $iData['mandatory'],
                    'evidence_requirement' => $iData['evidence_requirement'],
                    'display_order' => $iData['display_order'],
                ]);

                ScoringRuleModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_version_id' => $version->id,
                    'rule_code' => "RULE-{$iData['code']}",
                    'rule_type' => 'STEP_RATING',
                    'configuration' => [
                        'indicator_code' => $iData['code'],
                        'indicator_id' => $indicator->id,
                        'criterion_code' => $cData['code'],
                        'max_score' => $iData['max_score'],
                        'steps' => $iData['scoring_rules'],
                    ],
                    'priority' => $rulePriority++,
                    'status' => 'ACTIVE',
                ]);
            }
        }

        $mandatoryConditions = [
            [
                'condition_code' => 'COND-VIETGAP-MANDATORY',
                'name' => 'Điều kiện khống chế 4 sao: Chứng nhận VietGAP / GlobalGAP',
                'description' => 'Sản phẩm muốn đạt 4 sao trở lên phải có chứng nhận VietGAP/GlobalGAP còn hiệu lực (TC-C.2.1 = 10.0đ).',
                'condition_type' => 'BLOCKING_FOR_STAR',
                'configuration' => [
                    'target_star' => '4_STAR',
                    'downgrade_target' => '3_STAR',
                    'required_indicator' => 'TC-C.2.1',
                    'min_score' => 10.0,
                ],
                'blocking' => false,
            ],
            [
                'condition_code' => 'COND-ENVIRONMENT-MANDATORY',
                'name' => 'Điều kiện khống chế nộp hồ sơ: Cam kết Bảo vệ Môi trường',
                'description' => 'Phải có hồ sơ môi trường hợp lệ và đạt tối thiểu 6.0 điểm tại chỉ tiêu TC-A.4.1.',
                'condition_type' => 'BLOCKING_FOR_SUBMIT',
                'configuration' => [
                    'required_indicator' => 'TC-A.4.1',
                    'min_score' => 6.0,
                ],
                'blocking' => true,
            ],
            [
                'condition_code' => 'COND-PACKAGING-QR-MANDATORY',
                'name' => 'Điều kiện khống chế nộp hồ sơ: Bao bì & Tem QR GS1',
                'description' => 'Phải có bao bì đạt chuẩn và mã số mã vạch/QR truy xuất nguồn gốc (TC-B.1.2 >= 5.0đ).',
                'condition_type' => 'BLOCKING_FOR_SUBMIT',
                'configuration' => [
                    'required_indicator' => 'TC-B.1.2',
                    'min_score' => 5.0,
                ],
                'blocking' => true,
            ],
            [
                'condition_code' => 'COND-FOOD-SAFETY-PHI',
                'name' => 'Điều kiện khống chế ATTP & tuân thủ thời gian cách ly PHI',
                'description' => '100% lô thu hoạch tuân thủ PHI theo TT 17/2021/TT-BNNPTNT & TCVN 12850:2019 (TC-C.2.2 = 5.0đ).',
                'condition_type' => 'BLOCKING_FOR_STAR',
                'configuration' => [
                    'required_indicator' => 'TC-C.2.2',
                    'min_score' => 5.0,
                ],
                'blocking' => true,
            ],
            [
                'condition_code' => 'COND-ACCOUNTING-TT71',
                'name' => 'Minh chứng Kế toán HTX theo Thông tư 71/2024/TT-BTC (MC_10_ACCOUNTING)',
                'description' => 'Chủ thể HTX chuẩn hóa sổ sách kế toán và báo cáo tài chính theo Thông tư 71/2024/TT-BTC.',
                'condition_type' => 'BLOCKING_FOR_SUBMIT',
                'configuration' => [
                    'required_evidence' => 'MC_10_ACCOUNTING',
                    'accounting_circular' => '71/2024/TT-BTC',
                ],
                'blocking' => true,
            ],
        ];

        foreach ($mandatoryConditions as $mCond) {
            MandatoryConditionModel::create([
                'id' => (string) Str::uuid(),
                'criteria_version_id' => $version->id,
                'condition_code' => $mCond['condition_code'],
                'name' => $mCond['name'],
                'description' => $mCond['description'],
                'condition_type' => $mCond['condition_type'],
                'configuration' => $mCond['configuration'],
                'blocking' => $mCond['blocking'],
            ]);
        }

        app(CriteriaVersionService::class)->publishVersion($version->id);
    }
}
