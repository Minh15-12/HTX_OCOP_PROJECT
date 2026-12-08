<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class Phase4FinanceHistoryPeriodsTest extends TestCase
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

    public function test_historical_cashbook_computes_opening_closing_balances_excludes_reversed_and_isolates_tenant(): void
    {
        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-A4',
            'legal_name' => 'HTX A Phase 4',
            'tax_code' => '5801400011',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-B4',
            'legal_name' => 'HTX B Phase 4',
            'tax_code' => '5801400022',
            'status' => 'ACTIVE',
        ]);

        $userA = $this->createCoopUser($coopA, 'ACCOUNTANT', ['FINANCE.READ', 'FINANCE.UPDATE', 'REPORT.EXPORT']);
        $userB = $this->createCoopUser($coopB, 'ACCOUNTANT_B', ['FINANCE.READ', 'FINANCE.UPDATE']);

        // 2024 historical income (+10,000,000 CASH_111)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-2024-001',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 10000000,
            'transaction_date' => '2024-06-15',
            'category' => 'BAN_HANG_NONG_SAN',
            'status' => 'POSTED',
            'description' => 'Thu bán hàng 2024',
        ]);

        // 2025 Q1 expense (-3,000,000 CASH_111)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PC-2025-Q1',
            'transaction_type' => 'EXPENSE',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 3000000,
            'transaction_date' => '2025-02-10',
            'category' => 'NHAP_VAT_TU',
            'status' => 'POSTED',
            'description' => 'Chi mua phân bón Q1 2025',
        ]);

        // 2025 Q2 income (+5,000,000 BANK_112)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-2025-Q2',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 5000000,
            'transaction_date' => '2025-05-10',
            'category' => 'BAN_HANG_NONG_SAN',
            'status' => 'POSTED',
            'description' => 'Thu chuyển khoản Q2 2025',
        ]);

        // Reversed pair in 2025 Q1 — MUST be excluded from totals!
        $revOrigId = (string) Str::uuid();
        CashTransactionModel::create([
            'id' => $revOrigId,
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-2025-REV0',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 2000000,
            'transaction_date' => '2025-02-12',
            'category' => 'BAN_HANG_NONG_SAN',
            'status' => 'REVERSED',
            'description' => 'Phiếu bị đảo',
        ]);
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'REV-PT-2025-REV0',
            'transaction_type' => 'EXPENSE',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 2000000,
            'transaction_date' => '2025-02-12',
            'category' => 'BAN_HANG_NONG_SAN',
            'status' => 'POSTED',
            'reversal_of_id' => $revOrigId,
            'description' => 'Bút toán đảo phiếu PT-2025-REV0',
        ]);

        // Tenant B 2025 huge transaction — MUST NOT leak into Coop A!
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'voucher_number' => 'PT-B-2025',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
            'amount' => 99000000,
            'transaction_date' => '2025-03-01',
            'category' => 'BAN_HANG_NONG_SAN',
            'status' => 'POSTED',
        ]);

        // Period in Coop B
        $periodB = AccountingPeriodModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'period_code' => '2025-B1',
            'start_date' => '2025-01-01',
            'end_date' => '2025-03-31',
            'status' => 'OPEN',
        ]);

        // 1) Query full year 2025
        $res2025 = $this->actingAs($userA, 'sanctum')->getJson('/api/v1/cash-transactions?year=2025');
        $res2025->assertStatus(200)
            ->assertJsonPath('meta.period_summary.opening_balance', 10000000)
            ->assertJsonPath('meta.period_summary.period_income', 5000000)
            ->assertJsonPath('meta.period_summary.period_expense', 3000000)
            ->assertJsonPath('meta.period_summary.closing_balance', 12000000);

        // 2) Query Q1 2025
        $resQ1 = $this->actingAs($userA, 'sanctum')->getJson('/api/v1/cash-transactions?year=2025&quarter=1');
        $resQ1->assertStatus(200)
            ->assertJsonPath('meta.period_summary.opening_balance', 10000000)
            ->assertJsonPath('meta.period_summary.period_income', 0)
            ->assertJsonPath('meta.period_summary.period_expense', 3000000)
            ->assertJsonPath('meta.period_summary.closing_balance', 7000000);

        // 3) Cross-tenant period filter must fail with 404
        $resCrossPeriod = $this->actingAs($userA, 'sanctum')
            ->getJson("/api/v1/cash-transactions?accounting_period_id={$periodB->id}");
        $resCrossPeriod->assertStatus(404);

        // 4) Cashbook Excel export with year=2025 succeeds
        $resExport = $this->actingAs($userA, 'sanctum')
            ->get('/api/v1/reports/export/cash-book?year=2025&quarter=1');
        $resExport->assertStatus(200);

        // Ensure User B sees their own 99M balance unaffected
        $resB = $this->actingAs($userB, 'sanctum')->getJson('/api/v1/cash-transactions?year=2025');
        $resB->assertStatus(200)
            ->assertJsonPath('meta.period_summary.period_income', 99000000);
    }

    public function test_accounting_period_close_locks_posting_and_journal_entries_filter_works(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-PERIOD',
            'legal_name' => 'HTX Test Period',
            'tax_code' => '5801400033',
            'status' => 'ACTIVE',
        ]);
        $coopOther = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-OTHER',
            'legal_name' => 'HTX Other',
            'tax_code' => '5801400044',
            'status' => 'ACTIVE',
        ]);

        $accountant = $this->createCoopUser($coop, 'HTX_ACCOUNTANT', ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE']);
        $otherUser = $this->createCoopUser($coopOther, 'HTX_OWNER_O', ['FINANCE.READ', 'FINANCE.UPDATE']);

        // Open period 2025-Q1
        $openRes = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/accounting-periods', [
            'period_code' => '2025-Q1',
            'start_date' => '2025-01-01',
            'end_date' => '2025-03-31',
        ]);
        $openRes->assertStatus(201)->assertJsonPath('data.status', 'OPEN');
        $periodId = $openRes->json('data.id');

        // Cross-tenant user cannot close Coop A's period
        $crossClose = $this->actingAs($otherUser, 'sanctum')->postJson("/api/v1/accounting-periods/{$periodId}/close");
        $crossClose->assertStatus(404);

        // Close period as Coop A accountant
        $closeRes = $this->actingAs($accountant, 'sanctum')->postJson("/api/v1/accounting-periods/{$periodId}/close");
        $closeRes->assertStatus(200)->assertJsonPath('data.status', 'CLOSED');

        // Posting a voucher inside closed period must be rejected
        $postInClosed = $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'INCOME',
            'amount' => 1500000,
            'transaction_date' => '2025-02-20',
            'category' => 'BAN_HANG_NONG_SAN',
            'description' => 'Thu bị khóa kỳ',
            'payer_payee' => 'Khách A',
        ]);
        $postInClosed->assertStatus(422);

        // Journal entries filter by year & account_code & tenant isolation
        $entry2024 = JournalEntryModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'entry_number' => 'GL-2024-001',
            'posting_date' => '2024-11-10',
            'source_type' => 'CASH_TRANSACTION',
            'source_id' => (string) Str::uuid(),
            'description' => 'Bút toán năm 2024',
            'status' => 'POSTED',
        ]);
        JournalLineModel::create([
            'id' => (string) Str::uuid(),
            'journal_entry_id' => $entry2024->id,
            'cooperative_id' => $coop->id,
            'account_code' => '1121',
            'debit_amount' => 5000000,
            'credit_amount' => 0,
            'partner_scope' => 'EXTERNAL',
        ]);

        $entryOther = JournalEntryModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopOther->id,
            'entry_number' => 'GL-OTHER-2024',
            'posting_date' => '2024-11-10',
            'source_type' => 'CASH_TRANSACTION',
            'source_id' => (string) Str::uuid(),
            'description' => 'Foreign journal',
            'status' => 'POSTED',
        ]);
        JournalLineModel::create([
            'id' => (string) Str::uuid(),
            'journal_entry_id' => $entryOther->id,
            'cooperative_id' => $coopOther->id,
            'account_code' => '1121',
            'debit_amount' => 999999,
            'credit_amount' => 0,
            'partner_scope' => 'EXTERNAL',
        ]);

        $glRes = $this->actingAs($accountant, 'sanctum')->getJson('/api/v1/journal-entries?year=2024&account_code=112');
        $glRes->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.entry_number', 'GL-2024-001');
    }

    public function test_debts_and_settlements_filter_by_crop_season_and_member(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-DEBT4',
            'legal_name' => 'HTX Debt Hist',
            'tax_code' => '5801400055',
            'status' => 'ACTIVE',
        ]);
        $user = $this->createCoopUser($coop, 'HTX_ACCOUNTANT', ['FINANCE.READ', 'AGRICULTURE.READ']);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PU-01',
            'name' => 'Vùng trồng A',
            'crop' => 'Lúa ST25',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);
        $season1 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Đông Xuân 2025',
            'crop' => 'Lúa ST25',
            'start_date' => '2025-01-01',
            'expected_end_date' => '2025-04-30',
            'status' => 'COMPLETED',
        ]);
        $season2 = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Hè Thu 2025',
            'crop' => 'Lúa ST25',
            'start_date' => '2025-05-01',
            'expected_end_date' => '2025-09-30',
            'status' => 'IN_PROGRESS',
        ]);
        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-001',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Nguyễn Văn A'],
        ]);

        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-DX-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $member->id,
            'counterparty_name' => 'Nguyễn Văn A',
            'member_id' => $member->id,
            'crop_season_id' => $season1->id,
            'original_amount' => 4000000,
            'outstanding_amount' => 4000000,
            'due_date' => '2025-04-01',
            'status' => 'OPEN',
        ]);
        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-HT-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $member->id,
            'counterparty_name' => 'Nguyễn Văn A',
            'member_id' => $member->id,
            'crop_season_id' => $season2->id,
            'original_amount' => 6000000,
            'outstanding_amount' => 6000000,
            'due_date' => '2025-09-01',
            'status' => 'OPEN',
        ]);

        $debtRes = $this->actingAs($user, 'sanctum')->getJson("/api/v1/receivable-payables?crop_season_id={$season1->id}");
        $debtRes->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.debt_code', 'CN-DX-01');

        $summaryRes = $this->actingAs($user, 'sanctum')->getJson("/api/v1/receivable-payables/summary?crop_season_id={$season1->id}");
        $summaryRes->assertStatus(200)
            ->assertJsonPath('data.total_receivable', 4000000);

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-QT-DX1',
            'transaction_type' => 'EXPENSE',
            'fund_channel' => 'BANK_112',
            'counterparty_scope' => 'INTERNAL_MEMBER',
            'member_id' => $member->id,
            'amount' => 12000000,
            'transaction_date' => '2025-04-10',
            'category' => 'QUYET_TOAN_MUA_VU',
            'status' => 'POSTED',
            'evidence_reference' => [
                'crop_season_id' => $season1->id,
                'season_name' => 'Đông Xuân 2025',
                'service_fee_rate' => 0.03,
                'service_fee' => 500000,
                'debt_offset' => 2000000,
                'gross_produce_value' => 14500000,
            ],
        ]);

        $settleListRes = $this->actingAs($user, 'sanctum')->getJson("/api/v1/harvests/settlements?crop_season_id={$season1->id}&year=2025");
        $settleListRes->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.voucher_number', 'PC-QT-DX1')
            ->assertJsonPath('data.0.service_fee_rate', 0.03);
    }
}
