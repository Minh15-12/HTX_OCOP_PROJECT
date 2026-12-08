<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\Services\CashTransactionService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class Phase1FinanceInventoryIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private function createCoopAndUsers(): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_P1_'.Str::random(5),
            'legal_name' => 'HTX Kiểm Chứng Toàn Vẹn P1',
            'status' => 'ACTIVE',
            'charter_capital' => 1000000000,
        ]);

        $perms = [
            'MEMBER.CREATE', 'MEMBER.READ', 'MEMBER.UPDATE',
            'CAPITAL.CREATE', 'CAPITAL.READ',
            'INVENTORY.CREATE', 'INVENTORY.READ', 'INVENTORY.UPDATE', 'INVENTORY.APPROVE',
            'FINANCE.CREATE', 'FINANCE.READ', 'FINANCE.UPDATE', 'FINANCE.TRANSACTION.APPROVE',
            'REPORT.READ',
        ];

        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_P1_'.Str::random(5),
            'name' => 'Full Integrity Role',
        ]);

        foreach ($perms as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'module' => explode('.', $code)[0], 'name' => $code]
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $maker = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'maker_'.Str::random(5),
            'full_name' => 'Thủ kho Lập phiếu',
            'email' => 'maker_'.Str::random(5).'@htx.local',
            'password' => bcrypt('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $maker->roles()->attach($role->id);

        $approver = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'approver_'.Str::random(5),
            'full_name' => 'Kế toán Trưởng',
            'email' => 'approver_'.Str::random(5).'@htx.local',
            'password' => bcrypt('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $approver->roles()->attach($role->id);

        return [$coop, $maker, $approver];
    }

    private function glNetBalance(string $coopId, string $accountCode, string $normalSide = 'DEBIT'): float
    {
        $row = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'jl.journal_entry_id', '=', 'je.id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->where('jl.account_code', $accountCode)
            ->select(
                DB::raw('COALESCE(SUM(jl.debit_amount), 0) as d'),
                DB::raw('COALESCE(SUM(jl.credit_amount), 0) as c')
            )
            ->first();

        $d = (float) ($row->d ?? 0);
        $c = (float) ($row->c ?? 0);

        return round($normalSide === 'DEBIT' ? ($d - $c) : ($c - $d), 2);
    }

    public function test_full_inventory_cash_payable_stockcount_and_gl_identity_with_b01_carryover(): void
    {
        [$coop, $maker, $approver] = $this->createCoopAndUsers();

        // Tenant B isolation probe coop
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_B_'.Str::random(5),
            'legal_name' => 'HTX B Cách Ly',
            'status' => 'ACTIVE',
        ]);
        MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'sku' => 'SKU-B-01',
            'name' => 'Vật tư HTX B',
            'category' => 'FERTILIZER',
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-P1-01',
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'credit_limit' => 50000000,
            'identity_information' => ['full_name' => 'Nguyễn Văn An'],
        ]);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_code' => 'KHO-01',
            'name' => 'Kho Trung Tâm',
            'status' => 'ACTIVE',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'NPK-P1-01',
            'name' => 'Phân NPK Lâm Thao',
            'category' => 'FERTILIZER',
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);

        // 1. Capital contribution in 2025 via BANK_TRANSFER (50M) and CASH (30M)
        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/members/{$member->id}/capital-contributions", [
            'contribution_type' => 'BANK_TRANSFER',
            'amount' => 50000000,
            'actual_amount' => 50000000,
            'transaction_date' => '2025-12-15',
        ])->assertStatus(201);

        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/members/{$member->id}/capital-contributions", [
            'contribution_type' => 'CASH',
            'amount' => 30000000,
            'actual_amount' => 30000000,
            'transaction_date' => '2025-12-20',
        ])->assertStatus(201);

        // 2. Stock Receipt on CREDIT_PAYABLE (200 kg @ 100,000 = 20,000,000) in 2026
        $rcpCredit = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouse->id,
            'receipt_date' => '2026-01-10',
            'payment_mode' => 'CREDIT_PAYABLE',
            'supplier_information' => ['name' => 'Công ty Phân bón Bình Điền'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 200, 'unit_price' => 100000, 'batch_code' => 'LOT-26A'],
            ],
        ])->assertStatus(201)->json('data.id');

        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpCredit}/submit")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpCredit}/approve")->assertStatus(200);

        // Must create PAYABLE debt of 20M and GL Dr 152 / Cr 331
        $payable = ReceivablePayableModel::where('cooperative_id', $coop->id)
            ->where('debt_type', 'PAYABLE')
            ->where('source_transaction_id', $rcpCredit)
            ->first();
        $this->assertNotNull($payable);
        $this->assertEquals(20000000.0, (float) $payable->outstanding_amount);
        $this->assertEquals(20000000.0, $this->glNetBalance($coop->id, '331', 'CREDIT'));

        // Pay half of supplier debt (10M) via BANK_TRANSFER -> should NOT double TK 152, should debit 331 and credit 112
        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/receivable-payables/{$payable->id}/settlements", [
            'settlement_date' => '2026-01-15',
            'amount' => 10000000,
            'payment_method' => 'BANK_TRANSFER',
        ])->assertStatus(201);
        $this->assertEquals(10000000.0, $this->glNetBalance($coop->id, '331', 'CREDIT'));

        // Attempting to overpay supplier from CASH_111 beyond balance must fail 422
        $hugePayable = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'debt_code' => 'CN-TRA-HUGE',
            'debt_type' => 'PAYABLE',
            'counterparty_type' => 'SUPPLIER',
            'counterparty_name' => 'NCC Lớn',
            'original_amount' => 90000000,
            'outstanding_amount' => 90000000,
            'due_date' => '2026-02-01',
            'status' => 'OPEN',
        ]);
        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/receivable-payables/{$hugePayable->id}/settlements", [
            'settlement_date' => '2026-01-16',
            'amount' => 90000000,
            'payment_method' => 'CASH',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INSUFFICIENT_CASH_BALANCE');
        $hugePayable->delete();

        // 3. Stock Receipt paid immediately by CASH_111 (50 kg @ 100,000 = 5,000,000)
        $rcpCash = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouse->id,
            'receipt_date' => '2026-01-20',
            'payment_mode' => 'CASH_111',
            'supplier_information' => ['name' => 'Đại lý VTNN Đà Lạt'],
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 50, 'unit_price' => 100000, 'batch_code' => 'LOT-26B'],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($maker, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpCash}/submit")->assertStatus(200);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-receipts/{$rcpCash}/approve")->assertStatus(200);

        // 4. Stock Issue SALE_CASH (20 kg @ 120,000 = 2,400,000; COGS = 2,000,000) -> Cashbook +2.4M, GL Dr 111 / Cr 511 + Dr 632 / Cr 152
        $issCash = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-02-01',
            'issue_type' => 'SALE_CASH',
            'is_credit' => false,
            'auto_submit' => true,
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 20, 'unit_price' => 120000],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$issCash}/approve")->assertStatus(200);

        // 5. Stock Issue SALE_BANK (10 kg @ 120,000 = 1,200,000; COGS = 1,000,000) -> Bank 112 +1.2M
        $issBank = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-02-02',
            'issue_type' => 'SALE_BANK',
            'auto_submit' => true,
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 10, 'unit_price' => 120000],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$issBank}/approve")->assertStatus(200);

        // 6. Stock Issue INTERNAL_USE (5 kg, COGS = 500,000) -> GL Dr 642 / Cr 152, no revenue, no cash
        $issInternal = $this->actingAs($maker, 'sanctum')->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouse->id,
            'issue_date' => '2026-02-03',
            'issue_type' => 'INTERNAL_USE',
            'auto_submit' => true,
            'lines' => [
                ['material_id' => $material->id, 'quantity' => 5, 'unit_price' => 100000],
            ],
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-issues/{$issInternal}/approve")->assertStatus(200);

        // 7. Stock Count shortage (-5 kg @ 100,000 = 500,000) -> GL Dr 138 / Cr 152
        // Current stock = 200 + 50 - 20 - 10 - 5 = 215 kg. Actual = 210 kg.
        $count = StockCountModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_id' => $warehouse->id,
            'count_number' => 'KK-P1-01',
            'count_date' => '2026-02-10',
            'status' => 'COMPLETED',
            'created_by' => $maker->id,
        ]);
        StockCountLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_count_id' => $count->id,
            'material_id' => $material->id,
            'expected_quantity' => 215,
            'actual_quantity' => 210,
            'difference' => -5,
            'reason' => 'Rách bao khi bốc xếp',
        ]);
        $this->actingAs($approver, 'sanctum')->postJson("/api/v1/stock-counts/{$count->id}/approve")->assertStatus(200);
        $this->assertEquals(500000.0, $this->glNetBalance($coop->id, '138', 'DEBIT'));

        // 8. Harvest settlement with member debt = 0, produce = 10M, fee = 2.5% (250k), net_payout = 9,750,000
        $this->actingAs($maker, 'sanctum')->postJson('/api/v1/receivable-payables/harvest-settlements', [
            'member_id' => $member->id,
            'produce_value' => 10000000,
            'service_fee_rate' => 0.025,
        ])->assertStatus(200);

        // Verify exact mathematical identity: Cashbook === General Ledger (BOTH TK 111 & TK 112)
        /** @var CashTransactionService $cashService */
        $cashService = app(CashTransactionService::class);
        $breakdown = $cashService->calculateCashBalanceBreakdown($coop->id);

        // CASH_111 = +30M (capital) - 5M (receipt cash) + 2.4M (issue cash) - 9.75M (settlement) = 17,650,000
        // BANK_112 = +50M (capital) - 10M (pay supplier) + 1.2M (issue bank) = 41,200,000
        $this->assertEquals(17650000.0, $breakdown['cash_111']);
        $this->assertEquals(41200000.0, $breakdown['bank_112']);
        $this->assertEquals($breakdown['cash_111'], $this->glNetBalance($coop->id, '111', 'DEBIT'));
        $this->assertEquals($breakdown['bank_112'], $this->glNetBalance($coop->id, '112', 'DEBIT'));

        // Verify Inventory Batch Valuation in Dashboard matches TK 152 (210 kg * 100,000 = 21,000,000)
        $dashRes = $this->actingAs($maker, 'sanctum')->getJson('/api/v1/reports/dashboard')->assertStatus(200);
        $this->assertEquals(21000000.0, (float) $dashRes->json('data.inventory.total_inventory_value'));
        $this->assertEquals(21000000.0, $this->glNetBalance($coop->id, '152', 'DEBIT'));

        // Verify B01-HTX in 2026 carries over 2025 capital (80M) & remains balanced (Total Assets === Liabilities + Equity)
        $bctc2026 = $this->actingAs($maker, 'sanctum')->getJson('/api/v1/reports/financial-statements?year=2026')
            ->assertStatus(200)
            ->json('data');

        $this->assertEquals(80000000.0, (float) $bctc2026['b01_htx']['equity_411']);
        $this->assertTrue((bool) $bctc2026['trial_balance']['is_balanced']);
        $this->assertTrue((bool) $bctc2026['trial_balance']['b01_equation_balanced']);
        $this->assertEqualsWithDelta(
            (float) $bctc2026['b01_htx']['total_assets'],
            (float) $bctc2026['b01_htx']['total_liabilities_and_equity'],
            0.01
        );

        // Verify every single journal entry in DB has Debit === Credit
        foreach (JournalEntryModel::where('cooperative_id', $coop->id)->get() as $je) {
            $d = (float) JournalLineModel::where('journal_entry_id', $je->id)->sum('debit_amount');
            $c = (float) JournalLineModel::where('journal_entry_id', $je->id)->sum('credit_amount');
            $this->assertEqualsWithDelta($d, $c, 0.01);
        }
    }
}
