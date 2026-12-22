<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\Services\CashTransactionService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class AccountingStateTransitionAndDecisionTableTest extends TestCase
{
    use RefreshDatabase;

    private function createCoopAndUser(array $permissions): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TEST-'.Str::random(4),
            'legal_name' => 'HTX Kiểm thử Kế toán',
            'status' => 'ACTIVE',
        ]);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'kt_'.Str::random(6),
            'full_name' => 'Kế toán Kiểm thử',
            'email' => 'kt-'.Str::random(5).'@test.local',
            'password' => bcrypt('password'),
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_'.Str::random(5),
            'name' => 'Test Role',
        ]);

        $permIds = [];
        foreach ($permissions as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'module' => explode('.', $code)[0], 'name' => $code]
            );
            $permIds[] = $perm->id;
        }
        $role->permissions()->sync($permIds);
        $user->roles()->attach($role->id);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'TV-'.Str::random(4),
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Xã viên Kiểm thử'],
        ]);

        return [$coop, $user];
    }

    /** TC-KT-01: State Transition - Block DRAFT -> POSTED */
    public function test_tc_kt_01_cash_transaction_cannot_post_directly_from_draft(): void
    {
        [$coop, $user] = $this->createCoopAndUser(['FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.READ']);
        $this->actingAs($user, 'sanctum');

        $tx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-DRAFT-01',
            'transaction_type' => 'INCOME',
            'amount' => 1000000,
            'transaction_date' => '2026-12-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'DRAFT',
        ]);

        $resp = $this->postJson("/api/v1/cash-transactions/{$tx->id}/post");
        $resp->assertStatus(400);
    }

    /** TC-KT-02: State Transition - Full lifecycle DRAFT -> APPROVED -> POSTED -> REVERSED */
    public function test_tc_kt_02_cash_transaction_full_lifecycle_and_reversal_guard(): void
    {
        [$coop, $user] = $this->createCoopAndUser([
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE',
        ]);
        $this->actingAs($user, 'sanctum');

        $create = $this->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'INCOME',
            'amount' => 5000000,
            'transaction_date' => '2026-12-01',
            'category' => 'BAN_NONG_SAN',
            'description' => 'Thu bán hàng OCOP',
        ]);
        $create->assertStatus(201);
        $id = $create->json('data.id');

        $approver = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'approver_'.Str::random(6),
            'full_name' => 'Giám đốc Kiểm thử',
            'email' => 'approver-'.Str::random(5).'@test.local',
            'password' => bcrypt('password'),
            'status' => 'ACTIVE',
        ]);
        $approverRole = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_APPR_'.Str::random(5),
            'name' => 'Approver Role',
        ]);
        $approvePerm = PermissionModel::firstOrCreate(
            ['code' => 'FINANCE.TRANSACTION.APPROVE'],
            ['id' => (string) Str::uuid(), 'module' => 'FINANCE', 'name' => 'FINANCE.TRANSACTION.APPROVE']
        );
        $approverRole->permissions()->sync([$approvePerm->id]);
        $approver->roles()->attach($approverRole->id);

        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$id}/approve")->assertStatus(200);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$id}/post")->assertStatus(200);

        $service = app(CashTransactionService::class);
        $this->assertEquals(5000000.0, $service->calculateCashBalance($coop->id));

        // Reverse
        $rev = $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$id}/reverse", [
            'reason' => 'Nhập nhầm số tiền thu bán hàng',
        ]);
        $rev->assertStatus(200);
        $this->assertEquals(0.0, $service->calculateCashBalance($coop->id));

        // Second reverse must fail
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$id}/reverse", [
            'reason' => 'Thử đảo lần 2',
        ])->assertStatus(422);
    }

    /** TC-KT-03: State Transition - Surplus plan cannot approve from DRAFT */
    public function test_tc_kt_03_surplus_plan_cannot_approve_directly_from_draft(): void
    {
        [$coop, $user] = $this->createCoopAndUser(['FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.READ']);
        $this->actingAs($user, 'sanctum');

        $planResp = $this->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000,
            'distributable_surplus' => 90000000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Kiểm thử chuyển trạng thái',
        ]);
        $planResp->assertStatus(201);
        $planId = $planResp->json('data.id');

        $approver = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'gd_'.Str::random(6),
            'full_name' => 'Giám đốc Duyệt Thặng dư',
            'email' => 'gd-'.Str::random(5).'@test.local',
            'password' => bcrypt('password'),
            'status' => 'ACTIVE',
        ]);
        $approverRole = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_GD_'.Str::random(5),
            'name' => 'Director Role',
        ]);
        $approvePerm = PermissionModel::firstOrCreate(
            ['code' => 'FINANCE.TRANSACTION.APPROVE'],
            ['id' => (string) Str::uuid(), 'module' => 'FINANCE', 'name' => 'FINANCE.TRANSACTION.APPROVE']
        );
        $approverRole->permissions()->sync([$approvePerm->id]);
        $approver->roles()->attach($approverRole->id);

        $this->actingAs($approver, 'sanctum')
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_PLAN_STATE');
    }

    /** TC-KT-04: Decision Table - AuditLog RBAC */
    public function test_tc_kt_04_audit_logs_require_audit_read_permission(): void
    {
        [$coop, $noPermUser] = $this->createCoopAndUser(['FINANCE.READ']);
        $this->actingAs($noPermUser, 'sanctum')->getJson('/api/v1/audit-logs')->assertStatus(403);

        [, $auditUser] = $this->createCoopAndUser(['AUDIT.READ']);
        $this->actingAs($auditUser, 'sanctum')->getJson('/api/v1/audit-logs')->assertStatus(200);
    }

    /** TC-KT-05: Decision Table - Hash Chain detects direct DB payload tampering */
    public function test_tc_kt_05_verify_hash_chain_detects_tampered_payload(): void
    {
        [$coop, $user] = $this->createCoopAndUser(['AUDIT.READ']);
        $this->actingAs($user, 'sanctum');

        $entityId = (string) Str::uuid();
        $payload = json_encode([
            'action' => 'CASH_TRANSACTION_POSTED',
            'entity_type' => 'CashTransaction',
            'entity_id' => $entityId,
            'before' => null,
            'after' => ['amount' => 1000],
            'actor_id' => $user->id,
            'cooperative_id' => $coop->id,
            'request_id' => null,
        ]);

        AuditEventModel::create([
            'id' => (string) Str::uuid(),
            'actor_id' => $user->id,
            'action' => 'CASH_TRANSACTION_POSTED',
            'entity_type' => 'CashTransaction',
            'entity_id' => $entityId,
            'before_reference' => null,
            'after_reference' => ['amount' => 1000],
            'cooperative_id' => $coop->id,
            'prev_hash' => null,
            'current_hash' => hash('sha256', $payload),
            'created_at' => now(),
        ]);

        // Verify immutability / tamper detection on both PostgreSQL 16 (trigger + hash check) and SQLite
        if (DB::connection()->getDriverName() === 'pgsql') {
            $triggerBlocked = false;
            try {
                DB::transaction(function () use ($coop): void {
                    DB::table('audit_events')->where('cooperative_id', $coop->id)->update(['action' => 'TAMPERED_ACTION']);
                });
            } catch (QueryException $e) {
                $triggerBlocked = str_contains($e->getMessage(), 'append-only');
            }
            $this->assertTrue($triggerBlocked, 'PostgreSQL trigger must block UPDATE on audit_events');

            AuditEventModel::create([
                'id' => (string) Str::uuid(),
                'actor_id' => $user->id,
                'action' => 'TAMPERED_ACTION',
                'entity_type' => 'CashTransaction',
                'entity_id' => $entityId,
                'before_reference' => null,
                'after_reference' => ['amount' => 999999],
                'cooperative_id' => $coop->id,
                'prev_hash' => hash('sha256', $payload),
                'current_hash' => hash('sha256', $payload),
                'created_at' => now()->addSecond(),
            ]);
        } else {
            DB::table('audit_events')->where('cooperative_id', $coop->id)->update(['action' => 'TAMPERED_ACTION']);
        }

        $result = app(AuditQueryService::class)->verifyHashChain($coop->id);
        $this->assertFalse($result['is_valid']);
        $this->assertStringContainsString('PAYLOAD_TAMPERED', json_encode($result));
    }

    /** TC-KT-07: BVA - Cash negative balance boundary (exact balance vs balance + 1) */
    public function test_tc_kt_07_cash_expense_boundary_value_analysis(): void
    {
        [$coop, $user] = $this->createCoopAndUser([
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE',
        ]);
        $this->actingAs($user, 'sanctum');

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-BVA-01',
            'transaction_type' => 'INCOME',
            'amount' => 10000000,
            'transaction_date' => '2026-12-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);

        // Over boundary: 10,000,001 -> 422
        $over = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-BVA-OVER',
            'transaction_type' => 'EXPENSE',
            'amount' => 10000001,
            'transaction_date' => '2026-12-01',
            'category' => 'CHI_PHI_VAN_HANH',
            'status' => 'APPROVED',
        ]);
        $this->postJson("/api/v1/cash-transactions/{$over->id}/post")->assertStatus(422);

        // Exact boundary: 10,000,000 -> 200
        $exact = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-BVA-EXACT',
            'transaction_type' => 'EXPENSE',
            'amount' => 10000000,
            'transaction_date' => '2026-12-01',
            'category' => 'CHI_PHI_VAN_HANH',
            'status' => 'APPROVED',
        ]);
        $this->postJson("/api/v1/cash-transactions/{$exact->id}/post")->assertStatus(200);
    }

    /** TC-KT-08: BVA - Surplus 5% common fund boundary (95% vs 95.01%) */
    public function test_tc_kt_08_surplus_reserve_fund_boundary_value_analysis(): void
    {
        [$coop, $user] = $this->createCoopAndUser(['FINANCE.CREATE', 'FINANCE.READ']);
        $this->actingAs($user, 'sanctum');

        $this->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000,
            'distributable_surplus' => 95000001,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Test vượt biên 95%',
        ])->assertStatus(422);

        $this->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000,
            'distributable_surplus' => 95000000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Test tại biên 95%',
        ])->assertStatus(201);
    }

    /** TC-KT-09: Decision Table - Financial Statements TT 71/2024 channel & scope split */
    public function test_tc_kt_09_financial_statements_split_channels_and_scopes(): void
    {
        [$coop, $user] = $this->createCoopAndUser(['FINANCE.READ']);
        $this->actingAs($user, 'sanctum');

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-INT-01',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'INTERNAL_MEMBER',
            'amount' => 3000000,
            'transaction_date' => '2026-12-01',
            'category' => 'PHI_DICH_VU_HTX',
            'status' => 'POSTED',
        ]);

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-EXT-01',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 7000000,
            'transaction_date' => '2026-12-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);

        $resp = $this->getJson('/api/v1/reports/financial-statements?year=2026');
        $resp->assertStatus(200)
            ->assertJsonPath('data.b01_htx.cash_111', 3000000)
            ->assertJsonPath('data.b01_htx.bank_112', 7000000)
            ->assertJsonPath('data.b02_htx.internal.revenue', 3000000)
            ->assertJsonPath('data.b02_htx.external.revenue', 7000000);
    }
}
