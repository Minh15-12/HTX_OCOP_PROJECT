<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UploadAgrochemicalVersionDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'document' => [
                'required',
                'file',
                'max:20480', // 20 MB
                'mimetypes:application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'document.required' => 'Vui lòng chọn tệp Thông tư gốc (.pdf, .doc, .docx) để tải lên.',
            'document.max' => 'Kích thước tệp Thông tư không được vượt quá 20 MB.',
            'document.mimetypes' => 'Chỉ chấp nhận tệp định dạng PDF hoặc Word (.pdf, .doc, .docx).',
        ];
    }
}
