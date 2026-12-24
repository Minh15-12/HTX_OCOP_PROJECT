<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use RuntimeException;

/**
 * Reproducible Volume Testing Seeder (Standard #3 — Load & Volume Testing).
 *
 * Strictly restricted to local/testing environments. Seeds 500 synthetic members
 * and 200 cash transactions inside a dedicated isolated benchmark cooperative
 * (`HTX_VOL_BENCH`) so reports, pagination, and latency can be benchmarked cleanly
 * without polluting real operational cooperatives.
 */
class VolumeBenchmarkSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->environment('production')) {
            throw new RuntimeException('VolumeBenchmarkSeeder MUST NEVER run in production.');
        }

        $coop = CooperativeModel::firstOrCreate(
            ['cooperative_code' => 'HTX_VOL_BENCH'],
            [
                'id' => (string) Str::uuid(),
                'legal_name' => 'HTX Kiểm Thử Khối Lượng Lớn (Volume Benchmark)',
                'display_name' => 'HTX Volume Benchmark',
                'status' => 'ACTIVE',
            ]
        );

        $existingMembers = DB::table('members')->where('cooperative_id', $coop->id)->count();
        $targetMembers = 500;

        if ($existingMembers < $targetMembers) {
            $now = now();
            $rows = [];
            for ($i = $existingMembers + 1; $i <= $targetMembers; $i++) {
                $rows[] = [
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coop->id,
                    'member_code' => sprintf('VOL-MEM-%04d', $i),
                    'member_type' => 'OFFICIAL',
                    'status' => 'ACTIVE',
                    'identity_information' => json_encode([
                        'full_name' => "Xã viên Benchmark số {$i}",
                        'phone' => sprintf('09%08d', $i),
                    ], JSON_UNESCAPED_UNICODE),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                if (count($rows) >= 100) {
                    DB::table('members')->insert($rows);
                    $rows = [];
                }
            }
            if ($rows !== []) {
                DB::table('members')->insert($rows);
            }
        }

        $existingCash = DB::table('cash_transactions')->where('cooperative_id', $coop->id)->count();
        $targetCash = 200;

        if ($existingCash < $targetCash) {
            $now = now();
            $rows = [];
            for ($i = $existingCash + 1; $i <= $targetCash; $i++) {
                $isIncome = ($i % 3 !== 0);
                $rows[] = [
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coop->id,
                    'voucher_number' => sprintf('VOL-%s-%04d', $isIncome ? 'PT' : 'PC', $i),
                    'transaction_type' => $isIncome ? 'INCOME' : 'EXPENSE',
                    'amount' => $isIncome ? 5000000.00 : 1200000.00,
                    'transaction_date' => now()->subDays($i % 180)->toDateString(),
                    'category' => $isIncome ? 'SALES_REVENUE' : 'OPERATING_EXPENSE',
                    'status' => 'POSTED',
                    'description' => "Chứng từ kiểm thử tải số {$i}",
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
            DB::table('cash_transactions')->insert($rows);
        }

        $this->command?->info(sprintf(
            'VolumeBenchmarkSeeder ready on %s: %d members, %d cash_transactions.',
            $coop->cooperative_code,
            DB::table('members')->where('cooperative_id', $coop->id)->count(),
            DB::table('cash_transactions')->where('cooperative_id', $coop->id)->count()
        ));
    }
}
