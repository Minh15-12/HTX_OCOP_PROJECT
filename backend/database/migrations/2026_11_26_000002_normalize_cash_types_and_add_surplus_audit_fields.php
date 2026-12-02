<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Normalize legacy seeder transaction types to standard INCOME / EXPENSE
        DB::table('cash_transactions')
            ->where('transaction_type', 'RECEIPT')
            ->update(['transaction_type' => 'INCOME']);

        DB::table('cash_transactions')
            ->where('transaction_type', 'PAYMENT')
            ->update(['transaction_type' => 'EXPENSE']);

        Schema::table('surplus_distribution_plans', function (Blueprint $table) {
            $table->decimal('system_computed_surplus', 18, 2)->nullable()->after('total_surplus');
            $table->boolean('is_manual_override')->default(false)->after('system_computed_surplus');
            $table->text('adjustment_reason')->nullable()->after('is_manual_override');
            $table->decimal('reserve_fund_rate', 5, 2)->default(5.00)->after('unallocated_common_fund_amount');
        });
    }

    public function down(): void
    {
        Schema::table('surplus_distribution_plans', function (Blueprint $table) {
            $table->dropColumn([
                'system_computed_surplus',
                'is_manual_override',
                'adjustment_reason',
                'reserve_fund_rate',
            ]);
        });
    }
};
