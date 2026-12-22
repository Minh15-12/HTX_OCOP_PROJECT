<?php

namespace Tests\Feature;

use Database\Seeders\SystemReferenceSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class Phase3AccountingBooksAndBatchSettlementTest extends TestCase
{
    use RefreshDatabase;

    private CooperativeModel $coopA;

    private CooperativeModel $coopB;

    private UserModel $accountantA;

    private UserModel $ownerA;

    private UserModel $ownerB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(SystemReferenceSeeder::class);

        $this->coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-P3-A',
            'legal_name' => 'HTX Giai đoạn 3 A',
            'status' => 'ACTIVE',
        ]);

        $this->coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-P3-B',
            'legal_name' => 'HTX Giai đoạn 3 B',
            'status' => 'ACTIVE',
        ]);

        $ownerRole = RoleModel::where('code', 'HTX_OWNER')->firstOrFail();
        $accountantRole = RoleModel::where('code', 'ACCOUNTANT')->firstOrFail();

        $this->accountantA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'acc_p3_a',
            'email' => 'acc_p3_a@test.vn',
            'password' => bcrypt('password123'),
            'full_name' => 'Kế toán HTX A',
            'cooperative_id' => $this->coopA->id,
            'status' => 'ACTIVE',
        ]);
        $this->accountantA->roles()->attach($accountantRole->id);

        $this->ownerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'owner_p3_a',
            'email' => 'owner_p3_a@test.vn',
            'password' => bcrypt('password123'),
            'full_name' => 'Chủ tịch HTX A',
            'cooperative_id' => $this->coopA->id,
            'status' => 'ACTIVE',
        ]);
        $this->ownerA->roles()->attach($ownerRole->id);

        $this->ownerB = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'owner_p3_b',
            'email' => 'owner_p3_b@test.vn',
            'password' => bcrypt('password123'),
            'full_name' => 'Chủ tịch HTX B',
            'cooperative_id' => $this->coopB->id,
            'status' => 'ACTIVE',
        ]);
        $this->ownerB->roles()->attach($ownerRole->id);

        AccountingPeriodModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'period_code' => '2026-FY',
            'start_date' => '2026-01-01',
            'end_date' => '2026-12-31',
            'status' => 'OPEN',
        ]);
    }

    public function test_cashbook_returns_backend_running_balance_across_pages_and_real_journal_lines(): void
    {
        $this->actingAs($this->ownerA);

        $vouchers = [
            ['transaction_type' => 'INCOME', 'amount' => 100000000, 'transaction_date' => '2026-01-10', 'category' => 'GOP_VON', 'fund_channel' => 'CASH_111', 'payer_payee' => 'Xã viên góp vốn'],
            ['transaction_type' => 'EXPENSE', 'amount' => 25000000, 'transaction_date' => '2026-02-15', 'category' => 'MUA_VAT_TU', 'fund_channel' => 'CASH_111', 'payer_payee' => 'NCC Phân bón'],
            ['transaction_type' => 'INCOME', 'amount' => 40000000, 'transaction_date' => '2026-03-20', 'category' => 'BAN_NONG_SAN', 'fund_channel' => 'CASH_111', 'payer_payee' => 'Siêu thị X'],
        ];

        $ids = [];
        foreach ($vouchers as $idx => $v) {
            $this->actingAs($this->accountantA);
            $create = $this->postJson('/api/v1/cash-transactions', $v)->assertStatus(201);
            $id = $create->json('data.id');
            $ids[] = $id;
            $this->actingAs($this->ownerA);
            $this->postJson("/api/v1/cash-transactions/{$id}/approve", [], ['Idempotency-Key' => "p3-app-{$idx}"])->assertStatus(200);
            $this->postJson("/api/v1/cash-transactions/{$id}/post", [], ['Idempotency-Key' => "p3-post-{$idx}"])->assertStatus(200);
        }

        // Page 1 (per_page=2, desc): should contain #3 (running=115M) and #2 (running=75M)
        $page1 = $this->getJson('/api/v1/cash-transactions?fund_channel=CASH_111&per_page=2&page=1')
            ->assertStatus(200);

        $this->assertEquals(115000000.0, (float) $page1->json('data.0.running_balance'));
        $this->assertEquals(75000000.0, (float) $page1->json('data.1.running_balance'));
        $this->assertNotNull($page1->json('data.0.journal_entry.entry_number'));
        $this->assertCount(2, $page1->json('data.0.journal_entry.lines'));

        // Page 2 (per_page=2, desc): should contain #1 with true chronological running_balance = 100M
        $page2 = $this->getJson('/api/v1/cash-transactions?fund_channel=CASH_111&per_page=2&page=2')
            ->assertStatus(200);

        $this->assertEquals(100000000.0, (float) $page2->json('data.0.running_balance'));

        // Show detail endpoint returns real journal lines (Nợ 111 / Có 411)
        $show = $this->getJson("/api/v1/cash-transactions/{$ids[0]}")->assertStatus(200);
        $codes = collect($show->json('data.journal_entry.lines'))->pluck('account_code')->all();
        $this->assertContains('111', $codes);
        $this->assertContains('411', $codes);

        // S05-HTX Cash Book Ledger reconciles 100% with GL TK 111
        $s05 = $this->getJson('/api/v1/accounting-books/cash-book?fund_channel=CASH_111&date_from=2026-02-01&date_to=2026-03-31')
            ->assertStatus(200);

        $s05->assertJsonPath('data.book_code', 'S05-HTX')
            ->assertJsonPath('data.is_reconciled', true);
        $this->assertEquals(100000000.0, (float) $s05->json('data.opening_balance'));
        $this->assertEquals(40000000.0, (float) $s05->json('data.total_receipt'));
        $this->assertEquals(25000000.0, (float) $s05->json('data.total_payment'));
        $this->assertEquals(115000000.0, (float) $s05->json('data.closing_balance'));
        $this->assertEquals(115000000.0, (float) $s05->json('data.gl_closing_balance'));
        $this->assertEquals(0.0, (float) $s05->json('data.reconciliation_diff'));

        // Account Ledger for TK 111 matches opening 100M, period dr 40M, cr 25M, closing dr 115M
        $ledger = $this->getJson('/api/v1/accounting-books/account-ledger?account_code=111&date_from=2026-02-01&date_to=2026-03-31')
            ->assertStatus(200);
        $this->assertEquals(100000000.0, (float) $ledger->json('data.opening_debit'));
        $this->assertEquals(40000000.0, (float) $ledger->json('data.period_debit'));
        $this->assertEquals(25000000.0, (float) $ledger->json('data.period_credit'));
        $this->assertEquals(115000000.0, (float) $ledger->json('data.closing_debit'));

        // Cross-tenant isolation: Coop B sees zero entries in S05 and Account Ledger
        $this->actingAs($this->ownerB);
        $s05B = $this->getJson('/api/v1/accounting-books/cash-book?fund_channel=CASH_111')->assertStatus(200);
        $this->assertEquals(0, $s05B->json('data.entries_count'));
        $this->assertEquals(0.0, (float) $s05B->json('data.closing_balance'));
    }

    public function test_batch_harvest_settlement_and_season_financial_report(): void
    {
        $this->actingAs($this->ownerA);

        // Seed opening bank balance (200M) so BANK_112 payouts succeed (SoD: accountant creates, owner approves)
        $this->actingAs($this->accountantA);
        $cap = $this->postJson('/api/v1/cash-transactions', [
            'transaction_type' => 'INCOME',
            'amount' => 200000000,
            'transaction_date' => '2026-01-05',
            'category' => 'GOP_VON',
            'fund_channel' => 'BANK_112',
            'payer_payee' => 'Vốn điều lệ HTX',
        ])->assertStatus(201)->json('data.id');
        $this->actingAs($this->ownerA);
        $this->postJson("/api/v1/cash-transactions/{$cap}/approve", [], ['Idempotency-Key' => 'p3-b-app'])->assertStatus(200);
        $this->postJson("/api/v1/cash-transactions/{$cap}/post", [], ['Idempotency-Key' => 'p3-b-post'])->assertStatus(200);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'unit_code' => 'PU-P3-01',
            'name' => 'Vùng trồng P3',
            'crop' => 'Ớt chuông Palermo',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Đông Xuân 2026',
            'crop' => 'Ớt chuông Palermo',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-06-30',
            'status' => 'ACTIVE',
        ]);

        $m1 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'member_code' => 'XV-P3-01',
            'member_type' => 'OFFICIAL',
            'identity_information' => ['full_name' => 'Nguyễn Văn Một'],
            'admission_date' => '2025-01-01',
            'status' => 'ACTIVE',
        ]);

        $m2 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'member_code' => 'XV-P3-02',
            'member_type' => 'OFFICIAL',
            'identity_information' => ['full_name' => 'Trần Thị Hai'],
            'admission_date' => '2025-01-01',
            'status' => 'ACTIVE',
        ]);

        // m3 has NO harvests -> should be isolated in `failed[]` without breaking m1 & m2
        $m3 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'member_code' => 'XV-P3-03',
            'member_type' => 'OFFICIAL',
            'identity_information' => ['full_name' => 'Lê Văn Ba'],
            'admission_date' => '2025-01-01',
            'status' => 'ACTIVE',
        ]);

        foreach ([$m1, $m2] as $i => $m) {
            $plot = FarmPlotModel::create([
                'id' => (string) Str::uuid(),
                'production_unit_id' => $unit->id,
                'plot_code' => 'PLOT-P3-0'.($i + 1),
                'area' => 1.0,
                'status' => 'ACTIVE',
            ]);
            MemberPlotAssignmentModel::create([
                'id' => (string) Str::uuid(),
                'member_id' => $m->id,
                'plot_id' => $plot->id,
                'assignment_type' => 'OWNER',
                'start_date' => '2026-01-01',
                'status' => 'ACTIVE',
            ]);
            HarvestModel::create([
                'id' => (string) Str::uuid(),
                'crop_season_id' => $season->id,
                'plot_id' => $plot->id,
                'harvest_date' => '2026-03-10',
                'quantity' => 1000,
                'unit' => 'kg',
                'grade' => 'GRADE_A',
                'quality_information' => ['grade_a_kg' => 800, 'grade_b_kg' => 200, 'reject_kg' => 0],
            ]);
        }

        // Run batch settlement for [m1, m2, m3]
        $batch = $this->postJson('/api/v1/harvests/settle-season-batch', [
            'season_id' => $season->id,
            'member_ids' => [$m1->id, $m2->id, $m3->id],
            'grade_a_price' => 35000,
            'grade_b_price' => 25000,
            'service_fee_rate' => 0.025,
            'fund_channel' => 'BANK_112',
        ], ['Idempotency-Key' => 'p3-batch-001'])->assertStatus(200);

        $batch->assertJsonPath('data.totals.succeeded_count', 2)
            ->assertJsonPath('data.totals.failed_count', 1);

        // Each member: 800*35k + 200*25k = 33,000,000 gross; fee = 825,000; net = 32,175,000 -> x2 = 64,350,000
        $this->assertEquals(66000000.0, (float) $batch->json('data.totals.gross_produce_value'));
        $this->assertEquals(1650000.0, (float) $batch->json('data.totals.service_fee'));
        $this->assertEquals(64350000.0, (float) $batch->json('data.totals.net_payout'));

        // Verify Season Financial Summary reflects exact totals
        $report = $this->getJson("/api/v1/accounting-books/season-financial?crop_season_id={$season->id}")
            ->assertStatus(200);

        $report->assertJsonPath('data.totals.settled_harvests', 2)
            ->assertJsonPath('data.totals.unsettled_harvests', 0);
        $this->assertEquals(1600.0, (float) $report->json('data.totals.total_grade_a_kg'));
        $this->assertEquals(400.0, (float) $report->json('data.totals.total_grade_b_kg'));
        $this->assertEquals(64350000.0, (float) $report->json('data.totals.net_payout_bank'));
    }
}
