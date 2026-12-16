<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('farming_log_attachments')) {
            Schema::table('farming_log_attachments', function (Blueprint $table) {
                if (!Schema::hasColumn('farming_log_attachments', 'dhash_64')) {
                    $table->string('dhash_64', 16)->nullable()->after('sha256_hash');
                    $table->index(['cooperative_id', 'dhash_64'], 'idx_fla_coop_dhash64');
                }
                if (!Schema::hasColumn('farming_log_attachments', 'exif_captured_at')) {
                    $table->timestamp('exif_captured_at')->nullable()->after('dhash_64');
                }
                if (!Schema::hasColumn('farming_log_attachments', 'is_near_duplicate_phash')) {
                    $table->boolean('is_near_duplicate_phash')->default(false)->after('is_duplicate_hash');
                }
                if (!Schema::hasColumn('farming_log_attachments', 'phash_hamming_distance')) {
                    $table->integer('phash_hamming_distance')->nullable()->after('is_near_duplicate_phash');
                }
            });
        }

        if (Schema::hasTable('farming_logs')) {
            Schema::table('farming_logs', function (Blueprint $table) {
                if (!Schema::hasColumn('farming_logs', 'client_captured_at')) {
                    $table->timestamp('client_captured_at')->nullable()->after('activity_date');
                }
                if (!Schema::hasColumn('farming_logs', 'ics_review_metadata')) {
                    $table->jsonb('ics_review_metadata')->nullable()->after('ics_policy_snapshot');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('farming_logs')) {
            Schema::table('farming_logs', function (Blueprint $table) {
                $cols = array_filter([
                    Schema::hasColumn('farming_logs', 'client_captured_at') ? 'client_captured_at' : null,
                    Schema::hasColumn('farming_logs', 'ics_review_metadata') ? 'ics_review_metadata' : null,
                ]);
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('farming_log_attachments')) {
            Schema::table('farming_log_attachments', function (Blueprint $table) {
                if (Schema::hasColumn('farming_log_attachments', 'dhash_64')) {
                    $table->dropIndex('idx_fla_coop_dhash64');
                }
                $cols = array_filter([
                    Schema::hasColumn('farming_log_attachments', 'dhash_64') ? 'dhash_64' : null,
                    Schema::hasColumn('farming_log_attachments', 'exif_captured_at') ? 'exif_captured_at' : null,
                    Schema::hasColumn('farming_log_attachments', 'is_near_duplicate_phash') ? 'is_near_duplicate_phash' : null,
                    Schema::hasColumn('farming_log_attachments', 'phash_hamming_distance') ? 'phash_hamming_distance' : null,
                ]);
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};
