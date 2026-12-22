<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Tạo bảng cha `criteria_frameworks` (Bộ tiêu chí tổng thể theo Quyết định Nhà nước, VD: QĐ 148/QĐ-TTg, QĐ 1489/QĐ-TTg)
 * và liên kết `criteria_versions.framework_id` để quản lý thống nhất 26 bộ sản phẩm chi tiết trong cùng 1 Quyết định.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('criteria_frameworks')) {
            Schema::create('criteria_frameworks', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('code', 100)->unique();
                $table->string('name', 255);
                $table->string('legal_document_number', 150)->nullable();
                $table->text('description')->nullable();
                $table->date('effective_from')->nullable();
                $table->date('effective_to')->nullable();
                $table->string('status', 30)->default('DRAFT'); // DRAFT | PUBLISHED | ARCHIVED
                $table->jsonb('source_reference')->nullable();
                $table->timestamps();
            });
        }

        if (Schema::hasTable('criteria_versions') && !Schema::hasColumn('criteria_versions', 'framework_id')) {
            Schema::table('criteria_versions', function (Blueprint $table) {
                $table->uuid('framework_id')->nullable()->after('id');
                $table->foreign('framework_id')
                    ->references('id')
                    ->on('criteria_frameworks')
                    ->onDelete('set null');
                $table->index(['framework_id', 'product_group_code'], 'idx_criteria_ver_fw_product_group');
            });
        }

        $this->backfillExistingCriteriaVersions();
    }

    public function down(): void
    {
        if (Schema::hasTable('criteria_versions') && Schema::hasColumn('criteria_versions', 'framework_id')) {
            Schema::table('criteria_versions', function (Blueprint $table) {
                $table->dropIndex('idx_criteria_ver_fw_product_group');
                $table->dropForeign(['framework_id']);
                $table->dropColumn('framework_id');
            });
        }

        Schema::dropIfExists('criteria_frameworks');
    }

    /**
     * Gom nhóm các bản ghi criteria_versions hiện hữu (nếu có trong CSDL thực tế) vào khung Quyết định tương ứng
     * mà không xóa dữ liệu và không tạo bản ghi thừa trên DB test trống.
     */
    private function backfillExistingCriteriaVersions(): void
    {
        if (!Schema::hasTable('criteria_versions') || !Schema::hasTable('criteria_frameworks')) {
            return;
        }

        $versions = DB::table('criteria_versions')->whereNull('framework_id')->get();
        if ($versions->isEmpty()) {
            return;
        }

        $now = now();
        $qd1489Id = null;
        $qd148Id = null;

        foreach ($versions as $ver) {
            $code = strtoupper((string) ($ver->version_code ?? ''));
            $targetFrameworkId = null;

            if (str_contains($code, '1489')) {
                if ($qd1489Id === null) {
                    $existing = DB::table('criteria_frameworks')->where('code', 'OCOP-QD1489-2025')->value('id');
                    if ($existing) {
                        $qd1489Id = (string) $existing;
                    } else {
                        $qd1489Id = (string) Str::uuid();
                        DB::table('criteria_frameworks')->insert([
                            'id' => $qd1489Id,
                            'code' => 'OCOP-QD1489-2025',
                            'name' => 'Bộ tiêu chí Quốc gia OCOP theo QĐ 1489/QĐ-TTg (2025)',
                            'legal_document_number' => '1489/QĐ-TTg',
                            'description' => 'Sửa đổi, bổ sung Quyết định 148/QĐ-TTg (bãi bỏ cấp Huyện, phân cấp đánh giá Tỉnh & Trung ương)',
                            'effective_from' => '2025-07-06',
                            'effective_to' => null,
                            'status' => 'PUBLISHED',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
                $targetFrameworkId = $qd1489Id;
            } elseif (str_contains($code, '148')) {
                if ($qd148Id === null) {
                    $existing = DB::table('criteria_frameworks')->where('code', 'OCOP-QD148-2023')->value('id');
                    if ($existing) {
                        $qd148Id = (string) $existing;
                    } else {
                        $qd148Id = (string) Str::uuid();
                        DB::table('criteria_frameworks')->insert([
                            'id' => $qd148Id,
                            'code' => 'OCOP-QD148-2023',
                            'name' => 'Bộ tiêu chí Quốc gia OCOP theo QĐ 148/QĐ-TTg (2023)',
                            'legal_document_number' => '148/QĐ-TTg',
                            'description' => 'Bộ tiêu chí và quy trình đánh giá, phân hạng sản phẩm Chương trình Mỗi xã một sản phẩm (OCOP)',
                            'effective_from' => '2023-02-24',
                            'effective_to' => '2025-07-05',
                            'status' => 'PUBLISHED',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
                $targetFrameworkId = $qd148Id;
            }

            if ($targetFrameworkId !== null) {
                $updates = ['framework_id' => $targetFrameworkId];
                if (empty($ver->product_group_code) && str_contains($code, 'FRESH')) {
                    $updates['product_group_code'] = 'SP01';
                }
                DB::table('criteria_versions')->where('id', $ver->id)->update($updates);
            }
        }
    }
};
