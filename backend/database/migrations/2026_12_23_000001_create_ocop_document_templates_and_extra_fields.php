<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('ocop_document_templates')) {
            Schema::create('ocop_document_templates', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('criteria_version_id');
                $table->string('form_type', 40); // FORM_01, FORM_02, FORM_03, FULL_DOSSIER
                $table->string('template_version', 80);
                $table->string('name', 255);
                $table->string('file_disk', 32)->default('local');
                $table->string('file_reference', 500);
                $table->string('original_filename', 255);
                $table->char('checksum_sha256', 64);
                $table->json('placeholder_schema')->nullable();
                $table->string('status', 20)->default('ACTIVE'); // ACTIVE | ARCHIVED
                $table->uuid('uploaded_by')->nullable();
                $table->timestamps();

                $table->foreign('criteria_version_id')
                    ->references('id')
                    ->on('criteria_versions')
                    ->onDelete('cascade');

                $table->unique(['criteria_version_id', 'form_type', 'template_version'], 'uq_ocop_doc_tpl_ver_form');
                $table->index(['criteria_version_id', 'form_type', 'status'], 'idx_ocop_doc_tpl_lookup');
            });
        }

        if (Schema::hasTable('criteria_versions') && !Schema::hasColumn('criteria_versions', 'custom_fields_schema')) {
            Schema::table('criteria_versions', function (Blueprint $table) {
                $table->json('custom_fields_schema')->nullable();
            });
        }

        if (Schema::hasTable('ocop_applications') && !Schema::hasColumn('ocop_applications', 'extra_fields')) {
            Schema::table('ocop_applications', function (Blueprint $table) {
                $table->json('extra_fields')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('ocop_applications') && Schema::hasColumn('ocop_applications', 'extra_fields')) {
            Schema::table('ocop_applications', function (Blueprint $table) {
                $table->dropColumn('extra_fields');
            });
        }

        if (Schema::hasTable('criteria_versions') && Schema::hasColumn('criteria_versions', 'custom_fields_schema')) {
            Schema::table('criteria_versions', function (Blueprint $table) {
                $table->dropColumn('custom_fields_schema');
            });
        }

        Schema::dropIfExists('ocop_document_templates');
    }
};
