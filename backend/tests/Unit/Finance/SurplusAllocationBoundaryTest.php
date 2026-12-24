<?php

namespace Tests\Unit\Finance;

use Modules\Finance\Application\Services\SurplusAllocationCalculator;
use ReflectionMethod;
use Tests\TestCase;

/**
 * Extreme accounting boundary & invariant unit tests for Hamilton / Largest Remainder
 * surplus distribution (zero-dong rounding drift across indivisible ratios & multi-billion pools).
 */
class SurplusAllocationBoundaryTest extends TestCase
{
    /**
     * @param  array<string, float>  $weightsById
     * @return array<string, float>
     */
    private function invokeAllocator(array $weightsById, float $totalWeight, float $pool): array
    {
        $calculator = new SurplusAllocationCalculator;
        $method = new ReflectionMethod(SurplusAllocationCalculator::class, 'allocatePoolLargestRemainder');
        $method->setAccessible(true);

        /** @var array<string, float> $result */
        $result = $method->invoke($calculator, $weightsById, $totalWeight, $pool);

        return $result;
    }

    public function test_indivisible_100_million_across_3_equal_members_has_zero_dong_drift(): void
    {
        $weights = ['m1' => 10_000_000.0, 'm2' => 10_000_000.0, 'm3' => 10_000_000.0];
        $shares = $this->invokeAllocator($weights, 30_000_000.0, 100_000_000.0);

        $this->assertSame(100_000_000.0, round(array_sum($shares), 2));
        $values = array_values($shares);
        sort($values);
        $this->assertSame([33_333_333.0, 33_333_333.0, 33_333_334.0], $values);
    }

    public function test_prime_weights_across_7_members_preserve_exact_billion_sum(): void
    {
        $weights = [
            'm1' => 1.0,
            'm2' => 3.0,
            'm3' => 7.0,
            'm4' => 11.0,
            'm5' => 13.0,
            'm6' => 17.0,
            'm7' => 19.0,
        ];
        $pool = 1_000_000_003.0;
        $shares = $this->invokeAllocator($weights, array_sum($weights), $pool);

        $this->assertSame($pool, round(array_sum($shares), 2));
        foreach ($shares as $share) {
            $this->assertGreaterThan(0.0, $share);
        }
        // Monotonicity: higher weight must receive >= lower weight
        $this->assertGreaterThanOrEqual($shares['m1'], $shares['m2']);
        $this->assertGreaterThanOrEqual($shares['m5'], $shares['m6']);
        $this->assertGreaterThanOrEqual($shares['m6'], $shares['m7']);
    }

    public function test_fractional_cent_pool_preserves_exact_two_decimal_sum(): void
    {
        $weights = ['a' => 1.0, 'b' => 1.0, 'c' => 1.0];
        $shares = $this->invokeAllocator($weights, 3.0, 100.01);

        $this->assertSame(100.01, round(array_sum($shares), 2));
        $values = array_values($shares);
        sort($values);
        $this->assertSame([33.33, 33.34, 33.34], $values);
    }

    public function test_multi_billion_50_ty_pool_has_no_precision_loss(): void
    {
        $weights = [];
        for ($i = 1; $i <= 37; $i++) {
            $weights["mem_{$i}"] = (float) ($i * 1_250_000);
        }
        $pool = 50_000_000_000.0;
        $shares = $this->invokeAllocator($weights, array_sum($weights), $pool);

        $this->assertSame($pool, round(array_sum($shares), 2));
        $this->assertCount(37, $shares);
    }

    public function test_zero_total_weight_falls_back_to_equal_distribution_and_zero_pool_returns_zeros(): void
    {
        $zeroWeights = ['m1' => 0.0, 'm2' => 0.0, 'm3' => 0.0];
        $equalShares = $this->invokeAllocator($zeroWeights, 0.0, 10_000.0);
        $this->assertSame(10_000.0, round(array_sum($equalShares), 2));

        $zeroPoolShares = $this->invokeAllocator(['m1' => 500.0, 'm2' => 500.0], 1000.0, 0.0);
        $this->assertSame(['m1' => 0.0, 'm2' => 0.0], $zeroPoolShares);

        $negativePoolShares = $this->invokeAllocator(['m1' => 500.0], 500.0, -5000.0);
        $this->assertSame(['m1' => 0.0], $negativePoolShares);
    }
}
