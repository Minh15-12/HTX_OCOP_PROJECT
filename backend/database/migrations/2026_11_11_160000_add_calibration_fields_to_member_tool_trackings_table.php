<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('member_tool_trackings')) {
            Schema::table('member_tool_trackings', function (Blueprint $table) {
                if (!Schema::hasColumn('member_tool_trackings', 'device_type')) {
                    $table->string('device_type')->nullable()->after('serial_number');
                }
                if (!Schema::hasColumn('member_tool_trackings', 'brand')) {
                    $table->string('brand')->nullable()->after('device_type');
                }
                if (!Schema::hasColumn('member_tool_trackings', 'last_calibration_date')) {
                    $table->date('last_calibration_date')->nullable()->after('brand');
                }
                if (!Schema::hasColumn('member_tool_trackings', 'next_calibration_date')) {
                    $table->date('next_calibration_date')->nullable()->after('last_calibration_date');
                }
                if (!Schema::hasColumn('member_tool_trackings', 'calibration_status')) {
                    $table->string('calibration_status')->nullable()->default('CALIBRATED')->after('next_calibration_date');
                }
                if (!Schema::hasColumn('member_tool_trackings', 'calibration_certificate_url')) {
                    $table->string('calibration_certificate_url')->nullable()->after('calibration_status');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('member_tool_trackings')) {
            Schema::table('member_tool_trackings', function (Blueprint $table) {
                $columns = [
                    'device_type',
                    'brand',
                    'last_calibration_date',
                    'next_calibration_date',
                    'calibration_status',
                    'calibration_certificate_url',
                ];
                foreach ($columns as $column) {
                    if (Schema::hasColumn('member_tool_trackings', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
    }
};
