<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            if (!Schema::hasColumn('materials', 'usage_unit')) {
                $table->string('usage_unit', 30)->nullable()->after('unit');
            }
            if (!Schema::hasColumn('materials', 'conversion_factor')) {
                $table->decimal('conversion_factor', 14, 4)->default(1.0000)->after('usage_unit');
            }
        });

        Schema::table('farming_logs', function (Blueprint $table) {
            if (!Schema::hasColumn('farming_logs', 'is_external_purchase')) {
                $table->boolean('is_external_purchase')->default(false)->after('phi_days');
            }
        });

        Schema::table('farming_log_items', function (Blueprint $table) {
            if (!Schema::hasColumn('farming_log_items', 'is_external_purchase')) {
                $table->boolean('is_external_purchase')->default(false)->after('phi_days');
            }
        });
    }

    public function down(): void
    {
        Schema::table('farming_log_items', function (Blueprint $table) {
            if (Schema::hasColumn('farming_log_items', 'is_external_purchase')) {
                $table->dropColumn('is_external_purchase');
            }
        });

        Schema::table('farming_logs', function (Blueprint $table) {
            if (Schema::hasColumn('farming_logs', 'is_external_purchase')) {
                $table->dropColumn('is_external_purchase');
            }
        });

        Schema::table('materials', function (Blueprint $table) {
            $cols = array_filter([
                Schema::hasColumn('materials', 'usage_unit') ? 'usage_unit' : null,
                Schema::hasColumn('materials', 'conversion_factor') ? 'conversion_factor' : null,
            ]);
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
