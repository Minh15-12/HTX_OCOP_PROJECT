<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Policy-Agnostic & Schema-Driven Evidence Vault extension:
 * - criteria_versions.evidence_checklist_schema: versioned dynamic checklist definitions (supports decree/structure changes without code edits)
 * - evidences.legal_reference: regulatory basis under which the evidence was issued (detects regulatory drift)
 * - evidences.metadata: flexible JSONB attributes (document number, issuing agency, extra decree-specific fields)
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('criteria_versions') && !Schema::hasColumn('criteria_versions', 'evidence_checklist_schema')) {
            Schema::table('criteria_versions', function (Blueprint $table) {
                $table->jsonb('evidence_checklist_schema')->nullable()->after('star_thresholds');
            });
        }

        if (Schema::hasTable('evidences')) {
            Schema::table('evidences', function (Blueprint $table) {
                if (!Schema::hasColumn('evidences', 'legal_reference')) {
                    $table->string('legal_reference', 150)->nullable()->after('semantic_tag');
                }
                if (!Schema::hasColumn('evidences', 'metadata')) {
                    $table->jsonb('metadata')->nullable()->after('legal_reference');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('evidences')) {
            Schema::table('evidences', function (Blueprint $table) {
                if (Schema::hasColumn('evidences', 'metadata')) {
                    $table->dropColumn('metadata');
                }
                if (Schema::hasColumn('evidences', 'legal_reference')) {
                    $table->dropColumn('legal_reference');
                }
            });
        }

        if (Schema::hasTable('criteria_versions') && Schema::hasColumn('criteria_versions', 'evidence_checklist_schema')) {
            Schema::table('criteria_versions', function (Blueprint $table) {
                $table->dropColumn('evidence_checklist_schema');
            });
        }
    }
};
