<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('farming_log_attachments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('cooperative_id');
            $table->uuid('farming_log_id');
            $table->string('storage_disk', 30)->default('local');
            $table->text('storage_path');
            $table->string('sha256_hash', 64);
            $table->string('mime_type', 100);
            $table->bigInteger('file_size_bytes')->default(0);
            $table->string('attachment_role', 40)->default('FIELD_EVIDENCE'); // FIELD_EVIDENCE, PESTICIDE_LABEL, CONFLICT_PROOF
            $table->boolean('is_duplicate_hash')->default(false);
            $table->uuid('duplicate_of_log_id')->nullable();
            $table->timestamps();

            $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
            $table->foreign('farming_log_id')->references('id')->on('farming_logs')->onDelete('cascade');
            $table->foreign('duplicate_of_log_id')->references('id')->on('farming_logs')->onDelete('set null');

            $table->index(['cooperative_id', 'sha256_hash'], 'idx_fla_coop_sha256');
            $table->index('farming_log_id', 'idx_fla_log_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('farming_log_attachments');
    }
};
