<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VoidFarmingLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'void_reason' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'void_reason.required' => 'Vui lòng nêu rõ lý do hủy (VOID) bản ghi nhật ký',
            'void_reason.min' => 'Lý do hủy phải có ít nhất 5 ký tự',
        ];
    }
}
