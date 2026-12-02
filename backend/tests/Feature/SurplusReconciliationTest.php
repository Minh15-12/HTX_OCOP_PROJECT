<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class SurplusReconciliationTest extends TestCase
{
    private function createCooperative(string $name = 'HTX Thặng Dư'): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_'.Str::random(5),
            'legal_name' => $name,
            'status' => 'ACTIVE',
        ]);
    }

    private function createFinanceUser(CooperativeModel $coop, array $permissions = ['FINANCE.READ', 'FINANCE.CREATE']): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_SURPLUS_'.Str::random(5),
            'name' => 'Surplus Test Role',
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
            'username' => 'fin_'.Str::random(5),
            'email' => 'fin_'.Str::random(5).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kế toán HTX',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_preview_classifies_operating_cashflow_excludes_capital_and_prior_surplus_and_warns_unposted(): void
    {
        $coopA = $this->createCooperative('HTX A');
        $coopB = $this->createCooperative('HTX B');
        $userA = $this->createFinanceUser($coopA);

        // Operating Income (INCOME + RECEIPT): 100M + 50M = 150M
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-OP-1',
            'transaction_type' => 'INCOME',
            'amount' => 100000000,
            'transaction_date' => '2026-03-10',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-OP-2',
            'transaction_type' => 'RECEIPT',
            'amount' => 50000000,
            'transaction_date' => '2026-04-10',
            'category' => 'NONG_SAN',
            'status' => 'POSTED',
        ]);

        // Operating Expense (EXPENSE + PAYMENT): 30M + 20M = 50M
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PC-OP-1',
            'transaction_type' => 'EXPENSE',
            'amount' => 30000000,
            'transaction_date' => '2026-05-01',
            'category' => 'CHI_PHI_VAN_HANH',
            'status' => 'POSTED',
        ]);
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PC-OP-2',
            'transaction_type' => 'PAYMENT',
            'amount' => 20000000,
            'transaction_date' => '2026-05-15',
            'category' => 'VAT_TU',
            'status' => 'POSTED',
        ]);

        // Debt settlement collection: +10M
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-DEBT-1',
            'transaction_type' => 'INCOME',
            'amount' => 10000000,
            'transaction_date' => '2026-06-01',
            'category' => 'THANH_TOAN_CONG_NO',
            'status' => 'POSTED',
        ]);

        // Excluded: Capital Contribution (+200M) & Prior Surplus Payout (-15M)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-CAP-1',
            'transaction_type' => 'INCOME',
            'amount' => 200000000,
            'transaction_date' => '2026-01-15',
            'category' => 'GOP_VON',
            'status' => 'POSTED',
        ]);
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PC-SUR-1',
            'transaction_type' => 'EXPENSE',
            'amount' => 15000000,
            'transaction_date' => '2026-02-15',
            'category' => 'PROFIT_DISTRIBUTION',
            'status' => 'POSTED',
        ]);

        // Unposted DRAFT voucher (must NOT be included in surplus, must appear in unposted_count)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'voucher_number' => 'PT-DRAFT-1',
            'transaction_type' => 'INCOME',
            'amount' => 99000000,
            'transaction_date' => '2026-07-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'DRAFT',
        ]);

        // Tenant B transaction (must be isolated)
        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'voucher_number' => 'PT-COOP-B',
            'transaction_type' => 'INCOME',
            'amount' => 500000000,
            'transaction_date' => '2026-07-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);

        // Open receivable in 2026
        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'debt_code' => 'CN-2026-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => (string) Str::uuid(),
            'counterparty_name' => 'Xã viên A',
            'original_amount' => 25000000,
            'outstanding_amount' => 25000000,
            'due_date' => '2026-12-31',
            'status' => 'OPEN',
        ]);

        $res = $this->actingAs($userA, 'sanctum')
            ->getJson('/api/v1/surplus-distribution-plans/preview?financial_year=2026');

        $res->assertStatus(200);
        $res->assertJsonPath('data.operating_income_total', 150000000);
        $res->assertJsonPath('data.operating_expense_total', 50000000);
        $res->assertJsonPath('data.net_operating_surplus', 100000000);
        $res->assertJsonPath('data.debt_collection_total', 10000000);
        // 150M - 50M + 10M = 110M
        $res->assertJsonPath('data.system_computed_surplus', 110000000);
        $res->assertJsonPath('data.recommended_reserve_amount', 5500000);
        $res->assertJsonPath('data.recommended_distributable_surplus', 104500000);
        $res->assertJsonPath('data.excluded_capital_total', 200000000);
        $res->assertJsonPath('data.excluded_surplus_payout_total', 15000000);
        $res->assertJsonPath('data.unposted_count', 1);
        $res->assertJsonPath('data.open_receivables_year', 25000000);
    }

    public function test_manual_override_requires_adjustment_reason_and_persists_audit_snapshot(): void
    {
        $coop = $this->createCooperative('HTX Override');
        $user = $this->createFinanceUser($coop);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-OVR-01',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Xã viên Test'],
            'join_date' => '2025-01-01',
        ]);

        CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-OVR-01',
            'transaction_type' => 'INCOME',
            'amount' => 100000000,
            'transaction_date' => '2026-06-01',
            'category' => 'BAN_NONG_SAN',
            'status' => 'POSTED',
        ]);

        // Missing adjustment_reason when is_manual_override = true -> 422
        $failRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 80000000,
            'distributable_surplus' => 76000000,
            'capital_weight' => 49,
            'service_usage_weight' => 51,
            'is_manual_override' => true,
        ]);
        $failRes->assertStatus(422);

        // Valid manual override with reason -> 201 and snapshot saved
        $okRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/surplus-distribution-plans', [
            'financial_year' => 2026,
            'total_surplus' => 80000000,
            'distributable_surplus' => 72000000,
            'capital_weight' => 49,
            'service_usage_weight' => 51,
            'is_manual_override' => true,
            'adjustment_reason' => 'Trừ khấu hao nhà màng 20 triệu theo Biên bản ĐHTV số 02/2026',
            'reserve_fund_rate' => 10,
        ]);

        $okRes->assertStatus(201);
        $okRes->assertJsonPath('data.total_surplus', 80000000);
        $okRes->assertJsonPath('data.system_computed_surplus', 100000000);
        $okRes->assertJsonPath('data.is_manual_override', true);
        $okRes->assertJsonPath('data.unallocated_common_fund_amount', 8000000);
        $okRes->assertJsonPath('data.reserve_fund_rate', 10);
        $okRes->assertJsonPath('data.source_result_reference.operating_income_total', 100000000);
    }
}
