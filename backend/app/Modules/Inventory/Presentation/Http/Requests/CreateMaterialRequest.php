<?php

namespace Modules\Inventory\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateMaterialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'sku' => ['required', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:255'],
            'category' => ['required', 'string', 'max:100'],
            'unit' => ['required', 'string', 'max:30'],
            'usage_unit' => ['nullable', 'string', 'max:30'],
            'conversion_factor' => ['nullable', 'numeric', 'gt:0'],
            'account_code' => ['nullable', 'string', 'max:20'],
            'is_durable_tool' => ['nullable', 'boolean'],
            'safety_information' => ['nullable', 'array'],
            'reorder_threshold' => ['nullable', 'numeric', 'gte:0'],
            'active_ingredient_id' => ['nullable', 'uuid', 'exists:pesticide_active_ingredients,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'sku.required' => 'Mã SKU vật tư không được để trống',
            'name.required' => 'Tên vật tư là bắt buộc',
            'category.required' => 'Danh mục vật tư là bắt buộc',
            'unit.required' => 'Đơn vị tính là bắt buộc',
        ];
    }
}
