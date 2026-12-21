<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateIndicatorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'max_score' => ['required', 'numeric', 'min:0', 'max:100'],
            'mandatory' => ['nullable', 'boolean'],
            'evidence_requirement' => ['nullable', 'array'],
            'scoring_options' => ['nullable', 'array'],
            'scoring_options.*.score' => ['required', 'numeric', 'min:0'],
            'scoring_options.*.label' => ['required', 'string', 'max:255'],
            'scoring_options.*.description' => ['nullable', 'string'],
            'scoring_options.*.farmer_note' => ['nullable', 'string'],
            'display_order' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
