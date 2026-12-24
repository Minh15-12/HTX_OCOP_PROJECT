<?php

namespace Modules\Identity\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DisableTwoFactorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string'],
            'totp_code' => ['nullable', 'string', 'max:16', 'required_without:recovery_code'],
            'recovery_code' => ['nullable', 'string', 'max:32', 'required_without:totp_code'],
        ];
    }

    public function messages(): array
    {
        return [
            'current_password.required' => 'Vui lòng nhập mật khẩu hiện tại để tắt 2FA.',
            'totp_code.required_without' => 'Vui lòng nhập mã 6 chữ số hoặc mã khôi phục.',
            'recovery_code.required_without' => 'Vui lòng nhập mã 6 chữ số hoặc mã khôi phục.',
        ];
    }
}
