<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('stock_receipts') && !Schema::hasColumn('stock_receipts', 'payment_mode')) {
            Schema::table('stock_receipts', function (Blueprint $table) {
                $table->string('payment_mode', 30)->default('CREDIT_PAYABLE')->after('status');
            });
        }

        if (Schema::hasTable('stock_issues')) {
            Schema::table('stock_issues', function (Blueprint $table) {
                if (!Schema::hasColumn('stock_issues', 'issue_type')) {
                    $table->string('issue_type', 30)->nullable()->after('is_credit');
                }
                if (!Schema::hasColumn('stock_issues', 'fund_channel')) {
                    $table->string('fund_channel', 20)->default('CASH_111')->after('issue_type');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('stock_issues')) {
            Schema::table('stock_issues', function (Blueprint $table) {
                if (Schema::hasColumn('stock_issues', 'fund_channel')) {
                    $table->dropColumn('fund_channel');
                }
                if (Schema::hasColumn('stock_issues', 'issue_type')) {
                    $table->dropColumn('issue_type');
                }
            });
        }

        if (Schema::hasTable('stock_receipts') && Schema::hasColumn('stock_receipts', 'payment_mode')) {
            Schema::table('stock_receipts', function (Blueprint $table) {
                $table->dropColumn('payment_mode');
            });
        }
    }
};
