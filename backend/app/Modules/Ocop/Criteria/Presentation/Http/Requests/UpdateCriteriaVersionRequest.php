<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCriteriaVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'product_group_code' => ['nullable', 'string', 'max:50'],
            'name' => ['sometimes', 'string', 'max:255'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'source_reference' => ['nullable', 'array'],
            'star_thresholds' => ['nullable', 'array'],
            'star_thresholds.2' => ['nullable', 'numeric', 'min:0'],
            'star_thresholds.3' => ['nullable', 'numeric', 'min:0'],
            'star_thresholds.4' => ['nullable', 'numeric', 'min:0'],
            'star_thresholds.5' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
