<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tank_mix_recipes')) {
            return;
        }

        Schema::create('tank_mix_recipes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('cooperative_id');
            $table->string('recipe_code', 40);
            $table->string('name', 180);
            $table->string('target_pest', 120)->nullable();
            $table->string('crop_name', 120)->nullable();
            $table->decimal('tank_capacity_liters', 8, 2)->default(20.00);
            $table->json('items');
            $table->string('overall_severity', 32)->default('SAFE');
            $table->unsignedInteger('max_phi_days')->default(0);
            $table->string('catalog_version_code', 64)->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 24)->default('ACTIVE');
            $table->uuid('created_by')->nullable();
            $table->uuid('updated_by')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('cooperative_id')->references('id')->on('cooperatives')->cascadeOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('updated_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['cooperative_id', 'recipe_code'], 'uk_tank_mix_recipes_coop_code');
            $table->index(['cooperative_id', 'status'], 'idx_tank_mix_recipes_coop_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tank_mix_recipes');
    }
};
