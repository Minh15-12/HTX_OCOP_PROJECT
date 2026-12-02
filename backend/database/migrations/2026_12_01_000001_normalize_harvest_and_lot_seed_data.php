<?php

use Carbon\Carbon;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Chuẩn hóa trạng thái lô từ PACKAGED -> PACKED (khớp LotLifecycleStatus)
        DB::table('lots')
            ->where('status', 'PACKAGED')
            ->update(['status' => 'PACKED', 'updated_at' => now()]);

        // 2. Bổ sung expiry_date (+14 ngày cho nông sản tươi) nếu đang null
        $lotsWithoutExpiry = DB::table('lots')->whereNull('expiry_date')->get();
        foreach ($lotsWithoutExpiry as $lot) {
            $source = is_string($lot->source_information)
                ? json_decode($lot->source_information, true)
                : (array) $lot->source_information;
            $baseDateStr = $source['packaging_date'] ?? $lot->created_at ?? now()->toDateString();
            try {
                $expiry = Carbon::parse($baseDateStr)->addDays(14)->format('Y-m-d');
                DB::table('lots')->where('id', $lot->id)->update(['expiry_date' => $expiry]);
            } catch (\Throwable $e) {
                // Skip invalid date
            }
        }

        // 3. Cân đối lại tổng khối lượng phân loại trên harvests nếu bị dư so với quantity
        $harvests = DB::table('harvests')->get();
        foreach ($harvests as $h) {
            $qty = (float) $h->quantity;
            if ($qty <= 0) {
                continue;
            }
            $qi = is_string($h->quality_information)
                ? json_decode($h->quality_information, true)
                : (array) $h->quality_information;
            if (!is_array($qi)) {
                continue;
            }

            $a = (float) ($qi['grade_a_kg'] ?? 0);
            $b = (float) ($qi['grade_b_kg'] ?? 0);
            $r = (float) ($qi['reject_kg'] ?? 0);

            if ($a + $b + $r > $qty + 0.01) {
                $newB = max(0, round($qty - $a - $r, 2));
                $qi['grade_b_kg'] = $newB;
                DB::table('harvests')
                    ->where('id', $h->id)
                    ->update(['quality_information' => json_encode($qi), 'updated_at' => now()]);
            }
        }
    }

    public function down(): void
    {
        // Không revert dữ liệu đã chuẩn hóa
    }
};
