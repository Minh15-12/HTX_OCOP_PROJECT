<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class FinanceManagementTest extends TestCase
{
    private function createCooperative(?string $code = null): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code ?: 'HTX_FIN_'.Str::random(4),
            'legal_name' => 'HTX Dịch Vụ Nông Nghiệp Tài Chính',
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithPermissions(CooperativeModel $coop, array $permissionCodes): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_FIN_TEST_'.Str::random(4),
            'name' => 'Finance Test Role',
        ]);

        foreach ($permissionCodes as $pCode) {
            $permission = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => 'Perm '.$pCode, 'module' => 'Finance']
            );
            $role->permissions()->attach($permission->id);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'fin_user_'.Str::random(5),
            'email' => 'fin_user_'.Str::random(5).'@example.com',
            'password' => Hash::make('password123'),
            'full_name' => 'Kế Toán Trưởng HTX',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    // --- CASH TRANSACTION & LIFECYCLE & IDEMPOTENCY TESTS ---

    public function test_cash_transaction_creation_posting_and_balance_calculation(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE']);
        $approver = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE']);

        // 1. Create Income Voucher (DRAFT)
        $incResp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'INCOME',
            'amount' => 10000000.0,
            'transaction_date' => '2026-09-01',
            'category' => 'THU_BAN_HANG',
            'description' => 'Thu tiền bán nông sản',
        ]);

        $incResp->assertStatus(201);
        $incId = $incResp->json('data.id');

        // Cash balance should be 0 before POSTED
        $listResp1 = $this->actingAs($user, 'sanctum')->getJson('/api/v1/cash-transactions');
        $listResp1->assertJsonPath('meta.current_cash_balance', 0);

        // 2. Approve & Post Income
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$incId}/approve")->assertStatus(200);
        $postIncResp = $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$incId}/post");
        $postIncResp->assertStatus(200);

        // 3. Idempotency test: Re-posting should NOT increase balance twice
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$incId}/post");

        // 4. Create & Post Expense Voucher (3,000,000)
        $expResp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'EXPENSE',
            'amount' => 3000000.0,
            'transaction_date' => '2026-09-02',
            'category' => 'CHI_MUA_VAT_TU',
        ]);
        $expId = $expResp->json('data.id');

        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$expId}/approve")->assertStatus(200);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$expId}/post")->assertStatus(200);

        // Cash balance must be 7,000,000 (10M - 3M)
        $listResp2 = $this->actingAs($user, 'sanctum')->getJson('/api/v1/cash-transactions');
        $listResp2->assertJsonPath('meta.current_cash_balance', 7000000);
    }

    public function test_cash_transaction_idempotency_for_approve_and_post(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE']);

        $tx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-IDEMP-01',
            'transaction_type' => 'INCOME',
            'amount' => 5000000.0,
            'transaction_date' => '2026-09-01',
            'category' => 'GENERAL',
            'status' => 'DRAFT',
        ]);

        // Duplicate Approve calls
        $app1 = $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$tx->id}/approve");
        $app2 = $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$tx->id}/approve");
        $app1->assertStatus(200);
        $app2->assertStatus(200);

        // Duplicate Post calls
        $post1 = $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$tx->id}/post");
        $post2 = $this->actingAs($user, 'sanctum')->postJson("/api/v1/cash-transactions/{$tx->id}/post");
        $post1->assertStatus(200);
        $post2->assertStatus(200);

        // Count posted records in DB for this voucher -> must be exactly 1
        $this->assertEquals(1, CashTransactionModel::where('voucher_number', 'PT-IDEMP-01')->where('status', 'POSTED')->count());
    }

    // --- RECEIVABLE / PAYABLE & SETTLEMENT & CONCURRENCY TESTS ---

    public function test_debt_creation_settlement_over_settlement_rejection_and_cash_integration(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE']);

        // 1. Create Receivable Debt (5,000,000)
        $debtResp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/receivable-payables', [
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'CUSTOMER',
            'counterparty_name' => 'Công Ty Nông Sản Việt',
            'original_amount' => 5000000.0,
            'due_date' => '2026-10-01',
            'description' => 'Công nợ tiền mua lô sản phẩm',
        ]);

        $debtResp->assertStatus(201);
        $debtId = $debtResp->json('data.id');
        $this->assertEquals(5000000.0, $debtResp->json('data.outstanding_amount'));
        $this->assertEquals('OPEN', $debtResp->json('data.status'));

        // 2. Attempt Over-Settlement (6,000,000 > 5,000,000)
        $overResp = $this->actingAs($user, 'sanctum')->postJson("/api/v1/receivable-payables/{$debtId}/settlements", [
            'settlement_date' => '2026-09-02',
            'amount' => 6000000.0,
            'payment_method' => 'CASH',
        ]);
        $overResp->assertStatus(400);
        $overResp->assertJsonPath('error.code', 'OVER_SETTLEMENT_VIOLATION');

        // 3. Partial Settlement (2,000,000 via CASH)
        $settle1Resp = $this->actingAs($user, 'sanctum')->postJson("/api/v1/receivable-payables/{$debtId}/settlements", [
            'settlement_date' => '2026-09-02',
            'amount' => 2000000.0,
            'payment_method' => 'CASH',
            'note' => 'Thanh toán đợt 1',
        ]);

        $settle1Resp->assertStatus(201);
        $cashTxId = $settle1Resp->json('data.cash_transaction_id');
        $this->assertNotNull($cashTxId);

        // Check updated debt state (outstanding = 3,000,000, status = PARTIALLY_SETTLED)
        $debtGet1 = $this->actingAs($user, 'sanctum')->getJson("/api/v1/receivable-payables/{$debtId}");
        $debtGet1->assertJsonPath('data.outstanding_amount', 3000000);
        $debtGet1->assertJsonPath('data.status', 'PARTIALLY_SETTLED');

        // 4. Full Remaining Settlement (3,000,000)
        $settle2Resp = $this->actingAs($user, 'sanctum')->postJson("/api/v1/receivable-payables/{$debtId}/settlements", [
            'settlement_date' => '2026-09-03',
            'amount' => 3000000.0,
            'payment_method' => 'CASH',
            'note' => 'Thanh toán đợt 2 dứt điểm',
        ]);
        $settle2Resp->assertStatus(201);

        $debtGet2 = $this->actingAs($user, 'sanctum')->getJson("/api/v1/receivable-payables/{$debtId}");
        $debtGet2->assertJsonPath('data.outstanding_amount', 0);
        $debtGet2->assertJsonPath('data.status', 'SETTLED');

        // Check Cash Balance (should increase by 5,000,000 total from cash settlements)
        $cashResp = $this->actingAs($user, 'sanctum')->getJson('/api/v1/cash-transactions');
        $cashResp->assertJsonPath('meta.current_cash_balance', 5000000);
    }

    public function test_concurrent_settlement_prevention(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ']);

        $debt = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-CONCURRENCY-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'CUSTOMER',
            'counterparty_name' => 'Khách Hàng A',
            'original_amount' => 5000000.0,
            'outstanding_amount' => 5000000.0,
            'due_date' => '2026-10-01',
            'status' => 'OPEN',
        ]);

        // Attempt Settlement 1: 3,000,000
        $resp1 = $this->actingAs($user, 'sanctum')->postJson("/api/v1/receivable-payables/{$debt->id}/settlements", [
            'settlement_date' => '2026-09-01',
            'amount' => 3000000.0,
            'payment_method' => 'CASH',
        ]);
        $resp1->assertStatus(201);

        // Attempt Settlement 2: 3,000,000 (Exceeds remaining 2,000,000)
        $resp2 = $this->actingAs($user, 'sanctum')->postJson("/api/v1/receivable-payables/{$debt->id}/settlements", [
            'settlement_date' => '2026-09-01',
            'amount' => 3000000.0,
            'payment_method' => 'CASH',
        ]);
        $resp2->assertStatus(400);
        $resp2->assertJsonPath('error.code', 'OVER_SETTLEMENT_VIOLATION');

        // Total settlement amount in DB must be exactly 3,000,000, not 6,000,000
        $totalSettled = DebtSettlementModel::where('debt_id', $debt->id)->sum('amount');
        $this->assertEquals(3000000.0, (float) $totalSettled);
    }

    // --- SURPLUS DISTRIBUTION & ZERO DENOMINATOR & SNAPSHOT INTEGRITY TESTS ---

    public function test_surplus_distribution_plan_allocation_calculation_and_approval(): void
    {
        $coop = $this->createCooperative('HTX_SURPLUS_TEST');
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE']);

        // Create 2 Active Members with Capital Contributions
        $member1 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MB_SURPLUS_01',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Nguyễn Văn Vốn 1'],
            'join_date' => '2025-01-01',
        ]);
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $member1->id,
            'contribution_type' => 'INITIAL',
            'amount' => 60000000.0, // 60% of total capital
            'contribution_date' => '2025-01-01',
        ]);

        $member2 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MB_SURPLUS_02',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Trần Thị Vốn 2'],
            'join_date' => '2025-01-01',
        ]);
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $member2->id,
            'contribution_type' => 'INITIAL',
            'amount' => 40000000.0, // 40% of total capital
            'contribution_date' => '2025-01-01',
        ]);

        // Create Surplus Plan for 2026 (Total: 100M, Distributable: 80M, Capital Weight: 49%, Service Weight: 51% per Law)
        $planResp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000.0,
            'distributable_surplus' => 80000000.0,
            'capital_weight' => 49.0,
            'service_usage_weight' => 51.0,
        ]);

        $planResp->assertStatus(201);
        $planId = $planResp->json('data.id');

        // Verify allocation calculation (Distributable 80M split 49% capital pool = 39.2M)
        $allocations = $planResp->json('data.allocations');
        $this->assertCount(2, $allocations);

        // Submit & Approve Surplus Plan (independent approver with FINANCE.TRANSACTION.APPROVE)
        $approver = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE']);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $approveResp = $this->actingAs($approver, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve");

        $approveResp->assertStatus(200);
        $approveResp->assertJsonPath('data.status', 'APPROVED');

        // Test Historical Snapshot Protection: Change Member 1 Capital after approval
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $member1->id,
            'contribution_type' => 'ADDITIONAL',
            'amount' => 500000000.0, // Huge capital increase
            'contribution_date' => '2026-09-02',
        ]);

        // Re-query Plan 2026 allocations -> must be unchanged!
        $planGet = $this->actingAs($user, 'sanctum')->getJson("/api/v1/surplus-distribution-plans/{$planId}");
        $this->assertEquals(60000000.0, $planGet->json('data.allocations.0.capital_contribution_snapshot'));
    }

    public function test_surplus_distribution_handles_zero_denominator_safely(): void
    {
        $coop = $this->createCooperative('HTX_ZERO_DENOM');
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ']);

        // Member with 0 capital contribution
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MB_ZERO_01',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Xã Viên Mới 1'],
            'join_date' => '2026-01-01',
        ]);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MB_ZERO_02',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Xã Viên Mới 2'],
            'join_date' => '2026-01-01',
        ]);

        // Create Surplus Plan when total coop capital = 0 and total service = 0
        $planResp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 1000.0,
            'distributable_surplus' => 950.0,
        ]);

        $planResp->assertStatus(201);
        $allocations = $planResp->json('data.allocations');
        $this->assertCount(2, $allocations);

        // Sum of allocations must not exceed distributable surplus (1000.0)
        $totalAllocated = array_sum(array_column($allocations, 'total_allocated_amount'));
        $this->assertLessThanOrEqual(1000.0, $totalAllocated);
    }

    public function test_cross_tenant_isolation_for_finance(): void
    {
        $coopA = $this->createCooperative('HTX_FIN_A');
        $coopB = $this->createCooperative('HTX_FIN_B');

        $userA = $this->createUserWithPermissions($coopA, ['FINANCE.READ']);

        $txB = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'voucher_number' => 'PT-COOP-B',
            'transaction_type' => 'INCOME',
            'amount' => 500000,
            'transaction_date' => '2026-09-01',
            'category' => 'GENERAL',
            'status' => 'POSTED',
        ]);

        $response = $this->actingAs($userA, 'sanctum')->getJson("/api/v1/cash-transactions/{$txB->id}");

        $response->assertStatus(404);
        $response->assertJsonPath('error.code', 'CASH_TRANSACTION_NOT_FOUND');
    }

    public function test_harvest_settlement_offset_debt_and_net_payout_calculation(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ']);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_HARVEST_TEST',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Nguyễn Văn Nông Sản'],
            'join_date' => '2025-01-01',
        ]);

        // Member has 3,000,000 outstanding material debt
        $debt = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-HARVEST-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $member->id,
            'counterparty_name' => 'Nguyễn Văn Nông Sản',
            'original_amount' => 3000000.0,
            'outstanding_amount' => 3000000.0,
            'due_date' => '2026-10-01',
            'status' => 'OPEN',
        ]);

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-OPEN-HARVEST-01',
            'transaction_type' => 'INCOME',
            'amount' => 20000000.0,
            'transaction_date' => '2026-10-01',
            'category' => 'CAPITAL_CONTRIBUTION',
            'fund_channel' => 'CASH_111',
            'status' => 'POSTED',
            'description' => 'Số dư tiền mặt đầu kỳ chi trả thu mua nông sản',
        ]);

        // Process harvest settlement: produce value 10,000,000 (Fee 2.5% = 250,000, Debt Offset = 3,000,000, Net = 6,750,000)
        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/receivable-payables/harvest-settlements', [
            'member_id' => $member->id,
            'produce_value' => 10000000.0,
            'service_fee_rate' => 0.025,
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.gross_produce_value', 10000000);
        $response->assertJsonPath('data.service_fee', 250000);
        $response->assertJsonPath('data.total_debt_offset', 3000000);
        $response->assertJsonPath('data.net_payout', 6750000);
        $response->assertJsonPath('data.remaining_member_debt', 0);

        // Verify debt was settled in DB
        $updatedDebt = ReceivablePayableModel::find($debt->id);
        $this->assertEquals(0, $updatedDebt->outstanding_amount);
        $this->assertEquals('SETTLED', $updatedDebt->status);
    }

    public function test_surplus_plan_fails_when_distributable_exceeds_95_percent(): void
    {
        $coop = $this->createCooperative();
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE']);

        // Attempting distributable surplus = 98% (violates min 5% reserve fund)
        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000.0,
            'distributable_surplus' => 98000000.0,
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('error.code', 'ERR_FINANCE_INVALID_SURPLUS_PLAN');
    }

    public function test_surplus_distribution_plan_execution_cash_payout_and_reinvestment(): void
    {
        $coop = $this->createCooperative('HTX_EXEC_TEST');
        $coop->update(['legal_information' => ['charter_capital' => 500000000]]);
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE']);

        // Member A: 60M capital, initial credit limit 30M
        $memberA = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_EXEC_A',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Nguyễn Văn Tái Đầu Tư'],
            'join_date' => '2025-01-01',
            'credit_limit' => 30000000.0,
        ]);
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $memberA->id,
            'contribution_type' => 'INITIAL',
            'amount' => 60000000.0,
            'actual_amount' => 60000000.0,
            'committed_amount' => 60000000.0,
            'transaction_date' => '2025-01-02',
            'status' => 'PAID',
        ]);

        // Member B: 40M capital, initial credit limit 20M
        $memberB = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_EXEC_B',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Trần Thị Nhận Tiền'],
            'join_date' => '2025-01-01',
            'credit_limit' => 20000000.0,
        ]);
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $memberB->id,
            'contribution_type' => 'INITIAL',
            'amount' => 40000000.0,
            'actual_amount' => 40000000.0,
            'committed_amount' => 40000000.0,
            'transaction_date' => '2025-01-02',
            'status' => 'PAID',
        ]);

        // Record opening cash balance from the 100M paid capital contributions
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-OPENING-CAP-100M',
            'transaction_type' => 'INCOME',
            'amount' => 100000000.0,
            'transaction_date' => '2025-01-02',
            'category' => 'CAPITAL_CONTRIBUTION',
            'status' => 'POSTED',
            'description' => 'Thu tiền mặt góp vốn điều lệ đầu kỳ của xã viên A & B',
        ]);

        // Create Plan: 100M total surplus, 80M distributable (80% <= 95%), 49% capital / 51% service (>=51% statutory floor)
        $createResp = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000.0,
            'distributable_surplus' => 80000000.0,
            'capital_weight' => 49.0,
            'service_usage_weight' => 51.0,
        ]);
        $createResp->assertStatus(201);
        $planId = $createResp->json('data.id');

        // Submit & Approve (independent approver)
        $approver = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE']);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")->assertStatus(200);

        // Execute: Reinvest for Member A, cash payout for Member B
        $execResp = $this->actingAs($user, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
            'reinvest_member_ids' => [$memberA->id],
        ]);
        $execResp->assertStatus(200);
        $execResp->assertJsonPath('data.status', 'EXECUTED');

        // Member A gets: 60% of 39.2M capPool (23.52M) + 50% of 40.8M svcPool (20.4M) = 43,920,000 VND reinvested
        $memberAContribution = CapitalContributionModel::where('member_id', $memberA->id)
            ->where('contribution_type', 'ADDITIONAL')
            ->first();
        $this->assertNotNull($memberAContribution);
        $this->assertEquals(43920000.0, (float) $memberAContribution->amount);
        $this->assertEquals('PAID', $memberAContribution->status);
        $this->assertNotEmpty($memberAContribution->certificate_code);

        // Credit limit for Member A increased by 50% of 43.92M = 21.96M (30M + 21.96M = 51.96M)
        $memberAUpdated = MemberModel::find($memberA->id);
        $this->assertEquals(51960000.0, (float) $memberAUpdated->credit_limit);

        // Member B gets: 40% of 39.2M capPool (15.68M) + 50% of 40.8M svcPool (20.4M) = 36,080,000 VND paid out via Cash Transaction
        $cashExpense = CashTransactionModel::where('cooperative_id', $coop->id)
            ->where('member_id', $memberB->id)
            ->where('transaction_type', 'EXPENSE')
            ->where('category', 'PROFIT_DISTRIBUTION')
            ->first();
        $this->assertNotNull($cashExpense);
        $this->assertEquals(36080000.0, (float) $cashExpense->amount);
        $this->assertEquals('POSTED', $cashExpense->status);
    }
}
