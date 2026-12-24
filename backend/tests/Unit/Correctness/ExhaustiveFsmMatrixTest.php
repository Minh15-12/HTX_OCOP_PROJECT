<?php

namespace Tests\Unit\Correctness;

use App\Shared\Domain\Exceptions\DomainException;
use Modules\Finance\Domain\Entities\CashTransaction;
use Modules\Inventory\Domain\Entities\StockIssue;
use Modules\Ocop\Criteria\Domain\Entities\CriteriaVersion;
use Tests\TestCase;

/**
 * Suite 3 — Exhaustive FSM State-Transition Matrix Verification (All States x All Actions).
 *
 * Tests the complete Cartesian product (S x A) for 3 critical domain state machines so no
 * illegal shortcut or backdoor state transition can ever exist.
 */
class ExhaustiveFsmMatrixTest extends TestCase
{
    public function test_criteria_version_exhaustive_state_action_matrix(): void
    {
        $states = ['DRAFT', 'PUBLISHED', 'ACTIVE', 'ARCHIVED', 'RETIRED'];

        // Expected outcomes for every (state, action) pair
        $expectedEditable = ['DRAFT' => true, 'PUBLISHED' => false, 'ACTIVE' => false, 'ARCHIVED' => false, 'RETIRED' => false];
        $expectedArchivable = ['DRAFT' => false, 'PUBLISHED' => true, 'ACTIVE' => true, 'ARCHIVED' => false, 'RETIRED' => false];
        $expectedDeletable = ['DRAFT' => true, 'PUBLISHED' => false, 'ACTIVE' => false, 'ARCHIVED' => false, 'RETIRED' => false];

        foreach ($states as $state) {
            // 1. assertEditable
            $v1 = new CriteriaVersion('id-1', 'V-1', 'Test', status: $state);
            $this->assertFsmOutcome(fn () => $v1->assertEditable(), $expectedEditable[$state], "CriteriaVersion[{$state}].assertEditable");

            // 2. assertArchivable
            $v2 = new CriteriaVersion('id-2', 'V-2', 'Test', status: $state);
            $this->assertFsmOutcome(fn () => $v2->assertArchivable(), $expectedArchivable[$state], "CriteriaVersion[{$state}].assertArchivable");

            // 3. assertDeletable
            $v3 = new CriteriaVersion('id-3', 'V-3', 'Test', status: $state);
            $this->assertFsmOutcome(fn () => $v3->assertDeletable(), $expectedDeletable[$state], "CriteriaVersion[{$state}].assertDeletable");

            // 4. publish(100.00) -> only DRAFT allowed, transitions to PUBLISHED
            $v4 = new CriteriaVersion('id-4', 'V-4', 'Test', status: $state);
            $this->assertFsmOutcome(fn () => $v4->publish(100.00), $state === 'DRAFT', "CriteriaVersion[{$state}].publish(100)");
            if ($state === 'DRAFT') {
                $this->assertSame('PUBLISHED', $v4->status);
            }

            // 5. publish(99.50) -> ALWAYS rejected in EVERY state (sum != 100.00)
            $v5 = new CriteriaVersion('id-5', 'V-5', 'Test', status: $state);
            $this->assertFsmOutcome(fn () => $v5->publish(99.50), false, "CriteriaVersion[{$state}].publish(99.5)");

            // 6. archive() -> only PUBLISHED/ACTIVE allowed, transitions to ARCHIVED
            $v6 = new CriteriaVersion('id-6', 'V-6', 'Test', status: $state);
            $this->assertFsmOutcome(fn () => $v6->archive(), $expectedArchivable[$state], "CriteriaVersion[{$state}].archive");
            if ($expectedArchivable[$state]) {
                $this->assertSame('ARCHIVED', $v6->status);
            }
        }
    }

    public function test_cash_transaction_exhaustive_state_action_matrix_and_constructor_guards(): void
    {
        $states = ['DRAFT', 'APPROVED', 'POSTED', 'REVERSED'];

        // Constructor invariants: invalid type or non-positive amount must fail
        $this->assertFsmOutcome(
            fn () => new CashTransaction('c1', 'coop', 'PT-1', 'INVALID', 100, '2026-01-01', 'OTHER'),
            false,
            'CashTransaction.invalidType'
        );
        $this->assertFsmOutcome(
            fn () => new CashTransaction('c2', 'coop', 'PT-2', 'INCOME', 0, '2026-01-01', 'OTHER'),
            false,
            'CashTransaction.zeroAmount'
        );
        $this->assertFsmOutcome(
            fn () => new CashTransaction('c3', 'coop', 'PT-3', 'EXPENSE', -500, '2026-01-01', 'OTHER'),
            false,
            'CashTransaction.negativeAmount'
        );

        $expectedApprove = [
            'DRAFT' => ['allowed' => true, 'next' => 'APPROVED'],
            'APPROVED' => ['allowed' => true, 'next' => 'APPROVED'], // idempotent
            'POSTED' => ['allowed' => true, 'next' => 'POSTED'],     // idempotent
            'REVERSED' => ['allowed' => false, 'next' => 'REVERSED'],
        ];

        $expectedPost = [
            'DRAFT' => ['allowed' => false, 'next' => 'DRAFT'],
            'APPROVED' => ['allowed' => true, 'next' => 'POSTED'],
            'POSTED' => ['allowed' => true, 'next' => 'POSTED'], // idempotent
            'REVERSED' => ['allowed' => false, 'next' => 'REVERSED'],
        ];

        foreach ($states as $state) {
            $txA = new CashTransaction('id-a', 'coop-1', 'PT-001', 'INCOME', 100000, '2026-06-01', 'SALES', status: $state);
            $this->assertFsmOutcome(fn () => $txA->approve('user-1'), $expectedApprove[$state]['allowed'], "CashTransaction[{$state}].approve");
            $this->assertSame($expectedApprove[$state]['next'], $txA->status);

            $txP = new CashTransaction('id-p', 'coop-1', 'PT-002', 'EXPENSE', 50000, '2026-06-01', 'OPS', status: $state);
            $this->assertFsmOutcome(fn () => $txP->post(), $expectedPost[$state]['allowed'], "CashTransaction[{$state}].post");
            $this->assertSame($expectedPost[$state]['next'], $txP->status);
        }
    }

    public function test_stock_issue_exhaustive_state_action_matrix(): void
    {
        $states = ['DRAFT', 'SUBMITTED', 'APPROVED', 'CANCELLED'];

        $matrix = [
            'submit' => [
                'DRAFT' => ['allowed' => true, 'next' => 'SUBMITTED'],
                'SUBMITTED' => ['allowed' => false, 'next' => 'SUBMITTED'],
                'APPROVED' => ['allowed' => false, 'next' => 'APPROVED'],
                'CANCELLED' => ['allowed' => false, 'next' => 'CANCELLED'],
            ],
            'approve' => [
                'DRAFT' => ['allowed' => false, 'next' => 'DRAFT'],
                'SUBMITTED' => ['allowed' => true, 'next' => 'APPROVED'],
                'APPROVED' => ['allowed' => true, 'next' => 'APPROVED'], // idempotent
                'CANCELLED' => ['allowed' => false, 'next' => 'CANCELLED'],
            ],
            'cancel' => [
                'DRAFT' => ['allowed' => true, 'next' => 'CANCELLED'],
                'SUBMITTED' => ['allowed' => true, 'next' => 'CANCELLED'],
                'APPROVED' => ['allowed' => false, 'next' => 'APPROVED'],
                'CANCELLED' => ['allowed' => false, 'next' => 'CANCELLED'],
            ],
        ];

        foreach ($states as $state) {
            foreach (['submit', 'approve', 'cancel'] as $action) {
                $issue = new StockIssue('iss-1', 'coop-1', 'PXK-01', '2026-06-01', status: $state);
                $call = match ($action) {
                    'submit' => fn () => $issue->submit(),
                    'approve' => fn () => $issue->approve('approver-1'),
                    'cancel' => fn () => $issue->cancel(),
                };

                $spec = $matrix[$action][$state];
                $this->assertFsmOutcome($call, $spec['allowed'], "StockIssue[{$state}].{$action}");
                $this->assertSame($spec['next'], $issue->status);
            }
        }
    }

    private function assertFsmOutcome(callable $fn, bool $shouldSucceed, string $label): void
    {
        $threw = false;
        try {
            $fn();
        } catch (DomainException) {
            $threw = true;
        }

        if ($shouldSucceed) {
            $this->assertFalse($threw, "{$label} should SUCCEED but threw DomainException");
        } else {
            $this->assertTrue($threw, "{$label} should REJECT with DomainException but succeeded");
        }
    }
}
