<?php

namespace Modules\Inventory\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Inventory\Application\Services\MaterialService;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;

class MaterialResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $preloadedStock = $this->resource->getAttribute('_available_stock');
        if ($preloadedStock !== null) {
            $availableStock = (float) $preloadedStock;
        } else {
            /** @var MaterialService $service */
            $service = app(MaterialService::class);
            $availableStock = $service->calculateAvailableStock($this->id);
        }

        // Resolve unit_price: priority 1: safety_information['unit_price'], priority 2: latest stock receipt line
        $unitPrice = 0.0;
        if (isset($this->safety_information['unit_price']) && is_numeric($this->safety_information['unit_price'])) {
            $unitPrice = (float) $this->safety_information['unit_price'];
        } else {
            $preloadedPrice = $this->resource->getAttribute('_latest_unit_price');
            if ($preloadedPrice !== null) {
                $unitPrice = (float) $preloadedPrice;
            } else {
                $latestLinePrice = StockReceiptLineModel::where('material_id', $this->id)
                    ->where('unit_price', '>', 0)
                    ->whereHas('stockReceipt', fn ($q) => $q->where('status', 'APPROVED'))
                    ->orderByDesc('created_at')
                    ->value('unit_price');
                if ($latestLinePrice !== null) {
                    $unitPrice = (float) $latestLinePrice;
                }
            }
        }

        $supplierName = $this->safety_information['supplier_name']
            ?? $this->safety_information['supplier']
            ?? null;

        $warehouseNames = $this->relationLoaded('batches')
            ? $this->batches->where('quantity', '>', 0)->pluck('warehouse.name')->filter()->unique()->values()->implode(', ')
            : '';

        $warehouseName = $this->safety_information['warehouse_name']
            ?? ($warehouseNames !== '' ? $warehouseNames : null);

        $description = $this->safety_information['description']
            ?? $this->safety_information['dosage']
            ?? null;

        $expiryDate = $this->safety_information['expiry_date'] ?? null;
        if (!$expiryDate && $this->relationLoaded('batches') && $this->batches->isNotEmpty()) {
            $expiryDate = $this->batches->where('quantity', '>', 0)->sortBy('expired_at')->first()?->expired_at?->format('Y-m-d')
                ?? $this->batches->sortBy('expired_at')->first()?->expired_at?->format('Y-m-d');
        }

        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'cooperative_name' => $this->cooperative?->legal_name,
            'sku' => $this->sku,
            'name' => $this->name,
            'category' => $this->category,
            'unit' => $this->unit,
            'usage_unit' => $this->usage_unit ?? $this->unit,
            'conversion_factor' => (float) ($this->conversion_factor ?? 1.0),
            'is_durable_tool' => (bool) $this->is_durable_tool,
            'account_code' => $this->account_code ?? ($this->is_durable_tool ? '1525' : '1521'),
            'reorder_threshold' => (float) $this->reorder_threshold,
            'min_safety_stock' => (float) $this->reorder_threshold,
            'available_stock' => $availableStock,
            'current_stock' => $availableStock,
            'stock_qty' => $availableStock,
            'unit_price' => $unitPrice,
            'supplier_name' => $supplierName,
            'warehouse_name' => $warehouseName,
            'description' => $description,
            'expiry_date' => $expiryDate,
            'safety_information' => $this->safety_information,
            'regulatory_status' => $this->regulatory_status ?? 'COMPLIANT',
            'restricted_reason' => $this->restricted_reason,
            'active_ingredient_id' => $this->active_ingredient_id,
            'status' => $this->status,
            'batches' => $this->relationLoaded('batches') ? $this->batches->map(fn ($b) => [
                'id' => $b->id,
                'warehouse_id' => $b->warehouse_id,
                'warehouse_name' => $b->warehouse?->name,
                'batch_code' => $b->batch_number,
                'quantity' => (float) $b->quantity,
                'initial_quantity' => (float) $b->initial_quantity,
                'unit_cost' => (float) $b->unit_cost,
                'manufacture_date' => $b->manufactured_at?->format('Y-m-d'),
                'expired_at' => $b->expired_at?->format('Y-m-d'),
                'status' => $b->status,
            ]) : [],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
