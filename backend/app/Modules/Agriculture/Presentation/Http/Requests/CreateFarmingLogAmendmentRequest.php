<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateFarmingLogAmendmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'amendment_type' => ['required', 'string', 'in:TYPO_NOTE,MATERIAL_CORRECTION,PHI_CORRECTION,DOSAGE_CORRECTION,LATE_VOID_DISCLOSURE'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
            'corrected_fields' => ['required', 'array', 'min:1'],
            'approve_immediately' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'amendment_type.required' => 'Loại bút toán đính chính là bắt buộc',
            'reason.required' => 'Lý do lập bút toán đính chính là bắt buộc',
            'corrected_fields.required' => 'Cần cung cấp thông tin các trường đính chính',
        ];
    }
}
