<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('phi_calculations', function (Blueprint $table) {
            $table->uuid('material_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('phi_calculations', function (Blueprint $table) {
            $table->uuid('material_id')->nullable(false)->change();
        });
    }
};
