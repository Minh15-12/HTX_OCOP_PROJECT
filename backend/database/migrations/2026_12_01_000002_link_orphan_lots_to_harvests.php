<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $harvests = DB::table('harvests')->orderBy('harvest_date')->get();
        if ($harvests->isEmpty()) {
            return;
        }

        $orphanLots = DB::table('lots')->whereNull('harvest_id')->orderBy('lot_code')->get();
        foreach ($orphanLots as $idx => $lot) {
            $source = is_string($lot->source_information)
                ? json_decode($lot->source_information, true)
                : (array) $lot->source_information;
            $pkgDate = $source['packaging_date'] ?? null;

            // Ưu tiên khớp đúng ngày thu hoạch, nếu không thì gán vào harvest cùng HTX theo vòng tròn
            $matchedHarvest = $pkgDate
                ? $harvests->firstWhere('harvest_date', $pkgDate)
                : null;
            if (!$matchedHarvest) {
                $matchedHarvest = $harvests[$idx % $harvests->count()];
            }

            DB::table('lots')
                ->where('id', $lot->id)
                ->update(['harvest_id' => $matchedHarvest->id, 'updated_at' => now()]);

            if (empty($matchedHarvest->lot_id)) {
                DB::table('harvests')
                    ->where('id', $matchedHarvest->id)
                    ->update(['lot_id' => $lot->id, 'updated_at' => now()]);
                $matchedHarvest->lot_id = $lot->id;
            }
        }
    }

    public function down(): void
    {
        // Không revert
    }
};
