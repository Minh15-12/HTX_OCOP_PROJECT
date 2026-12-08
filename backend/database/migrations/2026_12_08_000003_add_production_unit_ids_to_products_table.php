<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            if (!Schema::hasColumn('products', 'production_unit_ids')) {
                $table->jsonb('production_unit_ids')->nullable()->after('production_unit_id');
            }
        });

        if (DB::connection()->getDriverName() === 'pgsql' && Schema::hasColumn('products', 'puc_code')) {
            DB::statement('ALTER TABLE products ALTER COLUMN puc_code TYPE VARCHAR(500)');
        }

        // Backfill production_unit_ids from existing production_unit_id and farm_plot_ids
        if (Schema::hasTable('products') && Schema::hasColumn('products', 'production_unit_ids')) {
            $rows = DB::table('products')->get(['id', 'production_unit_id', 'farm_plot_id', 'farm_plot_ids', 'production_unit_ids']);
            foreach ($rows as $row) {
                if (!empty($row->production_unit_ids)) {
                    continue;
                }
                $unitIds = [];
                if (!empty($row->production_unit_id)) {
                    $unitIds[] = $row->production_unit_id;
                }
                $plotIds = [];
                if (!empty($row->farm_plot_ids)) {
                    $decoded = json_decode((string) $row->farm_plot_ids, true);
                    if (is_array($decoded)) {
                        $plotIds = $decoded;
                    }
                }
                if (!empty($row->farm_plot_id)) {
                    $plotIds[] = $row->farm_plot_id;
                }
                $plotIds = array_values(array_unique(array_filter($plotIds)));
                if (!empty($plotIds) && Schema::hasTable('farm_plots')) {
                    $plotUnits = DB::table('farm_plots')
                        ->whereIn('id', $plotIds)
                        ->pluck('production_unit_id')
                        ->all();
                    $unitIds = array_merge($unitIds, $plotUnits);
                }
                $unitIds = array_values(array_unique(array_filter($unitIds)));
                if (!empty($unitIds)) {
                    DB::table('products')->where('id', $row->id)->update([
                        'production_unit_ids' => json_encode($unitIds),
                        'production_unit_id' => $row->production_unit_id ?: $unitIds[0],
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            if (Schema::hasColumn('products', 'production_unit_ids')) {
                $table->dropColumn('production_unit_ids');
            }
        });
    }
};
