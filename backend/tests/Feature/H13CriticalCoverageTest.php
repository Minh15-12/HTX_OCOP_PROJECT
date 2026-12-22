<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Tests\TestCase;
use ZipArchive;

class H13CriticalCoverageTest extends TestCase
{
    private function createCoop(string $suffix): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_H13_'.$suffix,
            'legal_name' => 'HTX Kiểm thử '.$suffix,
            'status' => 'ACTIVE',
        ]);
    }

    private function createUser(string $roleCode, ?string $coopId, array $perms = []): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );
        foreach ($perms as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'H13']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'h13_'.strtolower($roleCode).'_'.Str::random(5),
            'email' => 'h13_'.Str::random(6).'@test.local',
            'password' => Hash::make('password123'),
            'full_name' => 'H13 '.$roleCode,
            'cooperative_id' => $coopId,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    private function extractXlsxXml(string $binary): string
    {
        $tmp = tempnam(sys_get_temp_dir(), 'xlsx_test_');
        file_put_contents($tmp, $binary);
        $zip = new ZipArchive;
        $opened = $zip->open($tmp);
        $this->assertTrue($opened === true, 'Response must be a valid .xlsx ZIP archive');
        $content = ($zip->getFromName('xl/worksheets/sheet1.xml') ?: '').($zip->getFromName('xl/sharedStrings.xml') ?: '');
        $zip->close();
        @unlink($tmp);

        return $content;
    }

    public function test_role_controller_blocks_system_admin_sod_permissions_and_non_admin_mutations(): void
    {
        $coop = $this->createCoop('ROLE');
        $sysAdmin = $this->createUser('SYSTEM_ADMIN', null, ['ROLE.MANAGE', 'ROLE.READ']);
        $owner = $this->createUser('HTX_OWNER', $coop->id, ['ROLE.READ']);

        $sysAdminRole = RoleModel::where('code', 'SYSTEM_ADMIN')->firstOrFail();
        PermissionModel::firstOrCreate(['code' => 'FINANCE.TRANSACTION.APPROVE'], ['id' => (string) Str::uuid(), 'name' => 'Approve Finance', 'module' => 'FINANCE']);
        PermissionModel::firstOrCreate(['code' => 'STOCK.APPROVE'], ['id' => (string) Str::uuid(), 'name' => 'Approve Stock', 'module' => 'INVENTORY']);

        $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/roles', [
                'code' => 'ROLE_EVIL',
                'name' => 'Evil Role',
            ])
            ->assertStatus(403);

        $this->actingAs($sysAdmin, 'sanctum')
            ->putJson("/api/v1/roles/{$sysAdminRole->id}/permissions", [
                'permissions' => ['FINANCE.TRANSACTION.APPROVE', 'STOCK.APPROVE'],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'FORBIDDEN_SOD_VIOLATION');
    }

    public function test_excel_exports_strictly_isolate_tenants_and_cashbook_search_filters(): void
    {
        $coopA = $this->createCoop('EXPA');
        $coopB = $this->createCoop('EXPB');
        $userA = $this->createUser('HTX_OWNER', $coopA->id, ['REPORT.EXPORT', 'REPORT.READ']);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'member_code' => 'MEM-ALPHA-001',
            'identity_information' => ['full_name' => 'Xã viên Alpha'],
            'status' => 'ACTIVE',
            'member_type' => 'OFFICIAL',
            'joined_date' => now()->toDateString(),
        ]);
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'member_code' => 'MEM-SECRET-999',
            'identity_information' => ['full_name' => 'Xã viên Tenant B'],
            'status' => 'ACTIVE',
            'member_type' => 'OFFICIAL',
            'joined_date' => now()->toDateString(),
        ]);

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-MATCH-001',
            'transaction_type' => 'INCOME',
            'amount' => 1000000,
            'transaction_date' => now()->toDateString(),
            'category' => 'SALES_REVENUE',
            'description' => 'MATCH_NEEDLE',
            'status' => 'POSTED',
        ]);
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-OTHER-002',
            'transaction_type' => 'INCOME',
            'amount' => 2000000,
            'transaction_date' => now()->toDateString(),
            'category' => 'SALES_REVENUE',
            'description' => 'UNRELATED_ROW',
            'status' => 'POSTED',
        ]);
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'voucher_number' => 'PT-TENANTB-999',
            'transaction_type' => 'INCOME',
            'amount' => 9000000,
            'transaction_date' => now()->toDateString(),
            'category' => 'SALES_REVENUE',
            'description' => 'MATCH_NEEDLE',
            'status' => 'POSTED',
        ]);

        $memResp = $this->actingAs($userA, 'sanctum')->get('/api/v1/reports/export/members');
        $memResp->assertStatus(200);
        $memXml = $this->extractXlsxXml($memResp->streamedContent());
        $this->assertStringContainsString('MEM-ALPHA-001', $memXml);
        $this->assertStringNotContainsString('MEM-SECRET-999', $memXml);

        $cashResp = $this->actingAs($userA, 'sanctum')->get('/api/v1/reports/export/cash-book?search=match_needle');
        $cashResp->assertStatus(200);
        $cashXml = $this->extractXlsxXml($cashResp->streamedContent());
        $this->assertStringContainsString('PT-MATCH-001', $cashXml);
        $this->assertStringNotContainsString('PT-OTHER-002', $cashXml);
        $this->assertStringNotContainsString('PT-TENANTB-999', $cashXml);
    }

    public function test_farming_log_batch_sync_handles_malformed_items_gracefully(): void
    {
        $coop = $this->createCoop('SYNC');
        $user = $this->createUser('AGRICULTURE_OFFICER', $coop->id, ['FARMING_LOG.CREATE', 'FARMING_LOG.READ']);

        $resp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/farming-logs/batch-sync', [
            'logs' => [
                ['client_uuid' => 'bad-item-1'], // missing required keys
                ['client_uuid' => 'bad-item-2', 'crop_season_id' => (string) Str::uuid()],
            ],
        ]);

        $resp->assertStatus(200);
        $this->assertSame('ERROR', $resp->json('data.0.status'));
        $this->assertSame('ERROR', $resp->json('data.1.status'));
    }

    public function test_packaging_return_requires_approved_issue_and_caps_at_expected(): void
    {
        $coop = $this->createCoop('PKG');
        $user = $this->createUser('STOREKEEPER', $coop->id, ['STOCK.UPDATE', 'STOCK.READ', 'INVENTORY.UPDATE']);

        $draftIssue = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'issue_number' => 'PXK-PKG-DRAFT',
            'issue_date' => now()->toDateString(),
            'status' => 'DRAFT',
            'empty_bottles_expected' => 5,
            'empty_bottles_returned' => 0,
        ]);

        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$draftIssue->id}/return-packaging", [
                'returned_count' => 2,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_ISSUE_STATE');

        $approvedIssue = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'issue_number' => 'PXK-PKG-OK',
            'issue_date' => now()->toDateString(),
            'status' => 'APPROVED',
            'empty_bottles_expected' => 5,
            'empty_bottles_returned' => 0,
        ]);

        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$approvedIssue->id}/return-packaging", [
                'returned_count' => 6,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'PACKAGING_RETURN_EXCEEDS_EXPECTED');

        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$approvedIssue->id}/return-packaging", [
                'returned_count' => 3,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.packaging_returned_status', 'PARTIALLY_RETURNED');

        $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$approvedIssue->id}/return-packaging", [
                'returned_count' => 2,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.packaging_returned_status', 'COMPLETED');
    }

    public function test_auth_logout_revokes_current_token(): void
    {
        $coop = $this->createCoop('LOGOUT');
        $user = $this->createUser('HTX_OWNER', $coop->id);
        $token = $user->createToken('test-device')->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(200);

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_dashboard_report_includes_h7_summary_fields(): void
    {
        $coop = $this->createCoop('DASH');
        $user = $this->createUser('HTX_OWNER', $coop->id, ['REPORT.READ']);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MEM-DASH-1',
            'identity_information' => ['full_name' => 'Active Mem'],
            'status' => 'ACTIVE',
            'member_type' => 'OFFICIAL',
            'joined_date' => now()->toDateString(),
        ]);
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MEM-DASH-2',
            'identity_information' => ['full_name' => 'Pending Mem'],
            'status' => 'PROSPECTIVE',
            'member_type' => 'OFFICIAL',
            'joined_date' => now()->toDateString(),
        ]);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/reports/dashboard')
            ->assertStatus(200)
            ->assertJsonPath('data.members.total_members', 2)
            ->assertJsonPath('data.members.active_members', 1)
            ->assertJsonPath('data.members.pending_members', 1)
            ->assertJsonStructure([
                'data' => [
                    'members' => ['total_members', 'active_members', 'pending_members'],
                    'finance' => ['pending_receivables_count'],
                    'agriculture' => ['active_season_name', 'pending_farming_logs_count'],
                    'inventory' => ['low_stock_count'],
                ],
            ]);
    }
}
