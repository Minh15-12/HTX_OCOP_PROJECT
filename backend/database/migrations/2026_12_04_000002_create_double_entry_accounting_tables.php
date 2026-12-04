<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('chart_of_accounts')) {
            Schema::create('chart_of_accounts', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('cooperative_id')->nullable();
                $table->string('account_code', 20);
                $table->string('account_name', 255);
                $table->string('account_type', 30); // ASSET | LIABILITY | EQUITY | REVENUE | EXPENSE | OFF_BALANCE
                $table->string('normal_balance', 10)->default('DEBIT'); // DEBIT | CREDIT
                $table->boolean('is_off_balance')->default(false);
                $table->boolean('track_member')->default(false);
                $table->boolean('track_internal_external')->default(false);
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->unique(['cooperative_id', 'account_code']);
            });
        }

        if (!Schema::hasTable('journal_entries')) {
            Schema::create('journal_entries', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('cooperative_id');
                $table->uuid('fiscal_period_id')->nullable();
                $table->string('entry_number', 50);
                $table->date('posting_date');
                $table->string('source_type', 50); // CASH_TRANSACTION | STOCK_RECEIPT | STOCK_ISSUE | SURPLUS_PLAN
                $table->uuid('source_id')->nullable();
                $table->text('description')->nullable();
                $table->string('status', 20)->default('POSTED'); // POSTED | REVERSED
                $table->uuid('created_by')->nullable();
                $table->uuid('posted_by')->nullable();
                $table->timestamps();

                $table->foreign('cooperative_id')->references('id')->on('cooperatives')->onDelete('cascade');
                $table->unique(['cooperative_id', 'entry_number']);
            });
        }

        if (!Schema::hasTable('journal_lines')) {
            Schema::create('journal_lines', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('journal_entry_id');
                $table->string('account_code', 20);
                $table->decimal('debit_amount', 18, 2)->default(0.00);
                $table->decimal('credit_amount', 18, 2)->default(0.00);
                $table->uuid('member_id')->nullable();
                $table->string('partner_scope', 30)->nullable(); // INTERNAL_MEMBER | EXTERNAL_NON_MEMBER
                $table->uuid('material_id')->nullable();
                $table->timestamps();

                $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->onDelete('cascade');
                $table->index(['account_code', 'partner_scope']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('journal_lines');
        Schema::dropIfExists('journal_entries');
        Schema::dropIfExists('chart_of_accounts');
    }
};
