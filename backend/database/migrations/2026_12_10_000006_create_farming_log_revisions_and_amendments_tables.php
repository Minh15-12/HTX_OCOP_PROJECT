<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('farming_log_revisions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('cooperative_id');
            $table->uuid('farming_log_id');
            $table->integer('version_no');
            $table->jsonb('snapshot_before');
            $table->jsonb('snapshot_after')->nullable();
            $table->jsonb('diff_summary')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->text('correction_reason');
            $table->uuid('corrected_by')->nullable();
            $table->string('prev_hash', 64)->nullable();
            $table->string('hash_sha256', 64);
            $table->timestamps();

            $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
            $table->foreign('farming_log_id')->references('id')->on('farming_logs')->onDelete('cascade');
            $table->foreign('corrected_by')->references('id')->on('users')->onDelete('set null');

            $table->unique(['farming_log_id', 'version_no'], 'uq_fl_rev_log_ver');
            $table->index(['cooperative_id', 'farming_log_id'], 'idx_fl_rev_coop_log');
        });

        Schema::create('farming_log_amendments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('cooperative_id');
            $table->uuid('farming_log_id');
            $table->string('amendment_type', 50); // PHI_CORRECTION, MATERIAL_CORRECTION, DOSE_CORRECTION, GENERAL_ADDENDUM
            $table->text('reason');
            $table->jsonb('corrected_fields');
            $table->boolean('phi_impact_detected')->default(false);
            $table->jsonb('triggered_recall_lot_ids')->nullable();
            $table->uuid('created_by')->nullable();
            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->string('hash_sha256', 64);
            $table->timestamps();

            $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
            $table->foreign('farming_log_id')->references('id')->on('farming_logs')->onDelete('cascade');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('set null');
            $table->foreign('approved_by')->references('id')->on('users')->onDelete('set null');

            $table->index(['cooperative_id', 'farming_log_id'], 'idx_fl_amend_coop_log');
            $table->index(['phi_impact_detected'], 'idx_fl_amend_phi_impact');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('farming_log_amendments');
        Schema::dropIfExists('farming_log_revisions');
    }
};
