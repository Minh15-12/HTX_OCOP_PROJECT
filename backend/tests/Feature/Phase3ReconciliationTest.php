<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class Phase3ReconciliationTest extends TestCase
{
    use RefreshDatabase;

    private function createCoopUser(CooperativeModel $coop, string $roleCode, array $permCodes): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($permCodes as $pCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => $pCode, 'module' => explode('.', $pCode)[0]]
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'full_name' => $roleCode.' User',
            'email' => strtolower($roleCode).'.'.Str::random(5).'@htx.vn',
            'password' => bcrypt('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_three_way_reconciliation_unit_conversion_dedup_strict_season_and_server_recompute(): void
    {
        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P3_A',
            'legal_name' => 'HTX Nông Nghiệp Phase 3 Alpha',
            'tax_code' => '5808880001',
            'status' => 'ACTIVE',
        ]);

        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P3_B',
            'legal_name' => 'HTX Nông Nghiệp Phase 3 Beta',
            'tax_code' => '5808880002',
            'status' => 'ACTIVE',
        ]);

        $ownerA = $this->createCoopUser($coopA, 'HTX_OWNER', [
            'INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE',
            'AGRICULTURE.READ', 'AGRICULTURE.CREATE', 'AGRICULTURE.UPDATE',
        ]);

        $ownerB = $this->createCoopUser($coopB, 'HTX_OWNER', [
            'INVENTORY.READ', 'AGRICULTURE.READ',
        ]);

        $warehouseA = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'warehouse_code' => 'KHO-P3-01',
            'name' => 'Kho Trung Tâm Phase 3',
            'status' => 'ACTIVE',
        ]);

        // Vật tư dùng đơn vị kho Lít, đơn vị nhật ký ml (1 Lít = 1000 ml)
        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'sku' => 'BVTV-SP-01',
            'name' => 'Chế phẩm sinh học Neem Oil',
            'category' => 'PESTICIDE',
            'account_code' => '1522',
            'unit' => 'Lít',
            'usage_unit' => 'ml',
            'conversion_factor' => 1000,
            'reorder_threshold' => 1,
            'safety_information' => ['unit_price' => 150000, 'phi_days' => 3],
            'status' => 'ACTIVE',
        ]);

        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'material_id' => $material->id,
            'warehouse_id' => $warehouseA->id,
            'batch_number' => 'LOT-NEEM-01',
            'initial_quantity' => 10,
            'quantity' => 10,
            'unit_cost' => 150000,
            'expired_at' => now()->addMonths(12)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $memberA = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'member_code' => 'XV-P3-01',
            'identity_information' => ['full_name' => 'Nguyễn Văn Phase 3'],
            'status' => 'ACTIVE',
        ]);

        $memberB = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'member_code' => 'XV-P3-B1',
            'identity_information' => ['full_name' => 'Trần Văn Beta'],
            'status' => 'ACTIVE',
        ]);

        $unitA = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'unit_code' => 'PUC-P3-01',
            'name' => 'Nhà kính P3',
            'crop' => 'Ớt Palermo',
            'area' => 2.5,
            'status' => 'ACTIVE',
        ]);

        $plotA = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'plot_code' => 'P3-A1',
            'area' => 0.5,
            'land_relation' => 'OWNED',
            'status' => 'ACTIVE',
        ]);

        MemberPlotAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $memberA->id,
            'plot_id' => $plotA->id,
            'assignment_type' => 'OWNER',
            'start_date' => '2026-01-01',
            'status' => 'ACTIVE',
        ]);

        $season1 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'name' => 'Vụ Đông Xuân 2026',
            'crop' => 'Ớt Palermo',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-06-30',
            'status' => 'IN_PROGRESS',
        ]);

        $season2 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'name' => 'Vụ Đông Xuân 2026 Gối Đầu',
            'crop' => 'Cà chua Cherry',
            'start_date' => '2026-02-01',
            'expected_end_date' => '2026-07-30',
            'status' => 'IN_PROGRESS',
        ]);

        // Xuất kho 2.0 Lít gắn STRICT với $season1
        $issue1 = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'warehouse_id' => $warehouseA->id,
            'member_id' => $memberA->id,
            'crop_season_id' => $season1->id,
            'issue_number' => 'PXK-P3-001',
            'issue_date' => '2026-03-01',
            'issue_type' => 'CREDIT_ADVANCE',
            'is_credit' => true,
            'total_amount' => 300000,
            'status' => 'APPROVED',
            'empty_bottles_expected' => 2,
            'empty_bottles_returned' => 1,
            'created_by' => $ownerA->id,
        ]);
        StockIssueLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_issue_id' => $issue1->id,
            'material_id' => $material->id,
            'quantity' => 2.0,
            'unit_price' => 150000,
            'total_price' => 300000,
        ]);

        // Xuất kho 5.0 Lít ở $season2 (cùng xã viên & trùng khoảng ngày) -> KHÔNG được trộn vào $season1
        $issue2 = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'warehouse_id' => $warehouseA->id,
            'member_id' => $memberA->id,
            'crop_season_id' => $season2->id,
            'issue_number' => 'PXK-P3-002',
            'issue_date' => '2026-03-05',
            'issue_type' => 'CREDIT_ADVANCE',
            'is_credit' => true,
            'total_amount' => 750000,
            'status' => 'APPROVED',
            'created_by' => $ownerA->id,
        ]);
        StockIssueLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_issue_id' => $issue2->id,
            'material_id' => $material->id,
            'quantity' => 5.0,
            'unit_price' => 150000,
            'total_price' => 750000,
        ]);

        // Nhật ký A: VERIFIED, ghi qua farming_log_items = 500 ml (= 0.5 Lít)
        $logA = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season1->id,
            'plot_id' => $plotA->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-03-10',
            'status' => 'VERIFIED',
            'material_id' => $material->id,
            'quantity_applied' => 99, // cố tình khác item để test chống đếm trùng
            'unit' => 'Lít',
            'performed_by' => $ownerA->id,
        ]);
        FarmingLogItemModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $logA->id,
            'material_id' => $material->id,
            'material_name' => $material->name,
            'item_type' => 'PESTICIDE',
            'quantity_applied' => 500,
            'unit' => 'ml',
            'phi_days' => 3,
        ]);

        // Nhật ký B: SUBMITTED, ghi 1.0 Lít
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season1->id,
            'plot_id' => $plotA->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-03-12',
            'status' => 'SUBMITTED',
            'material_id' => $material->id,
            'quantity_applied' => 1.0,
            'unit' => 'Lít',
            'performed_by' => $ownerA->id,
        ]);

        // Nhật ký C: REJECTED -> PHẢI BỊ LOẠI BỎ
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season1->id,
            'plot_id' => $plotA->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-03-13',
            'status' => 'REJECTED',
            'material_id' => $material->id,
            'quantity_applied' => 5.0,
            'unit' => 'Lít',
            'performed_by' => $ownerA->id,
        ]);

        // Nhật ký D: VERIFIED, mua ngoài (is_external_purchase = true) = 0.3 Lít
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season1->id,
            'plot_id' => $plotA->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-03-14',
            'status' => 'VERIFIED',
            'material_id' => $material->id,
            'quantity_applied' => 300,
            'unit' => 'ml',
            'is_external_purchase' => true,
            'performed_by' => $ownerA->id,
        ]);

        // Test 1: Inventory reconciliation (Single Source of Truth)
        $resInv = $this->actingAs($ownerA)->getJson("/api/v1/inventory/reconciliation?crop_season_id={$season1->id}");
        $resInv->assertOk();
        $invItem = $resInv->json('data.items.0');
        $this->assertEquals(2.0, $invItem['issued_qty']);
        $this->assertEquals(0.5, $invItem['verified_used_qty']);
        $this->assertEquals(1.0, $invItem['unverified_used_qty']);
        $this->assertEquals(1.5, $invItem['logged_qty']);
        $this->assertEquals(0.3, $invItem['external_purchase_qty']);
        $this->assertEquals(0.5, $invItem['discrepancy']);
        $this->assertEquals('UNDER_LOGGED', $invItem['status']);
        $this->assertEquals('PUC-P3-01', $resInv->json('data.season.puc_code'));

        // Test 2: Drill-down evidence endpoint
        $resEv = $this->actingAs($ownerA)->getJson(
            "/api/v1/inventory/reconciliation/evidence?crop_season_id={$season1->id}&material_id={$material->id}"
        );
        $resEv->assertOk();
        $this->assertCount(1, $resEv->json('data.items.0.issue_evidence'));
        $this->assertCount(3, $resEv->json('data.items.0.log_evidence')); // logA, logB, logD (logC REJECTED excluded)

        // Test 3: Agriculture reconciliation parity + server-side recompute ignoring client tampering
        $resAg = $this->actingAs($ownerA)->getJson("/api/v1/crop-seasons/{$season1->id}/material-reconciliations");
        $resAg->assertOk();
        $this->assertEquals(2.0, $resAg->json('data.0.received_from_coop'));
        $this->assertEquals(1.5, $resAg->json('data.0.used_in_logbook'));
        $this->assertEquals(0.5, $resAg->json('data.0.verified_used_qty'));
        $this->assertEquals(1.0, $resAg->json('data.0.unverified_used_qty'));

        // Client attempts to tamper received_from_coop = 999 -> server MUST recompute = 2.0 & used = 1.5
        $resSave = $this->actingAs($ownerA)->postJson("/api/v1/crop-seasons/{$season1->id}/material-reconciliations", [
            'items' => [
                [
                    'material_id' => $material->id,
                    'opening_balance' => 0,
                    'received_from_coop' => 999,
                    'used_in_logbook' => 0,
                    'actual_closing_balance' => 0.5,
                    'empty_packaging_returned' => 1,
                    'reconciliation_notes' => 'Kiểm đếm còn 0.5 Lít tại kho hộ',
                ],
            ],
        ]);
        $resSave->assertOk();
        $this->assertEquals(2.0, $resSave->json('data.0.received_from_coop'));
        $this->assertEquals(1.5, $resSave->json('data.0.used_in_logbook'));
        $this->assertEquals(0.0, $resSave->json('data.0.variance'));

        // Test 4: Cross-tenant rejection (Principle A)
        $this->actingAs($ownerB)
            ->getJson("/api/v1/inventory/reconciliation?crop_season_id={$season1->id}")
            ->assertStatus(403);

        $this->actingAs($ownerA)
            ->getJson("/api/v1/inventory/reconciliation?crop_season_id={$season1->id}&member_id={$memberB->id}")
            ->assertStatus(404);
    }
}
