<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PromoteAgrochemicalIngredientRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'existing_ingredient_id' => ['nullable', 'uuid'],
            'farming_log_item_id' => ['nullable', 'uuid'],
            'canonical_name' => ['required_without:existing_ingredient_id', 'nullable', 'string', 'max:255'],
            'aliases' => ['nullable', 'array'],
            'aliases.*' => ['string', 'max:255'],
            'regulatory_status' => ['nullable', 'string', 'in:ALLOWED,RESTRICTED'],
            'category' => ['nullable', 'string', 'in:BIO,CHEMICAL,MINERAL,FERTILIZER,ADJUVANT'],
            'resistance_group' => ['nullable', 'string', 'max:80'],
            'formulation' => ['nullable', 'string', 'max:50'],
            'compatibility_tags' => ['nullable', 'array'],
            'compatibility_tags.*' => ['string', 'max:60'],
            'default_phi_days' => ['required_without:existing_ingredient_id', 'nullable', 'integer', 'min:0', 'max:365'],
            'recommended_dose_min' => ['nullable', 'numeric', 'min:0'],
            'recommended_dose_max' => ['nullable', 'numeric', 'min:0'],
            'dose_unit' => ['nullable', 'string', 'max:50'],
            'safety_notes' => ['nullable', 'string', 'max:1000'],
            'create_material' => ['nullable', 'boolean'],
            'material_sku' => ['nullable', 'string', 'max:80'],
            'material_name' => ['nullable', 'string', 'max:255'],
            'material_unit' => ['nullable', 'string', 'max:40'],
        ];
    }
}
