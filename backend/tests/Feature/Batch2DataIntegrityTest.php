<?php

namespace Tests\Feature;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MeetingModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\VoteModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\WorkflowInstanceModel;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Application\Services\MaterialService;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

/**
 * Batch 2 Data Integrity & Financial/Operational Controls Regression Suite:
 * 1. GL Reversal net-zero balance, period cutoff, closed original period guard, system voucher guard, cash SoD
 * 2. Harvest settlement RBAC gate, OVERDUE debt offset, strict cash balance check, PAYABLE_336 deferral, closed debt guard
 * 3. Surplus statutory config floors (>=51% live toggle), SoD approve & permission gate, zero rounding loss, Associate Group 30% cap, terminated cash payout & BANK_112 channel
 * 4. Workflow GET read-only, no SYSTEM_ADMIN SoD bypass, reject role gates
 * 5. Inventory multi-line duplicate sum lock, DISPOSED deduction & issue skip, SUSPENDED member guard, DRAFT price isolation, versioned historical banned substance lookup
 * 6. Meeting voting eligibility (OFFICIAL ACTIVE only), resolution_type locking, and IdempotencyMiddleware length + payload mismatch guards
 */
class Batch2DataIntegrityTest extends TestCase
{
    private function createCoop(string $code = 'HTX_B2', array $legalInfo = ['charter_capital' => 1000000000]): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code.'_'.Str::random(4),
            'legal_name' => 'HTX Kiểm thử Đợt 2 '.$code,
            'legal_information' => $legalInfo,
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithRoleAndPerms(
        CooperativeModel $coop,
        string $roleCode,
        array $permissions,
        string $fullName = 'Cán bộ Kiểm thử'
    ): UserModel {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        $permIds = [];
        foreach ($permissions as $pCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => $pCode, 'module' => explode('.', $pCode)[0]]
            );
            $permIds[] = $perm->id;
        }
        $role->permissions()->sync($permIds);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => strtolower($roleCode).'_'.Str::random(6),
            'email' => strtolower($roleCode).'.'.Str::random(5).'@htx.local',
            'password' => Hash::make('Secret123!'),
            'full_name' => $fullName,
            'role_id' => $role->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_gl_reversal_nets_accounts_to_zero_and_blocks_double_reversal_closed_period_and_system_voucher(): void
    {
        $coop = $this->createCoop('GL_REV');
        $creator = $this->createUserWithRoleAndPerms($coop, 'KT_CREATOR', [
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'REPORT.READ',
        ]);
        $approver = $this->createUserWithRoleAndPerms($coop, 'GD_APPROVER', [
            'FINANCE.READ', 'FINANCE.TRANSACTION.APPROVE', 'REPORT.READ',
        ]);

        // 1. Create INCOME voucher on 2026-03-15
        $createRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'INCOME',
            'amount' => 10000000.0,
            'transaction_date' => '2026-03-15',
            'category' => 'BAN_NONG_SAN',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Bán nông sản tháng 3',
        ]);
        $createRes->assertStatus(201);
        $txId = $createRes->json('data.id');

        // Self-approval SoD check even if creator temporarily holds approve gate
        $selfApprover = $this->createUserWithRoleAndPerms($coop, 'SELF_FIN', [
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE',
        ]);
        $selfTxId = $this->actingAs($selfApprover, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'INCOME',
            'amount' => 1000000.0,
            'transaction_date' => '2026-03-16',
            'category' => 'BAN_NONG_SAN',
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($selfApprover, 'sanctum')
            ->postJson("/api/v1/cash-transactions/{$selfTxId}/approve")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SEPARATION_OF_DUTIES_VIOLATION');

        // Independent approval & posting
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$txId}/approve")->assertStatus(200);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/cash-transactions/{$txId}/post")->assertStatus(200);

        // Verify mid-year vs earlier cutoff as_of_date
        $beforeCutoffRes = $this->actingAs($creator, 'sanctum')
            ->getJson('/api/v1/reports/financial-statements?year=2026&as_of_date=2026-03-01')
            ->assertStatus(200);
        $this->assertEquals(0.0, (float) $beforeCutoffRes->json('data.b02_htx.total_revenue'));

        $atCutoffRes = $this->actingAs($creator, 'sanctum')
            ->getJson('/api/v1/reports/financial-statements?year=2026&as_of_date=2026-03-15')
            ->assertStatus(200);
        $this->assertEquals(10000000.0, (float) $atCutoffRes->json('data.b02_htx.total_revenue'));

        // 2. Reverse transaction and inspect GL entries
        $revRes = $this->actingAs($creator, 'sanctum')->postJson("/api/v1/cash-transactions/{$txId}/reverse", [
            'reason' => 'Ghi nhầm chứng từ thu',
        ]);
        $revRes->assertStatus(200);
        $revTxId = $revRes->json('data.id');

        $origJe = JournalEntryModel::where('cooperative_id', $coop->id)
            ->where('source_id', $txId)
            ->where('source_type', 'CASH_TRANSACTION')
            ->first();
        $revJe = JournalEntryModel::where('cooperative_id', $coop->id)
            ->where('source_id', $revTxId)
            ->first();

        $this->assertNotNull($origJe);
        $this->assertNotNull($revJe);
        // Critical invariant: original JE stays POSTED so orig + rev = 0 on GL
        $this->assertEquals('POSTED', $origJe->status);
        $this->assertEquals('POSTED', $revJe->status);

        $net111 = (float) JournalLineModel::query()
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.cooperative_id', $coop->id)
            ->where('journal_entries.status', 'POSTED')
            ->where('journal_lines.account_code', 'like', '111%')
            ->selectRaw('COALESCE(SUM(journal_lines.debit_amount - journal_lines.credit_amount), 0) as net')
            ->value('net');
        $net511 = (float) JournalLineModel::query()
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.cooperative_id', $coop->id)
            ->where('journal_entries.status', 'POSTED')
            ->where('journal_lines.account_code', '511')
            ->selectRaw('COALESCE(SUM(journal_lines.credit_amount - journal_lines.debit_amount), 0) as net')
            ->value('net');

        $this->assertEquals(0.0, round($net111, 2));
        $this->assertEquals(0.0, round($net511, 2));

        // B01, B02, B03 must net to exact zero after reversal
        $afterRevFs = $this->actingAs($creator, 'sanctum')
            ->getJson('/api/v1/reports/financial-statements?year=2026&as_of_date=2026-12-31')
            ->assertStatus(200);
        $this->assertEquals(0.0, (float) $afterRevFs->json('data.b01_htx.cash_111'));
        $this->assertEquals(0.0, (float) $afterRevFs->json('data.b02_htx.total_revenue'));
        $this->assertEquals(0.0, (float) $afterRevFs->json('data.b03_htx.net_cashflow'));
        $this->assertTrue((bool) $afterRevFs->json('data.trial_balance.is_balanced'));

        // Reversing a reversal voucher must fail with 422
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/cash-transactions/{$revTxId}/reverse", [
            'reason' => 'Thử đảo bút toán đảo',
        ])->assertStatus(422);

        // System-linked voucher (CAPITAL_CONTRIBUTION) must be rejected on manual reverse
        $sysCapTx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-SYS-CAP',
            'transaction_type' => 'INCOME',
            'amount' => 5000000.0,
            'transaction_date' => '2026-04-01',
            'category' => 'CAPITAL_CONTRIBUTION',
            'fund_channel' => 'CASH_111',
            'status' => 'POSTED',
        ]);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/cash-transactions/{$sysCapTx->id}/reverse", [
            'reason' => 'Thử đảo phiếu góp vốn hệ thống',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CANNOT_REVERSE_SYSTEM_VOUCHER');

        // Reversing a voucher whose original accounting period is CLOSED must be blocked
        AccountingPeriodModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'period_code' => '2026-05',
            'start_date' => '2026-05-01',
            'end_date' => '2026-05-31',
            'status' => 'CLOSED',
        ]);
        $closedPeriodTx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-CLOSED-05',
            'transaction_type' => 'INCOME',
            'amount' => 3000000.0,
            'transaction_date' => '2026-05-10',
            'category' => 'BAN_NONG_SAN',
            'fund_channel' => 'CASH_111',
            'status' => 'POSTED',
        ]);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/cash-transactions/{$closedPeriodTx->id}/reverse", [
            'reason' => 'Thử đảo phiếu ở kỳ kế toán đã khóa',
        ])->assertStatus(422);
    }

    public function test_harvest_settlement_rbac_overdue_debt_offset_strict_cash_and_payable_deferral(): void
    {
        $coop = $this->createCoop('HARV_B2');
        $agroOfficer = $this->createUserWithRoleAndPerms($coop, 'AGRO_ONLY', [
            'AGRICULTURE.CREATE', 'AGRICULTURE.READ', 'AGRICULTURE.UPDATE',
        ]);
        $financeUser = $this->createUserWithRoleAndPerms($coop, 'FIN_OFFICER', [
            'AGRICULTURE.READ', 'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE',
        ]);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-HB2-01',
            'status' => 'ACTIVE',
            'member_type' => 'OFFICIAL',
            'identity_information' => ['full_name' => 'Nguyễn Văn Thu Hoạch'],
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PU-HB2',
            'name' => 'Vùng trồng HB2',
            'crop' => 'Ớt Palermo HB2',
            'area' => 1.5,
            'status' => 'ACTIVE',
        ]);
        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ HB2',
            'crop' => 'Ớt Palermo HB2',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);
        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-HB2',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        MemberPlotAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $member->id,
            'plot_id' => $plot->id,
            'assignment_type' => 'PRIMARY',
            'start_date' => '2026-01-01',
            'status' => 'ACTIVE',
        ]);
        HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-10',
            'quantity' => 1000.0,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
            'quality_information' => ['grade_a_kg' => 1000.0, 'grade_b_kg' => 0.0, 'reject_kg' => 0.0],
            'kcs_status' => 'GRADED',
        ]);

        // OVERDUE receivable debt with decimal precision
        $overdueDebt = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-OVERDUE-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $member->id,
            'counterparty_name' => 'Nguyễn Văn Thu Hoạch',
            'original_amount' => 2000000.55,
            'outstanding_amount' => 2000000.55,
            'due_date' => '2026-09-01',
            'status' => 'OVERDUE',
        ]);

        // 1. Non-finance user must receive 403 on settle-season
        $this->actingAs($agroOfficer, 'sanctum')->postJson('/api/v1/harvests/settle-season', [
            'season_id' => $season->id,
            'member_id' => $member->id,
            'grade_a_price' => 10000,
            'grade_b_price' => 5000,
            'service_fee_rate' => 0.025,
        ])->assertStatus(403);

        // 2. Finance user calling CASH_111 when vault balance = 0 must get 422 INSUFFICIENT_CASH_BALANCE
        $this->actingAs($financeUser, 'sanctum')->postJson('/api/v1/harvests/settle-season', [
            'season_id' => $season->id,
            'member_id' => $member->id,
            'grade_a_price' => 10000,
            'grade_b_price' => 5000,
            'service_fee_rate' => 0.025,
        ])->assertStatus(422)->assertJsonPath('error.code', 'INSUFFICIENT_CASH_BALANCE');

        // 3. Finance user deferring payout to PAYABLE_336 succeeds & offsets OVERDUE debt accurately
        // Produce: 10,000,000 | Fee 2.5%: 250,000 | Debt: 2,000,000.55 | Net Payable 336: 7,749,999.45
        $res = $this->actingAs($financeUser, 'sanctum')->postJson('/api/v1/harvests/settle-season', [
            'season_id' => $season->id,
            'member_id' => $member->id,
            'grade_a_price' => 10000,
            'grade_b_price' => 5000,
            'service_fee_rate' => 0.025,
            'fund_channel' => 'PAYABLE_336',
        ]);
        $res->assertStatus(200);
        $this->assertEquals(2000000.55, (float) $res->json('data.total_debt_offset'));
        $this->assertEquals(7749999.45, (float) $res->json('data.net_payout'));

        $freshDebt = $overdueDebt->fresh();
        $this->assertEquals('SETTLED', $freshDebt->status);
        $this->assertEquals(0.0, (float) $freshDebt->outstanding_amount);

        // Assert TK 336 PAYABLE created with exact net payout
        $this->assertDatabaseHas('receivable_payables', [
            'cooperative_id' => $coop->id,
            'debt_type' => 'PAYABLE',
            'counterparty_id' => $member->id,
            'original_amount' => 7749999.45,
            'outstanding_amount' => 7749999.45,
            'status' => 'OPEN',
        ]);

        // Re-settling an already SETTLED debt must return 422 DEBT_ALREADY_CLOSED
        $this->actingAs($financeUser, 'sanctum')->postJson("/api/v1/receivable-payables/{$overdueDebt->id}/settlements", [
            'settlement_date' => '2026-10-15',
            'amount' => 1000,
            'payment_method' => 'CASH',
        ])->assertStatus(422)->assertJsonPath('error.code', 'DEBT_ALREADY_CLOSED');
    }

    public function test_surplus_statutory_config_floors_sod_rounding_associate_cap_and_terminated_member_payout(): void
    {
        $coop = $this->createCoop('SURP_B2', ['charter_capital' => 147000000]);
        $accountant = $this->createUserWithRoleAndPerms($coop, 'SURP_KT', [
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE',
        ]);
        $owner = $this->createUserWithRoleAndPerms($coop, 'SURP_OWNER', [
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE',
        ]);

        // Seed BANK_112 balance so payout can execute cleanly
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-BANK-OPEN-01',
            'transaction_type' => 'INCOME',
            'amount' => 200000000.0,
            'transaction_date' => '2026-01-05',
            'category' => 'PRODUCT_SALE',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'status' => 'POSTED',
        ]);

        // 4 Official members at 25M each = 100M (each 17% <= 30% individual limit)
        $offMembers = [];
        for ($i = 1; $i <= 4; $i++) {
            $offMembers[] = MemberModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coop->id,
                'member_code' => "OFF-0{$i}",
                'member_type' => 'OFFICIAL',
                'status' => 'ACTIVE',
                'identity_information' => ['full_name' => "Chính thức {$i}"],
            ]);
        }
        $off1 = $offMembers[0];

        // Associate members: 27M + 15M = 42M out of 147M total -> 28.57% (< 30%); reinvesting pushes group > 30%
        $assoc1 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'ASS-01',
            'member_type' => 'ASSOCIATED',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Liên kết 1'],
        ]);
        $assoc2 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'ASS-02',
            'member_type' => 'LIEN_KET',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Liên kết 2'],
        ]);
        // Member starts ACTIVE during plan creation, then exits (TERMINATED + soft deleted) before execution
        $termMember = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'TERM-01',
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Xã viên chuẩn bị ra khỏi HTX'],
        ]);

        $seedCaps = array_merge(
            array_map(fn ($m) => [$m, 25000000], $offMembers),
            [
                [$assoc1, 27000000],
                [$assoc2, 15000000],
                [$termMember, 5000000],
            ]
        );
        foreach ($seedCaps as [$m, $amt]) {
            CapitalContributionModel::create([
                'id' => (string) Str::uuid(),
                'member_id' => $m->id,
                'contribution_type' => 'INITIAL',
                'amount' => $amt,
                'actual_amount' => $amt,
                'committed_amount' => $amt,
                'transaction_date' => '2026-01-10',
                'status' => 'PAID',
            ]);
        }

        // 1. Default statutory minimum is 51% -> 50% rejected with 422
        $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 40000000.0,
            'distributable_surplus' => 30000000.0,
            'capital_weight' => 50.0,
            'service_usage_weight' => 50.0,
        ])->assertStatus(422);

        // 2. Dynamic legal config change (60%) is reflected in preview & request validation immediately
        config(['htx.legal.min_surplus_service_usage_weight' => 60.0]);
        $this->actingAs($accountant, 'sanctum')->getJson('/api/v1/surplus-distribution-plans/preview?year=2026')
            ->assertStatus(200)
            ->assertJsonPath('data.min_service_usage_weight', 60);

        $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 40000000.0,
            'distributable_surplus' => 30000000.0,
            'capital_weight' => 49.0,
            'service_usage_weight' => 51.0,
        ])->assertStatus(422);
        config(['htx.legal.min_surplus_service_usage_weight' => 51.0]);

        // 3. Valid plan: verify rounding remainder reconciliation sums to 100% of distributable_surplus (30,000,000.00)
        // 30M / 147M denominator forces irrational decimals across members
        $planRes = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 40000000.0,
            'distributable_surplus' => 30000000.0,
            'capital_weight' => 49.0,
            'service_usage_weight' => 51.0,
            'is_manual_override' => true,
            'adjustment_reason' => 'Kiểm thử làm tròn',
        ])->assertStatus(201);
        $planId = $planRes->json('data.id');

        $allocatedTotal = collect($planRes->json('data.allocations'))
            ->sum(fn ($a) => (float) $a['total_allocated_amount']);
        $this->assertEquals(30000000.0, round($allocatedTotal, 2));

        // 4. Submit plan, verify ACCOUNTANT (missing FINANCE.TRANSACTION.APPROVE) gets 403
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")->assertStatus(403);

        // Self-approval SoD check for creator holding FINANCE.TRANSACTION.APPROVE
        $selfPlanId = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2025,
            'total_surplus' => 10000000.0,
            'distributable_surplus' => 9000000.0,
            'capital_weight' => 49.0,
            'service_usage_weight' => 51.0,
            'is_manual_override' => true,
            'adjustment_reason' => 'Test SoD',
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($owner, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$selfPlanId}/submit")->assertStatus(200);
        $this->actingAs($owner, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$selfPlanId}/approve")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'SEPARATION_OF_DUTIES_VIOLATION');

        // Independent owner approves accountant's plan
        $this->actingAs($owner, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")->assertStatus(200);

        // Member terminates / leaves the cooperative after plan approval but before execution
        $termMember->update(['status' => 'TERMINATED']);
        $termMember->delete();

        // 5. Reinvesting Associate members pushes Associate Group > 30% -> must fail 422 ERR_ASSOCIATE_GROUP_CAPITAL_EXCEED_LIMIT
        $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
            'reinvest_member_ids' => [$assoc1->id, $assoc2->id],
            'fund_channel' => 'BANK_112',
        ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_ASSOCIATE_GROUP_CAPITAL_EXCEED_LIMIT');

        // 6. Execute requesting reinvestment for off1 (25M -> ~30M <= 30% individual) + terminated member -> MUST skip reinvestment for terminated & pay out via BANK_112!
        $execRes = $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
            'reinvest_member_ids' => [$off1->id, $termMember->id],
            'fund_channel' => 'BANK_112',
        ])->assertStatus(200);
        $this->assertEquals('EXECUTED', $execRes->json('data.status'));

        $this->assertDatabaseHas('capital_contributions', [
            'member_id' => $off1->id,
            'contribution_type' => 'ADDITIONAL',
        ]);
        $this->assertDatabaseMissing('capital_contributions', [
            'member_id' => $termMember->id,
            'contribution_type' => 'ADDITIONAL',
        ]);
        $termPayout = CashTransactionModel::where('cooperative_id', $coop->id)
            ->where('member_id', $termMember->id)
            ->where('category', 'PROFIT_DISTRIBUTION')
            ->first();
        $this->assertNotNull($termPayout);
        $this->assertEquals('BANK_112', $termPayout->fund_channel);
        $this->assertNotNull($termPayout->approved_by);
    }

    public function test_workflow_get_readonly_sod_no_admin_bypass_and_reject_role_gate(): void
    {
        $coop = $this->createCoop('WF_B2');
        $sysAdmin = $this->createUserWithRoleAndPerms($coop, 'SYSTEM_ADMIN', [
            'COOPERATIVE.READ', 'COOPERATIVE.UPDATE', 'FINANCE.READ', 'FINANCE.UPDATE',
        ]);
        $staff = $this->createUserWithRoleAndPerms($coop, 'HTX_STAFF', [
            'COOPERATIVE.READ', 'COOPERATIVE.UPDATE',
        ]);
        $director = $this->createUserWithRoleAndPerms($coop, 'HTX_DIRECTOR', [
            'COOPERATIVE.READ', 'COOPERATIVE.UPDATE', 'FINANCE.TRANSACTION.APPROVE',
        ]);

        $entityId = (string) Str::uuid();

        // 1. GET show must NOT mutate database by inserting WorkflowInstance
        $this->actingAs($staff, 'sanctum')
            ->getJson("/api/v1/workflows/SURPLUS_PLAN/{$entityId}")
            ->assertStatus(200)
            ->assertJsonPath('data.current_state', 'DRAFT');

        $this->assertEquals(0, WorkflowInstanceModel::where('entity_id', $entityId)->count());

        // 2. SYSTEM_ADMIN advances DRAFT -> L1_SUBMITTED, then tries self-advance L1 -> L2 -> 403!
        $this->actingAs($sysAdmin, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SURPLUS_PLAN',
            'entity_id' => $entityId,
            'title' => 'Test Workflow SoD',
        ])->assertStatus(200)->assertJsonPath('data.current_state', 'L1_SUBMITTED');

        $this->actingAs($sysAdmin, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SURPLUS_PLAN',
            'entity_id' => $entityId,
        ])->assertStatus(403);

        // Director advances L1 cleanly -> L2_ACCOUNTANT_REVIEWED
        $this->actingAs($director, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SURPLUS_PLAN',
            'entity_id' => $entityId,
        ])->assertStatus(200)->assertJsonPath('data.current_state', 'L2_ACCOUNTANT_REVIEWED');

        // 3. HTX_STAFF cannot reject workflows -> 403; HTX_DIRECTOR can reject -> 200 REJECTED
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/workflows/reject', [
            'entity_type' => 'SURPLUS_PLAN',
            'entity_id' => $entityId,
            'reason' => 'Nhân viên thử từ chối',
        ])->assertStatus(403);

        $this->actingAs($director, 'sanctum')->postJson('/api/v1/workflows/reject', [
            'entity_type' => 'SURPLUS_PLAN',
            'entity_id' => $entityId,
            'reason' => 'Cần điều chỉnh lại số liệu chi phí',
        ])->assertStatus(200)->assertJsonPath('data.current_state', 'REJECTED');
    }

    public function test_stock_issue_multisum_lock_disposal_draft_price_and_historical_banned_version(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop = $this->createCoop('INV_B2');
        $storekeeper = $this->createUserWithRoleAndPerms($coop, 'STOREKEEPER_B2', [
            'INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE',
        ]);
        $approver = $this->createUserWithRoleAndPerms($coop, 'INV_APPROVER_B2', [
            'INVENTORY.READ', 'INVENTORY.UPDATE', 'INVENTORY.APPROVE', 'STOCK.APPROVE',
        ]);
        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_code' => 'KHO-B2',
            'name' => 'Kho B2',
            'status' => 'ACTIVE',
        ]);
        $activeMember = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MEM-ACT-01',
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'credit_limit' => 50000000,
            'identity_information' => ['full_name' => 'Xã viên Hoạt động'],
        ]);
        $suspendedMember = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MEM-SUSP-01',
            'member_type' => 'OFFICIAL',
            'status' => 'SUSPENDED',
            'credit_limit' => 50000000,
            'identity_information' => ['full_name' => 'Xã viên Tạm đình chỉ'],
        ]);

        // Fertilizer material with 10 units APPROVED @ 50,000 and 100 units DRAFT @ 999,999
        $fertilizer = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'NPK-B2-01',
            'name' => 'Phân NPK Lâm Thao B2',
            'category' => 'FERTILIZER',
            'unit' => 'KG',
            'status' => 'ACTIVE',
            'regulatory_status' => 'ALLOWED',
        ]);

        $approvedReceipt = StockReceiptModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_id' => $warehouse->id,
            'receipt_number' => 'PN-B2-APP',
            'receipt_date' => '2026-01-10',
            'status' => 'APPROVED',
        ]);
        $appLine = StockReceiptLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_receipt_id' => $approvedReceipt->id,
            'material_id' => $fertilizer->id,
            'quantity' => 10,
            'unit_price' => 50000,
            'line_amount' => 500000,
            'batch_code' => 'LOT-B2-LIVE',
        ]);
        $batch = MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_id' => $warehouse->id,
            'material_id' => $fertilizer->id,
            'stock_receipt_line_id' => $appLine->id,
            'batch_number' => 'LOT-B2-LIVE',
            'quantity' => 10,
            'initial_quantity' => 10,
            'unit_cost' => 50000,
            'status' => 'AVAILABLE',
        ]);

        $draftReceipt = StockReceiptModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_id' => $warehouse->id,
            'receipt_number' => 'PN-B2-DRAFT',
            'receipt_date' => '2026-02-01',
            'status' => 'DRAFT',
        ]);
        StockReceiptLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_receipt_id' => $draftReceipt->id,
            'material_id' => $fertilizer->id,
            'quantity' => 100,
            'unit_price' => 999999,
            'line_amount' => 99999900,
        ]);

        // 1. Latest price & available stock ignore DRAFT receipts (on both index and direct show)
        $listRes = $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/materials')->assertStatus(200);
        $matItem = collect($listRes->json('data'))->firstWhere('id', $fertilizer->id);
        $this->assertEquals(10.0, (float) $matItem['available_stock']);
        $this->assertEquals(50000.0, (float) $matItem['unit_price']);

        $showRes = $this->actingAs($storekeeper, 'sanctum')->getJson("/api/v1/materials/{$fertilizer->id}")->assertStatus(200);
        $this->assertEquals(50000.0, (float) $showRes->json('data.unit_price'));

        // 2. Duplicate lines summing 6 + 6 = 12 > 10 available -> blocked on approve (400)
        $dupIssueRes = $this->actingAs($storekeeper, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-03-01',
            'issue_type' => 'CREDIT_ADVANCE',
            'member_id' => $activeMember->id,
            'lines' => [
                ['material_id' => $fertilizer->id, 'quantity' => 6, 'unit_price' => 50000],
                ['material_id' => $fertilizer->id, 'quantity' => 6, 'unit_price' => 50000],
            ],
        ])->assertStatus(201);
        $dupIssueId = $dupIssueRes->json('data.id');
        StockIssueModel::find($dupIssueId)->update(['status' => 'SUBMITTED']);

        $this->actingAs($approver, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$dupIssueId}/approve")
            ->assertStatus(400);

        // 3. Suspended member issue blocked at approve -> 422 MEMBER_NOT_ACTIVE
        $suspIssueId = $this->actingAs($storekeeper, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-03-01',
            'issue_type' => 'CREDIT_ADVANCE',
            'member_id' => $suspendedMember->id,
            'lines' => [
                ['material_id' => $fertilizer->id, 'quantity' => 2, 'unit_price' => 50000],
            ],
        ])->assertStatus(201)->json('data.id');
        StockIssueModel::find($suspIssueId)->update(['status' => 'SUBMITTED']);

        $this->actingAs($approver, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$suspIssueId}/approve")
            ->assertStatus(422);

        // 4. Versioned historical banned pesticide lookup blocks issue even if materials.regulatory_status === 'ALLOWED'
        $pesticide = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'PEST-MCZ-B2',
            'name' => 'Thuốc trừ nấm Dithane 80WP (Mancozeb)',
            'category' => 'PESTICIDE',
            'unit' => 'KG',
            'safety_information' => ['active_ingredient' => 'Mancozeb', 'phi_days' => 14],
            'status' => 'ACTIVE',
            'regulatory_status' => 'ALLOWED',
        ]);
        $pestVersion = PesticideCatalogVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TT-B2-2026',
            'legal_document_no' => 'TT B2/2026',
            'name' => 'Thông tư cấm Mancozeb từ 2026-06-01',
            'effective_from' => '2026-06-01',
            'status' => 'PUBLISHED',
        ]);
        PesticideActiveIngredientModel::create([
            'id' => (string) Str::uuid(),
            'catalog_version_id' => $pestVersion->id,
            'canonical_name' => 'Mancozeb',
            'normalized_name' => 'mancozeb',
            'regulatory_status' => 'BANNED',
            'default_phi_days' => 999,
            'is_active' => true,
        ]);

        $this->actingAs($storekeeper, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-06-15',
            'issue_type' => 'SALE_CASH',
            'lines' => [
                ['material_id' => $pesticide->id, 'quantity' => 1, 'unit_price' => 150000],
            ],
        ])->assertStatus(422);

        // 5. Batch disposal sets disposed_quantity = 10 and reduces available stock to 0
        $disposeRes = $this->actingAs($storekeeper, 'sanctum')
            ->postJson("/api/v1/material-batches/{$batch->id}/dispose", [
                'reason' => 'Vón cục hư hỏng do ẩm mốc',
            ])->assertStatus(200);
        $this->assertEquals('DISPOSED', $disposeRes->json('data.status'));

        $freshBatch = $batch->fresh();
        $this->assertEquals(0.0, (float) $freshBatch->quantity);
        $this->assertEquals(10.0, (float) $freshBatch->disposed_quantity);
        $this->assertEquals(0.0, app(MaterialService::class)->calculateAvailableStock($fertilizer->id));
    }

    public function test_meeting_voting_eligibility_resolution_type_immutability_and_idempotency_guards(): void
    {
        $coop = $this->createCoop('VOTE_IDEM');
        $officialUser1 = $this->createUserWithRoleAndPerms($coop, 'MEM_OFF_1', [
            'COOPERATIVE.READ', 'COOPERATIVE.UPDATE',
        ]);
        $officialUser2 = $this->createUserWithRoleAndPerms($coop, 'MEM_OFF_2', [
            'COOPERATIVE.READ',
        ]);
        $assocUser = $this->createUserWithRoleAndPerms($coop, 'MEM_ASSOC', [
            'COOPERATIVE.READ',
        ]);
        $evaluatorUser = $this->createUserWithRoleAndPerms($coop, 'EVALUATOR', [
            'COOPERATIVE.READ',
        ]);
        $staffUser = $this->createUserWithRoleAndPerms($coop, 'HTX_STAFF', [
            'COOPERATIVE.READ', 'COOPERATIVE.UPDATE',
        ]);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'user_id' => $officialUser1->id,
            'member_code' => 'V-OFF-1',
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Chính thức 1'],
        ]);
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'user_id' => $officialUser2->id,
            'member_code' => 'V-OFF-2',
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Chính thức 2'],
        ]);
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'user_id' => $assocUser->id,
            'member_code' => 'V-ASSOC-1',
            'member_type' => 'ASSOCIATED',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Liên kết'],
        ]);

        $meeting = MeetingModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'meeting_type' => 'ANNUAL',
            'meeting_date' => '2026-04-20',
            'title' => 'Đại hội thường niên 2026',
            'status' => 'ONGOING',
        ]);

        // Associate member & external EVALUATOR blocked with 403
        $this->actingAs($assocUser, 'sanctum')->postJson("/api/v1/meetings/{$meeting->id}/votes", [
            'resolution_code' => 'NQ-2026-01',
            'resolution_title' => 'Sửa đổi điều lệ HTX',
            'resolution_type' => 'CRITICAL',
            'choice' => 'FOR',
        ])->assertStatus(403);

        $this->actingAs($evaluatorUser, 'sanctum')->postJson("/api/v1/meetings/{$meeting->id}/votes", [
            'resolution_code' => 'NQ-2026-01',
            'resolution_title' => 'Sửa đổi điều lệ HTX',
            'resolution_type' => 'CRITICAL',
            'choice' => 'FOR',
        ])->assertStatus(403);

        // First eligible OFFICIAL member records CRITICAL resolution
        $this->actingAs($officialUser1, 'sanctum')->postJson("/api/v1/meetings/{$meeting->id}/votes", [
            'resolution_code' => 'NQ-2026-01',
            'resolution_title' => 'Sửa đổi điều lệ HTX',
            'resolution_type' => 'CRITICAL',
            'choice' => 'FOR',
        ])->assertStatus(201)->assertJsonPath('data.resolution_type', 'CRITICAL');

        // Second voter tries to downgrade resolution_type to REGULAR -> must stay pinned as CRITICAL!
        $v2Res = $this->actingAs($officialUser2, 'sanctum')->postJson("/api/v1/meetings/{$meeting->id}/votes", [
            'resolution_code' => 'NQ-2026-01',
            'resolution_title' => 'Sửa đổi điều lệ HTX',
            'resolution_type' => 'REGULAR',
            'choice' => 'FOR',
        ])->assertStatus(201);
        $this->assertEquals('CRITICAL', $v2Res->json('data.resolution_type'));
        $this->assertEquals(0, VoteModel::where('meeting_id', $meeting->id)->where('resolution_code', 'NQ-2026-01')->where('resolution_type', 'REGULAR')->count());

        // IdempotencyMiddleware guards on workflow advance endpoint
        $wfId = (string) Str::uuid();
        $tooLongKey = str_repeat('k', 129);
        $this->actingAs($staffUser, 'sanctum')
            ->withHeader('Idempotency-Key', $tooLongKey)
            ->postJson('/api/v1/workflows/advance', [
                'entity_type' => 'SURPLUS_PLAN',
                'entity_id' => $wfId,
            ])->assertStatus(422);

        $idemKey = 'b2-idem-'.Str::uuid();
        $this->actingAs($staffUser, 'sanctum')
            ->withHeader('Idempotency-Key', $idemKey)
            ->postJson('/api/v1/workflows/advance', [
                'entity_type' => 'SURPLUS_PLAN',
                'entity_id' => $wfId,
                'reason' => 'Payload A',
            ])->assertStatus(200);

        $this->actingAs($staffUser, 'sanctum')
            ->withHeader('Idempotency-Key', $idemKey)
            ->postJson('/api/v1/workflows/advance', [
                'entity_type' => 'SURPLUS_PLAN',
                'entity_id' => $wfId,
                'reason' => 'Different Payload B',
            ])->assertStatus(422)->assertJsonPath('error.code', 'ERR_IDEMPOTENCY_PAYLOAD_MISMATCH');

        // Audit chain exists cleanly for coop
        $this->assertGreaterThan(0, AuditEventModel::where('cooperative_id', $coop->id)->count());
    }
}
