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
            if (!Schema::hasColumn('products', 'production_unit_id')) {
                $table->uuid('production_unit_id')->nullable()->after('puc_code')->index();
            }
            if (!Schema::hasColumn('products', 'farm_plot_ids')) {
                $table->jsonb('farm_plot_ids')->nullable()->after('farm_plot_id');
            }
        });

        Schema::table('ocop_applications', function (Blueprint $table) {
            if (!Schema::hasColumn('ocop_applications', 'raw_material_info')) {
                $table->jsonb('raw_material_info')->nullable()->after('product_snapshot');
            }
        });

        // Backfill existing single farm_plot_id into farm_plot_ids & resolve production_unit_id safely
        if (Schema::hasTable('products') && Schema::hasColumn('products', 'farm_plot_ids')) {
            $rows = DB::table('products')
                ->whereNotNull('farm_plot_id')
                ->whereNull('farm_plot_ids')
                ->get(['id', 'farm_plot_id', 'production_unit_id']);

            foreach ($rows as $row) {
                $unitId = $row->production_unit_id;
                if (!$unitId && Schema::hasTable('farm_plots')) {
                    $unitId = DB::table('farm_plots')->where('id', $row->farm_plot_id)->value('production_unit_id');
                }
                DB::table('products')->where('id', $row->id)->update([
                    'farm_plot_ids' => json_encode([$row->farm_plot_id]),
                    'production_unit_id' => $unitId,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            if (Schema::hasColumn('products', 'farm_plot_ids')) {
                $table->dropColumn('farm_plot_ids');
            }
            if (Schema::hasColumn('products', 'production_unit_id')) {
                $table->dropColumn('production_unit_id');
            }
        });

        Schema::table('ocop_applications', function (Blueprint $table) {
            if (Schema::hasColumn('ocop_applications', 'raw_material_info')) {
                $table->dropColumn('raw_material_info');
            }
        });
    }
};
