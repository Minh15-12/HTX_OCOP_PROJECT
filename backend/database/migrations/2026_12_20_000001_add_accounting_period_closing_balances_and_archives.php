<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('accounting_periods')) {
            Schema::table('accounting_periods', function (Blueprint $table) {
                if (!Schema::hasColumn('accounting_periods', 'snapshot_hash')) {
                    $table->string('snapshot_hash', 64)->nullable()->after('closed_at');
                }
                if (!Schema::hasColumn('accounting_periods', 'reopened_by')) {
                    $table->uuid('reopened_by')->nullable()->after('snapshot_hash');
                }
                if (!Schema::hasColumn('accounting_periods', 'reopened_at')) {
                    $table->timestamp('reopened_at')->nullable()->after('reopened_by');
                }
                if (!Schema::hasColumn('accounting_periods', 'reopen_reason')) {
                    $table->text('reopen_reason')->nullable()->after('reopened_at');
                }
                if (!Schema::hasColumn('accounting_periods', 'closing_journal_entry_id')) {
                    $table->uuid('closing_journal_entry_id')->nullable()->after('reopen_reason');
                }
                if (!Schema::hasColumn('accounting_periods', 'archive_disk')) {
                    $table->string('archive_disk', 20)->nullable()->after('closing_journal_entry_id');
                }
                if (!Schema::hasColumn('accounting_periods', 'archive_path')) {
                    $table->string('archive_path', 255)->nullable()->after('archive_disk');
                }
                if (!Schema::hasColumn('accounting_periods', 'archive_hash')) {
                    $table->string('archive_hash', 64)->nullable()->after('archive_path');
                }
                if (!Schema::hasColumn('accounting_periods', 'archived_at')) {
                    $table->timestamp('archived_at')->nullable()->after('archive_hash');
                }
            });
        }

        if (!Schema::hasTable('accounting_period_balances')) {
            Schema::create('accounting_period_balances', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('cooperative_id');
                $table->uuid('accounting_period_id');
                $table->string('account_code', 20);
                $table->decimal('opening_debit', 18, 2)->default(0.00);
                $table->decimal('opening_credit', 18, 2)->default(0.00);
                $table->decimal('period_debit', 18, 2)->default(0.00);
                $table->decimal('period_credit', 18, 2)->default(0.00);
                $table->decimal('closing_debit', 18, 2)->default(0.00);
                $table->decimal('closing_credit', 18, 2)->default(0.00);
                $table->string('snapshot_hash', 64)->nullable();
                $table->timestamps();

                $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
                $table->foreign('accounting_period_id')->references('id')->on('accounting_periods')->onDelete('cascade');
                $table->unique(['accounting_period_id', 'account_code'], 'uq_period_balances_period_account');
                $table->index(['cooperative_id', 'account_code']);
            });
        }

        if (Schema::hasTable('receivable_payables')) {
            Schema::table('receivable_payables', function (Blueprint $table) {
                if (!Schema::hasColumn('receivable_payables', 'incurred_date')) {
                    $table->date('incurred_date')->nullable()->after('outstanding_amount');
                }
            });

            // Backfill incurred_date from created_at safely across PostgreSQL & SQLite
            $driver = DB::connection()->getDriverName();
            if ($driver === 'pgsql') {
                DB::statement('UPDATE receivable_payables SET incurred_date = CAST(created_at AS DATE) WHERE incurred_date IS NULL AND created_at IS NOT NULL');
            } else {
                DB::statement('UPDATE receivable_payables SET incurred_date = DATE(created_at) WHERE incurred_date IS NULL AND created_at IS NOT NULL');
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('receivable_payables') && Schema::hasColumn('receivable_payables', 'incurred_date')) {
            Schema::table('receivable_payables', function (Blueprint $table) {
                $table->dropColumn('incurred_date');
            });
        }

        Schema::dropIfExists('accounting_period_balances');

        if (Schema::hasTable('accounting_periods')) {
            Schema::table('accounting_periods', function (Blueprint $table) {
                $cols = [
                    'snapshot_hash',
                    'reopened_by',
                    'reopened_at',
                    'reopen_reason',
                    'closing_journal_entry_id',
                    'archive_disk',
                    'archive_path',
                    'archive_hash',
                    'archived_at',
                ];
                $existing = array_values(array_filter($cols, fn ($c) => Schema::hasColumn('accounting_periods', $c)));
                if (!empty($existing)) {
                    $table->dropColumn($existing);
                }
            });
        }
    }
};
