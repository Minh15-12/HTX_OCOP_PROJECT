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
            'canonical_name' => ['required', 'string', 'max:255'],
            'aliases' => ['nullable', 'array'],
            'category' => ['nullable', 'string', 'in:BIO,CHEMICAL,MINERAL'],
            'resistance_group' => ['nullable', 'string', 'max:80'],
            'formulation' => ['nullable', 'string', 'max:50'],
            'compatibility_tags' => ['nullable', 'array'],
            'compatibility_tags.*' => ['string', 'max:60'],
            'default_phi_days' => ['required', 'integer', 'min:0', 'max:365'],
            'recommended_dose_min' => ['nullable', 'numeric', 'min:0'],
            'recommended_dose_max' => ['nullable', 'numeric', 'min:0'],
            'dose_unit' => ['nullable', 'string', 'max:50'],
            'safety_notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
