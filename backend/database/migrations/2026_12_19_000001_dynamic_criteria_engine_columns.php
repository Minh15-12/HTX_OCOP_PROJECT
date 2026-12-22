<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Mở rộng động hóa bộ tiêu chí OCOP:
 * - indicators.metric_key: khóa chỉ số dữ liệu dùng cho gợi ý điểm (metric registry)
 * - indicators.required_evidence_tags: danh sách tag minh chứng bắt buộc cho chỉ tiêu
 * - criteria_versions.star_thresholds: ngưỡng điểm phân sao cấu hình theo phiên bản
 * - evidences.semantic_tag: tag ngữ nghĩa của minh chứng (dùng thay cho việc đoán mã TC-* cứng)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('indicators', function (Blueprint $table) {
            if (!Schema::hasColumn('indicators', 'metric_key')) {
                $table->string('metric_key', 100)->nullable()->after('code');
            }
            if (!Schema::hasColumn('indicators', 'required_evidence_tags')) {
                $table->jsonb('required_evidence_tags')->nullable()->after('evidence_requirement');
            }
        });

        Schema::table('criteria_versions', function (Blueprint $table) {
            if (!Schema::hasColumn('criteria_versions', 'star_thresholds')) {
                $table->jsonb('star_thresholds')->nullable()->after('source_reference');
            }
        });

        Schema::table('evidences', function (Blueprint $table) {
            if (!Schema::hasColumn('evidences', 'semantic_tag')) {
                $table->string('semantic_tag', 100)->nullable()->after('evidence_type');
            }
        });
    }

    public function down(): void
    {
        Schema::table('indicators', function (Blueprint $table) {
            if (Schema::hasColumn('indicators', 'metric_key')) {
                $table->dropColumn('metric_key');
            }
            if (Schema::hasColumn('indicators', 'required_evidence_tags')) {
                $table->dropColumn('required_evidence_tags');
            }
        });

        Schema::table('criteria_versions', function (Blueprint $table) {
            if (Schema::hasColumn('criteria_versions', 'star_thresholds')) {
                $table->dropColumn('star_thresholds');
            }
        });

        Schema::table('evidences', function (Blueprint $table) {
            if (Schema::hasColumn('evidences', 'semantic_tag')) {
                $table->dropColumn('semantic_tag');
            }
        });
    }
};
