<?php

namespace Tests\Feature;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Finance\Application\Services\CashTransactionService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class FinanceCashNegativePreventionTest extends TestCase
{
    private function createCooperative(?string $code = null): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code ?: 'HTX_CASH_'.Str::random(4),
            'legal_name' => 'HTX Nông Nghiệp Thử Nghiệm Quỹ Tiền Mặt',
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithPermissions(CooperativeModel $coop, array $permissionCodes): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_CASH_TEST_'.Str::random(4),
            'name' => 'Cash Test Role',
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
            'username' => 'cash_user_'.Str::random(5),
            'email' => 'cash_user_'.Str::random(5).'@example.com',
            'password' => Hash::make('password123'),
            'full_name' => 'Thủ Quỹ HTX',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_post_cash_expense_fails_when_cash_balance_is_insufficient(): void
    {
        $coop = $this->createCooperative('HTX_NO_CASH');
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.READ']);

        // Create a DRAFT cash expense voucher of 10,000,000 VND when vault balance = 0
        $expenseTx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-EMPTY-01',
            'transaction_type' => 'EXPENSE',
            'amount' => 10000000.0,
            'transaction_date' => '2026-09-01',
            'category' => 'OPERATING_EXPENSE',
            'status' => 'APPROVED',
            'description' => 'Chi mua bao bì đóng gói khi quỹ rỗng',
        ]);

        $this->actingAs($user, 'sanctum');

        $service = app(CashTransactionService::class);

        // Expect DomainException with INSUFFICIENT_CASH_BALANCE
        $this->expectException(DomainException::class);
        $this->expectExceptionCode(422);

        try {
            $service->postTransaction($expenseTx->id);
        } catch (DomainException $e) {
            $this->assertEquals('INSUFFICIENT_CASH_BALANCE', $e->getErrorCode());
            $this->assertStringContainsString('Luật Kế toán & Thông tư 71/2024/TT-BTC', $e->getMessage());
            throw $e;
        }
    }

    public function test_post_cash_expense_succeeds_when_cash_balance_is_sufficient(): void
    {
        $coop = $this->createCooperative('HTX_WITH_CASH');
        $user = $this->createUserWithPermissions($coop, ['FINANCE.CREATE', 'FINANCE.UPDATE', 'FINANCE.READ']);

        $this->actingAs($user, 'sanctum');
        $service = app(CashTransactionService::class);

        // 1. Post an INCOME voucher of 50,000,000 VND to replenish cash vault
        $incomeTx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-CAPITAL-01',
            'transaction_type' => 'INCOME',
            'amount' => 50000000.0,
            'transaction_date' => '2026-09-01',
            'category' => 'CAPITAL_CONTRIBUTION',
            'status' => 'APPROVED',
            'description' => 'Thu tiền góp vốn của xã viên',
        ]);
        $service->postTransaction($incomeTx->id);

        $this->assertEquals(50000000.0, $service->calculateCashBalance());

        // 2. Post an EXPENSE voucher of 20,000,000 VND (less than 50M)
        $expenseTx = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-SUPPLIES-01',
            'transaction_type' => 'EXPENSE',
            'amount' => 20000000.0,
            'transaction_date' => '2026-09-02',
            'category' => 'MATERIAL_PURCHASE',
            'status' => 'APPROVED',
            'description' => 'Chi tiền mặt mua khay xốp và màng bọc OCOP',
        ]);
        $postedExpense = $service->postTransaction($expenseTx->id);

        $this->assertEquals('POSTED', $postedExpense->status);
        $this->assertEquals(30000000.0, $service->calculateCashBalance());
    }
}
