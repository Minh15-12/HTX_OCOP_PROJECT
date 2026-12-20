<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMandatoryConditionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'condition_code' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'condition_type' => ['nullable', 'string', 'max:60'],
            'configuration' => ['nullable', 'array'],
            'blocking' => ['nullable', 'boolean'],
        ];
    }
}
