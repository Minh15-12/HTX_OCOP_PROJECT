<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateScoringRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'rule_type' => ['sometimes', 'string', 'max:60'],
            'configuration' => ['sometimes', 'array'],
            'priority' => ['sometimes', 'integer', 'min:0'],
            'status' => ['sometimes', 'string', 'max:20'],
        ];
    }
}
