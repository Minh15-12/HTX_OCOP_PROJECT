<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (!Schema::hasColumn('products', 'puc_code')) {
                    $table->string('puc_code', 100)->nullable()->after('brand');
                }
                if (!Schema::hasColumn('products', 'farm_plot_id')) {
                    $table->uuid('farm_plot_id')->nullable()->index()->after('puc_code');
                }
                if (!Schema::hasColumn('products', 'gtin_barcode')) {
                    $table->string('gtin_barcode', 50)->nullable()->after('farm_plot_id');
                }
                if (!Schema::hasColumn('products', 'standard_applied')) {
                    $table->string('standard_applied', 100)->nullable()->after('gtin_barcode');
                }
                if (!Schema::hasColumn('products', 'product_story')) {
                    $table->text('product_story')->nullable()->after('standard_applied');
                }
                if (!Schema::hasColumn('products', 'ocop_status')) {
                    $table->string('ocop_status', 50)->default('CANDIDATE')->after('product_story');
                }
                if (!Schema::hasColumn('products', 'decision_number')) {
                    $table->string('decision_number', 100)->nullable()->after('ocop_status');
                }
                if (!Schema::hasColumn('products', 'decision_date')) {
                    $table->date('decision_date')->nullable()->after('decision_number');
                }
                if (!Schema::hasColumn('products', 'expiry_date')) {
                    $table->date('expiry_date')->nullable()->after('decision_date');
                }
                if (!Schema::hasColumn('products', 'dossier_id')) {
                    $table->uuid('dossier_id')->nullable()->index()->after('expiry_date');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                $columns = [
                    'puc_code',
                    'farm_plot_id',
                    'gtin_barcode',
                    'standard_applied',
                    'product_story',
                    'ocop_status',
                    'decision_number',
                    'decision_date',
                    'expiry_date',
                    'dossier_id',
                ];
                foreach ($columns as $col) {
                    if (Schema::hasColumn('products', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
