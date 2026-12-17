<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            if (!Schema::hasColumn('materials', 'regulatory_status')) {
                $table->string('regulatory_status', 40)->default('COMPLIANT')->after('status');
            }
            if (!Schema::hasColumn('materials', 'active_ingredient_id')) {
                $table->uuid('active_ingredient_id')->nullable()->after('regulatory_status');
            }
            if (!Schema::hasColumn('materials', 'restricted_reason')) {
                $table->text('restricted_reason')->nullable()->after('active_ingredient_id');
            }
            if (!Schema::hasColumn('materials', 'restricted_at')) {
                $table->timestamp('restricted_at')->nullable()->after('restricted_reason');
            }

            $table->foreign('active_ingredient_id', 'fk_materials_active_ingredient')
                ->references('id')
                ->on('pesticide_active_ingredients')
                ->onDelete('set null');
            $table->index(['cooperative_id', 'regulatory_status'], 'idx_materials_coop_reg_status');
        });
    }

    public function down(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            if (Schema::hasColumn('materials', 'active_ingredient_id')) {
                $table->dropForeign('fk_materials_active_ingredient');
            }
            $table->dropIndex('idx_materials_coop_reg_status');
            $cols = array_filter([
                Schema::hasColumn('materials', 'regulatory_status') ? 'regulatory_status' : null,
                Schema::hasColumn('materials', 'active_ingredient_id') ? 'active_ingredient_id' : null,
                Schema::hasColumn('materials', 'restricted_reason') ? 'restricted_reason' : null,
                Schema::hasColumn('materials', 'restricted_at') ? 'restricted_at' : null,
            ]);
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
