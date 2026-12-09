<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FarmingLogItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'farming_log_id' => $this->farming_log_id,
            'material_id' => $this->material_id,
            'ingredient_id' => $this->ingredient_id,
            'material_name' => $this->material_name,
            'item_name' => $this->material_name,
            'item_type' => $this->item_type,
            'active_ingredient' => $this->active_ingredient,
            'resistance_group' => $this->resistance_group,
            'compatibility_tags_snapshot' => $this->compatibility_tags_snapshot ?? [],
            'quantity_applied' => (float) $this->quantity_applied,
            'dose_per_tank' => $this->dose_per_tank !== null ? (float) $this->dose_per_tank : null,
            'tank_capacity_liters' => $this->tank_capacity_liters !== null ? (float) $this->tank_capacity_liters : null,
            'tank_count' => $this->tank_count !== null ? (float) $this->tank_count : null,
            'unit' => $this->unit,
            'phi_days' => (int) $this->phi_days,
            'is_external_purchase' => (bool) $this->is_external_purchase,
            'is_unknown_material' => (bool) $this->is_unknown_material,
            'material_lot_number' => $this->material_lot_number,
            'material_export_slip_code' => $this->material_export_slip_code,
        ];
    }
}
