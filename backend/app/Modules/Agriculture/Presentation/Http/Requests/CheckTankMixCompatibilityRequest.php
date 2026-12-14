<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CheckTankMixCompatibilityRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $isBiocontrol = strtoupper((string) $this->input('activity_type')) === 'BIOCONTROL';

        return [
            'plot_id' => ['nullable', 'uuid'],
            'activity_date' => ['nullable', 'date'],
            'activity_type' => ['nullable', 'string', 'max:50'],
            'items' => $isBiocontrol
                ? ['nullable', 'array']
                : [Rule::requiredIf(!$isBiocontrol), 'array', 'min:1'],
            'items.*.material_id' => ['nullable', 'uuid'],
            'items.*.material_name' => ['nullable', 'string', 'max:255'],
            'items.*.active_ingredient' => ['nullable', 'string', 'max:255'],
            'items.*.item_type' => ['nullable', 'string', 'max:50'],
            'items.*.quantity_applied' => ['nullable', 'numeric', 'min:0'],
            'items.*.dose_per_tank' => ['nullable', 'numeric', 'min:0'],
            'items.*.tank_capacity_liters' => ['nullable', 'numeric', 'min:0'],
            'items.*.tank_count' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit' => ['nullable', 'string', 'max:50'],
            'items.*.phi_days' => ['nullable', 'integer', 'min:0'],
            'items.*.is_external_purchase' => ['nullable', 'boolean'],
        ];
    }
}
