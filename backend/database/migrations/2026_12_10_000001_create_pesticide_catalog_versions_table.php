<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pesticide_catalog_versions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('version_code', 100)->unique();
            $table->string('legal_document_no', 150)->nullable();
            $table->string('name', 255);
            $table->date('effective_from')->nullable()->index();
            $table->date('effective_to')->nullable()->index();
            $table->string('status', 30)->default('DRAFT')->index(); // DRAFT, SCHEDULED, PUBLISHED, RETIRED
            $table->string('catalog_hash', 64)->nullable();
            $table->jsonb('source_metadata')->nullable();
            $table->uuid('published_by')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();

            $table->foreign('published_by')->references('id')->on('users')->onDelete('set null');
            $table->index(['status', 'effective_from']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pesticide_catalog_versions');
    }
};
