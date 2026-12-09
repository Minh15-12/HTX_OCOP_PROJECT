<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreCompatibilityRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'rule_code' => ['nullable', 'string', 'max:100'],
            'match_type' => ['required', 'string', 'in:TAG_PAIR,INGREDIENT_PAIR,FORMULATION_PAIR,TEMPORAL_WINDOW'],
            'left_key' => ['required', 'string', 'max:150'],
            'right_key' => ['required', 'string', 'max:150'],
            'window_days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'severity' => ['required', 'string', 'in:CRITICAL_CONFLICT,CAUTION'],
            'reason' => ['required', 'string', 'max:1000'],
            'recommendation' => ['nullable', 'string', 'max:1000'],
            'source_reference' => ['nullable', 'string', 'max:255'],
        ];
    }
}
