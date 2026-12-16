<?php

namespace Database\Seeders;

use App\Shared\Domain\Constants\ProhibitedPesticides;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\TankMixCompatibilityRuleModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class AgrochemicalCatalogSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Seed published baseline circular: Thông tư 75/2025/TT-BNNMT (effective 2026-02-10)
        $version = PesticideCatalogVersionModel::where('version_code', 'TT75-2025-BNNMT')->first();

        if (!$version) {
            $version = PesticideCatalogVersionModel::create([
                'id' => (string) Str::uuid(),
                'version_code' => 'TT75-2025-BNNMT',
                'legal_document_no' => 'Thông tư 75/2025/TT-BNNMT',
                'name' => 'Danh mục thuốc BVTV được phép và cấm sử dụng tại Việt Nam (Thông tư 75/2025/TT-BNNMT)',
                'effective_from' => '2026-02-10',
                'effective_to' => null,
                'status' => 'PUBLISHED',
                'source_metadata' => [
                    'legal_basis' => 'Thông tư 75/2025/TT-BNNMT thay thế TT 25/2024/TT-BNNPTNT & TT 03/2025/TT-BNNMT',
                    'vietgap_standard' => 'TCVN 11892-1:2017',
                    'traceability_standard' => 'TCVN 12850:2019 & TT 17/2021/TT-BNNPTNT',
                ],
                'published_at' => now(),
            ]);
        } else {
            $version->update([
                'status' => 'PUBLISHED',
                'effective_from' => $version->effective_from ?: '2026-02-10',
            ]);
        }

        // 2. Seed all 31 banned active ingredients + supplementary cooperative markers
        $bannedList = array_unique(array_merge(
            ProhibitedPesticides::BANNED_ACTIVE_INGREDIENTS,
            ProhibitedPesticides::EXTRA_PROHIBITED_MARKERS
        ));

        foreach ($bannedList as $bannedName) {
            $norm = mb_strtolower(trim($bannedName));
            $this->upsertNationalIngredient($version->id, [
                'canonical_name' => Str::title($bannedName),
                'normalized_name' => $norm,
                'aliases' => [$norm],
                'regulatory_status' => 'BANNED',
                'category' => 'CHEMICAL',
                'compatibility_tags' => ['PROHIBITED_SUBSTANCE'],
                'default_phi_days' => 999,
                'safety_notes' => 'Hoạt chất thuộc Danh mục CẤM SỬ DỤNG theo Thông tư 75/2025/TT-BNNMT.',
            ]);
        }

        // 3. Seed 23 allowed/common agricultural ingredients & tank-mix compounds
        $allowedCatalog = [
            [
                'canonical_name' => 'Matrine',
                'aliases' => ['matrine', 'kho sam', 'thuoc thao moc', 'matrine 0.5%', 'matrine 0.36%', 'matrine 0.5 sl'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC UNB',
                'formulation' => 'SL',
                'compatibility_tags' => ['BIO_BOTANICAL'],
                'default_phi_days' => 3,
                'recommended_dose_min' => 350,
                'recommended_dose_max' => 450,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Thuốc sinh học chiết xuất thảo mộc, cách ly tối thiểu 3 ngày theo VietGAP.',
            ],
            [
                'canonical_name' => 'Abamectin',
                'aliases' => ['abamectin', 'aba', 'abamectin 1.8 ec', 'abamectin 3.6 ec', 'abamectin 5.4 ec'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC 6',
                'formulation' => 'EC',
                'compatibility_tags' => ['CHEM_INSECTICIDE', 'AVERMECTIN', 'BIO_FERMENT'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 200,
                'recommended_dose_max' => 300,
                'dose_unit' => 'ml/ha',
                'mrl_limits' => ['VN_TT50' => 0.02, 'CAPSICUM_SWEET' => 0.02],
                'safety_notes' => 'Kháng sinh nguồn gốc xạ khuẩn, cách ly nghiêm ngặt tối thiểu 7 ngày.',
            ],
            [
                'canonical_name' => 'Bacillus thuringiensis',
                'aliases' => ['bacillus thuringiensis', 'bt', 'bacillus', 'vi sinh bt', 'delfin', 'thuricide'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC 11A',
                'formulation' => 'WP',
                'compatibility_tags' => ['BIO_BACTERIA'],
                'default_phi_days' => 1,
                'recommended_dose_min' => 1000,
                'recommended_dose_max' => 1500,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Vi khuẩn sinh học diệt sâu non, không pha chung với kháng sinh hoặc gốc đồng.',
            ],
            [
                'canonical_name' => 'Trichoderma harzianum',
                'aliases' => ['trichoderma', 'trichoderma harzianum', 'trichoderma viride', 'nam doi khang', 'tricho'],
                'category' => 'BIO',
                'resistance_group' => 'BMO2',
                'formulation' => 'WP',
                'compatibility_tags' => ['BIO_FUNGUS'],
                'default_phi_days' => 0,
                'recommended_dose_min' => 2000,
                'recommended_dose_max' => 3000,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Nấm đối kháng có ích, tuyệt đối không pha chung với thuốc trừ nấm hóa học hoặc gốc đồng.',
            ],
            [
                'canonical_name' => 'Beauveria bassiana & Metarhizium',
                'aliases' => ['beauveria', 'metarhizium', 'nam trang nam xanh', 'nam ba mau', 'beauveria bassiana'],
                'category' => 'BIO',
                'resistance_group' => 'UNF',
                'formulation' => 'WP',
                'compatibility_tags' => ['BIO_FUNGUS'],
                'default_phi_days' => 0,
                'recommended_dose_min' => 1500,
                'recommended_dose_max' => 2000,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Nấm ký sinh diệt côn trùng bằng bào tử sống, không trộn thuốc trừ nấm hóa học.',
            ],
            [
                'canonical_name' => 'Azadirachtin (Neem)',
                'aliases' => ['azadirachtin', 'neem', 'neem oil', 'tinh dau neem', 'azadirachtin 0.3%'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC UN',
                'formulation' => 'EC',
                'compatibility_tags' => ['BIO_BOTANICAL', 'OIL_NEEM'],
                'default_phi_days' => 3,
                'recommended_dose_min' => 1000,
                'recommended_dose_max' => 1500,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Hoạt chất dầu Neem, tránh phối trộn trực tiếp với Lưu huỳnh hoặc Gốc Đồng.',
            ],
            [
                'canonical_name' => 'Azoxystrobin',
                'aliases' => ['azoxystrobin', 'amistar', 'azoxy', 'azoxystrobin 250 sc'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'FRAC 11',
                'formulation' => 'SC',
                'compatibility_tags' => ['CHEM_FUNGICIDE', 'BROAD_FUNGICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 300,
                'recommended_dose_max' => 400,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Thuốc trừ nấm nhóm Strobilurin nội hấp, cách ly 7 ngày.',
            ],
            [
                'canonical_name' => 'Dầu khoáng nông nghiệp (Petroleum Oil)',
                'aliases' => ['petroleum oil', 'dau khoang', 'sk enspray', 'citrole'],
                'category' => 'MINERAL',
                'resistance_group' => 'IRAC UNE',
                'formulation' => 'EC',
                'compatibility_tags' => ['OIL_NEEM', 'MINERAL_OIL'],
                'default_phi_days' => 2,
                'recommended_dose_min' => 2000,
                'recommended_dose_max' => 3000,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Không phun chung hoặc cách dưới 14 ngày với Lưu huỳnh và thuốc gốc Đồng.',
            ],
            [
                'canonical_name' => 'Emamectin benzoate',
                'aliases' => ['emamectin benzoate', 'emamectin', 'ema', 'proclaim', 'map winner'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC 6',
                'formulation' => 'WG',
                'compatibility_tags' => ['CHEM_INSECTICIDE', 'AVERMECTIN', 'BIO_FERMENT'],
                'default_phi_days' => 5,
                'recommended_dose_min' => 80,
                'recommended_dose_max' => 150,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Cùng nhóm IRAC 6 với Abamectin, không phối trộn lặp nhóm kháng thuốc.',
            ],
            [
                'canonical_name' => 'Validamycin A',
                'aliases' => ['validamycin a', 'validamycin', 'valida', 'validacin'],
                'category' => 'BIO',
                'resistance_group' => 'FRAC 26',
                'formulation' => 'SL',
                'compatibility_tags' => ['ANTIBIOTIC', 'CHEM_FUNGICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 1000,
                'recommended_dose_max' => 1500,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Kháng sinh thực vật, không trộn chung với vi khuẩn Bt.',
            ],
            [
                'canonical_name' => 'Kasugamycin',
                'aliases' => ['kasugamycin', 'kasumin'],
                'category' => 'BIO',
                'resistance_group' => 'FRAC 24',
                'formulation' => 'SL',
                'compatibility_tags' => ['ANTIBIOTIC', 'BACTERICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 1000,
                'recommended_dose_max' => 1500,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Kháng sinh diệt khuẩn, tránh pha với chế phẩm vi sinh Bt và thuốc kiềm mạnh.',
            ],
            [
                'canonical_name' => 'Spinosad',
                'aliases' => ['spinosad', 'success'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC 5',
                'formulation' => 'SC',
                'compatibility_tags' => ['BIO_FERMENT', 'CHEM_INSECTICIDE'],
                'default_phi_days' => 3,
                'recommended_dose_min' => 200,
                'recommended_dose_max' => 300,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Hoạt chất lên men sinh học, cách ly 3 ngày.',
            ],
            [
                'canonical_name' => 'Spinetoram',
                'aliases' => ['spinetoram', 'radiant', 'radiant 60sc'],
                'category' => 'BIO',
                'resistance_group' => 'IRAC 5',
                'formulation' => 'SC',
                'compatibility_tags' => ['BIO_FERMENT', 'CHEM_INSECTICIDE'],
                'default_phi_days' => 3,
                'recommended_dose_min' => 300,
                'recommended_dose_max' => 400,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Đăng ký trị bọ trĩ & dòi đục lá trên ớt, cách ly 3 ngày.',
            ],
            [
                'canonical_name' => 'Cyantraniliprole',
                'aliases' => ['cyantraniliprole', 'benevia', 'benevia 100od', 'minecto star'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'IRAC 28',
                'formulation' => 'OD',
                'compatibility_tags' => ['CHEM_INSECTICIDE', 'BROAD_INSECTICIDE'],
                'default_phi_days' => 3,
                'recommended_dose_min' => 800,
                'recommended_dose_max' => 1000,
                'dose_unit' => 'ml/ha',
                'mrl_limits' => ['VN_TT50' => 0.5],
                'safety_notes' => 'Điều tiết thụ thể Ryanodine, giữ khoảng cách 21 ngày với thả thiên địch.',
            ],
            [
                'canonical_name' => 'Afidopyropen',
                'aliases' => ['afidopyropen', 'mallot', 'mallot 50dc'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'IRAC 9D',
                'formulation' => 'DC',
                'compatibility_tags' => ['CHEM_INSECTICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 800,
                'recommended_dose_max' => 950,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Đặc trị bọ trĩ nhóm 9D, cách ly 7 ngày.',
            ],
            [
                'canonical_name' => 'Spiromesifen',
                'aliases' => ['spiromesifen', 'forbidmite', 'forbidmite 22.9sc'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'IRAC 23',
                'formulation' => 'SC',
                'compatibility_tags' => ['CHEM_INSECTICIDE', 'ACARICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 350,
                'recommended_dose_max' => 450,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Đặc trị nhện đỏ trên ớt, cách ly nghiêm ngặt 7 ngày.',
            ],
            [
                'canonical_name' => 'Mancozeb',
                'aliases' => ['mancozeb', 'dithane', 'mancozeb 80 wp'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'FRAC M03',
                'formulation' => 'WP',
                'compatibility_tags' => ['CHEM_FUNGICIDE', 'DITHIOCARBAMATE'],
                'default_phi_days' => 14,
                'recommended_dose_min' => 1500,
                'recommended_dose_max' => 2000,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Thuốc trừ nấm tiếp xúc phổ rộng, cách ly nghiêm ngặt 14 ngày.',
            ],
            [
                'canonical_name' => 'Metalaxyl',
                'aliases' => ['metalaxyl', 'ridomil', 'metalaxyl-m'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'FRAC 4',
                'formulation' => 'WP',
                'compatibility_tags' => ['CHEM_FUNGICIDE', 'ACYLALANINE'],
                'default_phi_days' => 14,
                'recommended_dose_min' => 1000,
                'recommended_dose_max' => 1500,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Nội hấp lưu dẫn mạnh, cách ly nghiêm ngặt 14 ngày.',
            ],
            [
                'canonical_name' => 'Chitosan (Oligochitosan)',
                'aliases' => ['chitosan', 'oligochitosan', 'nano chitosan'],
                'category' => 'BIO',
                'resistance_group' => 'FRAC P06',
                'formulation' => 'SL',
                'compatibility_tags' => ['BIO_ELICITOR'],
                'default_phi_days' => 0,
                'recommended_dose_min' => 400,
                'recommended_dose_max' => 600,
                'dose_unit' => 'ml/ha',
                'safety_notes' => 'Kích kháng sinh học tự nhiên, cách ly 0 ngày.',
            ],
            [
                'canonical_name' => 'Copper Hydroxide / Copper Oxychloride (Gốc Đồng)',
                'aliases' => ['copper', 'goc dong', 'copper hydroxide', 'copper oxychloride', 'kocide', 'norshield'],
                'category' => 'MINERAL',
                'resistance_group' => 'FRAC M01',
                'formulation' => 'WP',
                'compatibility_tags' => ['COPPER_ALKALINE', 'CHEM_FUNGICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 1500,
                'recommended_dose_max' => 2500,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Tính kiềm cao; cấm trộn Dầu khoáng/Neem, Trichoderma, Bt.',
            ],
            [
                'canonical_name' => 'Sulfur (Lưu huỳnh)',
                'aliases' => ['sulfur', 'luu huynh', 'kumulus', 'microthiol'],
                'category' => 'MINERAL',
                'resistance_group' => 'FRAC M02',
                'formulation' => 'WG',
                'compatibility_tags' => ['SULFUR', 'CHEM_FUNGICIDE'],
                'default_phi_days' => 7,
                'recommended_dose_min' => 2000,
                'recommended_dose_max' => 3000,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Tránh pha trực tiếp hoặc phun gần ngày với Dầu khoáng/Neem (tối thiểu 14 ngày).',
            ],
            [
                'canonical_name' => 'Calcium Nitrate / Cal-Mag (Phân Canxi lá)',
                'aliases' => ['calcium', 'cal-mag', 'canxi bo', 'calcinit', 'canxi nitrat'],
                'category' => 'MINERAL',
                'resistance_group' => 'NUTRIENT_CA',
                'formulation' => 'WG',
                'compatibility_tags' => ['CALCIUM'],
                'default_phi_days' => 0,
                'recommended_dose_min' => 2000,
                'recommended_dose_max' => 5000,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Không pha chung với phân chứa Lân cao hoặc gốc Sulfate (tạo kết tủa trắng).',
            ],
            [
                'canonical_name' => 'Phân bón lá giàu Lân / Kali Sulfate',
                'aliases' => ['phosphate', 'sulfate', 'mkp', 'k2so4', 'mgso4', 'kali sunfat', 'lan hoa tan'],
                'category' => 'MINERAL',
                'resistance_group' => 'NUTRIENT_PS',
                'formulation' => 'SL',
                'compatibility_tags' => ['PHOSPHATE_SULFATE'],
                'default_phi_days' => 0,
                'recommended_dose_min' => 2000,
                'recommended_dose_max' => 4000,
                'dose_unit' => 'g/ha',
                'safety_notes' => 'Không pha chung bồn hoặc bình phun với phân chứa Canxi.',
            ],
        ];

        $ingredientsByNorm = [];
        foreach ($allowedCatalog as $item) {
            $norm = mb_strtolower(trim($item['canonical_name']));
            $model = $this->upsertNationalIngredient($version->id, array_merge($item, [
                'normalized_name' => $norm,
                'regulatory_status' => 'ALLOWED',
                'crop_scopes' => ['Ớt chuông', 'Rau ăn quả'],
            ]));
            $ingredientsByNorm[$norm] = $model;
        }

        // 4. Seed 18 two-tier Tank-Mix compatibility rules
        $rules = [
            [
                'rule_code' => 'SYS_BIO_FUNGUS_CHEM_FUNGICIDE',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'BIO_FUNGUS',
                'right_key' => 'CHEM_FUNGICIDE',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Thuốc trừ nấm hóa học tiêu diệt bào tử nấm đối kháng sinh học (Trichoderma, Metarhizium, Beauveria) ngay trong bình pha.',
                'recommendation' => 'Tách thành 2 lần xử lý riêng biệt; ưu tiên phun/tưới nấm sinh học sau khi hết tồn dư thuốc nấm hóa học.',
                'source_reference' => 'VietGAP TCVN 11892-1:2017 & Hướng dẫn kỹ thuật IPM',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_BIO_FUNGUS_COPPER',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'BIO_FUNGUS',
                'right_key' => 'COPPER_ALKALINE',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Thuốc gốc đồng có phổ diệt nấm rộng và tính kiềm cao, tiêu diệt hoàn toàn chế phẩm nấm sinh học.',
                'recommendation' => 'Tuyệt đối không trộn chung. Cách nhau ít nhất 7 ngày.',
                'source_reference' => 'Tài liệu kỹ thuật IPM Lâm Đồng',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_BIO_FUNGUS_SULFUR',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'BIO_FUNGUS',
                'right_key' => 'SULFUR',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Lưu huỳnh ức chế và diệt bào tử nấm có ích trong bình hỗn hợp.',
                'recommendation' => 'Tách thành 2 lần phun độc lập.',
                'source_reference' => 'Hướng dẫn sử dụng chế phẩm sinh học',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_BIO_BACTERIA_ANTIBIOTIC',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'BIO_BACTERIA',
                'right_key' => 'ANTIBIOTIC',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Thuốc kháng sinh (Kasugamycin, Validamycin) bất hoạt vi khuẩn Bacillus thuringiensis (Bt).',
                'recommendation' => 'Không trộn chung kháng sinh với vi sinh Bt; tách bình phun.',
                'source_reference' => 'Nguyên tắc 4 đúng VietGAP',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_BIO_BACTERIA_COPPER',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'BIO_BACTERIA',
                'right_key' => 'COPPER_ALKALINE',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Gốc đồng sát khuẩn mạnh làm chết vi khuẩn sống trong chế phẩm Bt.',
                'recommendation' => 'Tách thành 2 lần phun riêng.',
                'source_reference' => 'Nguyên tắc 4 đúng VietGAP',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_OIL_NEEM_SULFUR',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'OIL_NEEM',
                'right_key' => 'SULFUR',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Dầu khoáng / Dầu Neem trộn cùng Lưu huỳnh gây phản ứng độc tế bào làm cháy lá và rụng hoa nặng.',
                'recommendation' => 'Tách riêng và giữ khoảng cách tối thiểu 14 ngày giữa 2 lần phun.',
                'source_reference' => 'Cảnh báo tương kỵ MSDS Dầu khoáng & Lưu huỳnh',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_OIL_NEEM_COPPER',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'OIL_NEEM',
                'right_key' => 'COPPER_ALKALINE',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Phối trộn Dầu khoáng / Neem Oil với thuốc gốc Đồng gây bỏng lá và sém quả ớt chuông.',
                'recommendation' => 'Tuyệt đối không trộn chung bình phun.',
                'source_reference' => 'Cảnh báo tương kỵ MSDS thuốc gốc Đồng',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_OIL_NEEM_DITHIO',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'OIL_NEEM',
                'right_key' => 'DITHIOCARBAMATE',
                'window_days' => null,
                'severity' => 'CAUTION',
                'reason' => 'Dầu khoáng phối hợp nhóm Dithiocarbamate (Mancozeb) làm tăng nguy cơ cháy lá khi nhiệt độ nhà màng cao.',
                'recommendation' => 'Phun vào chiều mát, thử nghiệm trên vài cây trước và giảm nồng độ dầu.',
                'source_reference' => 'Khuyến cáo kỹ thuật nhà màng',
                'is_system_locked' => false,
            ],
            [
                'rule_code' => 'SYS_CALCIUM_PHOSPHATE_SULFATE',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'CALCIUM',
                'right_key' => 'PHOSPHATE_SULFATE',
                'window_days' => null,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Ion Canxi phản ứng với Lân / Sulfate tạo kết tủa trắng không tan gây nghẹt béc phun & mất dinh dưỡng.',
                'recommendation' => 'Tách riêng bình phun hoặc châm qua 2 bồn độc lập (Thùng A và Thùng B).',
                'source_reference' => 'Quy trình Fertigation Thùng A / Thùng B',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_CALCIUM_COPPER',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'CALCIUM',
                'right_key' => 'COPPER_ALKALINE',
                'window_days' => null,
                'severity' => 'CAUTION',
                'reason' => 'Dung dịch giàu Canxi kết hợp gốc Đồng có thể gây tăng pH và kết tủa nhẹ.',
                'recommendation' => 'Thực hiện Jar Test trong chai nhỏ 10 phút trước khi pha đại trà.',
                'source_reference' => 'Thực hành pha trộn phân thuốc qua lá',
                'is_system_locked' => false,
            ],
            [
                'rule_code' => 'SYS_BIO_FERMENT_COPPER',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'BIO_FERMENT',
                'right_key' => 'COPPER_ALKALINE',
                'window_days' => null,
                'severity' => 'CAUTION',
                'reason' => 'Môi trường kiềm cao của thuốc gốc đồng làm giảm độ bền hoạt chất lên men sinh học (Spinosad, Abamectin).',
                'recommendation' => 'Pha và phun ngay trong ngày, không để hỗn hợp qua đêm.',
                'source_reference' => 'Cảnh báo tương thích pH dung dịch',
                'is_system_locked' => false,
            ],
            [
                'rule_code' => 'SYS_OIL_NEEM_INSECTICIDE',
                'match_type' => 'TAG_PAIR',
                'left_key' => 'OIL_NEEM',
                'right_key' => 'CHEM_INSECTICIDE',
                'window_days' => null,
                'severity' => 'CAUTION',
                'reason' => 'Dầu khoáng làm tăng độ bám và thấm thuốc sâu qua biểu bì lá, có thể gây sốc cây nếu pha quá liều.',
                'recommendation' => 'Theo dõi triệu chứng cháy mép lá sau 24h; pha theo thứ tự W-A-L-E-S.',
                'source_reference' => 'Khuyến cáo IPM nhà màng',
                'is_system_locked' => false,
            ],
            [
                'rule_code' => 'SYS_FORMULATION_WP_EC',
                'match_type' => 'FORMULATION_PAIR',
                'left_key' => 'WP',
                'right_key' => 'EC',
                'window_days' => null,
                'severity' => 'CAUTION',
                'reason' => 'Phối trộn dạng bột thấm nước (WP) với dạng nhũ dầu (EC) dễ vón cục nếu pha sai thứ tự.',
                'recommendation' => 'Áp dụng thứ tự W-A-L-E-S: Hòa tan bột WP vào nước trước, khuấy đều rồi mới cho EC sau cùng.',
                'source_reference' => 'Chuẩn pha trộn bình phun W-A-L-E-S',
                'is_system_locked' => false,
            ],
            [
                'rule_code' => 'SYS_FORMULATION_WG_EC',
                'match_type' => 'FORMULATION_PAIR',
                'left_key' => 'WG',
                'right_key' => 'EC',
                'window_days' => null,
                'severity' => 'CAUTION',
                'reason' => 'Dạng cốm phân tán (WG) cần tan hoàn toàn trước khi cho thuốc nhũ dầu (EC).',
                'recommendation' => 'Hòa tan cốm WG trước theo quy trình W-A-L-E-S và thử Jar Test.',
                'source_reference' => 'Chuẩn pha trộn bình phun W-A-L-E-S',
                'is_system_locked' => false,
            ],
            [
                'rule_code' => 'SYS_TEMPORAL_BIO_BROAD_INSECTICIDE',
                'match_type' => 'TEMPORAL_WINDOW',
                'left_key' => 'BIOCONTROL',
                'right_key' => 'BROAD_INSECTICIDE',
                'window_days' => 21,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Thửa đất vừa thả thiên địch sinh học trong vòng 21 ngày; thuốc trừ sâu hóa học phổ rộng sẽ tiêu diệt thiên địch.',
                'recommendation' => 'Ngưng phun thuốc hóa học ít nhất 21 ngày sau thả thiên địch hoặc dùng biện pháp sinh học chuyên biệt.',
                'source_reference' => 'Quy chế IPM Nhà màng HTX Tân Tiến',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_TEMPORAL_BIO_CHEM_INSECTICIDE',
                'match_type' => 'TEMPORAL_WINDOW',
                'left_key' => 'BIOCONTROL',
                'right_key' => 'CHEM_INSECTICIDE',
                'window_days' => 21,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Phun thuốc trừ sâu hóa học trong thời gian bảo vệ thiên địch (21 ngày sau ngày thả thiên địch).',
                'recommendation' => 'Chờ hết chu kỳ 21 ngày hoặc báo Kỹ sư HTX kiểm tra quần thể thiên địch trước khi xử lý.',
                'source_reference' => 'Quy chế IPM Nhà màng HTX Tân Tiến',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_TEMPORAL_OIL_SULFUR',
                'match_type' => 'TEMPORAL_WINDOW',
                'left_key' => 'OIL_NEEM',
                'right_key' => 'SULFUR',
                'window_days' => 14,
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Khoảng cách giữa lần phun Dầu khoáng/Neem và Lưu huỳnh dưới 14 ngày gây cháy lá tồn dư.',
                'recommendation' => 'Chờ đủ tối thiểu 14 ngày giữa 2 hoạt chất này.',
                'source_reference' => 'Cảnh báo tương kỵ nối tiếp MSDS',
                'is_system_locked' => true,
            ],
            [
                'rule_code' => 'SYS_TEMPORAL_COPPER_BIO_FUNGUS',
                'match_type' => 'TEMPORAL_WINDOW',
                'left_key' => 'COPPER_ALKALINE',
                'right_key' => 'BIO_FUNGUS',
                'window_days' => 7,
                'severity' => 'CAUTION',
                'reason' => 'Vừa xử lý gốc Đồng trong vòng 7 ngày có thể làm giảm tỷ lệ sống của nấm Trichoderma / Metarhizium.',
                'recommendation' => 'Nên chờ đủ 7 ngày hoặc tưới xả nước trước khi bổ sung chế phẩm nấm sinh học.',
                'source_reference' => 'Kỹ thuật sử dụng chế phẩm vi sinh',
                'is_system_locked' => false,
            ],
        ];

        foreach ($rules as $r) {
            $existingRule = TankMixCompatibilityRuleModel::whereNull('cooperative_id')
                ->where('rule_code', $r['rule_code'])
                ->first();

            if ($existingRule) {
                $existingRule->update($r);
            } else {
                TankMixCompatibilityRuleModel::create(array_merge($r, [
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => null,
                    'is_active' => true,
                ]));
            }
        }

        // 5. Enrich existing seeded materials (HTX Tân Tiến) with active_ingredient_id and compatibility_tags safely
        $skuMappings = [
            'MAT-BVTV-01' => 'azadirachtin (neem)',
            'MAT-BVTV-02' => 'trichoderma harzianum',
            'MAT-BVTV-03' => 'beauveria bassiana & metarhizium',
            'MAT-PHAN-02' => 'calcium nitrate / cal-mag (phân canxi lá)',
            'MAT-PHAN-05' => 'phân bón lá giàu lân / kali sulfate',
        ];

        foreach ($skuMappings as $sku => $normKey) {
            $ingredient = $ingredientsByNorm[$normKey] ?? null;
            if (!$ingredient) {
                continue;
            }

            $materials = MaterialModel::withoutTenantScope()->where('sku', $sku)->get();
            foreach ($materials as $mat) {
                $safety = is_array($mat->safety_information) ? $mat->safety_information : [];
                $safety['active_ingredient'] = $safety['active_ingredient'] ?? $ingredient->canonical_name;
                $safety['resistance_group'] = $safety['resistance_group'] ?? $ingredient->resistance_group;
                $safety['formulation'] = $safety['formulation'] ?? $ingredient->formulation;
                $safety['compatibility_tags'] = $safety['compatibility_tags'] ?? $ingredient->compatibility_tags;
                if (!isset($safety['recommended_dose_min']) && $ingredient->recommended_dose_min !== null) {
                    $safety['recommended_dose_min'] = (float) $ingredient->recommended_dose_min;
                    $safety['recommended_dose_max'] = (float) $ingredient->recommended_dose_max;
                    $safety['dose_unit'] = $ingredient->dose_unit;
                }

                $mat->update([
                    'active_ingredient_id' => $mat->active_ingredient_id ?: $ingredient->id,
                    'safety_information' => $safety,
                    'regulatory_status' => $mat->regulatory_status ?: 'COMPLIANT',
                ]);
            }
        }

        // 6. Normalize packaging usage_unit / conversion_factor and flag live biocontrol insect agents
        $unitNormalizations = [
            'MAT-BVTV-01' => ['usage_unit' => 'ml', 'conversion_factor' => 1000.0, 'bio_agent' => false],
            'MAT-BVTV-02' => ['usage_unit' => 'g', 'conversion_factor' => 1000.0, 'bio_agent' => false],
            'MAT-BVTV-03' => ['usage_unit' => 'g', 'conversion_factor' => 1000.0, 'bio_agent' => false],
            'MAT-BVTV-04' => ['usage_unit' => 'con', 'conversion_factor' => 500.0, 'bio_agent' => true],
            'MAT-PHAN-01' => ['usage_unit' => 'kg', 'conversion_factor' => 25.0, 'bio_agent' => false],
            'MAT-PHAN-02' => ['usage_unit' => 'kg', 'conversion_factor' => 25.0, 'bio_agent' => false],
            'MAT-PHAN-03' => ['usage_unit' => 'ml', 'conversion_factor' => 5000.0, 'bio_agent' => false],
            'MAT-PHAN-04' => ['usage_unit' => 'kg', 'conversion_factor' => 10.0, 'bio_agent' => false],
            'MAT-PHAN-05' => ['usage_unit' => 'kg', 'conversion_factor' => 25.0, 'bio_agent' => false],
        ];
        foreach ($unitNormalizations as $sku => $cfg) {
            $mats = MaterialModel::withoutTenantScope()->where('sku', $sku)->get();
            foreach ($mats as $mat) {
                $safety = is_array($mat->safety_information) ? $mat->safety_information : [];
                if ($cfg['bio_agent']) {
                    $safety['is_biocontrol_agent'] = true;
                }
                $mat->update([
                    'usage_unit' => $mat->usage_unit ?: $cfg['usage_unit'],
                    'conversion_factor' => ((float) ($mat->conversion_factor ?? 1.0)) <= 1.0 ? $cfg['conversion_factor'] : $mat->conversion_factor,
                    'safety_information' => $safety,
                ]);
            }
        }
    }

    private function upsertNationalIngredient(string $versionId, array $data): PesticideActiveIngredientModel
    {
        $existing = PesticideActiveIngredientModel::where('catalog_version_id', $versionId)
            ->whereNull('cooperative_id')
            ->where('normalized_name', $data['normalized_name'])
            ->first();

        if ($existing) {
            $existing->update($data);

            return $existing;
        }

        return PesticideActiveIngredientModel::create(array_merge($data, [
            'id' => (string) Str::uuid(),
            'catalog_version_id' => $versionId,
            'cooperative_id' => null,
            'is_active' => true,
        ]));
    }
}
