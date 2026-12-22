<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAgrochemicalVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'legal_document_no' => ['sometimes', 'nullable', 'string', 'max:150'],
            'name' => ['sometimes', 'string', 'max:255'],
            'source_url' => ['sometimes', 'nullable', 'url', 'max:500'],
            'effective_from' => ['sometimes', 'date'],
            'effective_to' => ['sometimes', 'nullable', 'date', 'after_or_equal:effective_from'],
            'status' => ['sometimes', 'string', 'in:DRAFT,SCHEDULED'],
            'source_metadata' => ['sometimes', 'nullable', 'array'],
        ];
    }
}
