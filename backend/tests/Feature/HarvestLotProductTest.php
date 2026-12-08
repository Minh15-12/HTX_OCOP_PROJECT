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

    public function test_attach_lot_blocks_recalled_rejected_expired_over_quantity_origin_mismatch_and_cross_tenant(): void
    {
        $coopA = $this->createCooperative('HTX_SEC_A');
        $coopB = $this->createCooperative('HTX_SEC_B');
        $userA = $this->createUserWithPermissions($coopA, ['PRODUCT.CREATE', 'PRODUCT.READ', 'PRODUCT.UPDATE', 'PRODUCT.DELETE']);
        $userB = $this->createUserWithPermissions($coopB, ['PRODUCT.CREATE', 'PRODUCT.UPDATE']);

        $ctxA = $this->createAgricultureContext($coopA);
        $ctxB = $this->createAgricultureContext($coopB);

        // Second plot under same coop for origin mismatch test
        $otherPlot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $ctxA['unit']->id,
            'plot_code' => 'PLOT_OTHER_'.Str::random(3),
            'area' => 1.5,
            'status' => 'ACTIVE',
        ]);

        // Product pinned to ctxA['plot']
        $prodResp = $this->actingAs($userA, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PRD_SEC_01',
            'product_name' => 'Ớt Chuông Kiểm Định Nghiêm Ngặt',
            'category' => 'Rau củ quả tươi cao cấp',
            'farm_plot_id' => $ctxA['plot']->id,
            'gtin_barcode' => '8938500000010',
        ]);
        $prodResp->assertStatus(201);
        $productId = $prodResp->json('data.id');

        // 1. Recalled lot -> 422 INVALID_LOT_STATUS
        $harvestOk = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctxA['season']->id,
            'plot_id' => $ctxA['plot']->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 100,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
            'kcs_status' => 'APPROVED',
        ]);
        $recalledLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_RECALLED_01',
            'harvest_id' => $harvestOk->id,
            'quantity' => 100,
            'unit' => 'KG',
            'status' => 'RECALLED',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $recalledLot->id, 'quantity' => 50])
            ->assertStatus(422)->assertJsonPath('error.code', 'INVALID_LOT_STATUS');

        // 2. Expired lot -> 422 LOT_EXPIRED
        $expiredLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_EXPIRED_01',
            'harvest_id' => $harvestOk->id,
            'quantity' => 100,
            'unit' => 'KG',
            'status' => 'CREATED',
            'expiry_date' => '2020-01-01',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $expiredLot->id, 'quantity' => 50])
            ->assertStatus(422)->assertJsonPath('error.code', 'LOT_EXPIRED');

        // 3. Harvest failed KCS / LAB_REJECTED / PHI violation -> 422 LOT_FAILED_KCS_OR_PHI
        $harvestFail = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctxA['season']->id,
            'plot_id' => $ctxA['plot']->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 100,
            'unit' => 'KG',
            'grade' => 'REJECT',
            'kcs_status' => 'REJECTED',
            'kcs_quick_lab' => ['test_result' => 'LAB_REJECTED'],
        ]);
        $badHarvestLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_LAB_FAIL_01',
            'harvest_id' => $harvestFail->id,
            'quantity' => 100,
            'unit' => 'KG',
            'status' => 'CREATED',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $badHarvestLot->id, 'quantity' => 50])
            ->assertStatus(422)->assertJsonPath('error.code', 'LOT_FAILED_KCS_OR_PHI');

        // 4. Lot from another plot when product pins farm_plot_id -> 422 LOT_ORIGIN_MISMATCH
        $harvestOtherPlot = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctxA['season']->id,
            'plot_id' => $otherPlot->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 100,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
        ]);
        $otherPlotLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_OTHER_PLOT_01',
            'harvest_id' => $harvestOtherPlot->id,
            'quantity' => 100,
            'unit' => 'KG',
            'status' => 'CREATED',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $otherPlotLot->id, 'quantity' => 50])
            ->assertStatus(422)->assertJsonPath('error.code', 'LOT_ORIGIN_MISMATCH');

        // 5. Valid lot quantity mass balance -> over-allocation fails 422 LOT_QUANTITY_EXCEEDED
        $validLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_VALID_BAL_01',
            'harvest_id' => $harvestOk->id,
            'quantity' => 80,
            'unit' => 'KG',
            'status' => 'CREATED',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $validLot->id, 'quantity' => 120])
            ->assertStatus(422)->assertJsonPath('error.code', 'LOT_QUANTITY_EXCEEDED');

        // Attach valid 80 KG -> succeeds 201
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $validLot->id, 'quantity' => 80])
            ->assertStatus(201);

        // 6. Cross-tenant lot attachment blocked 403
        $harvestB = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctxB['season']->id,
            'plot_id' => $ctxB['plot']->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 50,
            'unit' => 'KG',
        ]);
        $lotB = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_COOP_B_01',
            'harvest_id' => $harvestB->id,
            'quantity' => 50,
            'unit' => 'KG',
            'status' => 'CREATED',
        ]);
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/lots", ['lot_id' => $lotB->id, 'quantity' => 10])
            ->assertStatus(403);

        // 7. Delete product blocked while lot attached -> 409; succeeds after detach -> 200
        $this->actingAs($userA, 'sanctum')
            ->deleteJson("/api/v1/products/{$productId}")
            ->assertStatus(409)->assertJsonPath('error.code', 'PRODUCT_HAS_LINKED_LOTS');

        $this->actingAs($userA, 'sanctum')
            ->deleteJson("/api/v1/products/{$productId}/lots/{$validLot->id}")
            ->assertStatus(200);

        $this->actingAs($userA, 'sanctum')
            ->deleteJson("/api/v1/products/{$productId}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('products', ['id' => $productId]);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'PRODUCT_DELETED',
            'entity_id' => $productId,
        ]);

        // 8. Invalid GTIN check digit blocked 422; CERTIFIED without decision blocked 422
        $this->actingAs($userA, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PRD_BAD_GTIN',
            'product_name' => 'Test Bad GTIN',
            'category' => 'Rau củ quả tươi cao cấp',
            'gtin_barcode' => '8938500000019', // wrong check digit (should be 8)
        ])->assertStatus(422);

        $this->actingAs($userA, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PRD_NO_DECISION',
            'product_name' => 'Test No Decision',
            'category' => 'Rau củ quả tươi cao cấp',
            'ocop_status' => 'CERTIFIED',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CERTIFIED_REQUIRES_DECISION');
    }

    public function test_multi_plot_and_production_unit_origin_attachment_for_products(): void
    {
        $coop = $this->createCooperative('HTX_MULTI_ORIGIN');
        $user = $this->createUserWithPermissions($coop, ['PRODUCT.CREATE', 'PRODUCT.READ', 'PRODUCT.UPDATE']);
        $ctx = $this->createAgricultureContext($coop);

        $plot2 = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $ctx['unit']->id,
            'plot_code' => 'PLOT_M2',
            'area' => 2.2,
            'status' => 'ACTIVE',
        ]);
        $plot3 = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $ctx['unit']->id,
            'plot_code' => 'PLOT_M3',
            'area' => 1.8,
            'status' => 'ACTIVE',
        ]);

        // Product pins 2 plots (plot 1 & plot 2), leaves plot 3 unpinned
        $prodRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PRD_MULTI_PLOTS',
            'product_name' => 'Ớt Chuông Đa Thửa',
            'category' => 'Rau củ quả tươi cao cấp',
            'production_unit_id' => $ctx['unit']->id,
            'farm_plot_ids' => [$ctx['plot']->id, $plot2->id],
        ]);
        $prodRes->assertStatus(201);
        $prodId = $prodRes->json('data.id');
        $this->assertCount(2, $prodRes->json('data.farm_plot_ids'));
        $this->assertEquals($ctx['unit']->id, $prodRes->json('data.production_unit_id'));

        $makeLot = function (FarmPlotModel $plot, string $code) use ($ctx) {
            $harvest = HarvestModel::create([
                'id' => (string) Str::uuid(),
                'crop_season_id' => $ctx['season']->id,
                'plot_id' => $plot->id,
                'harvest_date' => '2026-09-10',
                'quantity' => 100,
                'unit' => 'KG',
                'grade' => 'GRADE_A',
                'kcs_status' => 'APPROVED',
            ]);

            return LotModel::create([
                'id' => (string) Str::uuid(),
                'lot_code' => $code,
                'harvest_id' => $harvest->id,
                'quantity' => 100,
                'unit' => 'KG',
                'status' => 'CREATED',
            ]);
        };

        $lot1 = $makeLot($ctx['plot'], 'LOT_P1');
        $lot2 = $makeLot($plot2, 'LOT_P2');
        $lot3 = $makeLot($plot3, 'LOT_P3');

        // Lots from Plot 1 & Plot 2 BOTH succeed (201), Plot 3 fails with LOT_ORIGIN_MISMATCH (422)
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lot1->id, 'quantity' => 50])->assertStatus(201);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lot2->id, 'quantity' => 50])->assertStatus(201);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lot3->id, 'quantity' => 50])->assertStatus(422)->assertJsonPath('error.code', 'LOT_ORIGIN_MISMATCH');

        // Clearing farm_plot_ids while keeping production_unit_id unlocks ALL plots inside that production unit (including Plot 3!)
        $this->actingAs($user, 'sanctum')->patchJson("/api/v1/products/{$prodId}", [
            'production_unit_id' => $ctx['unit']->id,
            'farm_plot_ids' => [],
        ])->assertStatus(200)->assertJsonPath('data.farm_plot_ids', []);

        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lot3->id, 'quantity' => 50])->assertStatus(201);
    }

    public function test_multi_production_unit_ids_restricts_lots_to_selected_units(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['PRODUCT.CREATE', 'PRODUCT.UPDATE', 'PRODUCT.READ']);
        $ctx1 = $this->createAgricultureContext($coop);

        $unit2 = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC_U2_'.Str::random(3),
            'name' => 'Vùng trồng 2',
            'crop' => 'Ớt chuông',
            'area' => 3.5,
            'status' => 'ACTIVE',
            'registration_information' => ['puc_code' => 'PUC-49-U2'],
        ]);
        $season2 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit2->id,
            'name' => 'Mùa vụ U2',
            'crop' => 'Ớt chuông',
            'start_date' => '2026-08-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);
        $plotU2 = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit2->id,
            'plot_code' => 'P_U2_01',
            'area' => 1.5,
            'status' => 'ACTIVE',
        ]);

        $unit3 = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC_U3_'.Str::random(3),
            'name' => 'Vùng trồng 3 (Không chọn)',
            'crop' => 'Ớt chuông',
            'area' => 2.0,
            'status' => 'ACTIVE',
            'registration_information' => ['puc_code' => 'PUC-49-U3'],
        ]);
        $season3 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit3->id,
            'name' => 'Mùa vụ U3',
            'crop' => 'Ớt chuông',
            'start_date' => '2026-08-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);
        $plotU3 = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit3->id,
            'plot_code' => 'P_U3_01',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);

        // Cross-tenant unit must be rejected
        $otherCoop = $this->createCooperative('HTX_OTHER_MU');
        $otherUnit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $otherCoop->id,
            'unit_code' => 'PUC_OTHER',
            'name' => 'Vùng HTX khác',
            'crop' => 'Ớt',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $this->actingAs($user, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PRD_CROSS_UNIT',
            'product_name' => 'Cross Tenant Reject',
            'category' => 'Rau củ quả',
            'production_unit_ids' => [$ctx1['unit']->id, $otherUnit->id],
        ])->assertStatus(422)->assertJsonPath('error.code', 'PRODUCTION_UNIT_TENANT_MISMATCH');

        // Pin product to unit1 & unit2 (NO specific farm_plot_ids -> any plot in unit1 or unit2 is valid, unit3 is blocked!)
        $prodRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/products', [
            'product_code' => 'PRD_MULTI_UNITS',
            'product_name' => 'Ớt Chuông Đa Vùng Trồng',
            'category' => 'Rau củ quả tươi cao cấp',
            'production_unit_ids' => [$ctx1['unit']->id, $unit2->id],
            'farm_plot_ids' => [],
        ]);
        $prodRes->assertStatus(201);
        $prodId = $prodRes->json('data.id');
        $this->assertCount(2, $prodRes->json('data.production_unit_ids'));

        $makeLot = function (CropSeasonModel $s, FarmPlotModel $pl, string $code) {
            $harvest = HarvestModel::create([
                'id' => (string) Str::uuid(),
                'crop_season_id' => $s->id,
                'plot_id' => $pl->id,
                'harvest_date' => '2026-09-10',
                'quantity' => 100,
                'unit' => 'KG',
                'grade' => 'GRADE_A',
                'kcs_status' => 'APPROVED',
            ]);

            return LotModel::create([
                'id' => (string) Str::uuid(),
                'lot_code' => $code,
                'harvest_id' => $harvest->id,
                'quantity' => 100,
                'unit' => 'KG',
                'status' => 'CREATED',
            ]);
        };

        $lotU1 = $makeLot($ctx1['season'], $ctx1['plot'], 'LOT_U1');
        $lotU2 = $makeLot($season2, $plotU2, 'LOT_U2');
        $lotU3 = $makeLot($season3, $plotU3, 'LOT_U3');

        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lotU1->id, 'quantity' => 40])->assertStatus(201);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lotU2->id, 'quantity' => 40])->assertStatus(201);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/products/{$prodId}/lots", ['lot_id' => $lotU3->id, 'quantity' => 40])->assertStatus(422)->assertJsonPath('error.code', 'LOT_ORIGIN_MISMATCH');
    }
}
