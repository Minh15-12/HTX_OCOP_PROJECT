<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMandatoryConditionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'condition_type' => ['sometimes', 'string', 'max:60'],
            'configuration' => ['sometimes', 'array'],
            'blocking' => ['sometimes', 'boolean'],
        ];
    }
}
