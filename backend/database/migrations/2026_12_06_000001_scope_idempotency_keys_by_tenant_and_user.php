<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'sqlite') {
            Schema::dropIfExists('idempotency_keys');
            Schema::create('idempotency_keys', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('scope_key', 64)->index();
                $table->string('idempotency_key', 128);
                $table->uuid('cooperative_id')->nullable()->index();
                $table->uuid('user_id')->nullable()->index();
                $table->string('request_method', 10)->default('POST');
                $table->string('request_path');
                $table->integer('response_code')->nullable();
                $table->jsonb('response_body')->nullable();
                $table->timestamp('expires_at')->index();
                $table->timestamps();

                $table->unique(['scope_key', 'idempotency_key'], 'idempotency_scope_key_unique');
            });

            return;
        }

        // PostgreSQL safe expansion: add surrogate id + scope columns without losing existing rows
        DB::statement('ALTER TABLE idempotency_keys DROP CONSTRAINT IF EXISTS idempotency_keys_pkey');
        Schema::table('idempotency_keys', function (Blueprint $table) {
            if (!Schema::hasColumn('idempotency_keys', 'id')) {
                $table->uuid('id')->nullable();
            }
            if (!Schema::hasColumn('idempotency_keys', 'scope_key')) {
                $table->string('scope_key', 64)->default('legacy')->index();
            }
            if (!Schema::hasColumn('idempotency_keys', 'cooperative_id')) {
                $table->uuid('cooperative_id')->nullable()->index();
            }
            if (!Schema::hasColumn('idempotency_keys', 'user_id')) {
                $table->uuid('user_id')->nullable()->index();
            }
            if (!Schema::hasColumn('idempotency_keys', 'request_method')) {
                $table->string('request_method', 10)->default('POST');
            }
        });

        DB::statement('UPDATE idempotency_keys SET id = gen_random_uuid() WHERE id IS NULL');
        DB::statement('ALTER TABLE idempotency_keys ALTER COLUMN id SET NOT NULL');
        DB::statement('ALTER TABLE idempotency_keys ADD PRIMARY KEY (id)');
        Schema::table('idempotency_keys', function (Blueprint $table) {
            $table->unique(['scope_key', 'idempotency_key'], 'idempotency_scope_key_unique');
        });
    }

    public function down(): void
    {
        // Non-destructive down
    }
};
