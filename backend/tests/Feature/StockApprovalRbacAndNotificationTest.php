<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class StockApprovalRbacAndNotificationTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(
        CooperativeModel $coop,
        string $roleCode,
        array $permCodes = [],
        string $status = 'ACTIVE'
    ): UserModel {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($permCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => explode('.', $code)[0]]
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => strtolower($roleCode).'_'.Str::random(6),
            'full_name' => $roleCode.' Test User',
            'email' => strtolower($roleCode).'.'.Str::random(6).'@htx.vn',
            'password' => bcrypt('Secret123!'),
            'status' => $status,
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_system_admin_and_users_without_stock_approve_are_blocked_from_approving_all_stock_docs(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_SOD_'.Str::random(4),
            'legal_name' => 'HTX Kiểm Tra Phân Quyền Kho',
            'status' => 'ACTIVE',
        ]);

        $creator = $this->makeUser($coop, 'HTX_STAFF', ['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE']);
        $sysAdmin = $this->makeUser($coop, 'SYSTEM_ADMIN');
        $approver = $this->makeUser($coop, 'HTX_DIRECTOR', ['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE', 'STOCK.APPROVE']);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_code' => 'KHO-SOD-01',
            'name' => 'Kho Chính SoD',
            'status' => 'ACTIVE',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'MAT-SOD-01',
            'name' => 'Phân hữu cơ SoD',
            'category' => 'FERTILIZER',
            'unit' => 'BAO',
            'status' => 'ACTIVE',
        ]);

        // 1. Stock Receipt
        $receiptId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouse->id,
            'receipt_date' => '2026-06-01',
            'payment_mode' => 'CREDIT_PAYABLE',
            'supplier_information' => ['name' => 'NCC Kiểm Thử'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 50, 'unit_price' => 100000, 'batch_code' => 'LOT-SOD-1'],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/submit")->assertStatus(200);

        $this->actingAs($sysAdmin, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/approve")->assertStatus(403);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/approve")->assertStatus(403);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/approve")->assertStatus(200);

        // 2. Stock Issue
        $issueId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-06-02',
            'issue_type' => 'INTERNAL_USE',
            'is_credit' => false,
            'purpose' => 'Xuất kiểm thử phân quyền',
            'auto_submit' => true,
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 5, 'unit_price' => 100000],
            ],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($sysAdmin, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/approve")->assertStatus(403);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/approve")->assertStatus(403);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/approve")->assertStatus(200);

        // 3. Stock Count
        $countId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-counts', [
            'count_date' => '2026-06-03',
            'reason' => 'Kiểm kê phân quyền',
            'scope' => ['warehouse_id' => $warehouse->id],
            'lines' => [
                ['material_id' => $material->id, 'actual_quantity' => 45],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-counts/{$countId}/complete")->assertStatus(200);

        $this->actingAs($sysAdmin, 'sanctum')->postJson("/api/v1/stock-counts/{$countId}/approve")->assertStatus(403);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-counts/{$countId}/approve")->assertStatus(403);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-counts/{$countId}/approve")->assertStatus(200);

        // Approver WITH STOCK.APPROVE still cannot self-approve their own stock issue (403 SoD)
        $selfIssueId = $this->actingAs($approver, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-06-04',
            'issue_type' => 'INTERNAL_USE',
            'is_credit' => false,
            'purpose' => 'Tự lập tự duyệt kiểm thử SoD',
            'auto_submit' => true,
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 1, 'unit_price' => 100000],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$selfIssueId}/approve")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SEPARATION_OF_DUTIES_VIOLATION');

        // RoleController forbids assigning STOCK.APPROVE to SYSTEM_ADMIN
        $sysAdminRole = RoleModel::where('code', 'SYSTEM_ADMIN')->firstOrFail();
        $this->actingAs($sysAdmin, 'sanctum')
            ->putJson("/api/v1/roles/{$sysAdminRole->id}/permissions", ['permissions' => ['STOCK.APPROVE']])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'FORBIDDEN_SOD_VIOLATION');
    }

    public function test_notifications_target_only_other_active_eligible_approvers_and_cover_stock_counts(): void
    {
        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_NOTIF_A',
            'legal_name' => 'HTX Thông Báo Alpha',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_NOTIF_B',
            'legal_name' => 'HTX Thông Báo Beta',
            'status' => 'ACTIVE',
        ]);

        // Creator has STOCK.APPROVE, submitter is a different user -> BOTH must be excluded!
        $creator = $this->makeUser($coopA, 'STOREKEEPER', ['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE', 'STOCK.APPROVE']);
        $submitter = $this->makeUser($coopA, 'HTX_STAFF', ['INVENTORY.READ', 'INVENTORY.UPDATE']);
        $otherDirector = $this->makeUser($coopA, 'HTX_DIRECTOR', ['INVENTORY.READ', 'INVENTORY.UPDATE', 'STOCK.APPROVE']);
        $inactiveOwner = $this->makeUser($coopA, 'HTX_OWNER', ['INVENTORY.READ', 'STOCK.APPROVE'], 'INACTIVE');
        $sysAdmin = $this->makeUser($coopA, 'SYSTEM_ADMIN');
        $accountant = $this->makeUser($coopA, 'ACCOUNTANT', ['INVENTORY.READ', 'FINANCE.READ']);
        $otherCoopOwner = $this->makeUser($coopB, 'HTX_OWNER', ['INVENTORY.READ', 'STOCK.APPROVE']);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'warehouse_code' => 'KHO-NT-01',
            'name' => 'Kho Thông Báo',
            'status' => 'ACTIVE',
        ]);
        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'sku' => 'MAT-NT-01',
            'name' => 'Thuốc sinh học NT',
            'category' => 'PESTICIDE',
            'unit' => 'CHAI',
            'status' => 'ACTIVE',
        ]);

        // Receipt created by $creator, submitted by $submitter
        $receiptId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouse->id,
            'receipt_date' => '2026-06-01',
            'payment_mode' => 'CREDIT_PAYABLE',
            'supplier_information' => ['name' => 'NCC NT'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 10, 'unit_price' => 50000, 'batch_code' => 'LOT-NT-1'],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($submitter, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/submit")->assertStatus(200);

        $this->assertTrue($otherDirector->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());
        $this->assertFalse($creator->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());
        $this->assertFalse($submitter->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());
        $this->assertFalse($sysAdmin->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());
        $this->assertFalse($inactiveOwner->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());
        $this->assertFalse($accountant->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());
        $this->assertFalse($otherCoopOwner->unreadNotifications()->where('data', 'like', "%{$receiptId}%")->exists());

        // Stock Count created by $creator, completed by $submitter -> emits STOCK_COUNT_PENDING
        $countId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-counts', [
            'count_date' => '2026-06-02',
            'reason' => 'Kiểm kê gửi thông báo',
            'scope' => ['warehouse_id' => $warehouse->id],
            'lines' => [
                ['material_id' => $material->id, 'actual_quantity' => 10],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($submitter, 'sanctum')->postJson("/api/v1/stock-counts/{$countId}/complete")->assertStatus(200);

        $this->assertTrue(
            $otherDirector->unreadNotifications()
                ->where('data', 'like', '%STOCK_COUNT_PENDING%')
                ->where('data', 'like', "%{$countId}%")
                ->exists()
        );
        $this->assertFalse($creator->unreadNotifications()->where('data', 'like', "%{$countId}%")->exists());
        $this->assertFalse($submitter->unreadNotifications()->where('data', 'like', "%{$countId}%")->exists());
        $this->assertFalse($sysAdmin->unreadNotifications()->where('data', 'like', "%{$countId}%")->exists());
        $this->assertFalse($inactiveOwner->unreadNotifications()->where('data', 'like', "%{$countId}%")->exists());
        $this->assertFalse($otherCoopOwner->unreadNotifications()->where('data', 'like', "%{$countId}%")->exists());
    }
}
