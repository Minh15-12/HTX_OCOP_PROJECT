<?php

namespace Database\Seeders\Support;

use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

/**
 * Defines realistic Sweet Palermo greenhouse & VietGAP ICS v2 triage scenarios
 * (6 Green, 8 Yellow, 5 Red, 2 Farmer-Rejected, 2 Historical False-Positive Verified).
 */
class IcsDemoScenarioCatalog
{
    /**
     * @param  array<string, mixed>  $ctx
     * @return array<int, array<string, mixed>>
     */
    public static function buildSpecs(array $ctx): array
    {
        /** @var CropSeasonModel $season */
        $season = $ctx['season'];
        /** @var FarmPlotModel $plotA */
        $plotA = $ctx['plotA'];
        /** @var FarmPlotModel $plotB */
        $plotB = $ctx['plotB'];
        /** @var FarmPlotModel $plotC */
        $plotC = $ctx['plotC'];
        /** @var FarmPlotModel $plotD */
        $plotD = $ctx['plotD'];
        /** @var FarmPlotModel $plotNoGis */
        $plotNoGis = $ctx['plotNoGis'];
        /** @var UserModel $farmer1 */
        $farmer1 = $ctx['farmer1'];
        /** @var UserModel $farmer2 */
        $farmer2 = $ctx['farmer2'];
        /** @var UserModel $approver */
        $approver = $ctx['approver'];
        $catalogId = $ctx['catalogVersion']?->id;
        $policyArr = $ctx['policy']->toArray();

        $today = now()->format('Y-m-d');
        $yesterday = now()->subDay()->format('Y-m-d');
        $threeDaysAgo = now()->subDays(3)->format('Y-m-d');
        $sevenDaysAgo = now()->subDays(7)->format('Y-m-d');

        $gpsA = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotA, 'INSIDE', 3.5);
        $gpsB = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotB, 'INSIDE', 4.2);
        $gpsC = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotC, 'INSIDE', 6.4);
        $gpsD = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotD, 'INSIDE', 2.8);
        $gpsEdgeYellow = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotD, 'YELLOW_EDGE', 86.5);
        $gpsEdgeYellowA = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotA, 'YELLOW_EDGE', 82.0);
        $gpsDriftRed = IcsDemoMediaAndGeoHelper::resolvePlotCoordinate($plotD, 'RED_DRIFT', 192.4);

        $imgGreen1 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('01_greenhouse_pruning.jpg', now()->setTime(8, 15));
        $imgGreen2 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('02_ipm_sticky_traps.jpg', now()->setTime(9, 10));
        $imgGreen3 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('03_drip_fertigation_ec_meter.jpg', now()->subDay()->setTime(10, 5));
        $imgGreen4 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('04_biocontrol_orius_leaf.jpg', now()->subDay()->setTime(16, 20));
        $imgGreen5 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('07_harvest_crates_palermo.jpg', now()->setTime(7, 30));
        $imgGreen5Brix = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('11_brix_refractometer_check.jpg', now()->setTime(7, 35));
        $imgGreen6 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('09_land_prep_cocopeat.jpg', now()->subDay()->setTime(14, 10));

        $imgYellow1 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('05_spraying_backpack_tankmix.jpg', now()->setTime(8, 40));
        $imgYellow2 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('06_external_pesticide_packaging.jpg', now()->subDay()->setTime(15, 25));
        $imgYellow3 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('05_spraying_backpack_tankmix.jpg', now()->setTime(9, 45), distinctCropVariant: 12);
        $imgYellow4 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('10_seedling_planting_palermo.jpg', now()->setTime(11, 20));
        $imgYellow5 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('03_drip_fertigation_ec_meter.jpg', now()->subDays(3)->setTime(15, 35), distinctCropVariant: 14);
        $imgYellow6NearDup = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('02_ipm_sticky_traps.jpg', now()->subDays(6)->setTime(10, 0), makeNearDuplicateVariant: true);
        $imgYellow7 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('04_biocontrol_orius_leaf.jpg', now()->setTime(13, 15), distinctCropVariant: 15);
        $imgYellow8 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('05_spraying_backpack_tankmix.jpg', now()->setTime(14, 5), distinctCropVariant: 16);

        $imgRedDrift = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('08_offsite_courtyard_gps_drift.jpg', now()->subDays(7)->setTime(19, 10));
        $imgRedTankA = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('05_spraying_backpack_tankmix.jpg', now()->subDay()->setTime(8, 30), distinctCropVariant: 17);
        $imgRedTankB = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('06_external_pesticide_packaging.jpg', now()->subDay()->setTime(8, 32), distinctCropVariant: 18);
        $imgRedQuota = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('06_external_pesticide_packaging.jpg', now()->setTime(10, 45), distinctCropVariant: 19);

        $imgRej1 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('05_spraying_backpack_tankmix.jpg', now()->subDay()->setTime(16, 15), distinctCropVariant: 20);
        $imgRej2 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('03_drip_fertigation_ec_meter.jpg', now()->setTime(10, 20), distinctCropVariant: 21);

        $imgHist1 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('01_greenhouse_pruning.jpg', now()->subDays(2)->setTime(9, 15), distinctCropVariant: 22);
        $imgHist2 = IcsDemoMediaAndGeoHelper::buildEvidenceDataUrl('03_drip_fertigation_ec_meter.jpg', now()->subDays(3)->setTime(11, 5), distinctCropVariant: 23);

        $matNeem = $ctx['matNeem'];
        $matTricho = $ctx['matTricho'];
        $matCalMag = $ctx['matCalMag'];
        $matOrius = $ctx['matOrius'];
        $matMeta = $ctx['matMeta'];

        $ingNeem = $ctx['ingNeem'];
        $ingMatrine = $ctx['ingMatrine'];
        $ingCopper = $ctx['ingCopper'];
        $ingTricho = $ctx['ingTricho'];
        $ingMancozeb = $ctx['ingMancozeb'];
        $ingMineralOil = $ctx['ingMineralOil'];
        $ingAbamectin = $ctx['ingAbamectin'];

        $base = fn (FarmPlotModel $p, UserModel $u, string $type, string $date, string $desc, array $gps, array $extra = []) => [
            'attributes' => array_merge([
                'crop_season_id' => $season->id,
                'catalog_version_id' => $catalogId,
                'plot_id' => $p->id,
                'activity_type' => $type,
                'activity_date' => $date,
                'client_captured_at' => now()->setTimezone('Asia/Ho_Chi_Minh')->toIso8601String(),
                'description' => $desc,
                'performed_by' => $u->id,
                'phi_days' => 0,
                'status' => 'SUBMITTED',
                'compatibility_status' => 'SAFE',
                'is_backdated' => false,
                'is_gps_verified' => ($gps['distance_m'] !== null && $gps['distance_m'] <= 50),
                'gps_latitude' => $gps['lat'],
                'gps_longitude' => $gps['lng'],
                'gps_distance_to_edge_meters' => $gps['distance_m'],
                'ics_policy_snapshot' => $policyArr,
            ], $extra),
            'images' => [],
            'items' => [],
            'precheck_context' => [],
        ];

        return [
            // === 6 GREEN ===
            array_merge($base($plotA, $farmer1, 'CARE', $today, '[ICS Xanh #1] Tỉa nhánh vô hiệu, quấn dây giữ thân luống 1–4 theo quy trình VietGAP.', $gpsA, [
                'growth_stage' => 'FLOWERING',
                'application_equipment' => 'Kéo cắt tỉa Saboten khử trùng cồn 70°',
            ]), [
                'client_uuid' => 'ics-demo-2026-01',
                'capture_dup_source' => 'EXACT_SHA_SOURCE',
                'images' => [$imgGreen1],
            ]),
            array_merge($base($plotB, $farmer1, 'IPM_SCOUTING', $today, '[ICS Xanh #2] Kiểm tra mật độ bọ trĩ trên 40 bẫy dính vàng/xanh — dưới ngưỡng gây hại.', $gpsB, [
                'pest_target' => 'Bọ trĩ (Thrips palmi)',
                'pest_density' => '2 con/bẫy (Dưới ngưỡng)',
                'growth_stage' => 'FRUIT_SET',
            ]), [
                'client_uuid' => 'ics-demo-2026-02',
                'images' => [$imgGreen2],
            ]),
            array_merge($base($plotC, $farmer2, 'FERTILIZATION', $yesterday, '[ICS Xanh #3] Châm phân nhỏ giọt Haifa Cal-Mag giai đoạn nuôi trái — EC 2.1, pH 6.1.', $gpsC, [
                'material_id' => $matCalMag?->id,
                'material_lot_number' => 'LOT-CALMAG-2612',
                'fertigation_method' => 'DRIP_EMITTER',
                'application_equipment' => 'Hệ thống tưới nhỏ giọt Netafim bù áp',
                'quantity_applied' => 2.5,
                'unit' => 'Kg',
                'ec_solution' => 2.1,
                'ec_drain' => 2.4,
                'ph_solution' => 6.1,
                'water_volume_liters' => 1200,
            ]), [
                'client_uuid' => 'ics-demo-2026-03',
                'images' => [$imgGreen3],
            ]),
            array_merge($base($plotD, $farmer2, 'BIOCONTROL', $yesterday, '[ICS Xanh #4] Thả bổ sung thiên địch bọ xít Orius sauteri kiểm soát bọ trĩ sinh học.', $gpsD, [
                'material_id' => $matOrius?->id,
                'material_lot_number' => 'LOT-ORIUS-2612',
                'biocontrol_agent_name' => 'Orius sauteri',
                'biocontrol_release_rate' => '2 con/m2',
                'quantity_applied' => 2.0,
                'unit' => 'hop_500con',
            ]), [
                'client_uuid' => 'ics-demo-2026-04',
                'images' => [$imgGreen4],
            ]),
            array_merge($base($plotA, $farmer1, 'HARVEST', $today, '[ICS Xanh #5] Thu hoạch lứa 1 ớt chuông Sweet Palermo Đỏ — độ ngọt Brix 8.6°, sạch PHI.', $gpsA, [
                'is_phi_cleared' => true,
                'quantity_applied' => 480,
                'unit' => 'Kg',
                'application_equipment' => 'Sọt nhựa HDPE VietGAP & cân sàn hiệu chuẩn',
            ]), [
                'client_uuid' => 'ics-demo-2026-05',
                'images' => [$imgGreen5, $imgGreen5Brix],
            ]),
            array_merge($base($plotD, $farmer1, 'LAND_PREPARATION', $yesterday, '[ICS Xanh #6] Xử lý giá thể xơ dừa, trải màng phủ và làm luống nhà màng khu D.', $gpsD, [
                'growth_stage' => 'SEEDLING',
                'application_equipment' => 'Cuốc xới & hệ thống tưới xả chát',
            ]), [
                'client_uuid' => 'ics-demo-2026-06',
                'images' => [$imgGreen6],
            ]),

            // === 8 YELLOW ===
            array_merge($base($plotA, $farmer1, 'SPRAYING', $today, '[ICS Vàng #1] Phun phối trộn Tank-Mix 2 hoạt chất sinh học đúng thứ tự W-A-L-E-S.', $gpsA, [
                'water_volume_liters' => 400,
                'application_equipment' => 'Bình phun điện áp lực cao Oshima 20L',
                'material_lot_number' => 'LOT-NEEM-2612',
                'phi_days' => 3,
                'pest_target' => 'Bọ trĩ & Nhện đỏ',
            ]), [
                'client_uuid' => 'ics-demo-2026-07',
                'images' => [$imgYellow1],
                'items' => [
                    [
                        'material_id' => $matNeem?->id,
                        'ingredient_id' => $ingNeem?->id,
                        'material_name' => $matNeem?->name ?? 'Neem Oil 1000EC (Azadirachtin)',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => $ingNeem?->canonical_name ?? 'Azadirachtin (Neem)',
                        'resistance_group' => $ingNeem?->resistance_group ?? 'IRAC UN',
                        'quantity_applied' => 5000,
                        'dose_per_tank' => 250,
                        'tank_capacity_liters' => 20,
                        'tank_count' => 20,
                        'unit' => 'ml',
                        'phi_days' => 3,
                        'material_lot_number' => 'LOT-NEEM-2612',
                    ],
                    [
                        'ingredient_id' => $ingMatrine?->id,
                        'material_name' => 'Matrine 0.5SL (Khổ sâm thảo mộc)',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => $ingMatrine?->canonical_name ?? 'Matrine',
                        'resistance_group' => $ingMatrine?->resistance_group ?? 'IRAC UNB',
                        'quantity_applied' => 1600,
                        'dose_per_tank' => 80,
                        'tank_capacity_liters' => 20,
                        'tank_count' => 20,
                        'unit' => 'ml',
                        'phi_days' => 3,
                        'material_lot_number' => 'LOT-MAT-2612',
                    ],
                ],
            ]),
            array_merge($base($plotB, $farmer1, 'SPRAYING', $yesterday, '[ICS Vàng #2] Nông dân tự mua ngoài đại lý gói GoldMancozeb 80WP (chờ Kỹ sư chuẩn hóa danh mục).', $gpsB, [
                'is_external_purchase' => true,
                'water_volume_liters' => 300,
                'application_equipment' => 'Bình phun đeo vai 20L',
                'phi_days' => 7,
                'pest_target' => 'Thán thư & Đốm lá',
            ]), [
                'client_uuid' => 'ics-demo-2026-08',
                'images' => [$imgYellow2],
                'items' => [[
                    'material_name' => 'GoldMancozeb 80WP (Mua ngoài cửa hàng BVTV)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => 'Mancozeb 80% WP',
                    'resistance_group' => 'FRAC M03',
                    'quantity_applied' => 6200,
                    'dose_per_tank' => 413,
                    'tank_capacity_liters' => 20,
                    'tank_count' => 15,
                    'unit' => 'g',
                    'phi_days' => 7,
                    'is_external_purchase' => true,
                    'is_unknown_material' => true,
                ]],
            ]),
            array_merge($base($plotC, $farmer2, 'SPRAYING', $today, '[ICS Vàng #3] Phối trộn Mancozeb WP + Dầu khoáng SK Enspray (cần kiểm tra Jar Test W-A-L-E-S).', $gpsC, [
                'water_volume_liters' => 400,
                'application_equipment' => 'Hệ thống phun áp lực cố định',
                'material_lot_number' => 'LOT-MCZ-2611',
                'phi_days' => 7,
                'compatibility_status' => 'CAUTION',
                'compatibility_warnings' => [[
                    'rule_code' => 'RULE-CAUTION-WP-EC',
                    'severity' => 'CAUTION',
                    'pair' => ['Mancozeb', 'Dầu khoáng SK Enspray 99EC'],
                    'reason' => 'Dạng bột thấm nước (WP) trộn cùng nhũ dầu (EC) dễ vón cục nếu đổ sai thứ tự.',
                    'recommendation' => 'Pha bột WP vào nửa bình nước trước, khuấy tan hoàn toàn rồi mới thêm dầu khoáng EC (W → E), thử Jar Test 1L.',
                ]],
            ]), [
                'client_uuid' => 'ics-demo-2026-09',
                'images' => [$imgYellow3],
                'items' => [
                    [
                        'ingredient_id' => $ingMancozeb?->id,
                        'material_name' => 'Mancozeb 80WP',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => $ingMancozeb?->canonical_name ?? 'Mancozeb',
                        'resistance_group' => $ingMancozeb?->resistance_group ?? 'FRAC M03',
                        'quantity_applied' => 6500,
                        'unit' => 'g',
                        'phi_days' => 7,
                        'material_lot_number' => 'LOT-MCZ-2611',
                    ],
                    [
                        'ingredient_id' => $ingMineralOil?->id,
                        'material_name' => 'Dầu khoáng SK Enspray 99EC',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => $ingMineralOil?->canonical_name ?? 'Dầu khoáng nông nghiệp (Petroleum Oil)',
                        'resistance_group' => 'IRAC UN',
                        'quantity_applied' => 8500,
                        'unit' => 'ml',
                        'phi_days' => 1,
                        'material_lot_number' => 'LOT-SK-2610',
                    ],
                ],
            ]),
            array_merge($base($plotD, $farmer1, 'PLANTING', $today, '[ICS Vàng #4] Dặm cây giống Sweet Palermo mới cuối luống sát vách tôn nhà màng (GPS nhiễu lệch rìa 86.5m).', $gpsEdgeYellow, [
                'growth_stage' => 'SEEDLING',
                'application_equipment' => 'Khay ươm 84 lỗ & bay trồng giá thể',
            ]), [
                'client_uuid' => 'ics-demo-2026-10',
                'images' => [$imgYellow4],
            ]),
            array_merge($base($plotB, $farmer2, 'FERTILIZATION', $threeDaysAgo, '[ICS Vàng #5] Bón tưới Kali & Cal-Mag cuối buổi chiều (mất sóng 4G tại nhà màng, nay mới đồng bộ lên hệ thống).', $gpsB, [
                'client_captured_at' => now()->subDays(3)->setTime(15, 40)->toIso8601String(),
                'material_id' => $matCalMag?->id,
                'material_lot_number' => 'LOT-CALMAG-2612',
                'fertigation_method' => 'DRIP_EMITTER',
                'application_equipment' => 'Bộ châm phân Venturi',
                'quantity_applied' => 3.0,
                'unit' => 'Kg',
                'ec_solution' => 2.0,
                'ph_solution' => 6.0,
            ]), [
                'client_uuid' => 'ics-demo-2026-11',
                'images' => [$imgYellow5],
            ]),
            array_merge($base($plotC, $farmer1, 'CARE', $today, '[ICS Vàng #6] Kiểm tra bẫy dính và dọn lá rụng khu C (Ảnh chụp bị crop/nén tương đồng cao với ảnh Xanh #2 & EXIF ngày cũ).', $gpsC, [
                'growth_stage' => 'FRUIT_SET',
            ]), [
                'client_uuid' => 'ics-demo-2026-12',
                'images' => [$imgYellow6NearDup],
            ]),
            array_merge($base($plotNoGis, $farmer2, 'SPRAYING', $today, '[ICS Vàng #7] Phun chế phẩm sinh học khu mở rộng mới (Thửa chưa đo đa giác WebGIS — GPS ở trạng thái UNVERIFIABLE).', [
                'lat' => 11.951200,
                'lng' => 108.472200,
                'distance_m' => null,
            ], [
                'water_volume_liters' => 160,
                'application_equipment' => 'Bình phun điện Oshima 20L',
                'phi_days' => 3,
                'pest_target' => 'Rệp muội',
            ]), [
                'client_uuid' => 'ics-demo-2026-13',
                'images' => [$imgYellow7],
                'items' => [[
                    'material_id' => $matNeem?->id,
                    'ingredient_id' => $ingNeem?->id,
                    'material_name' => $matNeem?->name ?? 'Neem Oil 1000EC (Azadirachtin)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingNeem?->canonical_name ?? 'Azadirachtin (Neem)',
                    'resistance_group' => 'IRAC UN',
                    'quantity_applied' => 1650,
                    'unit' => 'ml',
                    'phi_days' => 3,
                    'material_lot_number' => 'LOT-NEEM-2612',
                ]],
            ]),
            array_merge($base($plotD, $farmer1, 'SPRAYING', $today, '[ICS Vàng #8] Phun Abamectin đặc trị nhện đỏ — liều 1650 ml trên 3.5 ha (vượt 1.57x ngưỡng nhãn + thiếu mã lô).', $gpsD, [
                'water_volume_liters' => 350,
                'application_equipment' => 'Bình phun áp lực 20L',
                'phi_days' => 7,
                'pest_target' => 'Nhện đỏ hai chấm',
            ]), [
                'client_uuid' => 'ics-demo-2026-14',
                'images' => [$imgYellow8],
                'items' => [[
                    'ingredient_id' => $ingAbamectin?->id,
                    'material_name' => 'Abamectin 1.8EC',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingAbamectin?->canonical_name ?? 'Abamectin',
                    'resistance_group' => 'IRAC 6',
                    'quantity_applied' => 1650,
                    'unit' => 'ml',
                    'phi_days' => 7,
                ]],
            ]),

            // === 5 RED ===
            array_merge($base($plotB, $farmer1, 'CARE', $today, '[ICS Đỏ #1] Bấm cỏ sạch gốc & làm thoáng tán (Phát hiện trùng khít SHA-256 ảnh hiện trường với ICS Xanh #1!).', $gpsB), [
                'client_uuid' => 'ics-demo-2026-15',
                'use_exact_dup_source' => true,
            ]),
            array_merge($base($plotD, $farmer2, 'FERTILIZATION', $sevenDaysAgo, '[ICS Đỏ #2] Ghi bổ sung bón thúc NPK nhưng đứng tại sân nhà (lệch GPS 192.4m) và ghi lùi 7 ngày.', $gpsDriftRed, [
                'client_captured_at' => null,
                'material_id' => $matCalMag?->id,
                'material_lot_number' => 'LOT-CALMAG-2612',
                'quantity_applied' => 4.0,
                'unit' => 'Kg',
                'is_backdated' => true,
            ]), [
                'client_uuid' => 'ics-demo-2026-16',
                'images' => [$imgRedDrift],
            ]),
            array_merge($base($plotC, $farmer2, 'SPRAYING', $yesterday, '[ICS Đỏ #3] Lỡ pha chung Đồng Hydroxide và Trichoderma Bio-VT trên luống 2 — báo sự cố KCS & có bản sửa v1.', $gpsC, [
                'water_volume_liters' => 120,
                'application_equipment' => 'Bình phun 20L x 6 bình',
                'phi_days' => 7,
                'requires_kcs_lab' => true,
                'revision_count' => 1,
                'compatibility_status' => 'CRITICAL_CONFLICT',
                'compatibility_warnings' => [[
                    'rule_code' => 'RULE-CHEM-BIO-FUNGICIDE',
                    'severity' => 'CRITICAL_CONFLICT',
                    'pair' => ['Copper Hydroxide', 'Trichoderma harzianum'],
                    'reason' => 'Thuốc trừ nấm gốc Đồng tiêu diệt toàn bộ bào tử nấm đối kháng có ích Trichoderma.',
                    'recommendation' => 'Không được pha chung bình. Cần bổ sung cấy lại Trichoderma sau tối thiểu 10 ngày và kiểm định KCS.',
                ]],
                'conflict_acknowledged_at' => now()->subHours(4),
                'conflict_acknowledgement_note' => 'Đã lỡ pha chung 120L lúc 08h30 sáng khi chưa xem kỹ nhãn, báo cáo trung thực để KCS theo dõi.',
            ]), [
                'client_uuid' => 'ics-demo-2026-17',
                'images' => [$imgRedTankA, $imgRedTankB],
                'create_revision_v1' => true,
                'items' => [
                    [
                        'ingredient_id' => $ingCopper?->id,
                        'material_name' => 'Champion 77WP (Gốc Đồng Hydroxide)',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => $ingCopper?->canonical_name ?? 'Copper Hydroxide / Copper Oxychloride (Gốc Đồng)',
                        'resistance_group' => $ingCopper?->resistance_group ?? 'FRAC M01',
                        'quantity_applied' => 6500,
                        'unit' => 'g',
                        'phi_days' => 7,
                        'material_lot_number' => 'LOT-CU-2610',
                    ],
                    [
                        'material_id' => $matTricho?->id,
                        'ingredient_id' => $ingTricho?->id,
                        'material_name' => $matTricho?->name ?? 'Trichoderma Bio-VT',
                        'item_type' => 'BIOCONTROL',
                        'active_ingredient' => $ingTricho?->canonical_name ?? 'Trichoderma harzianum',
                        'resistance_group' => 'BMO2',
                        'quantity_applied' => 3500,
                        'unit' => 'g',
                        'phi_days' => 0,
                        'material_lot_number' => 'LOT-TRICHO-2612',
                    ],
                ],
            ]),
            array_merge($base($plotA, $farmer1, 'SPRAYING', $today, '[ICS Đỏ #4] Phun nấm Metarhizium 2600g trong khi kho HTX chỉ mới xuất 1 gói 1kg (1000g — vượt 2.6x hạn mức xuất kho!).', $gpsA, [
                'water_volume_liters' => 240,
                'application_equipment' => 'Bình phun điện Oshima 20L',
                'material_lot_number' => 'LOT-META-2612',
                'phi_days' => 3,
            ]), [
                'client_uuid' => 'ics-demo-2026-18',
                'images' => [$imgRedQuota],
                'items' => [[
                    'material_id' => $matMeta?->id,
                    'material_name' => $matMeta?->name ?? 'Nấm ba màu sinh học Metarhizium (1kg)',
                    'item_type' => 'BIOCONTROL',
                    'active_ingredient' => 'Beauveria bassiana & Metarhizium',
                    'resistance_group' => 'BMO3',
                    'quantity_applied' => 2600,
                    'unit' => 'g',
                    'phi_days' => 3,
                    'material_lot_number' => 'LOT-META-2612',
                ]],
            ]),
            array_merge($base($plotB, $farmer2, 'SPRAYING', $today, '[ICS Đỏ #5] Phun thuốc phòng sâu xanh nhưng không chụp ảnh hiện trường và tắt định vị GPS thực địa.', [
                'lat' => null,
                'lng' => null,
                'distance_m' => null,
            ], [
                'phi_days' => 5,
            ]), [
                'client_uuid' => 'ics-demo-2026-19',
                'images' => [],
                'items' => [[
                    'material_id' => $matNeem?->id,
                    'ingredient_id' => $ingNeem?->id,
                    'material_name' => $matNeem?->name ?? 'Neem Oil 1000EC (Azadirachtin)',
                    'item_type' => 'PESTICIDE',
                    'active_ingredient' => $ingNeem?->canonical_name ?? 'Azadirachtin (Neem)',
                    'resistance_group' => 'IRAC UN',
                    'quantity_applied' => 5000,
                    'unit' => 'ml',
                    'phi_days' => 5,
                ]],
            ]),

            // === 2 REJECTED (FARMER FIELD INBOX) ===
            array_merge($base($plotA, $farmer1, 'SPRAYING', $yesterday, 'Phun Neem Oil phòng bọ trĩ (nhập nhầm 1.5 Lít cho bình 20L).', $gpsA, [
                'material_id' => $matNeem?->id,
                'quantity_applied' => 1.5,
                'unit' => 'Lít',
                'water_volume_liters' => 20,
                'phi_days' => 3,
                'status' => 'REJECTED',
                'rejection_reason' => 'Nhập nhầm số lượng 1.5 Lít cho 1 bình 20L (quá liều chuẩn 50 lần!). Vui lòng kiểm tra nắp đong và sửa lại đúng ml.',
            ]), [
                'client_uuid' => 'ics-demo-2026-20',
                'images' => [$imgRej1],
            ]),
            array_merge($base($plotB, $farmer1, 'FERTILIZATION', $today, 'Tưới nhỏ giọt bổ sung Kali & Cal-Mag đợt 3.', $gpsB, [
                'material_id' => $matCalMag?->id,
                'quantity_applied' => 5.0,
                'unit' => 'Kg',
                'ec_solution' => 2.2,
                'ph_solution' => 6.0,
                'status' => 'REJECTED',
                'rejection_reason' => 'Phiếu bị bấm gửi trùng 2 lần lúc sóng yếu và ảnh chụp đồng hồ EC bị mờ. Hãy bấm "Hủy bản ghi nhầm" hoặc cập nhật ảnh mới.',
            ]), [
                'client_uuid' => 'ics-demo-2026-21',
                'images' => [$imgRej2],
            ]),

            // === 2 HISTORICAL VERIFIED WITH FALSE-POSITIVE DISMISSAL (STATS) ===
            array_merge($base($plotA, $farmer1, 'CARE', now()->subDays(2)->format('Y-m-d'), '[Đã duyệt] Quấn ngọn đợt 2 — Kỹ sư xác nhận GPS lệch mái nhà màng là cảnh báo giả.', $gpsEdgeYellowA, [
                'status' => 'VERIFIED',
                'verified_by' => $approver->id,
                'verified_at' => now()->subDay(),
                'ics_review_metadata' => [
                    'dismissed_checks' => ['gps_boundary'],
                    'review_mode' => 'SINGLE_SCREEN_INLINE',
                    'notes' => 'Xác nhận trực tiếp tại luống A2 — mái tôn phản xạ GPS.',
                ],
            ]), [
                'client_uuid' => 'ics-demo-2026-22',
                'created_at_override' => now()->subDays(2),
                'images' => [$imgHist1],
            ]),
            array_merge($base($plotB, $farmer2, 'FERTILIZATION', now()->subDays(3)->format('Y-m-d'), '[Đã duyệt] Bón dinh dưỡng nhỏ giọt — Kỹ sư xác nhận EXIF lệch ngày do máy chưa cập nhật giờ.', $gpsEdgeYellowA, [
                'client_captured_at' => now()->subDays(3)->setTime(14, 0)->toIso8601String(),
                'status' => 'VERIFIED',
                'verified_by' => $approver->id,
                'verified_at' => now()->subDays(2),
                'material_id' => $matCalMag?->id,
                'material_lot_number' => 'LOT-CALMAG-2612',
                'quantity_applied' => 2.0,
                'unit' => 'Kg',
                'ics_review_metadata' => [
                    'dismissed_checks' => ['gps_boundary', 'photo_evidence'],
                    'review_mode' => 'SINGLE_SCREEN_INLINE',
                    'notes' => 'Đã kiểm tra sổ thực địa, đồng ý bỏ qua cảnh báo GPS & EXIF.',
                ],
            ]), [
                'client_uuid' => 'ics-demo-2026-23',
                'created_at_override' => now()->subDays(3),
                'images' => [$imgHist2],
            ]),
        ];
    }
}
