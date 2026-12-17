<?php

namespace Database\Seeders;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\FarmingLogPrecheckService;
use Modules\Agriculture\Application\Services\IcsPolicyConfigService;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogAttachmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogRevisionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class IcsTriageAndTankMixDemoSeeder extends Seeder
{
    public function run(): void
    {
        $season = CropSeasonModel::with('productionUnit')
            ->where('status', 'ACTIVE')
            ->withCount('farmingLogs')
            ->orderByDesc('farming_logs_count')
            ->orderByDesc('start_date')
            ->first()
            ?? CropSeasonModel::with('productionUnit')->first();

        if (!$season || !$season->productionUnit) {
            $this->command?->warn('Chưa có mùa vụ ACTIVE để seed dữ liệu Hậu kiểm ICS.');

            return;
        }

        $coopId = $season->productionUnit->cooperative_id;

        // Xã viên thực hiện thực địa (khác admin/officer để kiểm thử đúng SoD Duyệt Lô Xanh)
        $farmer1 = UserModel::where('username', 'xavien01')->first()
            ?? UserModel::where('cooperative_id', $coopId)->first();
        $farmer2 = UserModel::where('username', 'thanhvien01')->first() ?? $farmer1;

        if (!$farmer1) {
            $this->command?->warn('Không tìm thấy tài khoản xã viên để seed dữ liệu ICS.');

            return;
        }

        // Ưu tiên lấy đúng thửa đất được phân công cho xavien01 để nông dân thấy ngay bản ghi REJECTED
        $farmer1MemberId = DB::table('members')
            ->where('user_id', $farmer1->id)
            ->value('id');

        $assignedPlotIds = $farmer1MemberId
            ? MemberPlotAssignmentModel::where('member_id', $farmer1MemberId)->pluck('plot_id')->all()
            : [];

        $farmer1Plots = !empty($assignedPlotIds)
            ? FarmPlotModel::whereIn('id', $assignedPlotIds)->get()
            : collect();

        $allPlots = FarmPlotModel::where('production_unit_id', $season->production_unit_id)->get();
        if ($allPlots->isEmpty()) {
            $allPlots = FarmPlotModel::all();
        }
        if ($allPlots->isEmpty()) {
            $this->command?->warn('Không có thửa đất nào để seed dữ liệu ICS.');

            return;
        }

        $plotA = $farmer1Plots->first() ?? $allPlots->first();
        $plotB = $farmer1Plots->skip(1)->first() ?? $allPlots->skip(1)->first() ?? $plotA;
        $plotC = $allPlots->whereNotIn('id', [$plotA->id, $plotB->id])->first() ?? $plotB;
        $plotD = $allPlots->whereNotIn('id', [$plotA->id, $plotB->id, $plotC->id])->first() ?? $plotC;

        $catalogVersion = PesticideCatalogVersionModel::where('status', 'PUBLISHED')
            ->orderByDesc('effective_from')
            ->first();

        $ingNeem = $this->findIngredient('Azadirachtin');
        $ingMatrine = $this->findIngredient('Matrine');
        $ingCopper = $this->findIngredient('Copper');
        $ingTricho = $this->findIngredient('Trichoderma');
        $ingMancozeb = $this->findIngredient('Mancozeb');
        $ingMineralOil = $this->findIngredient('Dầu khoáng');

        $matNeem = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Neem Oil%')->first();
        $matTricho = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Trichoderma%')->first();
        $matCalMag = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Cal-Mag%')->first();
        $matOrius = MaterialModel::where('cooperative_id', $coopId)->where('name', 'like', '%Orius%')->first();

        $policy = app(IcsPolicyConfigService::class)->getForCooperative($coopId);
        $precheck = app(FarmingLogPrecheckService::class);

        $today = now()->format('Y-m-d');
        $yesterday = now()->subDay()->format('Y-m-d');

        // Helper tạo ảnh PNG data URI hợp lệ khác nhau cho mỗi nhật ký
        $imgGreen1 = $this->makeSamplePngDataUrl('VIETGAP CARE - '.$plotA->plot_code, [16, 128, 72]);
        $imgGreen2 = $this->makeSamplePngDataUrl('IPM BAY DINH - '.$plotB->plot_code, [22, 101, 52]);
        $imgGreen3 = $this->makeSamplePngDataUrl('FERTIGATION EC2.1 - '.$plotC->plot_code, [13, 148, 136]);
        $imgGreen4 = $this->makeSamplePngDataUrl('BIOCONTROL ORIUS - '.$plotD->plot_code, [21, 128, 61]);
        $imgYellow1 = $this->makeSamplePngDataUrl('SPRAY TANK-MIX - '.$plotA->plot_code, [217, 119, 6]);
        $imgYellow2 = $this->makeSamplePngDataUrl('EXTERNAL LABEL - '.$plotB->plot_code, [180, 83, 9]);
        $imgYellow3 = $this->makeSamplePngDataUrl('CAUTION JAR-TEST - '.$plotC->plot_code, [202, 138, 4]);
        $imgRedGps = $this->makeSamplePngDataUrl('GPS DRIFT 185M - '.$plotD->plot_code, [190, 18, 60]);
        $imgRedConflict = $this->makeSamplePngDataUrl('TANK-MIX INCIDENT - '.$plotC->plot_code, [159, 18, 57]);
        $imgRejected1 = $this->makeSamplePngDataUrl('NHAM DON VI 1.5L - '.$plotA->plot_code, [225, 29, 72]);
        $imgRejected2 = $this->makeSamplePngDataUrl('MO ANH EC - '.$plotB->plot_code, [244, 63, 94]);

        $dupSourceLogId = null;
        $dupSourceHash = null;

        // =========================================================================
        // 1. 4 NHẬT KÝ LUỒNG XANH (GREEN) — TEST DUYỆT LÔ NHANH + SPOT-CHECK
        // =========================================================================
        $greenSpecs = [
            [
                'client_uuid' => 'ics-demo-2026-01',
                'plot' => $plotA,
                'performer' => $farmer1,
                'activity_type' => 'CARE',
                'activity_date' => $today,
                'description' => '[ICS Mẫu Xanh #1] Tỉa nhánh vô hiệu, quấn dây giữ thân luống 1–4 theo quy trình VietGAP.',
                'img' => $imgGreen1,
                'dist' => 3.5,
            ],
            [
                'client_uuid' => 'ics-demo-2026-02',
                'plot' => $plotB,
                'performer' => $farmer1,
                'activity_type' => 'IPM_SCOUTING',
                'activity_date' => $today,
                'description' => '[ICS Mẫu Xanh #2] Kiểm tra mật độ bọ trĩ trên 40 bẫy dính vàng/xanh — dưới ngưỡng gây hại.',
                'img' => $imgGreen2,
                'dist' => 4.2,
            ],
            [
                'client_uuid' => 'ics-demo-2026-03',
                'plot' => $plotC,
                'performer' => $farmer2,
                'activity_type' => 'FERTILIZATION',
                'activity_date' => $yesterday,
                'description' => '[ICS Mẫu Xanh #3] Châm phân nhỏ giọt Haifa Cal-Mag giai đoạn nuôi trái — EC 2.1, pH 6.1.',
                'material_id' => $matCalMag?->id,
                'material_name' => $matCalMag?->name ?? 'Phân bón vi lượng Haifa Cal-Mag Israel',
                'quantity_applied' => 2.0,
                'unit' => 'Kg',
                'ec_solution' => 2.1,
                'ph_solution' => 6.1,
                'img' => $imgGreen3,
                'dist' => 6.8,
            ],
            [
                'client_uuid' => 'ics-demo-2026-04',
                'plot' => $plotD,
                'performer' => $farmer2,
                'activity_type' => 'BIOCONTROL',
                'activity_date' => $yesterday,
                'description' => '[ICS Mẫu Xanh #4] Bổ sung thiên địch bọ xít Orius phòng trừ bọ trĩ sinh học trong nhà màng.',
                'material_id' => $matOrius?->id,
                'material_name' => $matOrius?->name ?? 'Bọ xít bắt mồi Orius sauteri',
                'biocontrol_agent_name' => 'Orius sauteri',
                'biocontrol_release_rate' => '2 con/m2',
                'quantity_applied' => 1.0,
                'unit' => 'Hộp',
                'img' => $imgGreen4,
                'dist' => 2.0,
            ],
        ];

        foreach ($greenSpecs as $idx => $spec) {
            $log = $this->upsertDemoLog(
                clientUuid: $spec['client_uuid'],
                attributes: [
                    'crop_season_id' => $season->id,
                    'catalog_version_id' => $catalogVersion?->id,
                    'plot_id' => $spec['plot']->id,
                    'activity_type' => $spec['activity_type'],
                    'activity_date' => $spec['activity_date'],
                    'description' => $spec['description'],
                    'performed_by' => $spec['performer']->id,
                    'material_id' => $spec['material_id'] ?? null,
                    'quantity_applied' => $spec['quantity_applied'] ?? null,
                    'unit' => $spec['unit'] ?? null,
                    'ec_solution' => $spec['ec_solution'] ?? null,
                    'ph_solution' => $spec['ph_solution'] ?? null,
                    'biocontrol_agent_name' => $spec['biocontrol_agent_name'] ?? null,
                    'biocontrol_release_rate' => $spec['biocontrol_release_rate'] ?? null,
                    'phi_days' => 0,
                    'status' => 'SUBMITTED',
                    'compatibility_status' => 'SAFE',
                    'is_backdated' => false,
                    'is_gps_verified' => true,
                    'gps_latitude' => 11.951800,
                    'gps_longitude' => 108.473100,
                    'gps_distance_to_edge_meters' => $spec['dist'],
                    'attachment_reference' => [$spec['img']],
                    'ics_policy_snapshot' => $policy->toArray(),
                ],
                coopId: $coopId,
                imageDataUrl: $spec['img'],
                isDuplicateHash: false,
                duplicateOfLogId: null,
                precheck: $precheck,
                policy: $policy
            );

            if ($idx === 0) {
                $dupSourceLogId = $log->id;
                $dupSourceHash = hash('sha256', $this->decodeDataUrlBinary($spec['img']));
            }
        }

        // =========================================================================
        // 2. 3 NHẬT KÝ LUỒNG VÀNG (YELLOW) — TANK-MIX, THUỐC NGOÀI HTX, CAUTION
        // =========================================================================
        // Yellow #1: Tank-Mix 2 thuốc sinh học hợp chuẩn W-A-L-E-S
        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-05',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotA->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => $today,
                'description' => '[ICS Mẫu Vàng #1] Phun phối trộn Tank-Mix 2 hoạt chất sinh học đúng thứ tự W-A-L-E-S.',
                'performed_by' => $farmer1->id,
                'water_volume_liters' => 200,
                'phi_days' => 3,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'SAFE',
                'compatibility_warnings' => [],
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.951900,
                'gps_longitude' => 108.473200,
                'gps_distance_to_edge_meters' => 5.4,
                'attachment_reference' => [$imgYellow1],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgYellow1,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy,
            items: [
                [
                    'material_id' => $matNeem?->id,
                    'ingredient_id' => $ingNeem?->id,
                    'material_name' => $matNeem?->name ?? 'Neem Oil 1000EC (Azadirachtin)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingNeem?->canonical_name ?? 'Azadirachtin (Neem)',
                    'resistance_group' => $ingNeem?->resistance_group ?? 'IRAC UN',
                    'quantity_applied' => 200,
                    'dose_per_tank' => 20,
                    'tank_capacity_liters' => 20,
                    'tank_count' => 10,
                    'unit' => 'ml',
                    'phi_days' => 3,
                    'is_external_purchase' => false,
                    'is_unknown_material' => false,
                ],
                [
                    'ingredient_id' => $ingMatrine?->id,
                    'material_name' => 'Matrine 0.5SL (Khổ sâm thảo mộc)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingMatrine?->canonical_name ?? 'Matrine',
                    'resistance_group' => $ingMatrine?->resistance_group ?? 'IRAC UNB',
                    'quantity_applied' => 150,
                    'dose_per_tank' => 15,
                    'tank_capacity_liters' => 20,
                    'tank_count' => 10,
                    'unit' => 'ml',
                    'phi_days' => 3,
                    'is_external_purchase' => false,
                    'is_unknown_material' => false,
                ],
            ]
        );

        // Yellow #2: Thuốc tự mua ngoài HTX chưa chuẩn hóa danh mục (để test nút "Chuẩn hóa vào Từ điển HTX")
        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-06',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotB->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => $yesterday,
                'description' => '[ICS Mẫu Vàng #2] Nông dân tự mua ngoài hiệu thuốc GoldMancozeb 80WP (chờ Kỹ sư chuẩn hóa danh mục).',
                'performed_by' => $farmer1->id,
                'is_external_purchase' => true,
                'water_volume_liters' => 160,
                'phi_days' => 7,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'SAFE',
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.952100,
                'gps_longitude' => 108.473300,
                'gps_distance_to_edge_meters' => 7.0,
                'attachment_reference' => [$imgYellow2],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgYellow2,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy,
            items: [
                [
                    'material_name' => 'GoldMancozeb 80WP (Mua ngoài cửa hàng BVTV)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => 'Mancozeb 80% WP',
                    'resistance_group' => 'FRAC M03',
                    'quantity_applied' => 240,
                    'dose_per_tank' => 30,
                    'tank_capacity_liters' => 20,
                    'tank_count' => 8,
                    'unit' => 'g',
                    'phi_days' => 7,
                    'is_external_purchase' => true,
                    'is_unknown_material' => true,
                ],
            ]
        );

        // Yellow #3: Hỗn hợp mức CAUTION (Cần Jar Test & đúng thứ tự pha W-A-L-E-S)
        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-07',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotC->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => $today,
                'description' => '[ICS Mẫu Vàng #3] Phối trộn Mancozeb WP + Dầu khoáng SK Enspray (mức Vàng — cần thử Jar Test trước khi pha đại trà).',
                'performed_by' => $farmer2->id,
                'water_volume_liters' => 200,
                'phi_days' => 7,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'CAUTION',
                'compatibility_warnings' => [
                    [
                        'rule_code' => 'RULE-CAUTION-WP-EC',
                        'severity' => 'CAUTION',
                        'pair' => ['Mancozeb', 'Dầu khoáng SK Enspray 99EC'],
                        'reason' => 'Dạng bột thấm nước (WP) trộn cùng nhũ dầu (EC) dễ vón cục nếu đổ sai thứ tự.',
                        'recommendation' => 'Pha bột WP vào nửa bình nước trước, khuấy tan hết rồi mới thêm dầu khoáng EC (W → E), thử Jar Test 1L trước.',
                    ],
                ],
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.952200,
                'gps_longitude' => 108.473400,
                'gps_distance_to_edge_meters' => 9.1,
                'attachment_reference' => [$imgYellow3],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgYellow3,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy,
            items: [
                [
                    'ingredient_id' => $ingMancozeb?->id,
                    'material_name' => 'Mancozeb 80WP',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingMancozeb?->canonical_name ?? 'Mancozeb',
                    'resistance_group' => $ingMancozeb?->resistance_group ?? 'FRAC M03',
                    'quantity_applied' => 300,
                    'unit' => 'g',
                    'phi_days' => 7,
                ],
                [
                    'ingredient_id' => $ingMineralOil?->id,
                    'material_name' => 'Dầu khoáng SK Enspray 99EC',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingMineralOil?->canonical_name ?? 'Dầu khoáng (Petroleum Spray Oil)',
                    'resistance_group' => 'IRAC UN',
                    'quantity_applied' => 400,
                    'unit' => 'ml',
                    'phi_days' => 1,
                ],
            ]
        );

        // =========================================================================
        // 3. 3 NHẬT KÝ LUỒNG ĐỎ (RED) — TRÙNG ẢNH SHA-256, LỆCH GPS + TRỄ, SỰ CỐ TANK-MIX
        // =========================================================================
        // Red #1: Trùng mã băm SHA-256 ảnh hiện trường với Mẫu Xanh #1
        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-08',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotB->id,
                'activity_type' => 'CARE',
                'activity_date' => $today,
                'description' => '[ICS Mẫu Đỏ #1] Bấm cỏ sạch gốc & làm thoáng tán (Ảnh hiện trường phát hiện trùng SHA-256 với phiếu khác!).',
                'performed_by' => $farmer1->id,
                'phi_days' => 0,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'SAFE',
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.951850,
                'gps_longitude' => 108.473150,
                'gps_distance_to_edge_meters' => 4.0,
                'attachment_reference' => [$imgGreen1],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgGreen1,
            isDuplicateHash: true,
            duplicateOfLogId: $dupSourceLogId,
            precheck: $precheck,
            policy: $policy,
            precheckContext: $dupSourceHash ? ['duplicate_hashes' => [$dupSourceHash]] : []
        );

        // Red #2: Lệch GPS 185m (> 50m) + Ghi trễ > 48h
        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-09',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotD->id,
                'activity_type' => 'FERTILIZATION',
                'activity_date' => now()->subDays(5)->format('Y-m-d'),
                'description' => '[ICS Mẫu Đỏ #2] Ghi bổ sung bón thúc NPK nhưng GPS ghi tại nhà (lệch 185m) và ghi trễ 5 ngày.',
                'performed_by' => $farmer2->id,
                'material_id' => $matCalMag?->id,
                'quantity_applied' => 3.5,
                'unit' => 'Kg',
                'phi_days' => 0,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'SAFE',
                'is_backdated' => true,
                'is_gps_verified' => false,
                'gps_latitude' => 11.953500,
                'gps_longitude' => 108.475000,
                'gps_distance_to_edge_meters' => 185.4,
                'attachment_reference' => [$imgRedGps],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgRedGps,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy
        );

        // Red #3: Lỡ phun hỗn hợp xung đột Đỏ (Đồng Hydroxide + Nấm đối kháng Trichoderma) + Có Revision v1
        $redIncidentLog = $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-10',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotC->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => $yesterday,
                'description' => '[ICS Mẫu Đỏ #3] Lỡ pha chung Đồng Hydroxide và Trichoderma Bio-VT trên luống 2, đã báo sự cố để kiểm KCS.',
                'performed_by' => $farmer2->id,
                'water_volume_liters' => 120,
                'phi_days' => 7,
                'requires_kcs_lab' => true,
                'revision_count' => 1,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'CRITICAL_CONFLICT',
                'compatibility_warnings' => [
                    [
                        'rule_code' => 'RULE-CHEM-BIO-FUNGICIDE',
                        'severity' => 'CRITICAL_CONFLICT',
                        'pair' => ['Copper Hydroxide', 'Trichoderma harzianum'],
                        'reason' => 'Thuốc trừ nấm gốc Đồng tiêu diệt toàn bộ bào tử nấm đối kháng có ích Trichoderma.',
                        'recommendation' => 'Không được pha chung bình. Vì đã lỡ phun, cần bổ sung cấy lại Trichoderma sau tối thiểu 10 ngày và kiểm định KCS.',
                    ],
                ],
                'conflict_acknowledged_at' => now()->subHours(4),
                'conflict_acknowledgement_note' => 'Đã lỡ pha chung 120L lúc 08h30 sáng khi chưa xem kỹ nhãn, báo cáo trung thực để KCS theo dõi.',
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.952300,
                'gps_longitude' => 108.473450,
                'gps_distance_to_edge_meters' => 6.2,
                'attachment_reference' => [$imgRedConflict],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgRedConflict,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy,
            items: [
                [
                    'ingredient_id' => $ingCopper?->id,
                    'material_name' => 'Champion 77WP (Gốc Đồng Hydroxide)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingCopper?->canonical_name ?? 'Copper Hydroxide',
                    'resistance_group' => $ingCopper?->resistance_group ?? 'FRAC M01',
                    'quantity_applied' => 200,
                    'unit' => 'g',
                    'phi_days' => 7,
                ],
                [
                    'material_id' => $matTricho?->id,
                    'ingredient_id' => $ingTricho?->id,
                    'material_name' => $matTricho?->name ?? 'Trichoderma Bio-VT',
                    'item_type' => 'BIOCONTROL',
                    'active_ingredient' => $ingTricho?->canonical_name ?? 'Trichoderma harzianum',
                    'resistance_group' => 'BMO2',
                    'quantity_applied' => 300,
                    'unit' => 'g',
                    'phi_days' => 0,
                ],
            ]
        );

        if ($redIncidentLog && !FarmingLogRevisionModel::where('farming_log_id', $redIncidentLog->id)->exists()) {
            FarmingLogRevisionModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'farming_log_id' => $redIncidentLog->id,
                'version_no' => 1,
                'snapshot_before' => ['water_volume_liters' => 100, 'description' => 'Phun phòng nấm lá luống 2'],
                'snapshot_after' => ['water_volume_liters' => 120, 'description' => $redIncidentLog->description],
                'diff_summary' => [
                    'water_volume_liters' => ['before' => 100, 'after' => 120],
                    'description' => ['before' => 'Phun phòng nấm lá luống 2', 'after' => $redIncidentLog->description],
                ],
                'rejection_reason' => 'Chưa ghi rõ thể tích bình pha thực tế và xác nhận sự cố.',
                'correction_reason' => 'Đã cập nhật đúng thể tích bình 120L và bổ sung tường trình sự cố.',
                'corrected_by' => $farmer2->id,
                'prev_hash' => str_repeat('0', 64),
                'hash_sha256' => hash('sha256', 'REV-ICS-DEMO-10-V1'),
            ]);
        }

        // =========================================================================
        // 4. 2 NHẬT KÝ BỊ TỪ CHỐI (REJECTED) — HIỆN NGAY Ở MÀN HÌNH NGOÀI ĐỒNG CHO NÔNG DÂN SỬA
        // =========================================================================
        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-11',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotA->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => $yesterday,
                'description' => 'Phun Neem Oil phòng bọ trĩ (cần kiểm tra lại đơn vị liều pha).',
                'performed_by' => $farmer1->id,
                'material_id' => $matNeem?->id,
                'quantity_applied' => 1.5,
                'unit' => 'Lít',
                'water_volume_liters' => 20,
                'phi_days' => 3,
                'status' => 'REJECTED',
                'rejection_reason' => 'Nhập nhầm số lượng 1.5 Lít cho 1 bình 20L (quá liều chuẩn 50 lần!). Bà con vui lòng kiểm tra lại nắp đong, sửa về đúng ml thực tế hoặc Hủy nếu ghi nhầm.',
                'compatibility_status' => 'CAUTION',
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.951820,
                'gps_longitude' => 108.473110,
                'gps_distance_to_edge_meters' => 4.8,
                'attachment_reference' => [$imgRejected1],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgRejected1,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy,
            items: [
                [
                    'material_id' => $matNeem?->id,
                    'ingredient_id' => $ingNeem?->id,
                    'material_name' => $matNeem?->name ?? 'Thuốc BVTV Sinh học Neem Oil 1000EC 1L (Azadirachtin)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingNeem?->canonical_name ?? 'Azadirachtin (Neem)',
                    'resistance_group' => 'IRAC UN',
                    'quantity_applied' => 1.5,
                    'dose_per_tank' => 1.5,
                    'tank_capacity_liters' => 20,
                    'tank_count' => 1,
                    'unit' => 'Lít',
                    'phi_days' => 3,
                ],
            ]
        );

        $this->upsertDemoLog(
            clientUuid: 'ics-demo-2026-12',
            attributes: [
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogVersion?->id,
                'plot_id' => $plotB->id,
                'activity_type' => 'FERTILIZATION',
                'activity_date' => $today,
                'description' => 'Tưới nhỏ giọt bổ sung Kali & Cal-Mag đợt 3.',
                'performed_by' => $farmer1->id,
                'material_id' => $matCalMag?->id,
                'quantity_applied' => 5.0,
                'unit' => 'Kg',
                'ec_solution' => 2.2,
                'ph_solution' => 6.0,
                'phi_days' => 0,
                'status' => 'REJECTED',
                'rejection_reason' => 'Phiếu bị bấm gửi trùng 2 lần lúc sóng yếu và ảnh chụp đồng hồ EC bị mờ. Hãy bấm "Hủy bản ghi nhầm" hoặc sửa lại ghi chú.',
                'compatibility_status' => 'SAFE',
                'is_backdated' => false,
                'is_gps_verified' => true,
                'gps_latitude' => 11.951950,
                'gps_longitude' => 108.473250,
                'gps_distance_to_edge_meters' => 3.9,
                'attachment_reference' => [$imgRejected2],
                'ics_policy_snapshot' => $policy->toArray(),
            ],
            coopId: $coopId,
            imageDataUrl: $imgRejected2,
            isDuplicateHash: false,
            duplicateOfLogId: null,
            precheck: $precheck,
            policy: $policy
        );

        $this->command?->info('Đã seed thành công 12 bản ghi mẫu Hậu kiểm ICS 3 Luồng (4 Xanh, 3 Vàng, 3 Đỏ, 2 Từ chối cho Nông dân sửa).');
    }

    private function findIngredient(string $keyword): ?PesticideActiveIngredientModel
    {
        return PesticideActiveIngredientModel::where('canonical_name', 'like', "%{$keyword}%")->first();
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, array<string, mixed>>  $items
     * @param  array<string, mixed>  $precheckContext
     */
    private function upsertDemoLog(
        string $clientUuid,
        array $attributes,
        string $coopId,
        string $imageDataUrl,
        bool $isDuplicateHash,
        ?string $duplicateOfLogId,
        FarmingLogPrecheckService $precheck,
        mixed $policy,
        array $items = [],
        array $precheckContext = []
    ): FarmingLogModel {
        $existing = FarmingLogModel::where('client_uuid', $clientUuid)->first();
        if ($existing) {
            $this->ensurePhiRecord($existing, $items);

            return $existing;
        }

        $logId = (string) Str::uuid();
        $log = FarmingLogModel::create(array_merge($attributes, [
            'id' => $logId,
            'client_uuid' => $clientUuid,
            'prev_hash' => str_repeat('0', 64),
            'hash_sha256' => hash('sha256', $clientUuid.'|'.$logId),
        ]));

        foreach ($items as $itemData) {
            FarmingLogItemModel::create(array_merge($itemData, [
                'id' => (string) Str::uuid(),
                'farming_log_id' => $log->id,
            ]));
        }

        $binary = $this->decodeDataUrlBinary($imageDataUrl);
        $sha256 = hash('sha256', $binary);

        FarmingLogAttachmentModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'farming_log_id' => $log->id,
            'storage_disk' => 'local',
            'storage_path' => "farming-logs/demo/{$clientUuid}.png",
            'sha256_hash' => $sha256,
            'mime_type' => 'image/png',
            'file_size_bytes' => strlen($binary),
            'attachment_role' => 'FIELD_EVIDENCE',
            'is_duplicate_hash' => $isDuplicateHash,
            'duplicate_of_log_id' => $duplicateOfLogId,
        ]);

        $log->load('items', 'attachments');
        $precheckResult = $precheck->evaluate($log, $policy, array_merge([
            'attachment_count' => 1,
        ], $precheckContext));

        $log->update([
            'ics_risk_tier' => $precheckResult['ics_risk_tier'],
            'precheck_results' => $precheckResult,
        ]);

        $this->ensurePhiRecord($log, $items);

        return $log->fresh(['items', 'attachments']);
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function ensurePhiRecord(FarmingLogModel $log, array $items = []): void
    {
        $phiDays = (int) ($log->phi_days ?? 0);
        if ($phiDays <= 0 || in_array(strtoupper((string) $log->status), ['REJECTED', 'VOIDED'], true)) {
            return;
        }

        $actDate = Carbon::parse($log->activity_date);
        $safetyDate = $actDate->copy()->addDays($phiDays)->format('Y-m-d');
        $materialId = $log->material_id;
        if (!$materialId) {
            foreach ($items as $it) {
                if (!empty($it['material_id'])) {
                    $materialId = $it['material_id'];
                    break;
                }
            }
        }

        PhiCalculationModel::firstOrCreate(
            ['farming_log_id' => $log->id],
            [
                'id' => (string) Str::uuid(),
                'material_id' => $materialId,
                'application_date' => $actDate->format('Y-m-d'),
                'configured_phi_days' => $phiDays,
                'safety_date' => $safetyDate,
                'status' => 'ACTIVE',
                'source_reference' => ['source' => 'FARMING_LOG', 'log_id' => $log->id],
                'created_at' => now(),
            ]
        );

        if ($safetyDate > now()->format('Y-m-d') && $log->plot_id) {
            FarmPlotModel::where('id', $log->plot_id)->update(['status' => 'IN_QUARANTINE']);
        }
    }

    private function decodeDataUrlBinary(string $dataUrl): string
    {
        $pos = strpos($dataUrl, ',');
        if ($pos === false) {
            return $dataUrl;
        }

        return (string) base64_decode(substr($dataUrl, $pos + 1), true);
    }

    /**
     * @param  array{0: int, 1: int, 2: int}  $rgb
     */
    private function makeSamplePngDataUrl(string $label, array $rgb): string
    {
        if (function_exists('imagecreatetruecolor')) {
            $im = imagecreatetruecolor(320, 120);
            $bg = imagecolorallocate($im, $rgb[0], $rgb[1], $rgb[2]);
            $fg = imagecolorallocate($im, 255, 255, 255);
            imagefilledrectangle($im, 0, 0, 320, 120, $bg);
            imagestring($im, 4, 16, 42, substr($label, 0, 34), $fg);
            imagestring($im, 2, 16, 68, 'HTX TAN TIEN - VIETGAP FIELD EVIDENCE', $fg);
            ob_start();
            imagepng($im);
            $bytes = ob_get_clean();
            imagedestroy($im);
            if ($bytes !== false) {
                return 'data:image/png;base64,'.base64_encode($bytes);
            }
        }

        // Pure-PHP uncompressed PNG fallback with distinct text comment per label
        $raw = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', true);

        return 'data:image/png;base64,'.base64_encode((string) $raw.$label);
    }
}
