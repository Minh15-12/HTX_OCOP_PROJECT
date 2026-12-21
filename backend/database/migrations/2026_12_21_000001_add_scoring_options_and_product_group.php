<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('indicators', fn (Blueprint $table) => $table->jsonb('scoring_options')->nullable());
        Schema::table('criteria_versions', fn (Blueprint $table) => $table->string('product_group_code', 50)->nullable());
    }

    public function down(): void
    {
        Schema::table('indicators', fn (Blueprint $table) => $table->dropColumn('scoring_options'));
        Schema::table('criteria_versions', fn (Blueprint $table) => $table->dropColumn('product_group_code'));
    }
};
