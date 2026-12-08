<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Tests\TestCase;

class HarvestLotProductTest extends TestCase
{
    private function createCooperative(?string $code = null): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code ?: 'HTX_HARVEST_'.Str::random(4),
            'legal_name' => 'HTX Nông Nghiệp Thu Hoạch & Lô Hàng',
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithPermissions(CooperativeModel $coop, array $permissionCodes): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_HARVEST_TEST_'.Str::random(4),
            'name' => 'Harvest Test Role',
        ]);

        foreach ($permissionCodes as $pCode) {
            $permission = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => 'Perm '.$pCode, 'module' => 'Agriculture']
            );
            $role->permissions()->attach($permission->id);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'harvest_user_'.Str::random(5),
            'email' => 'harvest_user_'.Str::random(5).'@example.com',
            'password' => Hash::make('password123'),
            'full_name' => 'Quản Lý Thu Hoạch',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    private function createAgricultureContext(CooperativeModel $coop): array
    {
        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC_CONTEXT_'.Str::random(4),
            'name' => 'Vùng Trồng Cây Ăn Quả',
            'crop' => 'Cam Sành',
            'area' => 12.5,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT_CTX_'.Str::random(4),
            'area' => 2.5,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Mùa Vụ Cam 2026',
            'crop' => 'Cam Sành',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-10-01',
            'status' => 'ACTIVE',
        ]);

        return compact('unit', 'plot', 'season');
    }

    // --- HARVEST TESTS ---

    public function test_create_harvest_successfully_when_no_phi_violation(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['AGRICULTURE.CREATE', 'AGRICULTURE.READ']);
        $ctx = $this->createAgricultureContext($coop);

        $payload = [
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 1500.5,
            'unit' => 'KG',
            'quality_information' => ['grade' => 'LOAI_1'],
        ];

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests', $payload);

        $response->assertStatus(201);
        $response->assertJsonPath('data.quantity', 1500.5);
        $response->assertJsonPath('data.unit', 'KG');

        $this->assertDatabaseHas('harvests', [
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'quantity' => 1500.5,
        ]);

        $this->assertDatabaseHas('audit_events', [
            'action' => 'HARVEST_CREATED',
            'cooperative_id' => $coop->id,
        ]);
    }

    public function test_create_harvest_is_blocked_when_phi_safety_date_is_violated(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['AGRICULTURE.CREATE']);
        $ctx = $this->createAgricultureContext($coop);

        $log = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-09-01',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'PEST_VIOLATE',
            'name' => 'Thuốc Trừ Sâu Độc Hóa Học',
            'category' => 'PESTICIDE',
            'unit' => 'LIT',
            'status' => 'ACTIVE',
        ]);

        // PHI calculation: Safety date is 2026-09-20 (Isolated until Sept 20)
        PhiCalculationModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $log->id,
            'material_id' => $material->id,
            'application_date' => '2026-09-01',
            'configured_phi_days' => 19,
            'safety_date' => '2026-09-20',
            'status' => 'ISOLATED',
            'created_at' => now(),
        ]);

        // Attempting harvest on 2026-09-10 (BEFORE safety date 2026-09-20)
        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-09-10', // Violated!
            'quantity' => 500,
            'unit' => 'KG',
        ]);

        $response->assertStatus(400);
        $response->assertJsonPath('error.code', 'ERR_HARVEST_PHI_VIOLATION');
    }

    // --- LOT & TRACEABILITY TESTS ---

    public function test_create_lot_from_harvest_and_traceability_lookup(): void
    {
        $coop = $this->createCooperative('HTX_LOT_TRACE');
        $user = $this->createUserWithPermissions($coop, ['AGRICULTURE.CREATE', 'AGRICULTURE.READ']);
        $ctx = $this->createAgricultureContext($coop);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 2000.0,
            'unit' => 'KG',
        ]);

        // Create Lot for this harvest
        $lotResponse = $this->actingAs($user, 'sanctum')->postJson('/api/v1/lots', [
            'harvest_id' => $harvest->id,
            'quantity' => 2000.0,
            'unit' => 'KG',
        ]);

        $lotResponse->assertStatus(201);
        $lotId = $lotResponse->json('data.id');
        $lotCode = $lotResponse->json('data.lot_code');

        $this->assertNotNull($lotCode);
        $this->assertDatabaseHas('lots', [
            'id' => $lotId,
            'harvest_id' => $harvest->id,
        ]);

        // Query Traceability Tree
        $traceResponse = $this->actingAs($user, 'sanctum')->getJson("/api/v1/lots/{$lotId}/traceability");

        $traceResponse->assertStatus(200);
        $traceResponse->assertJsonPath('data.lot.lot_code', $lotCode);
        $traceResponse->assertJsonPath('data.harvest.id', $harvest->id);
        $traceResponse->assertJsonPath('data.crop_season.id', $ctx['season']->id);
        $traceResponse->assertJsonPath('data.farm_plot.id', $ctx['plot']->id);
        $traceResponse->assertJsonPath('data.production_unit.id', $ctx['unit']->id);
        $traceResponse->assertJsonPath('data.cooperative.cooperative_code', 'HTX_LOT_TRACE');
    }

    // --- PRODUCT MASTER DATA TESTS ---

    public function test_product_master_data_crud_and_lot_attachment(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['PRODUCT.CREATE', 'PRODUCT.READ', 'PRODUCT.UPDATE', 'AGRICULTURE.CREATE', 'AGRICULTURE.READ']);
        $ctx = $this->createAgricultureContext($coop);

        // 1. Create Product
        $prodResponse = $this->actingAs($user, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PROD_CAM_SANH_01',
            'product_name' => 'Cam Sành Hàm Yên OCOP',
            'category' => 'TRUONG_QUA',
            'brand' => 'Cam Sành OCOP',
        ]);

        $prodResponse->assertStatus(201);
        $productId = $prodResponse->json('data.id');

        // 2. Create Harvest & Lot
        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 1000.0,
            'unit' => 'KG',
        ]);

        $lotModel = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_TEST_ATTACH_01',
            'harvest_id' => $harvest->id,
            'quantity' => 1000.0,
            'unit' => 'KG',
            'status' => 'CREATED',
        ]);

        // 3. Attach Lot to Product Master Data
        $attachResponse = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", [
                'lot_id' => $lotModel->id,
                'quantity' => 1000.0,
            ]);

        $attachResponse->assertStatus(201);

        $this->assertDatabaseHas('product_lots', [
            'product_id' => $productId,
            'lot_id' => $lotModel->id,
        ]);

        // 4. List product trace lots
        $listLotsResponse = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/products/{$productId}/lots");

        $listLotsResponse->assertStatus(200);
        $listLotsResponse->assertJsonPath('data.0.lot_code', 'LOT_TEST_ATTACH_01');
    }

    public function test_delete_harvest_succeeds_and_blocks_processed_settled_or_cross_tenant(): void
    {
        $coopA = $this->createCooperative('HTX_DEL_A');
        $coopB = $this->createCooperative('HTX_DEL_B');
        $userA = $this->createUserWithPermissions($coopA, ['AGRICULTURE.CREATE', 'AGRICULTURE.READ', 'AGRICULTURE.UPDATE', 'AGRICULTURE.DELETE', 'PRODUCT.CREATE']);
        $userNoDelete = $this->createUserWithPermissions($coopA, ['AGRICULTURE.READ']);
        $userB = $this->createUserWithPermissions($coopB, ['AGRICULTURE.DELETE', 'AGRICULTURE.READ']);
        $ctxA = $this->createAgricultureContext($coopA);

        // 1. Create a harvest with auto-generated lot via API
        $res = $this->actingAs($userA, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $ctxA['season']->id,
            'plot_id' => $ctxA['plot']->id,
            'harvest_date' => '2026-08-15',
            'quantity' => 500,
            'unit' => 'KG',
            'grade_a_kg' => 400,
            'grade_b_kg' => 100,
            'reject_kg' => 0,
            'brix_level' => 7.6,
            'uniformity_rate' => 92,
            'generate_lot' => true,
        ]);
        $res->assertStatus(201);
        $harvestId = $res->json('data.id');
        $lotId = $res->json('data.lot_id');

        // 2. User without AGRICULTURE.DELETE gets 403
        $this->actingAs($userNoDelete, 'sanctum')->deleteJson("/api/v1/harvests/{$harvestId}")->assertStatus(403);

        // 3. Cross-tenant user gets 403
        $crossRes = $this->actingAs($userB, 'sanctum')->deleteJson("/api/v1/harvests/{$harvestId}");
        $crossRes->assertStatus(403);

        // 4. Valid owner deletes draft harvest -> also removes generated uncommitted lot & logs audit
        $this->actingAs($userA, 'sanctum')->deleteJson("/api/v1/harvests/{$harvestId}")->assertStatus(200);
        $this->assertDatabaseMissing('harvests', ['id' => $harvestId]);
        $this->assertDatabaseMissing('lots', ['id' => $lotId]);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'HARVEST_DELETED',
            'entity_id' => $harvestId,
        ]);

        // 5. Settled harvest or TRANSFORMED lot cannot be deleted (409)
        $harvestLocked = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctxA['season']->id,
            'plot_id' => $ctxA['plot']->id,
            'harvest_date' => '2026-08-20',
            'quantity' => 300,
            'unit' => 'KG',
            'quality_information' => ['is_settled' => true],
        ]);
        $this->actingAs($userA, 'sanctum')
            ->deleteJson("/api/v1/harvests/{$harvestLocked->id}")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'HARVEST_ALREADY_SETTLED');

        $harvestTransformed = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctxA['season']->id,
            'plot_id' => $ctxA['plot']->id,
            'harvest_date' => '2026-08-21',
            'quantity' => 300,
            'unit' => 'KG',
        ]);
        LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_LOCKED_TRANS_01',
            'harvest_id' => $harvestTransformed->id,
            'quantity' => 300,
            'unit' => 'KG',
            'status' => 'TRANSFORMED',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->deleteJson("/api/v1/harvests/{$harvestTransformed->id}")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'LOT_ALREADY_PROCESSED');
    }

    public function test_harvest_mass_balance_closed_season_and_lab_rejected_patch(): void
    {
        $coop = $this->createCooperative('HTX_BAL_01');
        $user = $this->createUserWithPermissions($coop, ['AGRICULTURE.CREATE', 'AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);
        $ctx = $this->createAgricultureContext($coop);

        // 1. Invalid mass balance on create -> 422 INVALID_MASS_BALANCE
        $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-08-15',
            'quantity' => 100,
            'unit' => 'KG',
            'grade_a_kg' => 90,
            'grade_b_kg' => 30,
            'reject_kg' => 0,
            'brix_level' => 7.5,
            'uniformity_rate' => 92,
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_MASS_BALANCE');

        // 2. Valid create then PATCH invalid mass balance -> 422
        $createRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-08-15',
            'quantity' => 100,
            'unit' => 'KG',
            'grade_a_kg' => 80,
            'grade_b_kg' => 20,
            'reject_kg' => 0,
            'brix_level' => 7.5,
            'uniformity_rate' => 92,
            'generate_lot' => true,
        ]);
        $createRes->assertStatus(201);
        $harvestId = $createRes->json('data.id');
        $lotId = $createRes->json('data.lot_id');

        $this->actingAs($user, 'sanctum')->patchJson("/api/v1/harvests/{$harvestId}", [
            'quantity' => 100,
            'grade_a_kg' => 50,
            'grade_b_kg' => 20,
            'reject_kg' => 10,
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_MASS_BALANCE');

        // 3. Valid PATCH syncs quantity to LotModel, and LAB_REJECTED forces REJECT
        $this->actingAs($user, 'sanctum')->patchJson("/api/v1/harvests/{$harvestId}", [
            'quantity' => 120,
            'grade_a_kg' => 0,
            'grade_b_kg' => 0,
            'reject_kg' => 120,
            'kcs_quick_lab' => ['test_result' => 'LAB_REJECTED', 'residue_level' => 1.2],
        ])->assertStatus(200)
            ->assertJsonPath('data.grade', 'REJECT')
            ->assertJsonPath('data.kcs_status', 'REJECTED');

        $this->assertDatabaseHas('lots', [
            'id' => $lotId,
            'quantity' => 120.0,
        ]);

        // 4. Closed season blocks create -> 400 SEASON_CLOSED
        $ctx['season']->update(['status' => 'COMPLETED']);
        $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'harvest_date' => '2026-08-15',
            'quantity' => 100,
            'unit' => 'KG',
        ])->assertStatus(400)->assertJsonPath('error.code', 'SEASON_CLOSED');
    }
}
