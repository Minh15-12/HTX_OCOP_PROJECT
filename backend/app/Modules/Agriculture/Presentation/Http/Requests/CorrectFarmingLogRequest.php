<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CorrectFarmingLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'correction_reason' => ['required', 'string', 'min:5', 'max:1000'],
            'activity_type' => ['sometimes', 'string', 'in:SPRAYING,FERTILIZING,FERTILIZATION,PLOWING,LAND_PREPARATION,WEEDING,HARVESTING,HARVEST,IRRIGATION,PRUNING,CARE,MONITORING,PLANTING,PEST_CONTROL,SOWING,BIOCONTROL,IPM_SCOUTING,OTHER'],
            'activity_date' => ['sometimes', 'date'],
            'description' => ['nullable', 'string', 'max:2000'],
            'attachment_reference' => ['nullable', 'array'],
            'material_id' => ['nullable', 'uuid', 'exists:materials,id'],
            'material_name' => ['nullable', 'string', 'max:255'],
            'material_batch_number' => ['nullable', 'string', 'max:100'],
            'quantity_applied' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:30'],
            'phi_days' => ['nullable', 'integer', 'min:0'],
            'is_external_purchase' => ['nullable', 'boolean'],
            'active_ingredient' => ['nullable', 'string', 'max:255'],
            'resistance_group' => ['nullable', 'string', 'max:50'],
            'material_lot_number' => ['nullable', 'string', 'max:100'],
            'material_export_slip_code' => ['nullable', 'string', 'max:100'],
            'biocontrol_agent_name' => ['nullable', 'string', 'max:100'],
            'biocontrol_release_rate' => ['nullable', 'string', 'max:100'],
            'water_volume_liters' => ['nullable', 'numeric', 'min:0'],
            'application_equipment' => ['nullable', 'string', 'max:100'],
            'pest_target' => ['nullable', 'string', 'max:255'],
            'pest_density' => ['nullable', 'string', 'max:100'],
            'fertigation_method' => ['nullable', 'string', 'max:50'],
            'ec_solution' => ['nullable', 'numeric', 'min:0', 'max:10'],
            'ec_drain' => ['nullable', 'numeric', 'min:0', 'max:10'],
            'ph_solution' => ['nullable', 'numeric', 'min:0', 'max:14'],
            'tank_composition' => ['nullable', 'array'],
            'gps_latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'gps_longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'gps_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'gps_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'items' => ['nullable', 'array'],
            'items.*.material_id' => ['nullable', 'uuid', 'exists:materials,id'],
            'items.*.material_name' => ['required_with:items', 'string', 'max:255'],
            'items.*.item_type' => ['nullable', 'string', 'in:PESTICIDE,FERTILIZER,BIOCONTROL,OTHER'],
            'items.*.active_ingredient' => ['nullable', 'string', 'max:255'],
            'items.*.resistance_group' => ['nullable', 'string', 'max:50'],
            'items.*.quantity_applied' => ['required_with:items', 'numeric', 'min:0'],
            'items.*.unit' => ['required_with:items', 'string', 'max:50'],
            'items.*.phi_days' => ['nullable', 'integer', 'min:0'],
            'items.*.dose_per_tank' => ['nullable', 'numeric', 'min:0'],
            'items.*.tank_capacity_liters' => ['nullable', 'numeric', 'min:0'],
            'items.*.tank_count' => ['nullable', 'numeric', 'min:0'],
            'items.*.is_external_purchase' => ['nullable', 'boolean'],
            'items.*.material_lot_number' => ['nullable', 'string', 'max:100'],
            'items.*.material_export_slip_code' => ['nullable', 'string', 'max:100'],
            'conflict_acknowledged' => ['nullable', 'boolean'],
            'conflict_acknowledgement_note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'correction_reason.required' => 'Vui lòng nhập lý do chỉnh sửa & giải trình',
            'correction_reason.min' => 'Lý do giải trình phải có ít nhất 5 ký tự',
        ];
    }
}
