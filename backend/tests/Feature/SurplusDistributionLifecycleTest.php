<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class SurplusDistributionLifecycleTest extends TestCase
{
    private function createCoop(string $name, float $charterCapital = 200000000): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_'.Str::upper(Str::random(5)),
            'legal_name' => $name,
            'charter_capital' => $charterCapital,
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithPermissions(CooperativeModel $coop, array $permissions, string $fullName = 'User Test'): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_'.Str::upper(Str::random(6)),
            'name' => 'Role '.$fullName,
        ]);

        foreach ($permissions as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Finance']
            );
            $role->permissions()->attach($perm->id);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'u_'.Str::lower(Str::random(6)),
            'email' => 'u_'.Str::lower(Str::random(6)).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => $fullName,
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    private function createActiveMemberWithCapital(CooperativeModel $coop, string $code, string $name, float $paidCapital, string $type = 'OFFICIAL'): MemberModel
    {
        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => $code,
            'member_type' => $type,
            'status' => 'ACTIVE',
            'committed_capital' => $paidCapital,
            'credit_limit' => 10000000,
            'identity_information' => [
                'full_name' => $name,
                'bank_name' => 'Agribank Lâm Đồng',
                'bank_account' => '5400205123456',
            ],
            'admission_date' => '2025-01-01',
        ]);

        if ($paidCapital > 0) {
            CapitalContributionModel::create([
                'id' => (string) Str::uuid(),
                'member_id' => $member->id,
                'contribution_type' => 'INITIAL',
                'amount' => $paidCapital,
                'actual_amount' => $paidCapital,
                'committed_amount' => $paidCapital,
                'transaction_date' => '2025-01-15',
                'status' => 'PAID',
            ]);
        }

        return $member;
    }

    public function test_full_lifecycle_reject_recalculate_sod_approve_and_mixed_bank_reinvest_execution(): void
    {
        $coop = $this->createCoop('HTX Tân Tiến Test', 250000000);
        $accountant = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE'], 'Kế toán A');
        $director = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE'], 'Giám đốc B');

        // 5 equal active members (40M each = 200M total paid capital; each holds 20% <= 30% cap)
        $m1 = $this->createActiveMemberWithCapital($coop, 'TV001', 'Nguyễn Văn Một', 40000000);
        $m2 = $this->createActiveMemberWithCapital($coop, 'TV002', 'Trần Thị Hai', 40000000);
        $m3 = $this->createActiveMemberWithCapital($coop, 'TV003', 'Lê Văn Ba', 40000000);
        $m4 = $this->createActiveMemberWithCapital($coop, 'TV004', 'Phạm Thị Bốn', 40000000);
        $m5 = $this->createActiveMemberWithCapital($coop, 'TV005', 'Hoàng Văn Năm', 40000000);

        // Put 100M into BANK_112 (CASH_111 stays 0)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-BANK-2026',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'INTERNAL_MEMBER',
            'amount' => 100000000,
            'transaction_date' => '2026-06-15',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);

        // 1. Create plan (100M total, 5% reserve = 5M, 95M distributable, 70% service / 30% capital)
        $createRes = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000,
            'distributable_surplus' => 95000000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'reserve_fund_rate' => 5,
        ]);
        $createRes->assertStatus(201);
        $planId = $createRes->json('data.id');

        // Verify exact sum of allocations equals 95,000,000 (Largest Remainder rounding)
        $allocs = $createRes->json('data.allocations');
        $this->assertCount(5, $allocs);
        $sumAllocated = array_sum(array_column($allocs, 'total_allocated_amount'));
        $this->assertEquals(95000000.0, round($sumAllocated, 2));
        $this->assertEquals('Agribank Lâm Đồng', $allocs[0]['bank_name']);

        // 2. Submit -> Director rejects with reason
        $this->actingAs($accountant, 'sanctum')
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'SUBMITTED');

        $rejectRes = $this->actingAs($director, 'sanctum')
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/reject", [
                'reason' => 'Đề nghị trích thêm 5% Quỹ chung không chia lên 10%',
            ]);
        $rejectRes->assertStatus(200)
            ->assertJsonPath('data.status', 'REJECTED')
            ->assertJsonPath('data.rejection_reason', 'Đề nghị trích thêm 5% Quỹ chung không chia lên 10%');

        // 3. Accountant updates rejected plan (10% reserve = 10M, 90M distributable -> 18M/member) -> resets to DRAFT
        $updateRes = $this->actingAs($accountant, 'sanctum')
            ->putJson("/api/v1/surplus-distribution-plans/{$planId}", [
                'financial_year' => 2026,
                'total_surplus' => 100000000,
                'distributable_surplus' => 90000000,
                'capital_weight' => 30,
                'service_usage_weight' => 70,
                'reserve_fund_rate' => 10,
            ]);
        $updateRes->assertStatus(200)
            ->assertJsonPath('data.status', 'DRAFT')
            ->assertJsonPath('data.distributable_surplus', 90000000);

        // Recalculate keeps exact sum
        $this->actingAs($accountant, 'sanctum')
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/recalculate")
            ->assertStatus(200)
            ->assertJsonPath('data.distributable_surplus', 90000000);

        // 4. Resubmit & Director approves (with Idempotency-Key)
        $this->actingAs($accountant, 'sanctum')
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")
            ->assertStatus(200);

        $approveKey = (string) Str::uuid();
        $this->actingAs($director, 'sanctum')
            ->withHeader('Idempotency-Key', $approveKey)
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'APPROVED');

        // 5. Execute on CASH_111 fails because CASH_111 balance is 0 (money is in BANK_112)
        $this->actingAs($accountant, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
                'reinvest_member_ids' => [$m1->id],
                'fund_channel' => 'CASH_111',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INSUFFICIENT_CASH_BALANCE');

        // 6. Execute on BANK_112 succeeds: m1 reinvests 18M (58M / 218M = 26.6% <= 30%), m2..m5 receive 72M via BANK_112
        $execKey = (string) Str::uuid();
        $execRes = $this->actingAs($accountant, 'sanctum')
            ->withHeader('Idempotency-Key', $execKey)
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
                'reinvest_member_ids' => [$m1->id],
                'fund_channel' => 'BANK_112',
            ]);

        $execRes->assertStatus(200)
            ->assertJsonPath('data.status', 'EXECUTED')
            ->assertJsonPath('data.executed_fund_channel', 'BANK_112');

        // Verify DB state: 4 BANK_112 cash expense vouchers (18M each = 72M), 1 capital contribution (18M)
        $bankPayouts = CashTransactionModel::where('cooperative_id', $coop->id)
            ->where('category', 'PROFIT_DISTRIBUTION')
            ->where('fund_channel', 'BANK_112')
            ->get();
        $this->assertCount(4, $bankPayouts);
        $this->assertEquals(72000000.0, (float) $bankPayouts->sum('amount'));

        $reinvestCap = CapitalContributionModel::where('member_id', $m1->id)
            ->where('contribution_type', 'ADDITIONAL')
            ->first();
        $this->assertNotNull($reinvestCap);
        $this->assertEquals(18000000.0, (float) $reinvestCap->amount);
        $this->assertNotEmpty($reinvestCap->certificate_code);

        // Verify double-entry journal entry: Debit 421 (100M) = Credit 414 (10M) + Credit 112 (72M) + Credit 411 (18M)
        $je = JournalEntryModel::where('cooperative_id', $coop->id)
            ->where('source_type', 'SURPLUS_PLAN')
            ->where('source_id', $planId)
            ->first();
        $this->assertNotNull($je);
        $lines = JournalLineModel::where('journal_entry_id', $je->id)->get();
        $this->assertEquals(100000000.0, (float) $lines->where('account_code', '421')->sum('debit_amount'));
        $this->assertEquals(10000000.0, (float) $lines->where('account_code', '414')->sum('credit_amount'));
        $this->assertEquals(72000000.0, (float) $lines->where('account_code', '112')->sum('credit_amount'));
        $this->assertEquals(18000000.0, (float) $lines->where('account_code', '411')->sum('credit_amount'));

        // Verify idempotent retry with new key does NOT double-post cash or capital
        $this->actingAs($accountant, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
                'reinvest_member_ids' => [$m1->id],
                'fund_channel' => 'BANK_112',
            ])
            ->assertStatus(200);
        $this->assertEquals(4, CashTransactionModel::where('cooperative_id', $coop->id)->where('category', 'PROFIT_DISTRIBUTION')->count());
    }

    public function test_cancel_draft_allows_recreating_plan_for_same_year_and_enforces_tenant_isolation(): void
    {
        $coopA = $this->createCoop('HTX Alpha');
        $coopB = $this->createCoop('HTX Beta');
        $userA = $this->createUserWithPermissions($coopA, ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE'], 'Admin A');
        $userB = $this->createUserWithPermissions($coopB, ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE'], 'Admin B');

        $this->createActiveMemberWithCapital($coopA, 'TV-A1', 'Xã viên A1', 10000000);

        $createRes = $this->actingAs($userA, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 50000000,
            'distributable_surplus' => 47500000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Khởi tạo thử nghiệm để kiểm tra hủy',
        ]);
        $createRes->assertStatus(201);
        $planId = $createRes->json('data.id');

        // Cross-tenant isolation: User B cannot view, update, cancel, submit, approve, or execute Coop A's plan
        $this->actingAs($userB, 'sanctum')->getJson("/api/v1/surplus-distribution-plans/{$planId}")->assertStatus(404);
        $this->actingAs($userB, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/cancel", ['reason' => 'Cross tenant attempt'])->assertStatus(404);
        $this->actingAs($userB, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(404);

        // User A cancels draft -> can recreate for 2026
        $this->actingAs($userA, 'sanctum')
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/cancel", [
                'reason' => 'Lập sai niên độ cần tạo lại phương án chính thức',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'CANCELLED');

        $recreateRes = $this->actingAs($userA, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 60000000,
            'distributable_surplus' => 57000000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Phương án chính thức sau khi hủy nháp cũ',
        ]);
        $recreateRes->assertStatus(201)
            ->assertJsonPath('data.total_surplus', 60000000);
    }

    public function test_batch_reinvest_30_percent_cap_is_order_independent(): void
    {
        // 4 equal members, each has 25M paid capital (25% each, total 100M, charter_capital = 0 -> uses paid capital).
        // When ALL 4 reinvest 25M each (total +100M -> final paid 200M), each member has 50M / 200M = 25% <= 30%!
        // Previously, sequential loop checked member #1 as 50M / 125M = 40% > 30% and failed falsely!
        $coop = $this->createCoop('HTX Đồng Đều', 0);
        $accountant = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE'], 'Kế toán');
        $director = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE'], 'Giám đốc');

        for ($i = 1; $i <= 4; $i++) {
            $this->createActiveMemberWithCapital($coop, "TV0{$i}", "Xã viên {$i}", 25000000);
        }

        $planId = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 110000000,
            'distributable_surplus' => 100000000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Kiểm thử tái đầu tư toàn đợt 4 xã viên bình đẳng',
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $this->actingAs($director, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")
            ->assertStatus(200);

        $this->actingAs($accountant, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
                'reinvest_as_capital' => true,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'EXECUTED');
    }
}
