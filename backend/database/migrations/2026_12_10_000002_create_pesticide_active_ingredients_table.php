<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pesticide_active_ingredients', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('catalog_version_id');
            $table->uuid('cooperative_id')->nullable(); // NULL = National catalog; UUID = Cooperative custom dictionary
            $table->string('canonical_name', 255);
            $table->string('normalized_name', 255);
            $table->jsonb('aliases')->nullable();
            $table->string('regulatory_status', 30)->default('ALLOWED'); // ALLOWED, RESTRICTED, BANNED
            $table->string('category', 30)->default('CHEMICAL'); // BIO, CHEMICAL, MINERAL
            $table->string('resistance_group', 80)->nullable();
            $table->string('formulation', 50)->nullable();
            $table->jsonb('compatibility_tags')->nullable();
            $table->integer('default_phi_days')->default(0);
            $table->decimal('recommended_dose_min', 12, 4)->nullable();
            $table->decimal('recommended_dose_max', 12, 4)->nullable();
            $table->string('dose_unit', 50)->nullable(); // ml/ha, g/ha, kg/ha, L/ha
            $table->jsonb('mrl_limits')->nullable();
            $table->jsonb('crop_scopes')->nullable();
            $table->text('safety_notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('catalog_version_id')
                ->references('id')
                ->on('pesticide_catalog_versions')
                ->onDelete('cascade');
            $table->foreign('cooperative_id')
                ->references('id')
                ->on('cooperatives')
                ->onDelete('cascade');

            $table->unique(['catalog_version_id', 'cooperative_id', 'normalized_name'], 'uq_agrochem_ver_coop_name');
            $table->index(['catalog_version_id', 'regulatory_status'], 'idx_agrochem_ver_reg_status');
            $table->index(['cooperative_id', 'normalized_name'], 'idx_agrochem_coop_norm_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pesticide_active_ingredients');
    }
};
