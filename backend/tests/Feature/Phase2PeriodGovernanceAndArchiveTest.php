<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodBalanceModel;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class Phase2PeriodGovernanceAndArchiveTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(CooperativeModel $coop, string $roleCode, array $perms): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($perms as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => explode('.', $code)[0]]
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'full_name' => $roleCode.' Tester',
            'email' => strtolower($roleCode).'_'.Str::random(5).'@htx.vn',
            'password' => bcrypt('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_preclose_checklist_blocks_unposted_vouchers_then_seals_balances_with_tamper_detection(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-GOV-01',
            'legal_name' => 'HTX Kiểm Thử Khóa Sổ',
            'tax_code' => '5801888001',
            'status' => 'ACTIVE',
        ]);

        $accountant = $this->makeUser($coop, 'ACCOUNTANT', ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE', 'REPORT.READ']);
        $director = $this->makeUser($coop, 'HTX_OWNER', ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE', 'REPORT.READ']);

        // Open Q1 & Q2 2026
        $q1Id = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/accounting-periods', [
            'period_code' => '2026-Q1',
            'start_date' => '2026-01-01',
            'end_date' => '2026-03-31',
        ])->assertStatus(201)->json('data.id');

        $q2Id = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/accounting-periods', [
            'period_code' => '2026-Q2',
            'start_date' => '2026-04-01',
            'end_date' => '2026-06-30',
        ])->assertStatus(201)->json('data.id');

        // Create a DRAFT cash voucher in Q1
        $txId = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'voucher_number' => 'PT-GOV-Q1',
            'transaction_type' => 'INCOME',
            'amount' => 100000000,
            'transaction_date' => '2026-02-15',
            'category' => 'BAN_NONG_SAN',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Thu bán nông sản Q1',
        ])->assertStatus(201)->json('data.id');

        // 1. Pre-close check for Q1 must report can_close=false due to DRAFT voucher
        $checkQ1 = $this->actingAs($accountant, 'sanctum')->getJson("/api/v1/accounting-periods/{$q1Id}/pre-close-check");
        $checkQ1->assertStatus(200)
            ->assertJsonPath('data.can_close', false)
            ->assertJsonPath('data.summary_preview.unposted_vouchers_count', 1);

        // Attempting to close Q1 fails 422 PRECLOSE_CHECKLIST_FAILED
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/accounting-periods/{$q1Id}/close")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'PRECLOSE_CHECKLIST_FAILED');

        // Attempting to close Q2 before Q1 is closed also fails 422 PRECLOSE_CHECKLIST_FAILED
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/accounting-periods/{$q2Id}/close")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'PRECLOSE_CHECKLIST_FAILED');

        // 2. Approve (by director - SoD) and Post voucher -> now Q1 passes all 4 checks!
        $this->actingAs($director, 'sanctum')->postJson("/api/v1/cash-transactions/{$txId}/approve")->assertStatus(200);
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/cash-transactions/{$txId}/post")->assertStatus(200);

        $this->actingAs($accountant, 'sanctum')->getJson("/api/v1/accounting-periods/{$q1Id}/pre-close-check")
            ->assertStatus(200)
            ->assertJsonPath('data.can_close', true);

        // Close Q1 -> seals accounting_period_balances with SHA-256
        $closedRes = $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/accounting-periods/{$q1Id}/close");
        $closedRes->assertStatus(200)
            ->assertJsonPath('data.status', 'CLOSED');
        $this->assertNotEmpty($closedRes->json('data.snapshot_hash'));

        // Verify sealed balances & SHA-256 integrity
        $balRes = $this->actingAs($accountant, 'sanctum')->getJson("/api/v1/accounting-periods/{$q1Id}/balances");
        $balRes->assertStatus(200)
            ->assertJsonPath('data.is_sealed', true)
            ->assertJsonPath('data.hash_verified', true)
            ->assertJsonPath('data.totals.closing_debit', 100000000)
            ->assertJsonPath('data.totals.closing_credit', 100000000);

        // Tamper a sealed row directly in DB -> hash_verified MUST become false!
        AccountingPeriodBalanceModel::withoutTenantScope()
            ->where('accounting_period_id', $q1Id)
            ->where('account_code', '112')
            ->update(['closing_debit' => 99999999]);

        $tamperedRes = $this->actingAs($accountant, 'sanctum')->getJson("/api/v1/accounting-periods/{$q1Id}/balances");
        $tamperedRes->assertStatus(200)
            ->assertJsonPath('data.hash_verified', false);
    }

    public function test_controlled_reopen_rbac_and_reverse_order_plus_year_end_911_and_archive_tenant_isolation(): void
    {
        Storage::fake('local');
        Config::set('filesystems.evidence_disk', 'local');

        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-ARC-A',
            'legal_name' => 'HTX Lưu Trữ A',
            'tax_code' => '5801888011',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-ARC-B',
            'legal_name' => 'HTX Lưu Trữ B',
            'tax_code' => '5801888022',
            'status' => 'ACTIVE',
        ]);

        $accountantA = $this->makeUser($coopA, 'ACCOUNTANT', ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE', 'REPORT.READ']);
        $ownerA = $this->makeUser($coopA, 'HTX_OWNER', ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE', 'REPORT.READ']);
        $ownerB = $this->makeUser($coopB, 'HTX_OWNER', ['FINANCE.READ', 'FINANCE.UPDATE', 'REPORT.READ']);

        $p1Id = $this->actingAs($accountantA, 'sanctum')->postJson('/api/v1/accounting-periods', [
            'period_code' => '2025-H1',
            'start_date' => '2025-01-01',
            'end_date' => '2025-06-30',
        ])->assertStatus(201)->json('data.id');

        $p2Id = $this->actingAs($accountantA, 'sanctum')->postJson('/api/v1/accounting-periods', [
            'period_code' => '2025-H2',
            'start_date' => '2025-07-01',
            'end_date' => '2025-12-31',
        ])->assertStatus(201)->json('data.id');

        // Post income & expense in 2025-H2
        $txInc = $this->actingAs($accountantA, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'voucher_number' => 'PT-2025-H2',
            'transaction_type' => 'INCOME',
            'amount' => 80000000,
            'transaction_date' => '2025-09-10',
            'category' => 'BAN_NONG_SAN',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Thu bán hàng H2 2025',
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($ownerA, 'sanctum')->postJson("/api/v1/cash-transactions/{$txInc}/approve")->assertStatus(200);
        $this->actingAs($accountantA, 'sanctum')->postJson("/api/v1/cash-transactions/{$txInc}/post")->assertStatus(200);

        $txExp = $this->actingAs($accountantA, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'voucher_number' => 'PC-2025-H2',
            'transaction_type' => 'EXPENSE',
            'amount' => 20000000,
            'transaction_date' => '2025-10-15',
            'category' => 'CHI_PHI_VAN_HANH',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Chi vận hành H2 2025',
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($ownerA, 'sanctum')->postJson("/api/v1/cash-transactions/{$txExp}/approve")->assertStatus(200);
        $this->actingAs($accountantA, 'sanctum')->postJson("/api/v1/cash-transactions/{$txExp}/post")->assertStatus(200);

        // 1. Execute Year-End Closing 2025 (TK 911 -> TK 421: 60M surplus)
        $yeRes = $this->actingAs($accountantA, 'sanctum')->postJson('/api/v1/accounting-periods/year-end-close', [
            'year' => 2025,
        ]);
        $yeRes->assertStatus(200)
            ->assertJsonPath('data.already_closed', false)
            ->assertJsonPath('data.net_surplus_transferred', 60000000);

        // Idempotent retry
        $this->actingAs($accountantA, 'sanctum')->postJson('/api/v1/accounting-periods/year-end-close', [
            'year' => 2025,
        ])->assertStatus(200)->assertJsonPath('data.already_closed', true);

        // Close H1 then H2
        $this->actingAs($accountantA, 'sanctum')->postJson("/api/v1/accounting-periods/{$p1Id}/close")->assertStatus(200);
        $this->actingAs($accountantA, 'sanctum')->postJson("/api/v1/accounting-periods/{$p2Id}/close")->assertStatus(200);

        // 2. Archive H2 -> creates ZIP with SHA-256 and allows download; Tenant B blocked with 404
        $archRes = $this->actingAs($accountantA, 'sanctum')->postJson("/api/v1/accounting-periods/{$p2Id}/archive");
        $archRes->assertStatus(200);
        $archHash = $archRes->json('data.archive_hash');
        $this->assertNotEmpty($archHash);

        $dlRes = $this->actingAs($accountantA, 'sanctum')->get("/api/v1/accounting-periods/{$p2Id}/archive/download");
        $dlRes->assertStatus(200);
        $this->assertEquals($archHash, $dlRes->headers->get('X-Archive-SHA256'));

        // Cross-tenant download must fail 404
        $this->actingAs($ownerB, 'sanctum')->get("/api/v1/accounting-periods/{$p2Id}/archive/download")
            ->assertStatus(404);

        // 3. Reopen guards: ACCOUNTANT forbidden (403); HTX_OWNER cannot reopen H1 while H2 is CLOSED (422)
        $this->actingAs($accountantA, 'sanctum')->postJson("/api/v1/accounting-periods/{$p2Id}/reopen", [
            'reason' => 'Kế toán tự ý mở khóa không đủ thẩm quyền',
        ])->assertStatus(403);

        $this->actingAs($ownerA, 'sanctum')->postJson("/api/v1/accounting-periods/{$p1Id}/reopen", [
            'reason' => 'Thử mở kỳ H1 khi kỳ H2 vẫn đang khóa sổ',
        ])->assertStatus(422)->assertJsonPath('error.code', 'LATER_PERIOD_STILL_CLOSED');

        // HTX_OWNER reopens H2 successfully
        $this->actingAs($ownerA, 'sanctum')->postJson("/api/v1/accounting-periods/{$p2Id}/reopen", [
            'reason' => 'Điều chỉnh bút toán theo kiến nghị Ban Kiểm Soát HTX',
        ])->assertStatus(200)->assertJsonPath('data.status', 'OPEN');

        $this->assertDatabaseHas('accounting_periods', [
            'id' => $p2Id,
            'status' => 'OPEN',
        ]);
        $this->assertEquals(0, AccountingPeriodBalanceModel::withoutTenantScope()->where('accounting_period_id', $p2Id)->count());
    }

    public function test_receivable_payables_as_of_date_reconstructs_historical_outstanding_and_aging(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-ASOF',
            'legal_name' => 'HTX Công Nợ Quá Khứ',
            'tax_code' => '5801888033',
            'status' => 'ACTIVE',
        ]);
        $user = $this->makeUser($coop, 'ACCOUNTANT', ['FINANCE.READ']);

        // Debt incurred 2025-02-01 (10M, due 2025-06-30), settled 4M on 2025-08-01 and 6M on 2026-01-15 -> currently SETTLED (0)
        $debt = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-ASOF-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_name' => 'Xã viên Lịch Sử',
            'original_amount' => 10000000,
            'outstanding_amount' => 0,
            'incurred_date' => '2025-02-01',
            'due_date' => '2025-06-30',
            'status' => 'SETTLED',
        ]);

        DebtSettlementModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_id' => $debt->id,
            'settlement_type' => 'MANUAL',
            'payment_method' => 'BANK_TRANSFER',
            'amount' => 4000000,
            'settlement_date' => '2025-08-01',
            'status' => 'POSTED',
        ]);
        DebtSettlementModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_id' => $debt->id,
            'settlement_type' => 'MANUAL',
            'payment_method' => 'BANK_TRANSFER',
            'amount' => 6000000,
            'settlement_date' => '2026-01-15',
            'status' => 'POSTED',
        ]);

        // 1. At 2025-05-01: full 10M outstanding & still current (before due_date 2025-06-30)
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/receivable-payables/summary?as_of_date=2025-05-01')
            ->assertStatus(200)
            ->assertJsonPath('data.total_receivable', 10000000)
            ->assertJsonPath('data.aging_breakdown.current', 10000000);

        // 2. At 2025-12-31: 6M still outstanding & >90 days overdue from 2025-06-30
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/receivable-payables/summary?as_of_date=2025-12-31')
            ->assertStatus(200)
            ->assertJsonPath('data.total_receivable', 6000000)
            ->assertJsonPath('data.aging_breakdown.overdue_90_plus', 6000000);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/receivable-payables?as_of_date=2025-12-31')
            ->assertStatus(200)
            ->assertJsonPath('data.0.outstanding_amount', 6000000)
            ->assertJsonPath('data.0.status', 'PARTIALLY_SETTLED');

        // 3. At 2026-02-01: fully settled -> 0 outstanding
        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/receivable-payables/summary?as_of_date=2026-02-01')
            ->assertStatus(200)
            ->assertJsonPath('data.total_receivable', 0)
            ->assertJsonPath('data.total_open_debts_count', 0);
    }
}
