<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCriteriaVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'framework_id' => ['nullable', 'uuid', 'exists:criteria_frameworks,id'],
            'product_group_code' => ['nullable', 'string', 'max:50'],
            'name' => ['sometimes', 'string', 'max:255'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'source_reference' => ['nullable', 'array'],
            'star_thresholds' => [
                'nullable',
                'array',
                'max:10',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (!is_array($value)) {
                        return;
                    }
                    foreach (array_keys($value) as $key) {
                        $keyStr = trim((string) $key);
                        if ($keyStr === '' || !ctype_digit($keyStr)) {
                            $fail("Khóa bậc sao '{$key}' không hợp lệ (phải là số nguyên từ 1 đến 10).");

                            return;
                        }
                        $star = (int) $keyStr;
                        if ($star < 1 || $star > 10) {
                            $fail("Bậc sao '{$star}' vượt giới hạn cho phép (1–10 sao).");

                            return;
                        }
                    }
                },
            ],
            'star_thresholds.*' => ['nullable', 'numeric', 'min:0'],
            'evidence_checklist_schema' => ['nullable', 'array', 'max:60'],
            'evidence_checklist_schema.*.code' => ['required', 'string', 'max:80'],
            'evidence_checklist_schema.*.label' => ['required', 'string', 'max:255'],
            'evidence_checklist_schema.*.mandatory_level' => ['nullable', 'string', 'in:REQUIRED,OPTIONAL'],
            'evidence_checklist_schema.*.stt' => ['nullable', 'integer', 'min:1'],
            'evidence_checklist_schema.*.keywords' => ['nullable', 'array'],
            'evidence_checklist_schema.*.requirement' => ['nullable', 'string', 'max:500'],
            'custom_fields_schema' => ['nullable', 'array', 'max:40'],
            'custom_fields_schema.*.key' => ['required', 'string', 'max:60', 'regex:/^[a-zA-Z0-9_]+$/'],
            'custom_fields_schema.*.label' => ['required', 'string', 'max:200'],
            'custom_fields_schema.*.type' => ['nullable', 'string', 'in:text,number,date,textarea'],
            'custom_fields_schema.*.required' => ['nullable', 'boolean'],
        ];
    }
}
