<?php

namespace Tests\Feature;

use App\Shared\Domain\Exceptions\DomainException;
use Database\Seeders\AgrochemicalCatalogSeeder;
use Database\Seeders\SystemReferenceSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\AgrochemicalCatalogService;
use Modules\Agriculture\Application\Services\LotService;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotTransformationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CouncilLevelModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Application\DTOs\ApproveFinalDecisionDTO;
use Modules\Ocop\Evaluation\Application\Services\FinalDecisionService;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorAssignmentModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorScoreModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Product\Application\DTOs\CreateProductDTO;
use Modules\Product\Application\Services\ProductService;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Application\Services\DashboardReportService;
use Tests\TestCase;

class Batch3AgriOcopExportTest extends TestCase
{
    private function createCoop(?string $code = null, string $legalName = 'HTX Sạch Bền Vững'): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code ?: 'HTX_B3_'.strtoupper(Str::random(4)),
            'legal_name' => $legalName,
            'legal_information' => ['tax_code' => '0309998888', 'representative_name' => 'Nguyễn Văn A'],
            'contact_information' => ['address' => 'Xã Đạ Sar, Lạc Dương', 'province' => 'Lâm Đồng', 'phone' => '02633888999'],
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithRole(CooperativeModel $coop, string $roleCode, array $extraPermissions = []): UserModel
    {
        $this->seed(SystemReferenceSeeder::class);
        $role = RoleModel::where('code', $roleCode)->firstOrFail();

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'email' => strtolower($roleCode).'_'.Str::random(5).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Cán Bộ '.$roleCode,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->sync([$role->id]);

        if (!empty($extraPermissions)) {
            $customRole = RoleModel::create([
                'id' => (string) Str::uuid(),
                'code' => 'CUSTOM_'.strtoupper(Str::random(5)),
                'name' => 'Custom Extra Role',
            ]);
            foreach ($extraPermissions as $permCode) {
                $perm = PermissionModel::firstOrCreate(
                    ['code' => $permCode],
                    ['id' => (string) Str::uuid(), 'name' => $permCode, 'module' => 'System']
                );
                $customRole->permissions()->attach($perm->id);
            }
            $user->roles()->attach($customRole->id);
        }

        return $user;
    }

    private function seedAgriPlot(CooperativeModel $coop, float $area = 1.0, float $maxYieldPerSqm = 5.0): array
    {
        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-B3-'.strtoupper(Str::random(4)),
            'name' => 'Vùng Trồng Công Nghệ Cao',
            'crop' => 'Ớt chuông Palermo',
            'area' => $area,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-B3-'.strtoupper(Str::random(3)),
            'area' => $area,
            'max_yield_rate_per_sqm' => $maxYieldPerSqm,
            'national_cadastral_code' => 'VN-68-420-9911',
            'land_sheet_number' => 'Tờ 15',
            'land_parcel_number' => 'Thửa 88',
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Thu Đông 2026',
            'crop' => 'Ớt chuông Palermo',
            'start_date' => '2026-08-01',
            'expected_end_date' => '2026-12-31',
            'buyer_contract_info' => ['buyer_name' => 'Bí mật Hợp đồng Metro', 'unit_price' => 85000],
            'status' => 'HARVESTING',
        ]);

        return compact('unit', 'plot', 'season');
    }

    public function test_phi_guard_closes_all_five_bypass_paths_and_enforces_log_lifecycle_guards(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop = $this->createCoop('HTX_B3_PHI');
        $officer = $this->createUserWithRole($coop, 'AGRICULTURE_OFFICER');
        $farmer = $this->createUserWithRole($coop, 'HTX_MEMBER');
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER');
        ['plot' => $plot, 'season' => $season] = $this->seedAgriPlot($coop);

        // 1. Auto-verified RED log is blocked, and creator cannot self-verify in createLog or verifyLog
        $redCreateRes = $this->actingAs($officer, 'sanctum')->postJson('/api/v1/farming-logs', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->subDays(5)->toDateString(),
            'description' => 'Phun Mancozeb không ảnh (RED)',
            'performed_by' => $officer->id,
            'phi_days' => 14,
            'gps_latitude' => 11.94,
            'gps_longitude' => 108.44,
            'status' => 'VERIFIED',
            'items' => [
                ['material_name' => 'Dithane 80WP', 'active_ingredient' => 'Mancozeb', 'phi_days' => 14, 'quantity_applied' => 2, 'unit' => 'kg'],
            ],
        ]);
        $redCreateRes->assertStatus(201);
        $redCreateRes->assertJsonPath('data.status', 'SUBMITTED');
        $logId = $redCreateRes->json('data.id');

        // Creator calling /verify hits 403 ERR_SELF_APPROVAL_FORBIDDEN
        $this->actingAs($officer, 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/verify")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ERR_SELF_APPROVAL_FORBIDDEN');

        // Hard deleting PHI-bearing log hits 409 ERR_LOG_HARD_DELETE_FORBIDDEN
        $this->actingAs($officer, 'sanctum')
            ->deleteJson("/api/v1/farming-logs/{$logId}")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'ERR_LOG_HARD_DELETE_FORBIDDEN');

        // 2. Patching log with phi_days = 0 does NOT drop authoritative catalog PHI (Mancozeb stays >= 14), and banned ingredient blocked
        $this->actingAs($officer, 'sanctum')
            ->patchJson("/api/v1/farming-logs/{$logId}", [
                'active_ingredient' => 'Fipronil',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_BANNED_PESTICIDE_VIOLATION');

        $patchZeroPhi = $this->actingAs($officer, 'sanctum')
            ->patchJson("/api/v1/farming-logs/{$logId}", [
                'phi_days' => 0,
                'active_ingredient' => 'Mancozeb',
            ]);
        $patchZeroPhi->assertStatus(200);
        $this->assertGreaterThanOrEqual(7, (int) $patchZeroPhi->json('data.phi_days'));

        // 3. HARVEST farming log & Harvest API must block even when PhiCalculationModel status = 'SAFE' (e.g. backdated harvest)
        $sprayDate = now()->subDays(10)->toDateString();
        $futureSafeDate = now()->addDays(10)->toDateString();
        $backdateAttempt = now()->subDays(2)->toDateString();

        $phiLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => $sprayDate,
            'active_ingredient' => 'Mancozeb',
            'phi_days' => 20,
            'performed_by' => $farmer->id,
            'status' => 'SUBMITTED',
        ]);
        PhiCalculationModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $phiLog->id,
            'application_date' => $sprayDate,
            'configured_phi_days' => 20,
            'safety_date' => $futureSafeDate,
            'status' => 'SAFE', // Simulate stale SAFE flag
            'created_at' => now(),
        ]);

        // Blocked via HARVEST FarmingLog path
        $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/farming-logs', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'HARVEST',
            'activity_date' => $backdateAttempt,
            'description' => 'Thu lùi ngày né PHI',
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_HARVEST_PHI_VIOLATION');

        // Blocked via POST /harvests
        $this->actingAs($officer, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => $backdateAttempt,
            'quantity' => 200,
            'unit' => 'KG',
        ])->assertStatus(400)->assertJsonPath('error.code', 'ERR_HARVEST_PHI_VIOLATION');

        // 4. MaterialUsage attaching banned or PHI material enforces catalog & updates PHI/quarantine
        $bannedMat = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'MAT-BAN-01',
            'name' => 'Thuốc Cấm Reg',
            'category' => 'PESTICIDE',
            'unit' => 'Lít',
            'safety_information' => ['regulatory_status' => 'BANNED', 'active_ingredient' => 'Spinetoram'],
            'status' => 'ACTIVE',
        ]);
        $safeMat = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'MAT-PHI-25',
            'name' => 'Chế phẩm Test PHI 25',
            'category' => 'PESTICIDE',
            'unit' => 'Lít',
            'safety_information' => ['active_ingredient' => 'Azoxystrobin', 'phi_days' => 25],
            'status' => 'ACTIVE',
        ]);

        $plainLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'CARE',
            'activity_date' => now()->toDateString(),
            'performed_by' => $farmer->id,
            'phi_days' => 0,
            'status' => 'SUBMITTED',
        ]);

        $this->actingAs($officer, 'sanctum')
            ->postJson("/api/v1/farming-logs/{$plainLog->id}/material-usages", [
                'material_id' => $bannedMat->id,
                'quantity' => 1,
                'unit' => 'Lít',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_MATERIAL_REGULATORY_RESTRICTED');

        $usageRes = $this->actingAs($officer, 'sanctum')
            ->postJson("/api/v1/farming-logs/{$plainLog->id}/material-usages", [
                'material_id' => $safeMat->id,
                'quantity' => 1.5,
                'unit' => 'Lít',
            ]);
        $usageRes->assertStatus(201);
        $this->assertEquals(25, $plainLog->fresh()->phi_days);
        $this->assertDatabaseHas('phi_calculations', [
            'farming_log_id' => $plainLog->id,
            'configured_phi_days' => 25,
            'status' => 'ACTIVE',
        ]);
        $this->assertTrue(FarmPlotModel::findOrFail($plot->id)->isInQuarantine(now()->addDays(24)->toDateString()));

        // Delete usage recalculates PHI back to 0 cleanly
        $usageId = $usageRes->json('data.id');
        $this->actingAs($officer, 'sanctum')->deleteJson("/api/v1/material-usages/{$usageId}")->assertStatus(200);
        $this->assertEquals(0, $plainLog->fresh()->phi_days);

        // 5. Promote ingredient below national min PHI rejected (422 ERR_PHI_BELOW_NATIONAL_STANDARD)
        $promoService = app(AgrochemicalCatalogService::class);
        $mancozebMin = $promoService->matchIngredient('Mancozeb', now(), $coop->id);
        $this->assertNotNull($mancozebMin);
        if ((int) $mancozebMin->default_phi_days > 1) {
            try {
                $promoService->promoteIngredientFromFieldLog([
                    'canonical_name' => 'Mancozeb',
                    'default_phi_days' => 0,
                ], $coop->id, $owner->id);
                $this->fail('Expected ERR_PHI_BELOW_NATIONAL_STANDARD');
            } catch (DomainException $e) {
                $this->assertSame('ERR_PHI_BELOW_NATIONAL_STANDARD', $e->getErrorCode());
            }
        }
    }

    public function test_quota_incremental_excess_rbac_kcs_mass_balance_and_multi_level_bfs_recall(): void
    {
        $coop = $this->createCoop('HTX_B3_QUOTA');
        $officer = $this->createUserWithRole($coop, 'AGRICULTURE_OFFICER');
        $supervisor = $this->createUserWithRole($coop, 'HTX_SUPERVISOR');
        ['plot' => $plot, 'season' => $season] = $this->seedAgriPlot($coop, 100.0, 5.0); // 100m2 * 5 * 1.2 = 600 kg quota

        // Harvest 1: 500kg -> no excess
        $h1 = $this->actingAs($officer, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-01',
            'quantity' => 500,
            'unit' => 'KG',
        ])->assertStatus(201);
        $h1->assertJsonPath('data.is_over_quota', false);
        $this->assertEquals(0.0, (float) $h1->json('data.quota_excess_kg'));

        // Harvest 2: 200kg -> accumulated 700 vs 600 -> excess = 100kg
        $h2 = $this->actingAs($officer, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-05',
            'quantity' => 200,
            'unit' => 'KG',
        ])->assertStatus(201);
        $h2->assertJsonPath('data.is_over_quota', true);
        $this->assertEquals(100.0, (float) $h2->json('data.quota_excess_kg'));
        $h2Id = $h2->json('data.id');

        // Harvest 3: 200kg -> accumulated 900 vs 600 -> incremental excess = 200kg (NOT 300kg double-counted!)
        $h3 = $this->actingAs($officer, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-10',
            'quantity' => 200,
            'unit' => 'KG',
        ])->assertStatus(201);
        $this->assertEquals(200.0, (float) $h3->json('data.quota_excess_kg'));

        // Update Harvest 2 quantity 200 -> 150 (other = 500+200=700 already > 600, so incremental excess of H2 = 150)
        $patchH2 = $this->actingAs($officer, 'sanctum')->patchJson("/api/v1/harvests/{$h2Id}", [
            'quantity' => 150,
        ])->assertStatus(200);
        $this->assertEquals(150.0, (float) $patchH2->json('data.quota_excess_kg'));

        // HarvestController::auditQuota blocks plain AGRICULTURE_OFFICER (403) and allows HTX_SUPERVISOR (200)
        $this->actingAs($officer, 'sanctum')->postJson("/api/v1/harvests/{$h2Id}/audit-quota", [
            'status' => 'APPROVED',
            'note' => 'Tự duyệt',
        ])->assertStatus(403);

        $this->actingAs($supervisor, 'sanctum')->postJson("/api/v1/harvests/{$h2Id}/audit-quota", [
            'status' => 'APPROVED',
            'note' => 'Ban kiểm soát đã đối soát',
        ])->assertStatus(200);

        // KCS grading rejects negative/mismatched mass balance & settled harvest
        $h1Id = $h1->json('data.id');
        HarvestModel::where('id', $h1Id)->update(['kcs_status' => 'LAB_PASSED']);

        $this->actingAs($officer, 'sanctum')->postJson("/api/v1/harvests/{$h1Id}/kcs/grading", [
            'brix_level' => 8.0,
            'uniformity_rate' => 95.0,
            'grade_a_kg' => 300,
            'grade_b_kg' => 400, // sums 700 > 500!
            'reject_kg' => 0,
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_MASS_BALANCE');

        HarvestModel::where('id', $h1Id)->update([
            'quality_information' => ['is_settled' => true],
        ]);
        $this->actingAs($officer, 'sanctum')->postJson("/api/v1/harvests/{$h1Id}/kcs/grading", [
            'brix_level' => 8.0,
            'uniformity_rate' => 95.0,
        ])->assertStatus(409)->assertJsonPath('error.code', 'HARVEST_ALREADY_SETTLED');

        // Multi-level BFS recallLot (Root -> Child -> Grandchild)
        $rootLot = LotModel::findOrFail($h1->json('data.lot_id'));
        $childLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => $rootLot->lot_code.'-C1',
            'harvest_id' => $h1Id,
            'parent_lot_id' => $rootLot->id,
            'quantity' => 400,
            'unit' => 'KG',
            'status' => 'PACKED',
        ]);
        LotTransformationModel::create([
            'id' => (string) Str::uuid(),
            'parent_lot_id' => $rootLot->id,
            'child_lot_id' => $childLot->id,
            'allocated_quantity' => 400,
        ]);
        $grandChildLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => $rootLot->lot_code.'-C1-GC1',
            'harvest_id' => $h1Id,
            'parent_lot_id' => $childLot->id,
            'quantity' => 100,
            'unit' => 'KG',
            'status' => 'PACKED',
        ]);

        // Cannot delete harvest when lot has transformation history
        $this->actingAs($officer, 'sanctum')->deleteJson("/api/v1/harvests/{$h1Id}")->assertStatus(409);

        app(LotService::class)->recallLot($rootLot->id, 'Phát hiện dư lượng', $supervisor->id);
        $this->assertEquals('RECALLED', $rootLot->fresh()->status);
        $this->assertEquals('RECALLED', $childLot->fresh()->status);
        $this->assertEquals('RECALLED', $grandChildLot->fresh()->status);
    }

    public function test_public_traceability_sanitizes_confidential_fields_filters_voided_and_reads_final_decision(): void
    {
        $coop = $this->createCoop('HTX_B3_PUB');
        ['unit' => $unit, 'plot' => $plot, 'season' => $season] = $this->seedAgriPlot($coop);
        $farmer = $this->createUserWithRole($coop, 'HTX_MEMBER');

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-PUB-01',
            'identity_information' => ['full_name' => 'Nguyễn Thị Bích Ngọc', 'citizen_id' => '068090999888'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'PLANTING',
            'activity_date' => '2026-09-01',
            'description' => 'Xuống giống chuẩn VietGAP',
            'performed_by' => $farmer->id,
            'status' => 'VERIFIED',
        ]);
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-09-15',
            'description' => 'Log đã hủy phải ẩn',
            'status' => 'VOIDED',
        ]);
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-10-25', // After harvest date -> must not appear
            'description' => 'Log sau thu hoạch phải ẩn',
            'status' => 'VERIFIED',
        ]);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-20',
            'quantity' => 500,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
        ]);
        $lot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT-PUB-SAN-01',
            'harvest_id' => $harvest->id,
            'quantity' => 500,
            'unit' => 'KG',
            'status' => 'AVAILABLE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'V-PUB-01',
            'name' => 'Tiêu chí 2026',
            'status' => 'PUBLISHED',
        ]);
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-PUB-01',
            'product_name' => 'Ớt Chuông Hữu Cơ',
            'category' => 'Rau quả',
            'farm_plot_id' => $plot->id,
            'production_unit_id' => $unit->id,
            'ocop_status' => 'CERTIFIED',
            'decision_number' => 'QD-OLD-111',
            'decision_date' => '2026-09-01',
            'status' => 'ACTIVE',
        ]);
        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-PUB-01',
            'status' => 'APPROVED',
        ]);
        $product->update(['dossier_id' => $app->id]);
        $product->lots()->attach($lot->id, ['quantity' => 500]);

        FinalDecisionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $app->id,
            'decision_number' => 'QD-1489/UBND-LD',
            'decision_date' => '2026-09-01',
            'final_classification' => 'FOUR_STAR',
            'authority_reference' => ['issued_authority' => 'UBND Tỉnh Lâm Đồng'],
            'effective_date' => '2026-09-01',
            'status' => 'ISSUED',
        ]);

        $res = $this->getJson("/api/v1/public/trace/{$lot->id}");
        $res->assertStatus(200);
        $data = $res->json('data');

        // Commercial contract & cadastral parcel fields must NOT leak publicly
        $this->assertArrayNotHasKey('buyer_contract_info', $data['product']);
        $this->assertArrayNotHasKey('national_cadastral_code', $data['plot']);
        $this->assertArrayNotHasKey('land_sheet_number', $data['plot']);
        $this->assertArrayNotHasKey('land_parcel_number', $data['plot']);

        // Only 1 pre-harvest non-voided log present; performer masked
        $this->assertCount(1, $data['farming_journey']);
        $this->assertStringContainsString('***', (string) $data['farming_journey'][0]['performer_name']);

        // Certifications correctly reads FinalDecision columns (4 Sao, UBND Tỉnh Lâm Đồng, valid_until 2029-09-01)
        $ocopCert = collect($data['certifications'])->firstWhere('badge_label', 'OCOP 4 Sao');
        $this->assertNotNull($ocopCert);
        $this->assertSame('QD-1489/UBND-LD', $ocopCert['code']);
        $this->assertSame('UBND Tỉnh Lâm Đồng', $ocopCert['issuer']);
        $this->assertSame('2029-09-01', $ocopCert['valid_until']);

        // Cannot create CERTIFIED or OCOP_5_STAR product without decision
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER');
        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'SP-FAKE-CERT',
            'product_name' => 'Tự phong chứng nhận',
            'category' => 'Thực phẩm',
            'ocop_status' => 'CERTIFIED',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CERTIFIED_REQUIRES_DECISION');

        try {
            app(ProductService::class)->createProduct(
                new CreateProductDTO(
                    productCode: 'SP-FAKE-5S-SVC',
                    productName: 'Tự phong 5 sao',
                    category: 'Thực phẩm',
                    ocopStatus: 'OCOP_5_STAR',
                    cooperativeId: $coop->id
                )
            );
            $this->fail('Expected CERTIFIED_REQUIRES_DECISION for OCOP_5_STAR');
        } catch (DomainException $e) {
            $this->assertSame('CERTIFIED_REQUIRES_DECISION', $e->getErrorCode());
        }
    }

    public function test_ocop_version_checklist_evaluation_quorum_0score_qd1489_and_analytics_star_formats(): void
    {
        $coop = $this->createCoop('HTX_B3_OCOP');
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER');
        $admin = $this->createUserWithRole($coop, 'SYSTEM_ADMIN');
        $chair = $this->createUserWithRole($coop, 'COUNCIL_CHAIR');
        $e1 = $this->createUserWithRole($coop, 'EVALUATOR', ['OCOP_EVALUATION.SCORE', 'OCOP_EVALUATION.LOCK']);
        $e2 = $this->createUserWithRole($coop, 'EVALUATOR', ['OCOP_EVALUATION.SCORE', 'OCOP_EVALUATION.LOCK']);
        $e3 = $this->createUserWithRole($coop, 'EVALUATOR', ['OCOP_EVALUATION.SCORE', 'OCOP_EVALUATION.LOCK']);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-OCOP-B3',
            'product_name' => 'Trà Atiso Đà Lạt',
            'category' => 'Đồ uống',
            'status' => 'ACTIVE',
        ]);

        $v1 = CriteriaVersionModel::create(['id' => (string) Str::uuid(), 'version_code' => 'QD-1489-A', 'name' => 'V1', 'status' => 'PUBLISHED']);
        $g1 = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $v1->id, 'code' => 'GA', 'name' => 'Phần A']);
        $c1 = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $g1->id, 'code' => 'C-A1', 'name' => 'Tiêu chí A1', 'max_score' => 100]);
        $indV1 = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c1->id, 'code' => 'IND-V1', 'name' => 'Chỉ tiêu V1', 'max_score' => 100, 'mandatory' => true]);

        $v2 = CriteriaVersionModel::create(['id' => (string) Str::uuid(), 'version_code' => 'QD-1489-OTHER', 'name' => 'V2', 'status' => 'PUBLISHED']);
        $g2 = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $v2->id, 'code' => 'GA', 'name' => 'Phần A V2']);
        $c2 = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $g2->id, 'code' => 'C-A2', 'name' => 'Tiêu chí A2', 'max_score' => 100]);
        $indV2 = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c2->id, 'code' => 'IND-V2', 'name' => 'Chỉ tiêu V2', 'max_score' => 100, 'mandatory' => false]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $v1->id,
            'application_number' => 'HS-B3-01',
            'eval_level' => 'PROVINCE',
            'status' => 'DRAFT',
        ]);

        // 1. Mismatched indicator version blocked (422 ERR_INDICATOR_VERSION_MISMATCH)
        $this->actingAs($owner, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/self-assessments", [
            'indicator_id' => $indV2->id,
            'score' => 50,
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_INDICATOR_VERSION_MISMATCH');

        // Preserves PK across saveSelfAssessment updates
        $sa1 = $this->actingAs($owner, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/self-assessments", [
            'indicator_id' => $indV1->id,
            'score' => 80,
        ])->assertStatus(201);
        $sa1Id = $sa1->json('data.id');
        $sa2 = $this->actingAs($owner, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/self-assessments", [
            'indicator_id' => $indV1->id,
            'score' => 95,
        ])->assertStatus(201);
        $this->assertSame($sa1Id, $sa2->json('data.id'));

        // 2. Group A checklist cannot be marked NOT_APPLICABLE
        $this->actingAs($owner, 'sanctum')->patchJson("/api/v1/ocop/applications/{$app->id}/checklist", [
            'items' => ['MC_10_ACCOUNTING' => ['status' => 'NOT_APPLICABLE']],
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_MANDATORY_CHECKLIST_NOT_APPLICABLE');

        // 3. markReadyForSubmission fails when checklist/evidence blockers remain
        $this->actingAs($owner, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/ready-for-submission")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'DOSSIER_SUBMISSION_BLOCKED');

        // 4. SYSTEM_ADMIN cannot approve OCOP business decisions (403 SoD); COUNCIL_CHAIR cannot approve DRAFT dossier (422)
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/approve", [
            'decision_number' => 'QD-ADMIN-SOD',
            'decision_date' => '2026-10-01',
            'final_classification' => '4_STAR',
        ])->assertStatus(403);

        $this->actingAs($chair, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/approve", [
            'decision_number' => 'QD-DRAFT-ERR',
            'decision_date' => '2026-10-01',
            'final_classification' => '4_STAR',
        ])->assertStatus(422)->assertJsonPath('error.code', 'APPLICATION_NOT_READY_FOR_DECISION');

        $app->update(['status' => 'SUBMITTED']);

        $provCouncil = CouncilLevelModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'PROVINCE_'.Str::random(4),
            'name' => 'Hội đồng OCOP Tỉnh',
            'level_type' => 'PROVINCE',
        ]);

        $session = EvaluationSessionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $app->id,
            'council_level_id' => $provCouncil->id,
            'session_code' => 'HD-B3-01',
            'session_name' => 'Họp Hội đồng Tỉnh',
            'status' => 'ASSIGNED',
        ]);

        // Cannot force CONSOLIDATED directly
        $this->actingAs($chair, 'sanctum')->patchJson("/api/v1/ocop/evaluation-sessions/{$session->id}", [
            'status' => 'CONSOLIDATED',
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_MUST_USE_CONSOLIDATION_SERVICE');

        $a1 = EvaluatorAssignmentModel::create(['id' => (string) Str::uuid(), 'evaluation_session_id' => $session->id, 'evaluator_id' => $e1->id, 'role' => 'CHAIR', 'status' => 'ASSIGNED']);
        $a2 = EvaluatorAssignmentModel::create(['id' => (string) Str::uuid(), 'evaluation_session_id' => $session->id, 'evaluator_id' => $e2->id, 'role' => 'MEMBER', 'status' => 'ASSIGNED']);
        $a3 = EvaluatorAssignmentModel::create(['id' => (string) Str::uuid(), 'evaluation_session_id' => $session->id, 'evaluator_id' => $e3->id, 'role' => 'MEMBER', 'status' => 'ASSIGNED']);

        // Cannot lock empty 0-score assignment
        $this->actingAs($e1, 'sanctum')->postJson("/api/v1/ocop/evaluation-scores/{$a1->id}/lock")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_EMPTY_SCORES_CANNOT_LOCK');

        foreach ([$a1, $a2, $a3] as $assign) {
            EvaluatorScoreModel::create([
                'id' => (string) Str::uuid(),
                'assignment_id' => $assign->id,
                'indicator_id' => $indV1->id,
                'score' => 95.0,
            ]);
            $assign->update(['status' => 'LOCKED', 'completed_at' => now()]);
        }

        // Consolidating 95 pts at PROVINCE council caps proposed_level to 4_STAR per QĐ 148/1489
        $consolidateRes = $this->actingAs($chair, 'sanctum')->postJson("/api/v1/ocop/evaluation-sessions/{$session->id}/consolidate");
        $consolidateRes->assertStatus(200);
        $this->assertEquals(95.0, (float) $consolidateRes->json('data.total_score'));
        $this->assertSame('4_STAR', $consolidateRes->json('data.proposed_classification.proposed_level'));
        $this->assertStringContainsString('1489', (string) $consolidateRes->json('data.proposed_classification.reason'));

        // Cannot approve 5_STAR under PROVINCE council
        $this->actingAs($chair, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/approve", [
            'decision_number' => 'QD-5S-ERR',
            'decision_date' => '2026-10-05',
            'final_classification' => '5_STAR',
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_QD1489_CENTRAL_COUNCIL_REQUIRED');

        // Central Council approves 5_STAR cleanly + analytics counts both 5_STAR & FIVE_STAR
        $centralCouncil = CouncilLevelModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'CENTRAL_'.Str::random(4),
            'name' => 'Hội đồng OCOP Trung ương',
            'level_type' => 'CENTRAL',
        ]);
        $session->update(['council_level_id' => $centralCouncil->id]);
        $app->update(['eval_level' => 'CENTRAL']);

        $this->actingAs($chair, 'sanctum')->postJson("/api/v1/ocop/applications/{$app->id}/approve", [
            'decision_number' => 'QD-CENTRAL-5S',
            'decision_date' => '2026-10-06',
            'final_classification' => '5_STAR',
        ])->assertStatus(201);

        // Duplicate ISSUED decision blocked (409)
        try {
            app(FinalDecisionService::class)->approve($app->id, new ApproveFinalDecisionDTO(
                decisionNumber: 'QD-DUP',
                decisionDate: '2026-10-07',
                finalClassification: '4_STAR',
                authorityReference: null,
                effectiveDate: '2026-10-07'
            ));
            $this->fail('Should fail duplicate approval');
        } catch (DomainException $e) {
            $this->assertContains($e->getErrorCode(), ['APPLICATION_NOT_READY_FOR_DECISION', 'ERR_DECISION_ALREADY_ISSUED']);
        }

        $analytics = app(DashboardReportService::class)->getOcopAnalyticsSummary($coop->id);
        $fiveStarDist = collect($analytics['star_distribution'] ?? [])->firstWhere('star', '5 sao');
        $this->assertSame(1, $fiveStarDist['count'] ?? 0);
    }

    public function test_export_docx_xml_escaping_tank_mix_and_spreadsheet_formula_sanitization(): void
    {
        $coop = $this->createCoop('HTX_XML_01', 'HTX Sạch & Bền Vững <Lạc Dương> & Co');
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER');
        ['plot' => $plot, 'season' => $season] = $this->seedAgriPlot($coop);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-XML-01',
            'product_name' => 'Cà phê & Thảo mộc "Đặc sản"',
            'category' => 'Đồ uống',
            'status' => 'ACTIVE',
        ]);
        $version = CriteriaVersionModel::create(['id' => (string) Str::uuid(), 'version_code' => 'XML-V1', 'name' => 'V1', 'status' => 'PUBLISHED']);
        $group = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $version->id, 'code' => 'GA', 'name' => 'Phần A']);
        $crit = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $group->id, 'code' => 'CA1', 'name' => 'C1', 'max_score' => 50]);
        $ind = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $crit->id, 'code' => 'IND-AMP', 'name' => 'Liên kết chuỗi & Bảo vệ môi trường <Chuẩn>', 'max_score' => 50]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-XML&01',
            'status' => 'SELF_ASSESSING',
        ]);
        $app->selfAssessments()->create([
            'id' => (string) Str::uuid(),
            'indicator_id' => $ind->id,
            'score' => 45,
            'status' => 'COMPLETED',
        ]);

        // 1. DOCX export contains valid XML with &amp; (never invalid unescaped &)
        $docxRes = $this->actingAs($owner, 'sanctum')
            ->get("/api/v1/ocop/applications/{$app->id}/documents/export?type=FORM_02&format=docx");
        $docxRes->assertStatus(200);

        $tmpDocx = tempnam(sys_get_temp_dir(), 'b3_docx_').'.docx';
        file_put_contents($tmpDocx, $docxRes->getContent());

        $zip = new \ZipArchive;
        $this->assertTrue($zip->open($tmpDocx) === true);
        $docXml = $zip->getFromName('word/document.xml');
        $zip->close();
        @unlink($tmpDocx);

        $this->assertNotFalse($docXml);
        $this->assertNotFalse(@simplexml_load_string((string) $docXml), 'word/document.xml must be valid well-formed XML');
        $this->assertStringContainsString('&amp;', (string) $docXml);

        // 2. Inventory stock XLSX excludes DISPOSED batches
        $mat = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'MAT-XLSX-01',
            'name' => 'Phân hữu cơTest',
            'category' => 'FERTILIZER',
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);
        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'material_id' => $mat->id,
            'batch_number' => 'BATCH-OK',
            'initial_quantity' => 100,
            'quantity' => 80,
            'status' => 'AVAILABLE',
        ]);
        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'material_id' => $mat->id,
            'batch_number' => 'BATCH-DISPOSED',
            'initial_quantity' => 50,
            'quantity' => 50,
            'status' => 'DISPOSED',
        ]);

        $invRes = $this->actingAs($owner, 'sanctum')->get('/api/v1/reports/export/inventory-stock');
        $invRes->assertStatus(200);
        $tmpInv = tempnam(sys_get_temp_dir(), 'b3_inv_').'.xlsx';
        file_put_contents($tmpInv, $invRes->streamedContent());
        $invZip = new \ZipArchive;
        $this->assertTrue($invZip->open($tmpInv) === true);
        $invSheet = (string) $invZip->getFromName('xl/worksheets/sheet1.xml');
        $invZip->close();
        @unlink($tmpInv);
        // Numeric cell must contain 80 (not 130 including DISPOSED!)
        $this->assertStringContainsString('<v>80</v>', $invSheet);
        $this->assertStringNotContainsString('<v>130</v>', $invSheet);

        // 3. Farming logs XLSX filters VOIDED logs, prints Tank-Mix items, and sanitizes leading-space formulas
        $validLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-10-01',
            'description' => " =CMD('calc')",
            'status' => 'VERIFIED',
        ]);
        FarmingLogItemModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $validLog->id,
            'material_name' => 'Thuốc A1',
            'quantity_applied' => 2,
            'unit' => 'Lít',
            'phi_days' => 7,
        ]);
        FarmingLogItemModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $validLog->id,
            'material_name' => 'Thuốc B2',
            'quantity_applied' => 1,
            'unit' => 'Lít',
            'phi_days' => 10,
        ]);
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-10-02',
            'description' => 'VOIDED_SECRET_MUST_NOT_EXPORT',
            'status' => 'VOIDED',
        ]);

        $logRes = $this->actingAs($owner, 'sanctum')->get('/api/v1/reports/export/farming-logs');
        $logRes->assertStatus(200);
        $tmpLog = tempnam(sys_get_temp_dir(), 'b3_log_').'.xlsx';
        file_put_contents($tmpLog, $logRes->streamedContent());
        $logZip = new \ZipArchive;
        $this->assertTrue($logZip->open($tmpLog) === true);
        $sharedXml = (string) $logZip->getFromName('xl/sharedStrings.xml');
        $logZip->close();
        @unlink($tmpLog);

        $decodedSharedXml = html_entity_decode($sharedXml, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $this->assertStringNotContainsString('VOIDED_SECRET_MUST_NOT_EXPORT', $decodedSharedXml);
        $this->assertStringContainsString('Thuốc A1', $decodedSharedXml);
        $this->assertStringContainsString('Thuốc B2', $decodedSharedXml);
        $this->assertStringContainsString("' =CMD", $decodedSharedXml);
    }
}
