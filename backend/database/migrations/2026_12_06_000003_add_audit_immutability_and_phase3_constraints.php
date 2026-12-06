<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add cooperative_id to workflow_instances for strict multi-tenant scoping
        if (Schema::hasTable('workflow_instances') && !Schema::hasColumn('workflow_instances', 'cooperative_id')) {
            Schema::table('workflow_instances', function (Blueprint $table) {
                $table->uuid('cooperative_id')->nullable()->after('id');
                $table->string('title', 255)->nullable()->after('entity_id');
                $table->uuid('submitted_by')->nullable()->after('current_state');
                $table->index(['cooperative_id', 'current_state'], 'idx_workflow_coop_state');
            });
        }

        // 2. Performance composite indexes for high-traffic multi-tenant queries
        if (Schema::hasTable('cash_transactions')) {
            Schema::table('cash_transactions', function (Blueprint $table) {
                $table->index(['cooperative_id', 'transaction_date', 'status'], 'idx_cash_coop_date_status');
            });
        }

        if (Schema::hasTable('journal_entries')) {
            Schema::table('journal_entries', function (Blueprint $table) {
                $table->index(['cooperative_id', 'posting_date', 'status'], 'idx_je_coop_date_status');
            });
        }

        if (Schema::hasTable('farming_logs')) {
            Schema::table('farming_logs', function (Blueprint $table) {
                $table->index(['crop_season_id', 'plot_id', 'activity_date'], 'idx_fl_season_plot_date');
            });
        }

        // 3. Enforce PostgreSQL DB-level append-only immutability on audit_events
        if (DB::connection()->getDriverName() === 'pgsql' && Schema::hasTable('audit_events')) {
            DB::unprepared(<<<'SQL'
                CREATE OR REPLACE FUNCTION prevent_audit_events_mutation()
                RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'audit_events table is strictly append-only (UPDATE/DELETE prohibited)';
                END;
                $$ LANGUAGE plpgsql;

                DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
                CREATE TRIGGER trg_audit_events_immutable
                    BEFORE UPDATE OR DELETE ON audit_events
                    FOR EACH ROW
                    EXECUTE FUNCTION prevent_audit_events_mutation();
            SQL);
        }
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() === 'pgsql' && Schema::hasTable('audit_events')) {
            DB::unprepared('DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events; DROP FUNCTION IF EXISTS prevent_audit_events_mutation();');
        }

        if (Schema::hasTable('farming_logs')) {
            Schema::table('farming_logs', fn (Blueprint $table) => $table->dropIndex('idx_fl_season_plot_date'));
        }
        if (Schema::hasTable('journal_entries')) {
            Schema::table('journal_entries', fn (Blueprint $table) => $table->dropIndex('idx_je_coop_date_status'));
        }
        if (Schema::hasTable('cash_transactions')) {
            Schema::table('cash_transactions', fn (Blueprint $table) => $table->dropIndex('idx_cash_coop_date_status'));
        }
        if (Schema::hasTable('workflow_instances') && Schema::hasColumn('workflow_instances', 'cooperative_id')) {
            Schema::table('workflow_instances', function (Blueprint $table) {
                $table->dropIndex('idx_workflow_coop_state');
                $table->dropColumn(['cooperative_id', 'title', 'submitted_by']);
            });
        }
    }
};
