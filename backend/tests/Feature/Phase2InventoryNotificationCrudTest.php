<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonBomModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class Phase2InventoryNotificationCrudTest extends TestCase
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

    public function test_bom_credit_issue_auto_submits_notifies_warehouse_and_enforces_sod_and_summary(): void
    {
        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P2_A',
            'legal_name' => 'HTX Nông Nghiệp Phase 2 Alpha',
            'tax_code' => '5809990001',
            'address' => 'Lâm Đồng',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P2_B',
            'legal_name' => 'HTX Khác Tenant Beta',
            'status' => 'ACTIVE',
        ]);

        $creator = $this->createCoopUser($coopA, 'AGRICULTURE_OFFICER', ['INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE', 'REPORT.READ']);
        $storekeeper = $this->createCoopUser($coopA, 'STOREKEEPER', ['INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE', 'REPORT.READ']);
        $accountant = $this->createCoopUser($coopA, 'ACCOUNTANT', ['INVENTORY.READ', 'REPORT.READ']);
        $otherCoopStorekeeper = $this->createCoopUser($coopB, 'STOREKEEPER', ['INVENTORY.READ', 'INVENTORY.UPDATE', 'REPORT.READ']);

        $warehouseA = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'warehouse_code' => 'KHO-ALPHA',
            'name' => 'Kho Vật Tư Alpha',
            'status' => 'ACTIVE',
        ]);
        $warehouseB = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'warehouse_code' => 'KHO-BETA',
            'name' => 'Kho Vật Tư Beta',
            'status' => 'ACTIVE',
        ]);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'member_code' => 'XV-P2-01',
            'identity_information' => ['full_name' => 'Trần Văn Xã Viên', 'id_card_number' => '068088001234', 'address' => 'Thôn 2'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'credit_limit' => 20000000,
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'sku' => 'NPK-P2-01',
            'name' => 'Phân bón NPK Phase 2',
            'category' => 'FERTILIZER',
            'unit' => 'BAO',
            'account_code' => '1521',
            'status' => 'ACTIVE',
        ]);

        // Seed approved receipt in Warehouse A only (100 bao)
        $rcp = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouseA->id,
            'receipt_date' => '2026-03-01',
            'payment_mode' => 'CREDIT_PAYABLE',
            'supplier_information' => ['name' => 'NCC Phân Bón Miền Nam'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 100, 'unit_price' => 150000, 'batch_code' => 'LOT-A1'],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcp}/submit")->assertStatus(200);
        $this->actingAs($storekeeper, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcp}/approve")->assertStatus(200);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'unit_code' => 'PU-P2',
            'name' => 'Vùng trồng Phase 2',
            'crop' => 'Ớt Chuông',
            'area' => 10.5,
            'status' => 'ACTIVE',
        ]);
        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Hè Thu 2026',
            'crop' => 'Ớt Chuông',
            'start_date' => '2026-03-01',
            'expected_end_date' => '2026-09-01',
            'status' => 'ACTIVE',
        ]);
        $bom = CropSeasonBomModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'material_id' => $material->id,
            'planned_quantity' => 50,
            'issued_quantity' => 0,
            'estimated_unit_price' => 180000,
        ]);

        // Issue from BOM with auto_submit = true -> SUBMITTED immediately + Notifications sent
        $issueResp = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouseB->id, // intentionally wrong warehouse first!
            'issue_date' => '2026-03-10',
            'member_id' => $member->id,
            'crop_season_id' => $season->id,
            'is_credit' => true,
            'auto_submit' => true,
            'purpose' => 'Xuất nợ BOM Hè Thu',
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 20, 'unit_price' => 180000],
            ],
        ])->assertStatus(201);

        $issueId = $issueResp->json('data.id');
        $issueResp->assertJsonPath('data.status', 'SUBMITTED');
        $issueResp->assertJsonPath('data.crop_season_name', 'Vụ Hè Thu 2026');

        // Storekeeper & Accountant in Coop A receive notification; Coop B does NOT
        $this->assertTrue($storekeeper->unreadNotifications()->where('data', 'like', "%{$issueId}%")->exists());
        $this->assertTrue($accountant->unreadNotifications()->where('data', 'like', "%{$issueId}%")->exists());
        $this->assertFalse($otherCoopStorekeeper->unreadNotifications()->where('data', 'like', "%{$issueId}%")->exists());

        // Pending summary & Dashboard summary reflect pending BOM issue
        $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/inventory/pending-summary')
            ->assertStatus(200)
            ->assertJsonPath('data.pending_issues_count', 1)
            ->assertJsonPath('data.pending_bom_issues_count', 1);

        $this->actingAs($otherCoopStorekeeper, 'sanctum')->getJson('/api/v1/inventory/pending-summary')
            ->assertStatus(200)
            ->assertJsonPath('data.pending_issues_count', 0);

        $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/reports/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.inventory.pending_bom_issues_count', 1);

        // Creator cannot self-approve (403 SoD)
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/approve")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SEPARATION_OF_DUTIES_VIOLATION');

        // Warehouse B has no stock -> warehouse-scoped FEFO blocks approval!
        $this->actingAs($storekeeper, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/approve")
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'INSUFFICIENT_STOCK');

        // Cancel & recreate against Warehouse A, then approve
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/cancel")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CANCELLED');

        $validIssueId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouseA->id,
            'issue_date' => '2026-03-11',
            'member_id' => $member->id,
            'crop_season_id' => $season->id,
            'is_credit' => true,
            'auto_submit' => true,
            'purpose' => 'Xuất nợ BOM Kho Alpha',
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 20, 'unit_price' => 180000],
            ],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($storekeeper, 'sanctum')->postJson("/api/v1/stock-issues/{$validIssueId}/approve")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'APPROVED');

        // BOM issued_quantity updated to 20 & Receivable created
        $this->assertEquals(20.0, (float) $bom->fresh()->issued_quantity);
        $this->assertDatabaseHas('receivable_payables', [
            'cooperative_id' => $coopA->id,
            'source_transaction_id' => $validIssueId,
            'original_amount' => 3600000.0,
        ]);

        // Voucher 02 returns dynamic cooperative, real warehouse name, and Vietnamese currency words
        $v02 = $this->actingAs($storekeeper, 'sanctum')->getJson("/api/v1/stock-issues/{$validIssueId}/voucher-02")
            ->assertStatus(200);
        $v02->assertJsonPath('data.cooperative.legal_name', 'HTX Nông Nghiệp Phase 2 Alpha');
        $v02->assertJsonPath('data.export_warehouse', 'Kho Vật Tư Alpha');
        $v02->assertJsonPath('data.recipient.full_name', 'Trần Văn Xã Viên');
        $this->assertStringContainsString('Ba triệu sáu trăm nghìn đồng chẵn', (string) $v02->json('data.total_amount_in_words'));
    }

    public function test_inv_rule_005_stock_count_lock_draft_crud_batches_disposal_and_31_banned_substances(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P2_LOCK',
            'legal_name' => 'HTX Kiểm Kê & CRUD',
            'status' => 'ACTIVE',
        ]);
        $otherCoop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P2_OTHER',
            'legal_name' => 'HTX Khác Tenant',
            'status' => 'ACTIVE',
        ]);

        $maker = $this->createCoopUser($coop, 'HTX_STAFF', ['INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE', 'INVENTORY.DELETE']);
        $approver = $this->createCoopUser($coop, 'STOREKEEPER', ['INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE', 'INVENTORY.DELETE']);
        $otherUser = $this->createCoopUser($otherCoop, 'HTX_OWNER', ['INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE', 'INVENTORY.DELETE']);

        // 1. 31 Banned substances check (e.g., Fipronil from TT 75/2025/TT-BNNMT) + account_code persistence
        $this->actingAs($maker, 'sanctum')->postJson('/api/v1/materials', [
            'sku' => 'BANNED-FIP-01',
            'name' => 'Thuốc trừ sâu Fipronil 50SC',
            'category' => 'PESTICIDE',
            'unit' => 'CHAI',
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_SUPPLY_PROHIBITED_SUBSTANCE');

        $toolMatId = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/materials', [
            'sku' => 'TOOL-1525-01',
            'name' => 'Máy đo pH đất',
            'category' => 'TOOL',
            'unit' => 'CAI',
            'account_code' => '1525',
            'is_durable_tool' => true,
        ])->assertStatus(201)
            ->assertJsonPath('data.account_code', '1525')
            ->assertJsonPath('data.is_durable_tool', true)
            ->json('data.id');

        // 2. Draft CRUD for StockReceipt & StockIssue & StockCount
        $rcpId = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'receipt_date' => '2026-04-01',
            'payment_mode' => 'CREDIT_PAYABLE',
            'lines' => [['material_id' => $toolMatId, 'quantity' => 5, 'unit_price' => 500000, 'batch_code' => 'LOT-PH-01']],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($maker, 'sanctum')->patchJson("/api/v1/stock-receipts/{$rcpId}", [
            'receipt_date' => '2026-04-02',
            'payment_mode' => 'CREDIT_PAYABLE',
            'lines' => [['material_id' => $toolMatId, 'quantity' => 8, 'unit_price' => 500000, 'batch_code' => 'LOT-PH-01']],
        ])->assertStatus(200)->assertJsonPath('data.total_amount', 4000000);

        // Open StockCount blocks receipt approval (INV-RULE-005)
        $countId = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-counts', [
            'count_date' => '2026-04-02',
            'reason' => 'Kiểm kê định kỳ tháng 4',
            'lines' => [['material_id' => $toolMatId, 'actual_quantity' => 0]],
        ])->assertStatus(201)->json('data.id');

        // Edit DRAFT StockCount
        $this->actingAs($maker, 'sanctum')->patchJson("/api/v1/stock-counts/{$countId}", [
            'count_date' => '2026-04-02',
            'reason' => 'Kiểm kê tháng 4 (sửa lý do)',
            'lines' => [['material_id' => $toolMatId, 'actual_quantity' => 0]],
        ])->assertStatus(200)->assertJsonPath('data.reason', 'Kiểm kê tháng 4 (sửa lý do)');

        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpId}/submit")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpId}/approve")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INV_STOCK_COUNT_LOCKED');

        // Delete DRAFT StockCount unlocks receipt approval
        $this->actingAs($maker, 'sanctum')->deleteJson("/api/v1/stock-counts/{$countId}")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpId}/approve")->assertStatus(200);

        // 3. Real MaterialBatches API + Dispose + Cross-Tenant isolation
        $batchesResp = $this->actingAs($approver, 'sanctum')->getJson('/api/v1/material-batches?search=LOT-PH-01')
            ->assertStatus(200)
            ->assertJsonPath('data.0.quantity', 8);
        $batchId = $batchesResp->json('data.0.id');

        $this->actingAs($otherUser, 'sanctum')->postJson("/api/v1/material-batches/{$batchId}/dispose", ['reason' => 'Hack cross tenant'])
            ->assertStatus(404);

        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/material-batches/{$batchId}/dispose", ['reason' => 'Hỏng do ẩm mốc'])
            ->assertStatus(200)
            ->assertJsonPath('data.quantity', 0)
            ->assertJsonPath('data.status', 'DISPOSED');

        // Verify GL Dr 632 / Cr 152 posted for 4,000,000 disposal
        $this->assertDatabaseHas('journal_entries', [
            'cooperative_id' => $coop->id,
            'source_type' => 'MATERIAL_BATCH_DISPOSAL',
            'source_id' => $batchId,
        ]);

        // Also test DRAFT StockIssue update & delete
        $draftIssId = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-issues', [
            'issue_date' => '2026-04-03',
            'lines' => [['material_id' => $toolMatId, 'quantity' => 1, 'unit_price' => 500000]],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($maker, 'sanctum')->patchJson("/api/v1/stock-issues/{$draftIssId}", [
            'issue_date' => '2026-04-04',
            'purpose' => 'Sửa nội dung phiếu nháp',
            'lines' => [['material_id' => $toolMatId, 'quantity' => 2, 'unit_price' => 500000]],
        ])->assertStatus(200)->assertJsonPath('data.total_amount', 1000000);

        $this->actingAs($maker, 'sanctum')->deleteJson("/api/v1/stock-issues/{$draftIssId}")->assertStatus(200);
    }
}
