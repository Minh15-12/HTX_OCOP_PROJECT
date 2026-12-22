<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("UPDATE criteria_versions SET status = 'ARCHIVED' WHERE status = 'RETIRED'");
    }

    public function down(): void
    {
        DB::statement("UPDATE criteria_versions SET status = 'RETIRED' WHERE status = 'ARCHIVED'");
    }
};