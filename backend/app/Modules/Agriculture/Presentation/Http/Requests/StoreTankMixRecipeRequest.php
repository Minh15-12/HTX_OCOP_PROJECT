<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreTankMixRecipeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'recipe_code' => ['nullable', 'string', 'max:40'],
            'name' => ['required', 'string', 'min:3', 'max:180'],
            'target_pest' => ['nullable', 'string', 'max:120'],
            'crop_name' => ['nullable', 'string', 'max:120'],
            'tank_capacity_liters' => ['nullable', 'numeric', 'min:1', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:4'],
            'items.*.source' => ['nullable', 'string', 'in:WAREHOUSE,CATALOG,CUSTOM'],
            'items.*.material_id' => ['nullable', 'uuid'],
            'items.*.material_name' => ['nullable', 'string', 'max:255'],
            'items.*.active_ingredient' => ['nullable', 'string', 'max:255'],
            'items.*.quantity_applied' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit' => ['required', 'string', 'max:32'],
            'items.*.phi_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'items.*.formulation' => ['nullable', 'string', 'max:32'],
            'items.*.category' => ['nullable', 'string', 'max:32'],
            'items.*.resistance_group' => ['nullable', 'string', 'max:64'],
            'items.*.compatibility_tags' => ['nullable', 'array'],
            'items.*.compatibility_tags.*' => ['string', 'max:64'],
        ];
    }
}
