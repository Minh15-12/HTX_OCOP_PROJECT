<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Ocop\Evidence\Domain\Support\EvidenceChecklistSchemaRegistry;

class UploadEvidenceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $rawMeta = $this->input('metadata');
        if (is_string($rawMeta) && trim($rawMeta) !== '') {
            $decoded = json_decode($rawMeta, true);
            if (is_array($decoded)) {
                $this->merge(['metadata' => $decoded]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'extensions:pdf,jpeg,jpg,png,docx', 'max:51200'], // 50MB (magic-byte & OOXML verified by UploadedFileSecurityValidator)
            'title' => ['required', 'string', 'max:255'],
            'evidence_type' => ['required', 'string', Rule::in(EvidenceChecklistSchemaRegistry::ALLOWED_EVIDENCE_TYPES)],
            'application_id' => ['nullable', 'uuid'],
            'valid_from' => ['nullable', 'date'],
            'valid_to' => ['nullable', 'date', 'after_or_equal:valid_from'],
            'indicator_id' => ['nullable', 'string', 'max:50'],
            'semantic_tag' => ['nullable', 'string', 'max:100'],
            'legal_reference' => ['nullable', 'string', 'max:150'],
            'metadata' => ['nullable', 'array'],
        ];
    }
}
