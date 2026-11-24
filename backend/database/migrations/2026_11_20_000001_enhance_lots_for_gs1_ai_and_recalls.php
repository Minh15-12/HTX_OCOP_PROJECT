<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Cập nhật bảng cooperatives thêm gs1_prefix
        if (Schema::hasTable('cooperatives') && !Schema::hasColumn('cooperatives', 'gs1_prefix')) {
            Schema::table('cooperatives', function (Blueprint $table) {
                $table->string('gs1_prefix', 20)->default('8938500000000')->nullable();
            });
        }

        // 2. Cập nhật bảng lots
        if (Schema::hasTable('lots')) {
            Schema::table('lots', function (Blueprint $table) {
                if (!Schema::hasColumn('lots', 'gtin')) {
                    $table->string('gtin', 14)->nullable();
                }
                if (!Schema::hasColumn('lots', 'expiry_date')) {
                    $table->date('expiry_date')->nullable();
                }
                if (!Schema::hasColumn('lots', 'parent_lot_id')) {
                    $table->uuid('parent_lot_id')->nullable();
                }
                if (!Schema::hasColumn('lots', 'transformation_type')) {
                    $table->string('transformation_type', 30)->default('DIRECT');
                }
                if (!Schema::hasColumn('lots', 'tare_loss_kg')) {
                    $table->decimal('tare_loss_kg', 10, 2)->default(0);
                }
                if (!Schema::hasColumn('lots', 'recalled_at')) {
                    $table->timestamp('recalled_at')->nullable();
                }
                if (!Schema::hasColumn('lots', 'recalled_by')) {
                    $table->uuid('recalled_by')->nullable();
                }
                if (!Schema::hasColumn('lots', 'recall_reason')) {
                    $table->text('recall_reason')->nullable();
                }
            });
        }

        // 3. Cập nhật bảng harvests
        if (Schema::hasTable('harvests')) {
            Schema::table('harvests', function (Blueprint $table) {
                if (!Schema::hasColumn('harvests', 'scale_slip_photo_url')) {
                    $table->string('scale_slip_photo_url', 500)->nullable();
                }
                if (!Schema::hasColumn('harvests', 'harvest_window_status')) {
                    $table->string('harvest_window_status', 30)->default('OPTIMAL');
                }
            });
        }

        // 4. Tạo bảng lot_transformations để lưu phả hệ chia tách / gom lô
        if (!Schema::hasTable('lot_transformations')) {
            Schema::create('lot_transformations', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('parent_lot_id');
                $table->uuid('child_lot_id');
                $table->decimal('allocated_quantity', 18, 4);
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->foreign('parent_lot_id')->references('id')->on('lots')->onDelete('cascade');
                $table->foreign('child_lot_id')->references('id')->on('lots')->onDelete('cascade');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('lot_transformations');

        if (Schema::hasTable('harvests')) {
            Schema::table('harvests', function (Blueprint $table) {
                $table->dropColumn(['scale_slip_photo_url', 'harvest_window_status']);
            });
        }

        if (Schema::hasTable('lots')) {
            Schema::table('lots', function (Blueprint $table) {
                $table->dropColumn([
                    'gtin',
                    'expiry_date',
                    'parent_lot_id',
                    'transformation_type',
                    'tare_loss_kg',
                    'recalled_at',
                    'recalled_by',
                    'recall_reason',
                ]);
            });
        }

        if (Schema::hasTable('cooperatives')) {
            Schema::table('cooperatives', function (Blueprint $table) {
                $table->dropColumn(['gs1_prefix']);
            });
        }
    }
};
