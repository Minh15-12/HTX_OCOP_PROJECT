<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReplaceEvidenceVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'extensions:pdf,jpeg,jpg,png,docx', 'max:51200'],
            'replacement_reason' => ['required', 'string', 'max:1000'],
        ];
    }
}
