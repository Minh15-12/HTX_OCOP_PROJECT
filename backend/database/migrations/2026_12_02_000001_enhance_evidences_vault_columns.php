<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('evidences', function (Blueprint $table) {
            $table->uuid('cooperative_id')->nullable()->after('id');
            $table->uuid('source_evidence_id')->nullable()->after('application_id');
            $table->date('valid_from')->nullable()->after('verified_at');
            $table->date('valid_to')->nullable()->after('valid_from');
            $table->text('rejection_reason')->nullable()->after('valid_to');
            $table->uuid('uploaded_by')->nullable()->after('rejection_reason');

            $table->index('cooperative_id');
            $table->index('valid_to');
            $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
            $table->foreign('source_evidence_id')->references('id')->on('evidences')->nullOnDelete();
            $table->foreign('uploaded_by')->references('id')->on('users')->nullOnDelete();
        });

        // Make application_id nullable so shared cooperative vault files can exist without a dossier
        Schema::table('evidences', function (Blueprint $table) {
            $table->uuid('application_id')->nullable()->change();
        });

        // Backfill cooperative_id from linked ocop_applications
        DB::statement('
            UPDATE evidences
            SET cooperative_id = (
                SELECT cooperative_id FROM ocop_applications WHERE ocop_applications.id = evidences.application_id
            )
            WHERE application_id IS NOT NULL AND cooperative_id IS NULL
        ');

        Schema::table('evidence_versions', function (Blueprint $table) {
            $table->string('status', 30)->default('ACTIVE')->after('replacement_reason');
        });

        // Backfill version statuses: non-current versions become SUPERSEDED; current versions mirror evidences.status
        DB::statement("
            UPDATE evidence_versions
            SET status = 'SUPERSEDED'
            WHERE id NOT IN (
                SELECT current_version_id FROM evidences WHERE current_version_id IS NOT NULL
            )
        ");

        DB::statement("
            UPDATE evidence_versions
            SET status = COALESCE(
                (SELECT evidences.status FROM evidences WHERE evidences.current_version_id = evidence_versions.id),
                'ACTIVE'
            )
            WHERE id IN (
                SELECT current_version_id FROM evidences WHERE current_version_id IS NOT NULL
            )
        ");
    }

    public function down(): void
    {
        Schema::table('evidence_versions', function (Blueprint $table) {
            $table->dropColumn('status');
        });

        Schema::table('evidences', function (Blueprint $table) {
            $table->dropForeign(['cooperative_id']);
            $table->dropForeign(['source_evidence_id']);
            $table->dropForeign(['uploaded_by']);
            $table->dropIndex(['cooperative_id']);
            $table->dropIndex(['valid_to']);
            $table->dropColumn([
                'cooperative_id',
                'source_evidence_id',
                'valid_from',
                'valid_to',
                'rejection_reason',
                'uploaded_by',
            ]);
        });
    }
};
