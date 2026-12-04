<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('accounting_periods')) {
            Schema::create('accounting_periods', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('cooperative_id');
                $table->string('period_code', 30);
                $table->date('start_date');
                $table->date('end_date');
                $table->string('status', 20)->default('OPEN'); // OPEN | CLOSED
                $table->uuid('closed_by')->nullable();
                $table->timestamp('closed_at')->nullable();
                $table->timestamps();

                $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
                $table->unique(['cooperative_id', 'period_code']);
            });
        }

        if (Schema::hasTable('cash_transactions')) {
            Schema::table('cash_transactions', function (Blueprint $table) {
                if (!Schema::hasColumn('cash_transactions', 'reversal_of_id')) {
                    $table->uuid('reversal_of_id')->nullable()->after('id');
                }
                if (!Schema::hasColumn('cash_transactions', 'fund_channel')) {
                    $table->string('fund_channel', 20)->default('CASH_111')->after('transaction_type'); // CASH_111 | BANK_112
                }
                if (!Schema::hasColumn('cash_transactions', 'counterparty_scope')) {
                    $table->string('counterparty_scope', 30)->default('INTERNAL_MEMBER')->after('fund_channel'); // INTERNAL_MEMBER | EXTERNAL_NON_MEMBER
                }
            });
        }

        if (Schema::hasTable('material_batches')) {
            Schema::table('material_batches', function (Blueprint $table) {
                if (!Schema::hasColumn('material_batches', 'warehouse_id')) {
                    $table->uuid('warehouse_id')->nullable()->after('material_id');
                }
                if (!Schema::hasColumn('material_batches', 'unit_cost')) {
                    $table->decimal('unit_cost', 18, 2)->default(0.00)->after('initial_quantity');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('material_batches')) {
            Schema::table('material_batches', function (Blueprint $table) {
                if (Schema::hasColumn('material_batches', 'unit_cost')) {
                    $table->dropColumn('unit_cost');
                }
                if (Schema::hasColumn('material_batches', 'warehouse_id')) {
                    $table->dropColumn('warehouse_id');
                }
            });
        }

        if (Schema::hasTable('cash_transactions')) {
            Schema::table('cash_transactions', function (Blueprint $table) {
                if (Schema::hasColumn('cash_transactions', 'counterparty_scope')) {
                    $table->dropColumn('counterparty_scope');
                }
                if (Schema::hasColumn('cash_transactions', 'fund_channel')) {
                    $table->dropColumn('fund_channel');
                }
                if (Schema::hasColumn('cash_transactions', 'reversal_of_id')) {
                    $table->dropColumn('reversal_of_id');
                }
            });
        }

        Schema::dropIfExists('accounting_periods');
    }
};
