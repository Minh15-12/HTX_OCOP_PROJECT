<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('products') || Schema::hasColumn('products', 'product_group_code')) {
            return;
        }

        Schema::table('products', function (Blueprint $table) {
            $table->string('product_group_code', 50)->nullable()->after('category')->index();
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('products') || !Schema::hasColumn('products', 'product_group_code')) {
            return;
        }

        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex(['product_group_code']);
            $table->dropColumn('product_group_code');
        });
    }
};
