<?php

namespace Tests\Feature\Security;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Finance\Application\Services\CashTransactionService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

/**
 * Concurrency, double-spend / double-deduction prevention, and high-burst
 * SHA-256 audit hash-chain integrity tests (Principle B — Business & DB Integrity).
 */
class ConcurrencyAndIntegrityStressTest extends TestCase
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
            'username' => strtolower($roleCode).'_'.Str::random(6),
            'full_name' => $roleCode.' Stress Tester',
            'email' => strtolower($roleCode).'.'.Str::random(6).'@htx.vn',
            'password' => bcrypt('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_stock_issue_double_approval_and_oversell_never_deduct_twice_or_go_negative(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_CONC_'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Đồng Thời Kho',
            'status' => 'ACTIVE',
        ]);

        $creator = $this->makeUser($coop, 'HTX_STAFF', ['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE']);
        $approver = $this->makeUser($coop, 'HTX_DIRECTOR', ['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE', 'STOCK.APPROVE']);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_code' => 'KHO-CONC-01',
            'name' => 'Kho Vật Tư Kiểm Thử',
            'status' => 'ACTIVE',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'MAT-CONC-01',
            'name' => 'Phân NPK Kiểm Thử Đồng Thời',
            'category' => 'FERTILIZER',
            'unit' => 'BAO',
            'status' => 'ACTIVE',
        ]);

        // Seed 50 units via approved stock receipt
        $receiptId = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouse->id,
            'receipt_date' => '2026-06-01',
            'payment_mode' => 'CREDIT_PAYABLE',
            'supplier_information' => ['name' => 'NCC Đồng Thời'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 50, 'unit_price' => 100000, 'batch_code' => 'LOT-CONC-1'],
            ],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/submit")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$receiptId}/approve")->assertStatus(200);

        // Create TWO competing stock issues of 35 units each (35 + 35 = 70 > 50 available)
        $issueA = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-06-02',
            'purpose' => 'INTERNAL_USE',
            'lines' => [['material_id' => $material->id, 'quantity' => 35]],
        ])->assertStatus(201)->json('data.id');

        $issueB = $this->actingAs($creator, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-06-02',
            'purpose' => 'INTERNAL_USE',
            'lines' => [['material_id' => $material->id, 'quantity' => 35]],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$issueA}/submit")->assertStatus(200);
        $this->actingAs($creator, 'sanctum')->postJson("/api/v1/stock-issues/{$issueB}/submit")->assertStatus(200);

        // First approval of issue A succeeds: 50 - 35 = 15
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$issueA}/approve")->assertStatus(200);
        $auditCountAfterFirst = DB::table('audit_events')
            ->where('entity_id', $issueA)
            ->where('action', 'STOCK_ISSUE_APPROVED')
            ->count();

        // Idempotent replay of issue A MUST NOT deduct stock a second time or duplicate approval audit
        $this->actingAs($approver, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$issueA}/approve")
            ->assertStatus(200);

        $auditCountAfterReplay = DB::table('audit_events')
            ->where('entity_id', $issueA)
            ->where('action', 'STOCK_ISSUE_APPROVED')
            ->count();
        $this->assertSame($auditCountAfterFirst, $auditCountAfterReplay);

        // Approving competing issue B (35 > 15 left) MUST fail cleanly without going negative
        $oversellStatus = $this->actingAs($approver, 'sanctum')
            ->postJson("/api/v1/stock-issues/{$issueB}/approve")
            ->getStatusCode();
        $this->assertContains($oversellStatus, [400, 409, 422]);

        // Verify exact DB MaterialBatch remaining stock state (Principle B)
        $remaining = (float) MaterialBatchModel::withoutGlobalScopes()
            ->where('cooperative_id', $coop->id)
            ->where('material_id', $material->id)
            ->sum('quantity');

        $this->assertSame(15.0, round($remaining, 2));
    }

    public function test_cash_disbursement_double_posting_and_overdraft_never_corrupt_vault_balance(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_VAULT_'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Sổ Quỹ Đồng Thời',
            'status' => 'ACTIVE',
        ]);

        $accountant = $this->makeUser($coop, 'ACCOUNTANT', ['FINANCE.READ', 'FINANCE.CREATE', 'FINANCE.UPDATE']);
        $this->actingAs($accountant, 'sanctum');

        /** @var CashTransactionService $cashService */
        $cashService = app(CashTransactionService::class);

        // Seed 10,000,000 VND cash income
        $income = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PT-CONC-01',
            'transaction_type' => 'INCOME',
            'amount' => 10_000_000.0,
            'transaction_date' => '2026-09-01',
            'category' => 'CAPITAL_CONTRIBUTION',
            'status' => 'APPROVED',
            'description' => 'Thu tiền góp vốn ban đầu',
        ]);
        $cashService->postTransaction($income->id);

        // Two competing expense vouchers of 7,000,000 VND each (14M > 10M vault)
        $expenseA = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-CONC-01',
            'transaction_type' => 'EXPENSE',
            'amount' => 7_000_000.0,
            'transaction_date' => '2026-09-02',
            'category' => 'OPERATING_EXPENSE',
            'status' => 'APPROVED',
            'description' => 'Chi mua bao bì đợt 1',
        ]);

        $expenseB = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'voucher_number' => 'PC-CONC-02',
            'transaction_type' => 'EXPENSE',
            'amount' => 7_000_000.0,
            'transaction_date' => '2026-09-02',
            'category' => 'OPERATING_EXPENSE',
            'status' => 'APPROVED',
            'description' => 'Chi mua bao bì đợt 2 (vượt quỹ)',
        ]);

        // Expense A posts cleanly (10M -> 3M)
        $cashService->postTransaction($expenseA->id);
        $journalsAfterFirst = DB::table('journal_entries')
            ->where('cooperative_id', $coop->id)
            ->where('source_id', $expenseA->id)
            ->count();

        // Idempotent re-post of Expense A MUST NOT create duplicate journal entries or double-debit vault
        $replayed = $cashService->postTransaction($expenseA->id);
        $this->assertSame('POSTED', $replayed->status);
        $journalsAfterReplay = DB::table('journal_entries')
            ->where('cooperative_id', $coop->id)
            ->where('source_id', $expenseA->id)
            ->count();
        $this->assertSame($journalsAfterFirst, $journalsAfterReplay);

        // Posting competing Expense B (7M > 3M) MUST fail with INSUFFICIENT_CASH_BALANCE
        $overdraftCode = null;
        try {
            $cashService->postTransaction($expenseB->id);
        } catch (DomainException $e) {
            $overdraftCode = $e->getErrorCode();
        }
        $this->assertSame('INSUFFICIENT_CASH_BALANCE', $overdraftCode);

        // Verify exact posted cashbook net balance in DB = 3,000,000 VND
        $postedIncome = (float) DB::table('cash_transactions')
            ->where('cooperative_id', $coop->id)
            ->where('status', 'POSTED')
            ->where('transaction_type', 'INCOME')
            ->sum('amount');
        $postedExpense = (float) DB::table('cash_transactions')
            ->where('cooperative_id', $coop->id)
            ->where('status', 'POSTED')
            ->where('transaction_type', 'EXPENSE')
            ->sum('amount');

        $this->assertSame(3_000_000.0, round($postedIncome - $postedExpense, 2));
    }

    public function test_high_burst_interleaved_multi_tenant_audit_writes_preserve_sha256_hash_chain(): void
    {
        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_BURST_A',
            'legal_name' => 'HTX Burst Audit A',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_BURST_B',
            'legal_name' => 'HTX Burst Audit B',
            'status' => 'ACTIVE',
        ]);

        /** @var AuditService $auditService */
        $auditService = app(AuditService::class);

        for ($i = 1; $i <= 15; $i++) {
            $auditService->log("BURST_A_{$i}", 'StressEntity', (string) Str::uuid(), null, ['seq' => $i], null, $coopA->id);
            $auditService->log("BURST_GLOBAL_{$i}", 'System', null, null, ['seq' => $i], null, null);
            $auditService->log("BURST_B_{$i}", 'StressEntity', (string) Str::uuid(), null, ['seq' => $i], null, $coopB->id);
        }

        /** @var AuditQueryService $queryService */
        $queryService = app(AuditQueryService::class);
        $reportAll = $queryService->verifyHashChain(null);

        $this->assertTrue($reportAll['is_valid']);
        $this->assertSame(0, $reportAll['anomaly_count']);
        $this->assertGreaterThanOrEqual(45, $reportAll['verified_continuous_blocks']);
        $this->artisan('audit:verify-chain')->assertExitCode(0);
    }
}
