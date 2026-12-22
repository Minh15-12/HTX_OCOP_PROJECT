<?php

namespace Tests\Feature;

use Database\Seeders\ChartOfAccountSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class FinancialStatementLedgerParityTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(CooperativeModel $coop, array $perms): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_FS_'.strtoupper(Str::random(5)),
            'name' => 'FS Tester',
        ]);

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
            'username' => 'fs_'.Str::random(6),
            'full_name' => 'Kế toán kiểm thử BCTC',
            'email' => 'fs_'.Str::random(6).'@htx.vn',
            'password' => bcrypt('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    private function postManualJournal(
        string $coopId,
        string $entryNumber,
        string $postingDate,
        string $sourceType,
        array $lines
    ): void {
        $entry = JournalEntryModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'entry_number' => $entryNumber,
            'posting_date' => $postingDate,
            'source_type' => $sourceType,
            'description' => $entryNumber,
            'status' => 'POSTED',
        ]);

        foreach ($lines as $l) {
            JournalLineModel::create([
                'id' => (string) Str::uuid(),
                'journal_entry_id' => $entry->id,
                'account_code' => $l['account_code'],
                'debit_amount' => $l['debit_amount'],
                'credit_amount' => $l['credit_amount'],
                'partner_scope' => $l['partner_scope'] ?? null,
            ]);
        }
    }

    public function test_chart_of_accounts_seeder_includes_closing_account_911(): void
    {
        ChartOfAccountSeeder::ensureDefaultsExist();

        $this->assertDatabaseHas('chart_of_accounts', [
            'account_code' => '911',
            'account_type' => 'CLOSING',
        ]);
    }

    public function test_financial_statements_roll_up_subaccounts_preserve_b02_after_911_closing_and_isolate_tenants(): void
    {
        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-FS-A',
            'legal_name' => 'HTX Kiểm Thử BCTC A',
            'tax_code' => '5801999001',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-FS-B',
            'legal_name' => 'HTX Kiểm Thử BCTC B',
            'tax_code' => '5801999002',
            'status' => 'ACTIVE',
        ]);

        $userA = $this->makeUser($coopA, ['FINANCE.READ', 'REPORT.READ']);

        // 1. Capital contribution using level-2 sub-accounts (1121 / 4111)
        $this->postManualJournal($coopA->id, 'JE-CAP-2024', '2024-01-10', 'CAPITAL_CONTRIBUTION', [
            ['account_code' => '1121', 'debit_amount' => 500000000, 'credit_amount' => 0, 'partner_scope' => 'INTERNAL_MEMBER'],
            ['account_code' => '4111', 'debit_amount' => 0, 'credit_amount' => 500000000, 'partner_scope' => 'INTERNAL_MEMBER'],
        ]);

        // 2. External sale using legacy 'EXTERNAL' partner_scope + sub-account 1111
        $this->postManualJournal($coopA->id, 'JE-SALE-EXT-2024', '2024-06-15', 'CASH_TRANSACTION', [
            ['account_code' => '1111', 'debit_amount' => 200000000, 'credit_amount' => 0, 'partner_scope' => 'EXTERNAL'],
            ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 200000000, 'partner_scope' => 'EXTERNAL'],
        ]);

        // 3. Internal member service fee
        $this->postManualJournal($coopA->id, 'JE-FEE-INT-2024', '2024-07-10', 'CASH_TRANSACTION', [
            ['account_code' => '111', 'debit_amount' => 30000000, 'credit_amount' => 0, 'partner_scope' => 'INTERNAL_MEMBER'],
            ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 30000000, 'partner_scope' => 'INTERNAL_MEMBER'],
        ]);

        // 4. External operating expense
        $this->postManualJournal($coopA->id, 'JE-EXP-EXT-2024', '2024-08-20', 'CASH_TRANSACTION', [
            ['account_code' => '642', 'debit_amount' => 50000000, 'credit_amount' => 0, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ['account_code' => '1111', 'debit_amount' => 0, 'credit_amount' => 50000000, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
        ]);

        // 5. Year-end closing entry 2024 via TK 911 -> TK 421 (must NOT zero out B02-HTX 2024!)
        $this->postManualJournal($coopA->id, 'JE-KC-2024-1231', '2024-12-31', 'YEAR_END_CLOSING', [
            ['account_code' => '511', 'debit_amount' => 200000000, 'credit_amount' => 0, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ['account_code' => '911', 'debit_amount' => 0, 'credit_amount' => 200000000, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ['account_code' => '511', 'debit_amount' => 30000000, 'credit_amount' => 0, 'partner_scope' => 'INTERNAL_MEMBER'],
            ['account_code' => '911', 'debit_amount' => 0, 'credit_amount' => 30000000, 'partner_scope' => 'INTERNAL_MEMBER'],
            ['account_code' => '911', 'debit_amount' => 50000000, 'credit_amount' => 0, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ['account_code' => '642', 'debit_amount' => 0, 'credit_amount' => 50000000, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ['account_code' => '911', 'debit_amount' => 180000000, 'credit_amount' => 0, 'partner_scope' => 'INTERNAL_MEMBER'],
            ['account_code' => '421', 'debit_amount' => 0, 'credit_amount' => 180000000, 'partner_scope' => 'INTERNAL_MEMBER'],
        ]);

        // 6. Tenant B huge entry in 2024 — must NEVER leak into Tenant A
        $this->postManualJournal($coopB->id, 'JE-B-2024', '2024-05-01', 'CASH_TRANSACTION', [
            ['account_code' => '112', 'debit_amount' => 999000000, 'credit_amount' => 0, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 999000000, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
        ]);

        $res = $this->actingAs($userA, 'sanctum')->getJson('/api/v1/reports/financial-statements?year=2024');
        $res->assertStatus(200);

        // B01-HTX: 111 (200M + 30M - 50M = 180M), 112 (500M) => Assets 680M = Equity 411 (500M) + 421 (180M)
        $res->assertJsonPath('data.b01_htx.cash_111', 180000000);
        $res->assertJsonPath('data.b01_htx.bank_112', 500000000);
        $res->assertJsonPath('data.b01_htx.total_assets', 680000000);
        $res->assertJsonPath('data.b01_htx.equity_411', 500000000);
        $res->assertJsonPath('data.b01_htx.undistributed_surplus_421', 180000000);
        $res->assertJsonPath('data.b01_htx.total_liabilities_and_equity', 680000000);
        $res->assertJsonPath('data.trial_balance.is_balanced', true);
        $res->assertJsonPath('data.trial_balance.b01_equation_balanced', true);

        // B02-HTX: YEAR_END_CLOSING excluded so 2024 revenue/expense are preserved & split cleanly
        $res->assertJsonPath('data.b02_htx.internal.revenue', 30000000);
        $res->assertJsonPath('data.b02_htx.internal.expense', 0);
        $res->assertJsonPath('data.b02_htx.internal.surplus', 30000000);
        $res->assertJsonPath('data.b02_htx.external.revenue', 200000000);
        $res->assertJsonPath('data.b02_htx.external.expense', 50000000);
        $res->assertJsonPath('data.b02_htx.external.surplus', 150000000);
        $res->assertJsonPath('data.b02_htx.total_surplus', 180000000);

        // B03-HTX: Cashflow picks up both 111/1111 and 112/1121
        $res->assertJsonPath('data.b03_htx.total_inflow', 730000000);
        $res->assertJsonPath('data.b03_htx.total_outflow', 50000000);
        $res->assertJsonPath('data.b03_htx.net_cashflow', 680000000);
    }
}
