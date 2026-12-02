<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ocop_applications', function (Blueprint $table) {
            if (!Schema::hasColumn('ocop_applications', 'target_star')) {
                $table->unsignedTinyInteger('target_star')->default(4)->after('status');
            }
            if (!Schema::hasColumn('ocop_applications', 'eval_year')) {
                $table->unsignedSmallInteger('eval_year')->nullable()->after('target_star');
            }
            if (!Schema::hasColumn('ocop_applications', 'eval_batch')) {
                $table->string('eval_batch', 50)->nullable()->after('eval_year');
            }
            if (!Schema::hasColumn('ocop_applications', 'eval_level')) {
                $table->string('eval_level', 30)->default('PROVINCE')->after('eval_batch');
            }
            if (!Schema::hasColumn('ocop_applications', 'submission_deadline')) {
                $table->date('submission_deadline')->nullable()->after('eval_level');
            }
            if (!Schema::hasColumn('ocop_applications', 'revision_deadline')) {
                $table->date('revision_deadline')->nullable()->after('submission_deadline');
            }
            if (!Schema::hasColumn('ocop_applications', 'commune_confirmation_status')) {
                $table->string('commune_confirmation_status', 30)->default('NOT_REQUESTED')->after('revision_deadline');
            }
            if (!Schema::hasColumn('ocop_applications', 'commune_confirmed_at')) {
                $table->timestamp('commune_confirmed_at')->nullable()->after('commune_confirmation_status');
            }
            if (!Schema::hasColumn('ocop_applications', 'commune_evidence_id')) {
                $table->uuid('commune_evidence_id')->nullable()->after('commune_confirmed_at');
            }
            if (!Schema::hasColumn('ocop_applications', 'subject_snapshot')) {
                $table->jsonb('subject_snapshot')->nullable()->after('commune_evidence_id');
            }
            if (!Schema::hasColumn('ocop_applications', 'product_snapshot')) {
                $table->jsonb('product_snapshot')->nullable()->after('subject_snapshot');
            }
            if (!Schema::hasColumn('ocop_applications', 'checklist_state')) {
                $table->jsonb('checklist_state')->nullable()->after('product_snapshot');
            }
            if (!Schema::hasColumn('ocop_applications', 'submitted_by')) {
                $table->uuid('submitted_by')->nullable()->after('submitted_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('ocop_applications', function (Blueprint $table) {
            $cols = [
                'target_star', 'eval_year', 'eval_batch', 'eval_level',
                'submission_deadline', 'revision_deadline',
                'commune_confirmation_status', 'commune_confirmed_at', 'commune_evidence_id',
                'subject_snapshot', 'product_snapshot', 'checklist_state', 'submitted_by',
            ];
            foreach ($cols as $col) {
                if (Schema::hasColumn('ocop_applications', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
