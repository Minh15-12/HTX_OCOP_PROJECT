<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ImportPreviewAgrochemicalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'ingredients' => ['required', 'array', 'min:1'],
            'ingredients.*.canonical_name' => ['required', 'string', 'max:255'],
            'ingredients.*.regulatory_status' => ['required', 'string', 'in:ALLOWED,RESTRICTED,BANNED'],
            'ingredients.*.category' => ['nullable', 'string', 'in:BIO,CHEMICAL,MINERAL,FERTILIZER,ADJUVANT'],
        ];
    }
}
