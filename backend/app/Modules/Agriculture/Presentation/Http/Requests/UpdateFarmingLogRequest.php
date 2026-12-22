<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateFarmingLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'activity_type' => ['sometimes', 'string', 'in:SPRAYING,FERTILIZING,FERTILIZATION,PLOWING,LAND_PREPARATION,WEEDING,HARVESTING,HARVEST,IRRIGATION,PRUNING,CARE,MONITORING,PLANTING,PEST_CONTROL,SOWING,BIOCONTROL,IPM_SCOUTING,OTHER'],
            'activity_date' => ['sometimes', 'date'],
            'description' => ['nullable', 'string', 'max:2000'],
            'performed_by' => ['nullable', 'uuid', 'exists:users,id'],
            'attachment_reference' => ['nullable', 'array'],
            'material_id' => ['nullable', 'uuid', 'exists:materials,id'],
            'material_batch_number' => ['nullable', 'string', 'max:100'],
            'quantity_applied' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:30'],
            'phi_days' => ['nullable', 'integer', 'min:0'],
            'gps_latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'gps_longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'active_ingredient' => ['nullable', 'string', 'max:255'],
            'resistance_group' => ['nullable', 'string', 'max:50'],
            'material_lot_number' => ['nullable', 'string', 'max:100'],
            'material_export_slip_code' => ['nullable', 'string', 'max:100'],
            'water_volume_liters' => ['nullable', 'numeric', 'min:0'],
            'is_external_purchase' => ['nullable', 'boolean'],
            'fertigation_method' => ['nullable', 'string', 'max:50'],
            'ec_solution' => ['nullable', 'numeric', 'min:0', 'max:10'],
            'ec_drain' => ['nullable', 'numeric', 'min:0', 'max:10'],
            'ph_solution' => ['nullable', 'numeric', 'min:0', 'max:14'],
            'tank_composition' => ['nullable', 'array'],
            'pest_target' => ['nullable', 'string', 'max:255'],
            'pest_density' => ['nullable', 'string', 'max:100'],
            'biocontrol_agent_name' => ['nullable', 'string', 'max:100'],
            'biocontrol_release_rate' => ['nullable', 'string', 'max:100'],
            'items' => ['nullable', 'array'],
            'items.*.material_id' => ['nullable', 'uuid', 'exists:materials,id'],
            'items.*.material_name' => ['required_with:items', 'string', 'max:255'],
            'items.*.item_type' => ['nullable', 'string', 'in:PESTICIDE,FERTILIZER,BIOCONTROL,OTHER'],
            'items.*.active_ingredient' => ['nullable', 'string', 'max:255'],
            'items.*.resistance_group' => ['nullable', 'string', 'max:50'],
            'items.*.quantity_applied' => ['required_with:items', 'numeric', 'gt:0'],
            'items.*.unit' => ['required_with:items', 'string', 'max:50'],
            'items.*.phi_days' => ['nullable', 'integer', 'min:0'],
            'items.*.dose_per_tank' => ['nullable', 'numeric', 'min:0'],
            'items.*.tank_capacity_liters' => ['nullable', 'numeric', 'min:0'],
            'items.*.tank_count' => ['nullable', 'numeric', 'min:0'],
            'items.*.is_external_purchase' => ['nullable', 'boolean'],
            'items.*.material_lot_number' => ['nullable', 'string', 'max:100'],
            'items.*.material_export_slip_code' => ['nullable', 'string', 'max:100'],
        ];
    }
}
