<?php

namespace Modules\Inventory\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMaterialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'category' => ['sometimes', 'string', 'max:100'],
            'unit' => ['sometimes', 'string', 'max:30'],
            'usage_unit' => ['nullable', 'string', 'max:30'],
            'conversion_factor' => ['nullable', 'numeric', 'gt:0'],
            'account_code' => ['nullable', 'string', 'max:20'],
            'is_durable_tool' => ['nullable', 'boolean'],
            'safety_information' => ['nullable', 'array'],
            'reorder_threshold' => ['nullable', 'numeric', 'gte:0'],
            'active_ingredient_id' => ['nullable', 'uuid', 'exists:pesticide_active_ingredients,id'],
            'status' => ['nullable', 'string', 'in:ACTIVE,INACTIVE'],
        ];
    }
}
