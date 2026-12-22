<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCompatibilityRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'is_active' => ['sometimes', 'boolean'],
            'match_type' => ['sometimes', 'string', 'in:TAG_PAIR,INGREDIENT_PAIR,FORMULATION_PAIR,TEMPORAL_WINDOW'],
            'left_key' => ['sometimes', 'string', 'max:150'],
            'right_key' => ['sometimes', 'string', 'max:150'],
            'window_days' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:90'],
            'severity' => ['sometimes', 'string', 'in:CRITICAL_CONFLICT,CAUTION'],
            'reason' => ['sometimes', 'string', 'max:1000'],
            'recommendation' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'source_reference' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}
