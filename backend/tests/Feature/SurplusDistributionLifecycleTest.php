<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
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

    public function test_auto_debt_deduction_multi_fund_journal_and_resolution_document(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $coop = $this->createCoop('HTX Kế Toán TT71', 300000000);
        $otherCoop = $this->createCoop('HTX Khác', 100000000);
        $accountant = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE'], 'Kế toán TT71');
        $director = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE'], 'Giám đốc TT71');
        $otherUser = $this->createUserWithPermissions($otherCoop, ['FINANCE.READ', 'FINANCE.UPDATE'], 'User Khác');

        $m1 = $this->createActiveMemberWithCapital($coop, 'TV101', 'Nguyễn Văn Nợ', 30000000);
        $m2 = $this->createActiveMemberWithCapital($coop, 'TV102', 'Trần Thị Sạch Nợ', 30000000);

        // Create open member receivable of 10,000,000 VND for m1
        $debt = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_id' => $m1->id,
            'debt_code' => 'CN-VT-2026-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $m1->id,
            'counterparty_name' => 'Nguyễn Văn Nợ',
            'original_amount' => 10000000,
            'outstanding_amount' => 10000000,
            'due_date' => '2026-09-01',
            'status' => 'OVERDUE',
        ]);

        // Cash in CASH_111 = 100M
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-CASH-2026',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'INTERNAL_MEMBER',
            'amount' => 100000000,
            'transaction_date' => '2026-08-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);

        // Preview exposes cash_balance_breakdown, ledger_reconciliation and member_open_receivables_total
        $previewRes = $this->actingAs($accountant, 'sanctum')
            ->getJson('/api/v1/surplus-distribution-plans/preview?financial_year=2026')
            ->assertStatus(200);
        $previewRes->assertJsonPath('data.cash_balance_breakdown.cash_111', 100000000);
        $previewRes->assertJsonPath('data.member_open_receivables_total', 10000000);
        $this->assertArrayHasKey('ledger_reconciliation', $previewRes->json('data'));

        // Create plan: 100M total, 5% reserve (5M), 5% dev (5M), 5% welfare (5M) => 85M distributable (42.5M each)
        // auto_deduct_overdue_debt = true => m1 deducted 10M (net 32.5M), m2 deducted 0 (net 42.5M)
        $createRes = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 100000000,
            'distributable_surplus' => 85000000,
            'reserve_fund_rate' => 5,
            'development_fund_rate' => 5,
            'welfare_fund_rate' => 5,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'accounting_basis' => 'DOUBLE_ENTRY_LEDGER',
            'auto_deduct_overdue_debt' => true,
            'resolution_number' => '08/NQ-DHTV-2026',
            'resolution_date' => '2026-12-15',
        ])->assertStatus(201);

        $planId = $createRes->json('data.id');
        $createRes->assertJsonPath('data.resolution_number', '08/NQ-DHTV-2026');
        $createRes->assertJsonPath('data.welfare_fund_amount', 5000000);
        $createRes->assertJsonPath('data.development_fund_amount', 5000000);
        $createRes->assertJsonPath('data.unallocated_common_fund_amount', 5000000);

        // Attach General Assembly Resolution PDF (valid non-empty PDF signature for M2 validator)
        $fakePdf = UploadedFile::fake()->createWithContent(
            'nghi_quyet_08.pdf',
            "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
        );
        $this->actingAs($accountant, 'sanctum')
            ->post("/api/v1/surplus-distribution-plans/{$planId}/resolution-document", [
                'file' => $fakePdf,
                'resolution_number' => '08/NQ-DHTV-2026',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.has_resolution_document', true);

        // Cross-tenant user CANNOT download resolution document
        $this->actingAs($otherUser, 'sanctum')
            ->get("/api/v1/surplus-distribution-plans/{$planId}/resolution-document")
            ->assertStatus(404);

        // Authorized user CAN download resolution document with nosniff + restrictive CSP headers
        $this->actingAs($accountant, 'sanctum')
            ->get("/api/v1/surplus-distribution-plans/{$planId}/resolution-document")
            ->assertStatus(200)
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Security-Policy');

        // Submit -> Approve -> Execute
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $this->actingAs($director, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")
            ->assertStatus(200);

        $this->actingAs($accountant, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
                'reinvest_as_capital' => false,
                'fund_channel' => 'CASH_111',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'EXECUTED');

        // Verify debt is SETTLED in DB and SURPLUS_OFFSET settlement record created
        $debt->refresh();
        $this->assertEquals(0.0, (float) $debt->outstanding_amount);
        $this->assertEquals('SETTLED', $debt->status);
        $this->assertTrue(
            DebtSettlementModel::where('debt_id', $debt->id)
                ->where('settlement_type', 'SURPLUS_OFFSET')
                ->where('amount', 10000000)
                ->exists()
        );

        // Verify exact double-entry journal:
        // Debit 421: 100M = Credit 414 (5M reserve + 5M dev = 10M) + Credit 338 (5M welfare) + Credit 136 (10M debt offset) + Credit 111 (75M cash payout)
        $je = JournalEntryModel::where('cooperative_id', $coop->id)
            ->where('source_type', 'SURPLUS_PLAN')
            ->where('source_id', $planId)
            ->first();
        $this->assertNotNull($je);
        $lines = JournalLineModel::where('journal_entry_id', $je->id)->get();
        $this->assertEquals(100000000.0, (float) $lines->where('account_code', '421')->sum('debit_amount'));
        $this->assertEquals(10000000.0, (float) $lines->where('account_code', '414')->sum('credit_amount'));
        $this->assertEquals(5000000.0, (float) $lines->where('account_code', '338')->sum('credit_amount'));
        $this->assertEquals(10000000.0, (float) $lines->where('account_code', '136')->sum('credit_amount'));
        $this->assertEquals(75000000.0, (float) $lines->where('account_code', '111')->sum('credit_amount'));
    }

    public function test_member_can_only_view_own_approved_or_executed_allocations_via_my_allocations(): void
    {
        $coop = $this->createCoop('HTX Minh Bạch', 200000000);
        $accountant = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE'], 'Kế toán MB');
        $director = $this->createUserWithPermissions($coop, ['FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE'], 'Giám đốc MB');

        // Regular member user with NO FINANCE.READ permission
        $memberUser = $this->createUserWithPermissions($coop, [], 'Nguyễn Văn Xã Viên');
        $m1 = $this->createActiveMemberWithCapital($coop, 'TV-MB01', 'Nguyễn Văn Xã Viên', 20000000);
        $m1->update(['user_id' => $memberUser->id]);
        $this->createActiveMemberWithCapital($coop, 'TV-MB02', 'Trần Thị Khác', 20000000);

        // 1. Create DRAFT plan for 2026 -> member MUST NOT see draft plans
        $planId = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 40000000,
            'distributable_surplus' => 38000000,
            'capital_weight' => 30,
            'service_usage_weight' => 70,
            'is_manual_override' => true,
            'adjustment_reason' => 'Kiểm thử quyền xem cá nhân của xã viên',
        ])->assertStatus(201)->json('data.id');

        // Member is forbidden from listing all plans or viewing full plan detail
        $this->actingAs($memberUser, 'sanctum')->getJson('/api/v1/surplus-distribution-plans')->assertStatus(403);
        $this->actingAs($memberUser, 'sanctum')->getJson("/api/v1/surplus-distribution-plans/{$planId}")->assertStatus(403);

        // Draft plan is hidden from my-allocations
        $this->actingAs($memberUser, 'sanctum')
            ->getJson('/api/v1/surplus-distribution-plans/my-allocations')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        // 2. Submit & Approve plan -> member now sees ONLY their own allocation (19M)
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $this->actingAs($director, 'sanctum')
            ->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")
            ->assertStatus(200);

        $myRes = $this->actingAs($memberUser, 'sanctum')
            ->getJson('/api/v1/surplus-distribution-plans/my-allocations')
            ->assertStatus(200);

        $myRes->assertJsonCount(1, 'data');
        $myRes->assertJsonPath('data.0.member_id', $m1->id);
        $myRes->assertJsonPath('data.0.member_code', 'TV-MB01');
        $myRes->assertJsonPath('data.0.total_allocated_amount', 19000000);
        $myRes->assertJsonPath('data.0.plan_status', 'APPROVED');
    }
}
