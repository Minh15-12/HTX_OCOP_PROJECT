<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UploadEvidenceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'extensions:pdf,jpeg,jpg,png,docx', 'max:51200'], // 50MB (magic-byte & OOXML verified by UploadedFileSecurityValidator)
            'title' => ['required', 'string', 'max:255'],
            'evidence_type' => ['required', 'string', 'in:CERTIFICATE,LAB_REPORT,PROCESS_PHOTO,LEGAL_DOCUMENT'],
            'application_id' => ['nullable', 'uuid'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date', 'after_or_equal:valid_from'],
            'indicator_id' => ['nullable', 'string', 'max:50'],
            'semantic_tag' => ['nullable', 'string', 'max:100'],
        ];
    }
}
