<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpsertVersionIngredientRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'ingredient_id' => ['nullable', 'uuid'],
            'canonical_name' => ['required', 'string', 'max:255'],
            'aliases' => ['nullable', 'array'],
            'aliases.*' => ['string', 'max:255'],
            'regulatory_status' => ['required', 'string', 'in:ALLOWED,RESTRICTED,BANNED'],
            'category' => ['nullable', 'string', 'in:BIO,CHEMICAL,MINERAL,FERTILIZER,ADJUVANT'],
            'resistance_group' => ['nullable', 'string', 'max:80'],
            'formulation' => ['nullable', 'string', 'max:50'],
            'compatibility_tags' => ['nullable', 'array'],
            'compatibility_tags.*' => ['string', 'max:60'],
            'default_phi_days' => ['nullable', 'integer', 'min:0', 'max:999'],
            'recommended_dose_min' => ['nullable', 'numeric', 'min:0'],
            'recommended_dose_max' => ['nullable', 'numeric', 'min:0'],
            'dose_unit' => ['nullable', 'string', 'max:50'],
            'crop_scopes' => ['nullable', 'array'],
            'crop_scopes.*' => ['string', 'max:120'],
            'mrl_limits' => ['nullable', 'array'],
            'safety_notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
