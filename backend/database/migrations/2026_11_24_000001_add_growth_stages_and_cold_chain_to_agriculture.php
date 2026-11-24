<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Thêm giai đoạn sinh dưỡng vào mùa vụ và nhật ký canh tác (4 giai đoạn chuẩn VietGAP Ớt Sweet Palermo)
        Schema::table('crop_seasons', function (Blueprint $table) {
            $table->string('current_growth_stage', 50)->default('STAGE_1_PREPARATION')->after('status');
        });

        Schema::table('farming_logs', function (Blueprint $table) {
            $table->string('growth_stage', 50)->nullable()->after('activity_type');
        });

        // 2. Thêm quy chuẩn thu hái tại ruộng & chuỗi lạnh (Cold Chain) vào bảng harvests
        Schema::table('harvests', function (Blueprint $table) {
            $table->decimal('harvest_ripeness_percent', 5, 2)->nullable()->default(85.00)->after('uniformity_rate'); // Độ chín bề mặt >= 85%
            $table->boolean('cutting_tool_sterilized')->nullable()->default(true)->after('harvest_ripeness_percent'); // Kéo sát khuẩn cồn 70 độ
            $table->decimal('stem_length_cm', 4, 2)->nullable()->default(1.80)->after('cutting_tool_sterilized'); // Cuống dài 1.5 - 2cm
            $table->integer('crate_layer_count')->nullable()->default(2)->after('stem_length_cm'); // Sọt tối đa 2 lớp trái, không chạm đất
            $table->decimal('transport_duration_hours', 4, 2)->nullable()->default(1.50)->after('crate_layer_count'); // Vận chuyển về trạm sơ chế <= 2 giờ
            $table->decimal('cold_storage_temp_c', 4, 2)->nullable()->default(11.00)->after('transport_duration_hours'); // Kho lạnh 10 - 12 độ C
            $table->decimal('cold_storage_humidity_percent', 5, 2)->nullable()->default(88.00)->after('cold_storage_temp_c'); // Độ ẩm 85% - 90%
        });
    }

    public function down(): void
    {
        Schema::table('crop_seasons', function (Blueprint $table) {
            $table->dropColumn('current_growth_stage');
        });

        Schema::table('farming_logs', function (Blueprint $table) {
            $table->dropColumn('growth_stage');
        });

        Schema::table('harvests', function (Blueprint $table) {
            $table->dropColumn([
                'harvest_ripeness_percent',
                'cutting_tool_sterilized',
                'stem_length_cm',
                'crate_layer_count',
                'transport_duration_hours',
                'cold_storage_temp_c',
                'cold_storage_humidity_percent',
            ]);
        });
    }
};
