<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('debt_settlements') && !Schema::hasColumn('debt_settlements', 'settlement_batch_id')) {
            Schema::table('debt_settlements', function (Blueprint $table) {
                $table->uuid('settlement_batch_id')->nullable()->after('cash_transaction_id');
                $table->index('settlement_batch_id');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('debt_settlements') && Schema::hasColumn('debt_settlements', 'settlement_batch_id')) {
            Schema::table('debt_settlements', function (Blueprint $table) {
                $table->dropIndex(['settlement_batch_id']);
                $table->dropColumn('settlement_batch_id');
            });
        }
    }
};
