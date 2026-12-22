<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCooperativeIngredientRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'canonical_name' => ['sometimes', 'string', 'max:255'],
            'aliases' => ['sometimes', 'nullable', 'array'],
            'aliases.*' => ['string', 'max:255'],
            'regulatory_status' => ['sometimes', 'string', 'in:ALLOWED,RESTRICTED'],
            'category' => ['sometimes', 'string', 'in:BIO,CHEMICAL,MINERAL,FERTILIZER,ADJUVANT'],
            'resistance_group' => ['sometimes', 'nullable', 'string', 'max:80'],
            'formulation' => ['sometimes', 'nullable', 'string', 'max:50'],
            'compatibility_tags' => ['sometimes', 'nullable', 'array'],
            'compatibility_tags.*' => ['string', 'max:60'],
            'default_phi_days' => ['sometimes', 'integer', 'min:0', 'max:180'],
            'recommended_dose_min' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'recommended_dose_max' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'dose_unit' => ['sometimes', 'nullable', 'string', 'max:50'],
            'crop_scopes' => ['sometimes', 'nullable', 'array'],
            'crop_scopes.*' => ['string', 'max:120'],
            'mrl_limits' => ['sometimes', 'nullable', 'array'],
            'safety_notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
