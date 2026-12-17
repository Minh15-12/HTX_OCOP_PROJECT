<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('farming_logs', function (Blueprint $table) {
            if (!Schema::hasColumn('farming_logs', 'catalog_version_id')) {
                $table->uuid('catalog_version_id')->nullable()->after('crop_season_id');
                $table->foreign('catalog_version_id', 'fk_fl_catalog_version')
                    ->references('id')
                    ->on('pesticide_catalog_versions')
                    ->onDelete('set null');
            }
            if (!Schema::hasColumn('farming_logs', 'compatibility_status')) {
                $table->string('compatibility_status', 30)->default('SAFE')->after('status');
            }
            if (!Schema::hasColumn('farming_logs', 'compatibility_warnings')) {
                $table->jsonb('compatibility_warnings')->nullable()->after('compatibility_status');
            }
            if (!Schema::hasColumn('farming_logs', 'conflict_acknowledged_at')) {
                $table->timestamp('conflict_acknowledged_at')->nullable()->after('compatibility_warnings');
            }
            if (!Schema::hasColumn('farming_logs', 'conflict_acknowledgement_note')) {
                $table->text('conflict_acknowledgement_note')->nullable()->after('conflict_acknowledged_at');
            }
            if (!Schema::hasColumn('farming_logs', 'ics_risk_tier')) {
                $table->string('ics_risk_tier', 20)->default('GREEN')->after('conflict_acknowledgement_note');
            }
            if (!Schema::hasColumn('farming_logs', 'precheck_results')) {
                $table->jsonb('precheck_results')->nullable()->after('ics_risk_tier');
            }
            if (!Schema::hasColumn('farming_logs', 'ics_policy_snapshot')) {
                $table->jsonb('ics_policy_snapshot')->nullable()->after('precheck_results');
            }
            if (!Schema::hasColumn('farming_logs', 'revision_count')) {
                $table->integer('revision_count')->default(0)->after('ics_policy_snapshot');
            }
            if (!Schema::hasColumn('farming_logs', 'void_reason')) {
                $table->text('void_reason')->nullable()->after('revision_count');
            }
            if (!Schema::hasColumn('farming_logs', 'voided_by')) {
                $table->uuid('voided_by')->nullable()->after('void_reason');
                $table->foreign('voided_by', 'fk_fl_voided_by')
                    ->references('id')
                    ->on('users')
                    ->onDelete('set null');
            }
            if (!Schema::hasColumn('farming_logs', 'voided_at')) {
                $table->timestamp('voided_at')->nullable()->after('voided_by');
            }
            if (!Schema::hasColumn('farming_logs', 'batch_verify_id')) {
                $table->uuid('batch_verify_id')->nullable()->after('verified_at');
            }
            if (!Schema::hasColumn('farming_logs', 'requires_kcs_lab')) {
                $table->boolean('requires_kcs_lab')->default(false)->after('is_phi_cleared');
            }

            $table->index(['status', 'ics_risk_tier', 'activity_date'], 'idx_fl_status_tier_date');
            $table->index('batch_verify_id', 'idx_fl_batch_verify');
        });

        Schema::table('farming_log_items', function (Blueprint $table) {
            if (!Schema::hasColumn('farming_log_items', 'ingredient_id')) {
                $table->uuid('ingredient_id')->nullable()->after('material_id');
                $table->foreign('ingredient_id', 'fk_fli_ingredient')
                    ->references('id')
                    ->on('pesticide_active_ingredients')
                    ->onDelete('set null');
            }
            if (!Schema::hasColumn('farming_log_items', 'is_unknown_material')) {
                $table->boolean('is_unknown_material')->default(false)->after('is_external_purchase');
            }
            if (!Schema::hasColumn('farming_log_items', 'dose_per_tank')) {
                $table->decimal('dose_per_tank', 12, 4)->nullable()->after('quantity_applied');
            }
            if (!Schema::hasColumn('farming_log_items', 'tank_capacity_liters')) {
                $table->decimal('tank_capacity_liters', 10, 2)->nullable()->after('dose_per_tank');
            }
            if (!Schema::hasColumn('farming_log_items', 'tank_count')) {
                $table->decimal('tank_count', 10, 2)->nullable()->after('tank_capacity_liters');
            }
            if (!Schema::hasColumn('farming_log_items', 'compatibility_tags_snapshot')) {
                $table->jsonb('compatibility_tags_snapshot')->nullable()->after('resistance_group');
            }
        });
    }

    public function down(): void
    {
        Schema::table('farming_log_items', function (Blueprint $table) {
            if (Schema::hasColumn('farming_log_items', 'ingredient_id')) {
                $table->dropForeign('fk_fli_ingredient');
            }
            $cols = array_filter([
                Schema::hasColumn('farming_log_items', 'ingredient_id') ? 'ingredient_id' : null,
                Schema::hasColumn('farming_log_items', 'is_unknown_material') ? 'is_unknown_material' : null,
                Schema::hasColumn('farming_log_items', 'dose_per_tank') ? 'dose_per_tank' : null,
                Schema::hasColumn('farming_log_items', 'tank_capacity_liters') ? 'tank_capacity_liters' : null,
                Schema::hasColumn('farming_log_items', 'tank_count') ? 'tank_count' : null,
                Schema::hasColumn('farming_log_items', 'compatibility_tags_snapshot') ? 'compatibility_tags_snapshot' : null,
            ]);
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('farming_logs', function (Blueprint $table) {
            $table->dropIndex('idx_fl_status_tier_date');
            $table->dropIndex('idx_fl_batch_verify');
            if (Schema::hasColumn('farming_logs', 'catalog_version_id')) {
                $table->dropForeign('fk_fl_catalog_version');
            }
            if (Schema::hasColumn('farming_logs', 'voided_by')) {
                $table->dropForeign('fk_fl_voided_by');
            }
            $cols = array_filter([
                Schema::hasColumn('farming_logs', 'catalog_version_id') ? 'catalog_version_id' : null,
                Schema::hasColumn('farming_logs', 'compatibility_status') ? 'compatibility_status' : null,
                Schema::hasColumn('farming_logs', 'compatibility_warnings') ? 'compatibility_warnings' : null,
                Schema::hasColumn('farming_logs', 'conflict_acknowledged_at') ? 'conflict_acknowledged_at' : null,
                Schema::hasColumn('farming_logs', 'conflict_acknowledgement_note') ? 'conflict_acknowledgement_note' : null,
                Schema::hasColumn('farming_logs', 'ics_risk_tier') ? 'ics_risk_tier' : null,
                Schema::hasColumn('farming_logs', 'precheck_results') ? 'precheck_results' : null,
                Schema::hasColumn('farming_logs', 'ics_policy_snapshot') ? 'ics_policy_snapshot' : null,
                Schema::hasColumn('farming_logs', 'revision_count') ? 'revision_count' : null,
                Schema::hasColumn('farming_logs', 'void_reason') ? 'void_reason' : null,
                Schema::hasColumn('farming_logs', 'voided_by') ? 'voided_by' : null,
                Schema::hasColumn('farming_logs', 'voided_at') ? 'voided_at' : null,
                Schema::hasColumn('farming_logs', 'batch_verify_id') ? 'batch_verify_id' : null,
                Schema::hasColumn('farming_logs', 'requires_kcs_lab') ? 'requires_kcs_lab' : null,
            ]);
            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
