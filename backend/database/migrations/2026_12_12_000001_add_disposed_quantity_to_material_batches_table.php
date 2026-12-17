<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('material_batches', 'disposed_quantity')) {
            Schema::table('material_batches', function (Blueprint $table) {
                $table->decimal('disposed_quantity', 15, 4)->default(0)->after('initial_quantity');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('material_batches', 'disposed_quantity')) {
            Schema::table('material_batches', function (Blueprint $table) {
                $table->dropColumn('disposed_quantity');
            });
        }
    }
};
