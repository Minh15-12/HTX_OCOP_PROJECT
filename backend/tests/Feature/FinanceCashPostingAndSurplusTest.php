<?php

namespace Tests\Feature;

use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\Services\ReceivablePayableService;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Tests\TestCase;

class FinanceCashPostingAndSurplusTest extends TestCase
{
    public function test_debt_summary_counts_pending_debts_and_excludes_settled(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_FIN_'.Str::random(5),
            'legal_name' => 'HTX Tài Chính Test',
            'status' => 'ACTIVE',
        ]);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'MEM-'.Str::random(5),
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
            'identity_information' => ['full_name' => 'Xã viên Công nợ'],
        ]);

        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_id' => $member->id,
            'debt_code' => 'CN-'.Str::random(5),
            'debt_type' => 'RECEIVABLE',
            'reference_type' => 'STOCK_ISSUE',
            'reference_id' => (string) Str::uuid(),
            'original_amount' => 500000,
            'settled_amount' => 0,
            'outstanding_amount' => 500000,
            'status' => 'PENDING',
            'due_date' => now()->addDays(10)->toDateString(),
        ]);

        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_id' => $member->id,
            'debt_code' => 'CN-'.Str::random(5),
            'debt_type' => 'RECEIVABLE',
            'reference_type' => 'STOCK_ISSUE',
            'reference_id' => (string) Str::uuid(),
            'original_amount' => 300000,
            'settled_amount' => 300000,
            'outstanding_amount' => 0,
            'status' => 'SETTLED',
            'due_date' => now()->addDays(10)->toDateString(),
        ]);

        /** @var ReceivablePayableService $service */
        $service = app(ReceivablePayableService::class);
        $summary = $service->getDebtSummary(['cooperative_id' => $coop->id]);

        $this->assertEquals(500000.0, (float) $summary['total_receivable']);
    }
}
