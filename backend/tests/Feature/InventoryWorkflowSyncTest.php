<?php

namespace Tests\Feature;

use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Inventory\Application\Services\MaterialService;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class InventoryWorkflowSyncTest extends TestCase
{
    public function test_approved_stock_count_adjusts_available_stock_calculation(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_INV_'.Str::random(5),
            'legal_name' => 'HTX Kiểm Kê Kho',
            'status' => 'ACTIVE',
        ]);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_code' => 'KHO-'.Str::random(4),
            'name' => 'Kho Vật Tư Chính',
            'status' => 'ACTIVE',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'SKU-'.Str::random(6),
            'name' => 'Phân bón hữu cơ Test',
            'category' => 'FERTILIZER',
            'unit' => 'kg',
            'status' => 'ACTIVE',
        ]);

        $receipt = StockReceiptModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_id' => $warehouse->id,
            'receipt_number' => 'PNK-'.Str::random(5),
            'receipt_date' => now()->toDateString(),
            'status' => 'APPROVED',
        ]);

        StockReceiptLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_receipt_id' => $receipt->id,
            'material_id' => $material->id,
            'quantity' => 100,
            'unit_cost' => 10000,
            'total_cost' => 1000000,
        ]);

        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'material_id' => $material->id,
            'warehouse_id' => $warehouse->id,
            'batch_number' => 'LOT-001',
            'initial_quantity' => 100,
            'remaining_quantity' => 100,
            'unit_cost' => 10000,
            'status' => 'ACTIVE',
        ]);

        $count = StockCountModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_id' => $warehouse->id,
            'count_number' => 'KK-'.Str::random(5),
            'count_date' => now()->toDateString(),
            'status' => 'APPROVED',
        ]);

        StockCountLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_count_id' => $count->id,
            'material_id' => $material->id,
            'expected_quantity' => 100,
            'actual_quantity' => 92,
            'difference' => -8,
        ]);

        /** @var MaterialService $materialService */
        $materialService = app(MaterialService::class);
        $available = $materialService->calculateAvailableStock($material->id);

        $this->assertEquals(92.0, $available);
    }
}
