<?php

namespace Tests\Unit\Correctness;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Modules\Agriculture\Application\Services\TankMixCompatibilityService;
use Modules\Finance\Application\Services\SurplusAllocationCalculator;
use ReflectionMethod;
use Tests\TestCase;

/**
 * Suite 1 — Property-Based Invariant & Metamorphic Verification (Beyond Code Coverage).
 *
 * Proves mathematical & domain correctness across hundreds of randomized inputs rather
 * than relying on 2-3 hand-picked example test cases:
 *  1. Hamilton Largest-Remainder Surplus Allocation (250 randomized scenarios: conservation,
 *     non-negativity, quota bound, monotonicity, and permutation invariance).
 *  2. 64-bit Perceptual dHash Distance (200 randomized metric-space axiom checks).
 *  3. Tank-Mix & PHI Guard (commutativity & conservative monotonicity metamorphic laws).
 */
class AlgorithmPropertyAndMetamorphicTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, float>  $weightsById
     * @return array<string, float>
     */
    private function allocate(array $weightsById, float $totalWeight, float $pool): array
    {
        $calculator = new SurplusAllocationCalculator;
        $method = new ReflectionMethod(SurplusAllocationCalculator::class, 'allocatePoolLargestRemainder');
        $method->setAccessible(true);

        /** @var array<string, float> $res */
        $res = $method->invoke($calculator, $weightsById, $totalWeight, $pool);

        return $res;
    }

    public function test_hamilton_surplus_allocation_satisfies_all_5_mathematical_invariants_across_250_random_cases(): void
    {
        mt_srand(20261224);

        for ($trial = 1; $trial <= 250; $trial++) {
            $memberCount = mt_rand(1, 45);
            $isFractional = ($trial % 4 === 0);
            $pool = $isFractional
                ? round(mt_rand(1, 5_000_000) / 100.0, 2)
                : (float) mt_rand(0, 500_000_000);

            $weights = [];
            $allZero = ($trial % 17 === 0);
            for ($m = 1; $m <= $memberCount; $m++) {
                $weights["mem_{$m}"] = $allZero ? 0.0 : (float) mt_rand(0, 10_000_000);
            }
            $totalWeight = array_sum($weights);

            $shares = $this->allocate($weights, $totalWeight, $pool);
            $scale = abs($pool - round($pool, 0)) < 0.001 ? 1.0 : 100.0;

            // Invariant 1: Exact Conservation (sum === pool to exact dong/cent)
            $this->assertSame(
                round($pool, 2),
                round(array_sum($shares), 2),
                "Trial #{$trial} violated exact sum conservation for pool={$pool}, N={$memberCount}"
            );

            // Invariant 2, 3 & 5: Non-negativity + Hamilton Quota Bound + Largest Remainder Optimality
            $bumpedRemainders = [];
            $unbumpedRemainders = [];
            foreach ($weights as $id => $w) {
                $share = $shares[$id];
                $this->assertGreaterThanOrEqual(0.0, $share, "Trial #{$trial} produced negative share");

                if ($pool > 0.0) {
                    $ratio = $totalWeight > 0.0 ? ($w / $totalWeight) : (1.0 / $memberCount);
                    $exact = $pool * $ratio;
                    $this->assertLessThanOrEqual(
                        (1.0 / $scale) + 1e-6,
                        abs($share - $exact),
                        "Trial #{$trial} exceeded Hamilton quota bound for {$id}"
                    );

                    $exactUnits = ((int) round($pool * $scale)) * $ratio;
                    $floorUnits = (int) floor($exactUnits + 1e-9);
                    $rem = $exactUnits - $floorUnits;
                    $actualUnits = (int) round($share * $scale);
                    if ($actualUnits > $floorUnits) {
                        $bumpedRemainders[] = $rem;
                    } else {
                        $unbumpedRemainders[] = $rem;
                    }
                }
            }

            if ($bumpedRemainders !== [] && $unbumpedRemainders !== []) {
                $this->assertGreaterThanOrEqual(
                    max($unbumpedRemainders) - 1e-9,
                    min($bumpedRemainders),
                    "Trial #{$trial} violated Hamilton Largest Remainder optimality"
                );
            }

            // Invariant 4: Monotonicity (w_a > w_b => share_a >= share_b)
            if ($totalWeight > 0.0 && $memberCount >= 2) {
                $ids = array_keys($weights);
                for ($i = 0; $i < min(10, $memberCount - 1); $i++) {
                    $a = $ids[$i];
                    $b = $ids[$i + 1];
                    if ($weights[$a] > $weights[$b]) {
                        $this->assertGreaterThanOrEqual($shares[$b], $shares[$a], "Trial #{$trial} violated monotonicity");
                    } elseif ($weights[$b] > $weights[$a]) {
                        $this->assertGreaterThanOrEqual($shares[$a], $shares[$b], "Trial #{$trial} violated monotonicity");
                    }
                }
            }
        }
    }

    public function test_hamilton_allocation_is_permutation_invariant_for_distinct_weights(): void
    {
        mt_srand(998877);

        for ($trial = 1; $trial <= 40; $trial++) {
            $n = mt_rand(3, 20);
            $pool = (float) mt_rand(10_000, 99_999_999);
            $weights = [];
            for ($i = 1; $i <= $n; $i++) {
                // Strictly distinct weights so remainder/weight tie-breakers are unique
                $weights["member_{$i}"] = (float) ($i * 7919 + mt_rand(1, 500));
            }
            $total = array_sum($weights);
            $baseline = $this->allocate($weights, $total, $pool);

            // Reverse member order and verify every member receives the exact same payout
            $reversed = array_reverse($weights, true);
            $permuted = $this->allocate($reversed, $total, $pool);

            foreach ($baseline as $memberId => $expectedAmount) {
                $this->assertSame(
                    $expectedAmount,
                    $permuted[$memberId],
                    "Metamorphic permutation invariance failed on trial #{$trial} for {$memberId}"
                );
            }
        }
    }

    public function test_dhash_hamming_distance_satisfies_metric_space_axioms_across_200_random_triples(): void
    {
        mt_srand(20260401);
        $randomHex64 = static function (): string {
            $chars = '0123456789abcdef';
            $hex = '';
            for ($i = 0; $i < 16; $i++) {
                $hex .= $chars[mt_rand(0, 15)];
            }

            return $hex;
        };

        for ($i = 0; $i < 200; $i++) {
            $x = $randomHex64();
            $y = $randomHex64();
            $z = $randomHex64();

            $dxx = FarmingLogAttachmentService::hammingDistanceHex($x, $x);
            $dxy = FarmingLogAttachmentService::hammingDistanceHex($x, $y);
            $dyx = FarmingLogAttachmentService::hammingDistanceHex($y, $x);
            $dxz = FarmingLogAttachmentService::hammingDistanceHex($x, $z);
            $dyz = FarmingLogAttachmentService::hammingDistanceHex($y, $z);

            // Axiom 1: Identity of indiscernibles
            $this->assertSame(0, $dxx);
            // Axiom 2: Symmetry
            $this->assertSame($dxy, $dyx);
            // Axiom 3: Bounds [0, 64]
            $this->assertGreaterThanOrEqual(0, $dxy);
            $this->assertLessThanOrEqual(64, $dxy);
            // Axiom 4: Triangle inequality
            $this->assertLessThanOrEqual($dxy + $dyz, $dxz);
        }

        // Exact bit-flip verification: 0000... vs ffff... must be 64; 1 nibble 0->f must be 4
        $this->assertSame(64, FarmingLogAttachmentService::hammingDistanceHex('0000000000000000', 'ffffffffffffffff'));
        $this->assertSame(4, FarmingLogAttachmentService::hammingDistanceHex('0000000000000000', '000000000000000f'));
    }

    public function test_tank_mix_and_phi_guard_satisfy_commutativity_and_conservative_monotonicity(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        /** @var TankMixCompatibilityService $tankMix */
        $tankMix = app(TankMixCompatibilityService::class);

        $itemCopper = [
            'material_name' => 'Thuốc gốc Đồng (Copper Oxychloride)',
            'active_ingredient' => 'Copper Oxychloride',
            'formulation' => 'WP',
            'phi_days' => 7,
        ];
        $itemTrichoderma = [
            'material_name' => 'Nấm đối kháng Trichoderma',
            'active_ingredient' => 'Trichoderma spp.',
            'formulation' => 'WP',
            'phi_days' => 0,
        ];
        $itemAbamectin = [
            'material_name' => 'Abamectin 1.8EC',
            'active_ingredient' => 'Abamectin',
            'formulation' => 'EC',
            'phi_days' => 14,
        ];

        $severityRank = static fn (string $status): int => match (strtoupper($status)) {
            'SAFE' => 0,
            'CAUTION' => 1,
            'CRITICAL_CONFLICT' => 2,
            'PROHIBITED' => 3,
            default => -1,
        };

        // Metamorphic Law 1: Commutativity — evaluate([A, B]) === evaluate([B, A])
        $ab = $tankMix->evaluate([$itemCopper, $itemTrichoderma]);
        $ba = $tankMix->evaluate([$itemTrichoderma, $itemCopper]);

        $this->assertSame($ab['overall_severity'], $ba['overall_severity']);
        $this->assertSame($ab['max_phi_days'], $ba['max_phi_days']);

        $rulesAB = array_values(array_unique(array_column($ab['warnings'] ?? [], 'rule_code')));
        $rulesBA = array_values(array_unique(array_column($ba['warnings'] ?? [], 'rule_code')));
        sort($rulesAB);
        sort($rulesBA);
        $this->assertSame($rulesAB, $rulesBA);

        // Metamorphic Law 2: Conservative Monotonicity — adding item C never lowers PHI or risk severity
        $onlyA = $tankMix->evaluate([$itemCopper]);
        $ac = $tankMix->evaluate([$itemCopper, $itemAbamectin]);
        $abc = $tankMix->evaluate([$itemCopper, $itemTrichoderma, $itemAbamectin]);

        $this->assertGreaterThanOrEqual($onlyA['max_phi_days'], $ac['max_phi_days']);
        $this->assertGreaterThanOrEqual($ac['max_phi_days'], $abc['max_phi_days']);
        $this->assertGreaterThanOrEqual(
            $severityRank((string) $onlyA['overall_severity']),
            $severityRank((string) $abc['overall_severity'])
        );
        $this->assertGreaterThanOrEqual(
            $severityRank((string) $ab['overall_severity']),
            $severityRank((string) $abc['overall_severity'])
        );
    }
}
