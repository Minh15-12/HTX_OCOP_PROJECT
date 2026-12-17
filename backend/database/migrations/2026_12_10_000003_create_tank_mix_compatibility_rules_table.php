<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tank_mix_compatibility_rules', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('cooperative_id')->nullable(); // NULL = Global system rule; UUID = HTX custom rule
            $table->string('rule_code', 100);
            $table->string('match_type', 40); // TAG_PAIR, INGREDIENT_PAIR, FORMULATION_PAIR, TEMPORAL_WINDOW
            $table->string('left_key', 150);
            $table->string('right_key', 150);
            $table->integer('window_days')->nullable();
            $table->string('severity', 30); // PROHIBITED, CRITICAL_CONFLICT, CAUTION
            $table->text('reason');
            $table->text('recommendation')->nullable();
            $table->string('source_reference', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('is_system_locked')->default(false);
            $table->timestamps();

            $table->foreign('cooperative_id')
                ->references('id')
                ->on('cooperatives')
                ->onDelete('cascade');

            $table->unique(['cooperative_id', 'rule_code'], 'uq_tankmix_coop_rule_code');
            $table->index(['match_type', 'is_active'], 'idx_tankmix_match_active');
            $table->index(['left_key', 'right_key'], 'idx_tankmix_pair_keys');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tank_mix_compatibility_rules');
    }
};
