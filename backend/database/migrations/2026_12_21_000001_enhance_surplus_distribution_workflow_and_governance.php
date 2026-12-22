<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('surplus_distribution_plans', function (Blueprint $table) {
            // FSM & governance tracking
            $table->uuid('rejected_by')->nullable()->after('approved_by');
            $table->timestamp('rejected_at')->nullable()->after('rejected_by');
            $table->text('rejection_reason')->nullable()->after('rejected_at');
            $table->uuid('cancelled_by')->nullable()->after('rejection_reason');
            $table->timestamp('cancelled_at')->nullable()->after('cancelled_by');
            $table->text('cancellation_reason')->nullable()->after('cancelled_at');
            $table->uuid('executed_by')->nullable()->after('cancelled_at');
            $table->timestamp('executed_at')->nullable()->after('executed_by');
            $table->string('executed_fund_channel', 20)->nullable()->after('executed_at');

            // General Assembly resolution & legal evidence (Luật HTX 2023 Điều 85)
            $table->string('resolution_number', 120)->nullable()->after('plan_code');
            $table->date('resolution_date')->nullable()->after('resolution_number');
            $table->string('resolution_document_path', 500)->nullable()->after('resolution_date');
            $table->string('resolution_document_name', 255)->nullable()->after('resolution_document_path');

            // Accounting basis, tax & additional statutory/charter funds (TT 71/2024/TT-BTC)
            $table->string('accounting_basis', 30)->default('CASH_FLOW')->after('financial_year');
            $table->decimal('corporate_tax_amount', 18, 2)->default(0.00)->after('external_service_surplus');
            $table->decimal('development_fund_rate', 5, 2)->default(0.00)->after('reserve_fund_rate');
            $table->decimal('development_fund_amount', 18, 2)->default(0.00)->after('development_fund_rate');
            $table->decimal('welfare_fund_rate', 5, 2)->default(0.00)->after('development_fund_amount');
            $table->decimal('welfare_fund_amount', 18, 2)->default(0.00)->after('welfare_fund_rate');
            $table->boolean('auto_deduct_overdue_debt')->default(false)->after('patronage_distribution_rate');

            $table->foreign('rejected_by')->references('id')->on('users')->onDelete('restrict');
            $table->foreign('cancelled_by')->references('id')->on('users')->onDelete('restrict');
            $table->foreign('executed_by')->references('id')->on('users')->onDelete('restrict');
        });

        Schema::table('surplus_distribution_allocations', function (Blueprint $table) {
            $table->decimal('service_usage_produce_kg', 18, 2)->default(0.00)->after('service_usage_snapshot');
            $table->string('payout_channel', 30)->nullable()->after('reinvest_as_capital');
            $table->string('payout_voucher_number', 100)->nullable()->after('payout_channel');
            $table->string('reinvest_certificate_code', 100)->nullable()->after('payout_voucher_number');
        });
    }

    public function down(): void
    {
        Schema::table('surplus_distribution_allocations', function (Blueprint $table) {
            $table->dropColumn([
                'service_usage_produce_kg',
                'payout_channel',
                'payout_voucher_number',
                'reinvest_certificate_code',
            ]);
        });

        Schema::table('surplus_distribution_plans', function (Blueprint $table) {
            $table->dropForeign(['rejected_by']);
            $table->dropForeign(['cancelled_by']);
            $table->dropForeign(['executed_by']);
            $table->dropColumn([
                'rejected_by',
                'rejected_at',
                'rejection_reason',
                'cancelled_by',
                'cancelled_at',
                'cancellation_reason',
                'executed_by',
                'executed_at',
                'executed_fund_channel',
                'resolution_number',
                'resolution_date',
                'resolution_document_path',
                'resolution_document_name',
                'accounting_basis',
                'corporate_tax_amount',
                'development_fund_rate',
                'development_fund_amount',
                'welfare_fund_rate',
                'welfare_fund_amount',
                'auto_deduct_overdue_debt',
            ]);
        });
    }
};
