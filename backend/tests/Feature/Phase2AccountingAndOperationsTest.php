<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class Phase2AccountingAndOperationsTest extends TestCase
{
    private function createCoop(?string $code = null, array $extra = []): CooperativeModel
    {
        return CooperativeModel::create(array_merge([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code ?: 'HTX_P2_'.strtoupper(Str::random(4)),
            'legal_name' => 'HTX Nông Nghiệp Tân Tiến',
            'status' => 'ACTIVE',
        ], $extra));
    }

    private function createUser(CooperativeModel $coop, array $perms = [], ?string $roleCode = null): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => $roleCode ?: 'ROLE_P2_'.strtoupper(Str::random(5)),
            'name' => 'Phase 2 Role',
        ]);

        $defaultPerms = [
            'COOPERATIVE.READ',
            'COOPERATIVE.UPDATE',
            'MEMBER.READ',
            'MEMBER.CREATE',
            'MEMBER.UPDATE',
            'MEMBER.APPROVE',
            'MEMBER.DELETE',
            'CAPITAL.READ',
            'CAPITAL.CREATE',
            'AGRICULTURE.READ',
            'AGRICULTURE.CREATE',
            'AGRICULTURE.UPDATE',
            'AGRICULTURE.DELETE',
            'PRODUCT.READ',
            'PRODUCT.CREATE',
            'PRODUCT.UPDATE',
            'INVENTORY.READ',
            'INVENTORY.CREATE',
            'INVENTORY.UPDATE',
            'INVENTORY.DELETE',
            'INVENTORY.APPROVE',
            'STOCK.APPROVE',
            'FINANCE.READ',
            'FINANCE.CREATE',
            'FINANCE.UPDATE',
            'FINANCE.TRANSACTION.CREATE',
            'FINANCE.TRANSACTION.APPROVE',
            'REPORT.READ',
            'SURPLUS.READ',
            'SURPLUS.CREATE',
            'SURPLUS.APPROVE',
        ];

        $allPerms = empty($perms) ? $defaultPerms : $perms;
        foreach ($allPerms as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => 'Perm '.$code, 'module' => 'System']
            );
            $role->permissions()->attach($perm->id);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'p2_'.Str::random(6),
            'email' => 'p2_'.Str::random(6).'@htxtantien.vn',
            'password' => Hash::make('Secret123!'),
            'full_name' => 'Cán bộ Kiểm thử Phase 2',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_double_entry_journal_posting_period_lock_and_b01_b02_b03_reports(): void
    {
        $coop = $this->createCoop('HTX_P2_FIN', ['charter_capital' => 2500000000]);
        $creator = $this->createUser($coop);
        $approver = $this->createUser($coop);

        // 1. Open accounting period for 2026-10
        $periodRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/accounting-periods', [
            'period_code' => '2026-10',
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
        ]);
        $periodRes->assertStatus(201);
        $periodId = $periodRes->json('data.id');

        // 2. Post BANK_112 income voucher (100,000,000 VND PRODUCT_SALE)
        $incomeRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'voucher_number' => 'PT-P2-001',
            'transaction_type' => 'INCOME',
            'amount' => 100000000,
            'transaction_date' => '2026-10-05',
            'category' => 'PRODUCT_SALE',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Thu bán ớt chuông Sweet Palermo',
        ]);
        $incomeRes->assertStatus(201);
        $incomeId = $incomeRes->json('data.id');

        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$incomeId}/approve")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$incomeId}/post")->assertStatus(200);

        // 3. Post & reverse a 25,000,000 VND BANK_112 expense to verify REVERSED exclusion across BCTC & Dashboard
        $revExpRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'voucher_number' => 'PC-P2-REV',
            'transaction_type' => 'EXPENSE',
            'amount' => 25000000,
            'transaction_date' => '2026-10-06',
            'category' => 'OPERATING_EXPENSE',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Chi nhầm cần đảo bút toán',
        ]);
        $revExpId = $revExpRes->json('data.id');
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$revExpId}/approve")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$revExpId}/post")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/cash-transactions/{$revExpId}/reverse", [
            'reason' => 'Ghi nhầm chứng từ',
        ])->assertStatus(200);

        // 4. Verify balanced double-entry journals exist in DB
        $entries = JournalEntryModel::where('cooperative_id', $coop->id)->get();
        $this->assertGreaterThanOrEqual(3, $entries->count());
        foreach ($entries as $entry) {
            $debit = (float) JournalLineModel::where('journal_entry_id', $entry->id)->sum('debit_amount');
            $credit = (float) JournalLineModel::where('journal_entry_id', $entry->id)->sum('credit_amount');
            $this->assertEqualsWithDelta($debit, $credit, 0.01);
            $this->assertGreaterThan(0, $debit);
        }

        // 5. Verify B01/B02/B03 & Dashboard match (income=100M, expense=0 because reversed excluded)
        $dashRes = $this->actingAs($creator, 'sanctum')->getJson('/api/v1/reports/dashboard');
        $dashRes->assertStatus(200);
        $this->assertEquals(100000000.0, (float) $dashRes->json('data.finance.total_income'));
        $this->assertEquals(0.0, (float) $dashRes->json('data.finance.total_expense'));

        $bctcRes = $this->actingAs($creator, 'sanctum')->getJson('/api/v1/reports/financial-statements');
        $bctcRes->assertStatus(200);
        $this->assertNotEmpty($bctcRes->json('data.b01_htx'));
        $this->assertNotEmpty($bctcRes->json('data.b02_htx'));
        $this->assertNotEmpty($bctcRes->json('data.b03_htx'));
        $this->assertNotEmpty($bctcRes->json('data.trial_balance'));

        // 6. Close period and verify backdated cash transaction is blocked HTTP 422 ACCOUNTING_PERIOD_CLOSED
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/accounting-periods/{$periodId}/close")->assertStatus(200);

        $blockedRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'voucher_number' => 'PT-P2-LOCKED',
            'transaction_type' => 'INCOME',
            'amount' => 5000000,
            'transaction_date' => '2026-10-15',
            'category' => 'PRODUCT_SALE',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'description' => 'Ghi vào kỳ đã khóa sổ',
        ]);
        $blockedRes->assertStatus(422);
        $blockedRes->assertJsonPath('error.code', 'ACCOUNTING_PERIOD_CLOSED');
    }

    public function test_harvest_settlement_zero_net_payout_history_bks_supplemental_and_30_percent_reinvest_cap(): void
    {
        $coop = $this->createCoop('HTX_P2_SET', ['charter_capital' => 100000000]);
        $user = $this->createUser($coop);
        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_SET_01',
            'identity_information' => ['full_name' => 'Nguyễn Văn Quyết Toán', 'citizen_id' => '068090001234'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'admission_date' => '2026-01-01',
            'contributed_capital' => 25000000,
        ]);
        $memberOther = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_SET_02',
            'identity_information' => ['full_name' => 'Trần Thị Cổ Đông', 'citizen_id' => '068090005678'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'admission_date' => '2026-01-01',
            'contributed_capital' => 60000000,
        ]);
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $member->id,
            'contribution_type' => 'INITIAL',
            'amount' => 25000000,
            'actual_amount' => 25000000,
            'committed_amount' => 25000000,
            'transaction_date' => '2026-01-05',
            'status' => 'PAID',
        ]);
        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $memberOther->id,
            'contribution_type' => 'INITIAL',
            'amount' => 60000000,
            'actual_amount' => 60000000,
            'committed_amount' => 60000000,
            'transaction_date' => '2026-01-05',
            'status' => 'PAID',
        ]);

        // Seed initial CASH_111 balance so payouts succeed
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-SEED-P2',
            'transaction_type' => 'INCOME',
            'amount' => 500000000,
            'transaction_date' => '2026-10-01',
            'category' => 'CAPITAL_CONTRIBUTION',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'INTERNAL_MEMBER',
            'status' => 'POSTED',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-SET-01',
            'name' => 'Vùng Ớt Quyết Toán',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'member_id' => $member->id,
            'plot_code' => 'PLOT-SET-01',
            'area' => 1000,
            'status' => 'ACTIVE',
        ]);
        MemberPlotAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $member->id,
            'plot_id' => $plot->id,
            'assignment_type' => 'PRIMARY',
            'start_date' => '2026-06-01',
            'status' => 'ACTIVE',
        ]);
        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Ớt 2026',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => '2026-06-01',
            'expected_end_date' => '2026-12-01',
            'status' => 'HARVESTING',
        ]);

        // Harvest 1: 100kg Grade A at 50k = 5,000,000 gross; Fee 3% = 150,000 -> net before debt = 4,850,000
        // Create exact receivable = 4,850,000 so net_payout = 0!
        $hZero = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-10',
            'quantity' => 100,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
            'kcs_status' => 'GRADED',
            'quality_information' => ['grade_a_kg' => 100, 'grade_b_kg' => 0, 'reject_kg' => 0],
        ]);
        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_id' => $member->id,
            'debt_code' => 'CN-P2-ZERO-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $member->id,
            'counterparty_name' => 'Nguyễn Văn Quyết Toán',
            'original_amount' => 4850000,
            'outstanding_amount' => 4850000,
            'due_date' => '2026-11-30',
            'status' => 'OPEN',
        ]);

        $settleZeroRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests/settle-season', [
            'season_id' => $season->id,
            'member_id' => $member->id,
            'grade_a_price' => 50000,
            'grade_b_price' => 25000,
            'service_fee_rate' => 0.03,
        ]);
        $settleZeroRes->assertStatus(200);
        $this->assertEquals(0.0, (float) $settleZeroRes->json('data.net_payout'));

        $this->assertDatabaseHas('debt_settlements', [
            'amount' => 4850000,
        ]);

        $listRes = $this->actingAs($user, 'sanctum')->getJson('/api/v1/harvests/settlements');
        $listRes->assertStatus(200);
        $this->assertGreaterThanOrEqual(1, count($listRes->json('data')));

        // Harvest 2 (on separate season): 200kg total, 50kg withheld excess (NEEDS_RECONCILIATION), then BKS settles supplemental 50kg!
        $seasonBks = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Ớt Bổ Sung BKS 2026',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => '2026-07-01',
            'expected_end_date' => '2026-12-15',
            'status' => 'HARVESTING',
        ]);
        $hWithheld = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $seasonBks->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-12',
            'quantity' => 200,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
            'kcs_status' => 'GRADED',
            'is_over_quota' => true,
            'quota_audit_status' => 'NEEDS_RECONCILIATION',
            'quota_excess_kg' => 50,
            'quality_information' => ['grade_a_kg' => 200, 'grade_b_kg' => 0, 'reject_kg' => 0],
        ]);
        $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests/settle-season', [
            'season_id' => $seasonBks->id,
            'member_id' => $member->id,
            'grade_a_price' => 50000,
            'grade_b_price' => 25000,
            'service_fee_rate' => 0.025,
        ])->assertStatus(200);

        $hWithheldFresh = $hWithheld->fresh();
        $this->assertEquals(50.0, (float) ($hWithheldFresh->quality_information['withheld_excess_kg'] ?? 0));
        $this->assertFalse((bool) ($hWithheldFresh->quality_information['withheld_excess_settled'] ?? true));

        // BKS approves over-quota harvest -> then supplemental settlement pays out 50kg!
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/harvests/{$hWithheld->id}/audit-quota", [
            'status' => 'APPROVED',
            'note' => 'BKS đã kiểm tra thực địa xác nhận năng suất vượt trần hợp lệ',
        ])->assertStatus(200);

        $suppRes = $this->actingAs($user, 'sanctum')->postJson("/api/v1/harvests/{$hWithheld->id}/settle-supplemental", [
            'grade_a_price' => 50000,
            'grade_b_price' => 25000,
            'service_fee_rate' => 0.025,
        ]);
        $suppRes->assertStatus(200);
        $this->assertTrue((bool) ($hWithheld->fresh()->quality_information['withheld_excess_settled'] ?? false));
        $this->assertEquals(2500000.0, (float) ($hWithheld->fresh()->quality_information['supplemental_gross_value'] ?? 0));

        // 30% Charter Capital Cap on Surplus reinvest_as_capital: charter=100M (max=30M), member has 25M -> reinvesting 15M violates cap!
        $surplusApprover = $this->createUser($coop);
        $planRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 20000000,
            'distributable_surplus' => 15000000,
            'capital_weight' => 20,
            'service_usage_weight' => 80,
            'reserve_fund_rate' => 10,
            'is_manual_override' => true,
            'adjustment_reason' => 'Kiểm thử trần 30% vốn điều lệ khi tái đầu tư thặng dư',
        ]);
        $planRes->assertStatus(201);
        $planId = $planRes->json('data.id');

        $this->actingAs($user, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/submit")->assertStatus(200);
        $this->actingAs($surplusApprover, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/approve")->assertStatus(200);

        $execRes = $this->actingAs($user, 'sanctum')->postJson("/api/v1/surplus-distribution-plans/{$planId}/execute", [
            'reinvest_as_capital' => true,
            'reinvest_member_ids' => [$member->id],
        ]);
        $execRes->assertStatus(422);
        $execRes->assertJsonPath('error.code', 'ERR_CAPITAL_EXCEED_LIMIT');
    }

    public function test_inventory_sod_credit_limit_zero_and_fefo_expired_batch_skip(): void
    {
        $coop = $this->createCoop('HTX_P2_INV');
        $creator = $this->createUser($coop);
        $approver = $this->createUser($coop);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'NPK-P2-FEFO',
            'name' => 'Phân bón lá YaraVita',
            'category' => 'FERTILIZER',
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);

        // 1. StockReceipt SoD: creator cannot approve own receipt -> 403
        $rcpRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'receipt_date' => '2026-10-05',
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 50, 'unit_price' => 40000, 'batch_code' => 'LOT-OK-01', 'expiry_date' => '2027-12-31'],
            ],
        ]);
        $rcpRes->assertStatus(201);
        $rcpId = $rcpRes->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpId}/submit")->assertStatus(200);

        $selfAppRes = $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpId}/approve");
        $selfAppRes->assertStatus(403);
        $selfAppRes->assertJsonPath('error.code', 'SEPARATION_OF_DUTIES_VIOLATION');

        // KCS rejected on receipt -> 422 KCS_MATERIAL_INSPECTION_FAILED
        $badRcpRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'receipt_date' => '2026-10-05',
            'evidence_reference' => ['kcs_status' => 'REJECTED'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 10, 'unit_price' => 40000, 'batch_code' => 'LOT-KCS-BAD', 'expiry_date' => '2027-12-31'],
            ],
        ]);
        $badRcpRes->assertStatus(201);
        $badRcpId = $badRcpRes->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$badRcpId}/submit")->assertStatus(200);
        $kcsFailRes = $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$badRcpId}/approve");
        $kcsFailRes->assertStatus(422);
        $kcsFailRes->assertJsonPath('error.code', 'KCS_MATERIAL_INSPECTION_FAILED');

        // Independent approver succeeds -> APPROVED & MaterialBatch + JournalEntry created
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpId}/approve")->assertStatus(200);
        $this->assertDatabaseHas('material_batches', ['material_id' => $material->id, 'batch_number' => 'LOT-OK-01', 'quantity' => 50]);

        // 2. Inject an EXPIRED batch with earlier expired_at to ensure FEFO skips it and picks LOT-OK-01!
        $expRcp = StockReceiptModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'receipt_number' => 'PNK-EXP-SEED',
            'receipt_date' => '2026-10-01',
            'status' => 'APPROVED',
            'total_amount' => 400000,
        ]);
        $expRcp->lines()->create([
            'id' => (string) Str::uuid(),
            'material_id' => $material->id,
            'quantity' => 10,
            'unit_price' => 40000,
            'line_amount' => 400000,
        ]);
        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'material_id' => $material->id,
            'batch_number' => 'LOT-EXPIRED-99',
            'expired_at' => '2025-01-01',
            'initial_quantity' => 10,
            'quantity' => 10,
            'unit_cost' => 40000,
        ]);

        // Issue 15 KG via auto-pick -> should skip LOT-EXPIRED-99 and deduct from LOT-OK-01 (50 -> 35)!
        $issueRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'issue_date' => '2026-10-10',
            'lines' => [['material_id' => $material->id, 'quantity' => 15]],
        ]);
        $issueId = $issueRes->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/submit")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$issueId}/approve")->assertStatus(200);

        $this->assertDatabaseHas('material_batches', ['material_id' => $material->id, 'batch_number' => 'LOT-EXPIRED-99', 'quantity' => 10]);
        $this->assertDatabaseHas('material_batches', ['material_id' => $material->id, 'batch_number' => 'LOT-OK-01', 'quantity' => 35]);

        // 3. Member with credit_limit = 0 must be blocked on CREDIT_ADVANCE issue -> 422
        $zeroCreditMember = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_ZERO_CRD',
            'identity_information' => ['full_name' => 'Thành viên Hạn mức 0', 'citizen_id' => '068090009999'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'credit_limit' => 0,
        ]);
        $crdIssueRes = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'issue_date' => '2026-10-11',
            'member_id' => $zeroCreditMember->id,
            'is_credit' => true,
            'lines' => [['material_id' => $material->id, 'quantity' => 5, 'unit_price' => 45000]],
        ]);
        $crdIssueId = $crdIssueRes->json('data.id');
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$crdIssueId}/submit")->assertStatus(200);
        $crdAppRes = $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$crdIssueId}/approve");
        $crdAppRes->assertStatus(422);
        $crdAppRes->assertJsonPath('error.code', 'ERR_MEMBER_CREDIT_LIMIT_EXCEEDED');

        // 4. StockCount SoD: creator cannot approve own StockCount -> 403
        $sc = StockCountModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'count_number' => 'KK-SOD-01',
            'count_date' => '2026-10-12',
            'status' => 'COMPLETED',
            'created_by' => $creator->id,
        ]);
        $scSelfRes = $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-counts/{$sc->id}/approve");
        $scSelfRes->assertStatus(403);
        $scSelfRes->assertJsonPath('error.code', 'SEPARATION_OF_DUTIES_VIOLATION');
    }

    public function test_coop_law_duplicate_cccd_sodo_terminated_lock_and_locked_vote_weight(): void
    {
        $coop = $this->createCoop('HTX_P2_COOP', ['charter_capital' => 2000000000]);
        $user = $this->createUser($coop);

        // 1. Duplicate citizen_id -> 409 DUPLICATE_CITIZEN_ID
        $m1Res = $this->actingAs($user, 'sanctum')->postJson('/api/v1/members', [
            'member_code' => 'XV_DUP_01',
            'identity_information' => ['full_name' => 'Trần Văn A', 'citizen_id' => '068088001122'],
            'member_type' => 'OFFICIAL',
            'admission_date' => '2026-01-10',
            'committed_capital' => 50000000,
        ]);
        $m1Res->assertStatus(201);
        $m1Id = $m1Res->json('data.id');

        $m2Res = $this->actingAs($user, 'sanctum')->postJson('/api/v1/members', [
            'member_code' => 'XV_DUP_02',
            'identity_information' => ['full_name' => 'Trần Văn B', 'citizen_id' => '068088001122'],
            'member_type' => 'OFFICIAL',
            'admission_date' => '2026-01-12',
        ]);
        $m2Res->assertStatus(409);
        $m2Res->assertJsonPath('error.code', 'DUPLICATE_CITIZEN_ID');

        // Approve member -> auto sets commitment_deadline (+6 months)
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/members/{$m1Id}/approve")->assertStatus(200);
        $this->assertEquals('2026-07-10', MemberModel::find($m1Id)?->commitment_deadline?->format('Y-m-d'));

        // 2. Duplicate active land certificate -> 409; once REVOKED, reuse succeeds
        $landRes = $this->actingAs($user, 'sanctum')->postJson("/api/v1/members/{$m1Id}/land-contributions", [
            'land_certificate_no' => 'DL-999-SD',
            'plot_number' => '12',
            'map_sheet_number' => '45',
            'land_use_type' => 'LUK',
            'land_area_sqm' => 1000,
            'appraised_unit_price' => 150000,
        ]);
        $landRes->assertStatus(201);
        $landId = $landRes->json('data.id');

        $dupLandRes = $this->actingAs($user, 'sanctum')->postJson("/api/v1/members/{$m1Id}/land-contributions", [
            'land_certificate_no' => 'DL-999-SD',
            'plot_number' => '13',
            'map_sheet_number' => '45',
            'land_use_type' => 'LUK',
            'land_area_sqm' => 500,
            'appraised_unit_price' => 150000,
        ]);
        $dupLandRes->assertStatus(409);
        $dupLandRes->assertJsonPath('error.code', 'DUPLICATE_LAND_CERTIFICATE');

        // Revoke then reuse succeeds
        $this->actingAs($user, 'sanctum')->deleteJson("/api/v1/land-contributions/{$landId}")->assertStatus(200);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/members/{$m1Id}/land-contributions", [
            'land_certificate_no' => 'DL-999-SD',
            'plot_number' => '14',
            'map_sheet_number' => '45',
            'land_use_type' => 'LUK',
            'land_area_sqm' => 1000,
            'appraised_unit_price' => 150000,
        ])->assertStatus(201);

        // 3. TERMINATED member update locked 422 + soft-delete retains TERMINATED status in DB
        $mTemp = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_TERM_01',
            'identity_information' => ['full_name' => 'Lê Thị Nghỉ', 'citizen_id' => '068088009988'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/members/{$mTemp->id}/status-transitions", [
            'target_status' => 'TERMINATED',
            'reason' => 'Chấm dứt tư cách thành viên theo đơn xin nghỉ',
        ])->assertStatus(200);

        $editTerminated = $this->actingAs($user, 'sanctum')->patchJson("/api/v1/members/{$mTemp->id}", [
            'credit_limit' => 5000000,
        ]);
        $editTerminated->assertStatus(422);
        $editTerminated->assertJsonPath('error.code', 'ERR_MEMBER_TERMINATED_LOCKED');

        $mSoftDel = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV_TERM_02',
            'identity_information' => ['full_name' => 'Phạm Văn Rời', 'citizen_id' => '068088007766'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);
        $this->actingAs($user, 'sanctum')->deleteJson("/api/v1/members/{$mSoftDel->id}")->assertStatus(200);
        $this->assertEquals('TERMINATED', MemberModel::withTrashed()->find($mSoftDel->id)?->status);

        // 4. Voting weight forced to 1.0000 regardless of tampered payload
        $meetingRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/meetings', [
            'meeting_type' => 'ANNUAL',
            'meeting_date' => '2026-10-15',
            'title' => 'Đại hội Xã viên Thường niên 2026',
            'status' => 'IN_PROGRESS',
        ]);
        $meetingRes->assertStatus(201);
        $meetingId = $meetingRes->json('data.id');

        $voteRes = $this->actingAs($user, 'sanctum')->postJson("/api/v1/meetings/{$meetingId}/votes", [
            'resolution_code' => 'NQ-01-2026',
            'resolution_type' => 'REGULAR',
            'choice' => 'FOR',
            'weight' => 99,
        ]);
        $voteRes->assertStatus(201);
        $this->assertDatabaseHas('votes', [
            'meeting_id' => $meetingId,
            'resolution_code' => 'NQ-01-2026',
            'weight' => '1.0000',
        ]);
    }

    public function test_agriculture_frozen_logbook_geojson_geofence_plot_phi_kcs_sequence_and_certified_product(): void
    {
        $coop = $this->createCoop('HTX_P2_AGRI');
        $user = $this->createUser($coop);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-GEO-01',
            'name' => 'Vùng Nhà Kính Hòn Bồ',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 12.0,
            'status' => 'ACTIVE',
        ]);

        // Plot using ONLY geometry_geojson [lng, lat] (around Da Lat ~ 11.94, 108.44)
        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-GEO-01',
            'area' => 1000,
            'status' => 'ACTIVE',
            'geometry_geojson' => [
                'type' => 'Feature',
                'geometry' => [
                    'type' => 'Polygon',
                    'coordinates' => [[
                        [108.4400, 11.9400],
                        [108.4410, 11.9400],
                        [108.4410, 11.9410],
                        [108.4400, 11.9410],
                        [108.4400, 11.9400],
                    ]],
                ],
            ],
        ]);

        $season1 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ 1 - Đang Thu Hoạch',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => '2026-08-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'IN_PROGRESS',
        ]);
        $season2 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ 2 - Xen Canh Trên Cùng Thửa',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => '2026-09-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'HARVESTING',
        ]);

        // 1. GeoJSON geofencing: inside point -> is_gps_verified=true (0m), outside (~1km away) -> is_gps_verified=false
        $inRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/farming-logs', [
            'crop_season_id' => $season1->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-11-01',
            'description' => 'Phun sinh học trong vùng đa giác GeoJSON',
            'performed_by' => $user->id,
            'phi_days' => 10,
            'gps_latitude' => 11.9405,
            'gps_longitude' => 108.4405,
            'attachment_reference' => ['evidences/spray-in.jpg'],
        ]);
        $inRes->assertStatus(201);
        $inRes->assertJsonPath('data.is_gps_verified', true);
        $inLogId = $inRes->json('data.id');

        $outRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/farming-logs', [
            'crop_season_id' => $season1->id,
            'plot_id' => $plot->id,
            'activity_type' => 'FERTILIZING',
            'activity_date' => '2026-11-02',
            'description' => 'Bón phân ngoài vùng bán kính 50m',
            'performed_by' => $user->id,
            'gps_latitude' => 11.9500,
            'gps_longitude' => 108.4500,
        ]);
        $outRes->assertStatus(201);
        $outRes->assertJsonPath('data.is_gps_verified', false);

        // 2. Plot-wide PHI guard across DIFFERENT crop season on SAME physical plot!
        // Season 1 sprayed on 2026-11-01 with 10 days PHI -> safety_date = 2026-11-11.
        // Season 2 tries harvest on 2026-11-05 -> MUST BLOCK with ERR_HARVEST_PHI_VIOLATION (400)!
        $phiBlockRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/harvests', [
            'crop_season_id' => $season2->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-11-05',
            'quantity' => 500,
            'unit' => 'KG',
        ]);
        $phiBlockRes->assertStatus(400);
        $phiBlockRes->assertJsonPath('error.code', 'ERR_HARVEST_PHI_VIOLATION');

        // 3. FROZEN_ARCHIVED logbook locks update, delete, verify (403 LOGBOOK_FROZEN)
        $season1->update(['logbook_status' => 'FROZEN_ARCHIVED']);
        $this->actingAs($user, 'sanctum')->patchJson("/api/v1/farming-logs/{$inLogId}", [
            'description' => 'Thử sửa nhật ký đã đóng băng',
        ])->assertStatus(403)->assertJsonPath('error.code', 'LOGBOOK_FROZEN');

        $this->actingAs($user, 'sanctum')->postJson("/api/v1/farming-logs/{$inLogId}/verify")
            ->assertStatus(403)->assertJsonPath('error.code', 'LOGBOOK_FROZEN');

        $this->actingAs($user, 'sanctum')->deleteJson("/api/v1/farming-logs/{$inLogId}")
            ->assertStatus(403)->assertJsonPath('error.code', 'LOGBOOK_FROZEN');

        // 4. KCS sequence enforcement: PENDING_KCS cannot jump directly to quick-lab or grading -> 422 INVALID_KCS_SEQUENCE
        $harvestPending = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season2->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-11-15',
            'quantity' => 300,
            'unit' => 'KG',
            'kcs_status' => 'PENDING_KCS',
        ]);
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/harvests/{$harvestPending->id}/kcs/quick-lab", [
            'status' => 'LAB_PASSED',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_KCS_SEQUENCE');

        $this->actingAs($user, 'sanctum')->postJson("/api/v1/harvests/{$harvestPending->id}/kcs/grading", [
            'brix_level' => 8.0,
            'uniformity_rate' => 95.0,
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_KCS_SEQUENCE');

        // 5. CERTIFIED product update requires decision_number + decision_date -> 422 CERTIFIED_REQUIRES_DECISION
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-P2-001',
            'product_name' => 'Ớt chuông Sweet Palermo Đỏ',
            'category' => 'RAU_CU',
            'ocop_status' => 'CANDIDATE',
            'status' => 'ACTIVE',
        ]);
        $certFailRes = $this->actingAs($user, 'sanctum')->patchJson("/api/v1/products/{$product->id}", [
            'ocop_status' => 'CERTIFIED',
        ]);
        $certFailRes->assertStatus(422);
        $certFailRes->assertJsonPath('error.code', 'CERTIFIED_REQUIRES_DECISION');

        // PhiCalculationModel sanity reference check (already verified above)
        $this->assertGreaterThan(0, PhiCalculationModel::where('farming_log_id', $inLogId)->count());
    }
}
