<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreScoringRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'rule_code' => ['required', 'string', 'max:100'],
            'rule_type' => ['required', 'string', 'max:60'],
            'configuration' => ['nullable', 'array'],
            'priority' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', 'string', 'max:20'],
        ];
    }
}
