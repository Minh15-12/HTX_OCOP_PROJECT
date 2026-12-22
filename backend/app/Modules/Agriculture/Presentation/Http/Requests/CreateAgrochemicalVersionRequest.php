<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateAgrochemicalVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'version_code' => ['required', 'string', 'max:100'],
            'legal_document_no' => ['nullable', 'string', 'max:150'],
            'name' => ['required', 'string', 'max:255'],
            'source_url' => ['nullable', 'url', 'max:500'],
            'effective_from' => ['required', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'status' => ['nullable', 'string', 'in:DRAFT,SCHEDULED'],
            'inherit_current' => ['nullable', 'boolean'],
            'schedule_auto_publish' => ['nullable', 'boolean'],
            'confirm_zero_banned' => ['nullable', 'boolean'],
            'source_metadata' => ['nullable', 'array'],
            'ingredients' => ['nullable', 'array'],
            'ingredients.*.canonical_name' => ['required_with:ingredients', 'string', 'max:255'],
            'ingredients.*.aliases' => ['nullable', 'array'],
            'ingredients.*.regulatory_status' => ['required_with:ingredients', 'string', 'in:ALLOWED,RESTRICTED,BANNED'],
            'ingredients.*.category' => ['nullable', 'string', 'in:BIO,CHEMICAL,MINERAL,FERTILIZER,ADJUVANT'],
            'ingredients.*.resistance_group' => ['nullable', 'string', 'max:80'],
            'ingredients.*.formulation' => ['nullable', 'string', 'max:50'],
            'ingredients.*.compatibility_tags' => ['nullable', 'array'],
            'ingredients.*.default_phi_days' => ['nullable', 'integer', 'min:0'],
            'ingredients.*.recommended_dose_min' => ['nullable', 'numeric', 'min:0'],
            'ingredients.*.recommended_dose_max' => ['nullable', 'numeric', 'min:0'],
            'ingredients.*.dose_unit' => ['nullable', 'string', 'max:50'],
            'ingredients.*.crop_scopes' => ['nullable', 'array'],
            'ingredients.*.mrl_limits' => ['nullable', 'array'],
            'ingredients.*.safety_notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
