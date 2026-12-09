<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BatchVerifyFarmingLogsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'log_ids' => ['required', 'array', 'min:1'],
            'log_ids.*' => ['required', 'uuid'],
            'spot_checked_ids' => ['nullable', 'array'],
            'spot_checked_ids.*' => ['required', 'uuid'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'log_ids.required' => 'Vui lòng chọn ít nhất 1 nhật ký Luồng Xanh để duyệt hàng loạt',
            'log_ids.*.uuid' => 'Mã nhật ký không đúng định dạng UUID',
        ];
    }
}
