<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'failed_login_attempts')) {
                $table->unsignedSmallInteger('failed_login_attempts')->default(0)->after('status');
            }
            if (!Schema::hasColumn('users', 'locked_until')) {
                $table->timestamp('locked_until')->nullable()->after('failed_login_attempts');
            }
            if (!Schema::hasColumn('users', 'totp_secret')) {
                $table->text('totp_secret')->nullable()->after('locked_until');
            }
            if (!Schema::hasColumn('users', 'totp_enabled_at')) {
                $table->timestamp('totp_enabled_at')->nullable()->after('totp_secret');
            }
            if (!Schema::hasColumn('users', 'totp_recovery_codes')) {
                $table->text('totp_recovery_codes')->nullable()->after('totp_enabled_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $columns = array_values(array_filter(
                ['totp_recovery_codes', 'totp_enabled_at', 'totp_secret', 'locked_until', 'failed_login_attempts'],
                fn (string $col) => Schema::hasColumn('users', $col)
            ));
            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};
