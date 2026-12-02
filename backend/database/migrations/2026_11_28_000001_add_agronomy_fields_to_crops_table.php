<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('crops', function (Blueprint $table) {
            if (!Schema::hasColumn('crops', 'growth_duration_days')) {
                $table->integer('growth_duration_days')->default(120)->after('description');
            }
            if (!Schema::hasColumn('crops', 'days_to_first_harvest')) {
                $table->integer('days_to_first_harvest')->default(75)->after('growth_duration_days');
            }
            if (!Schema::hasColumn('crops', 'standard_yield_ton_ha')) {
                $table->decimal('standard_yield_ton_ha', 8, 2)->default(70)->after('days_to_first_harvest');
            }
            if (!Schema::hasColumn('crops', 'planting_density_per_sqm')) {
                $table->decimal('planting_density_per_sqm', 6, 2)->nullable()->after('standard_yield_ton_ha');
            }
            if (!Schema::hasColumn('crops', 'default_phi_days')) {
                $table->integer('default_phi_days')->default(7)->after('planting_density_per_sqm');
            }
            if (!Schema::hasColumn('crops', 'quality_standard')) {
                $table->string('quality_standard', 255)->nullable()->after('default_phi_days');
            }
            if (!Schema::hasColumn('crops', 'origin')) {
                $table->string('origin', 255)->nullable()->after('quality_standard');
            }
            if (!Schema::hasColumn('crops', 'status')) {
                $table->string('status', 30)->default('ACTIVE')->after('origin');
            }
        });
    }

    public function down(): void
    {
        Schema::table('crops', function (Blueprint $table) {
            $columns = [
                'growth_duration_days',
                'days_to_first_harvest',
                'standard_yield_ton_ha',
                'planting_density_per_sqm',
                'default_phi_days',
                'quality_standard',
                'origin',
                'status',
            ];
            foreach ($columns as $col) {
                if (Schema::hasColumn('crops', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
