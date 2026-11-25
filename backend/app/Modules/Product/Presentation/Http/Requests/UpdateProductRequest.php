<?php

namespace Modules\Product\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'product_name' => ['sometimes', 'string', 'max:255'],
            'category' => ['sometimes', 'string', 'max:100'],
            'specification' => ['nullable'],
            'brand' => ['nullable', 'string', 'max:255'],
            'puc_code' => ['nullable', 'string', 'max:100'],
            'farm_plot_id' => ['nullable', 'uuid'],
            'gtin_barcode' => ['nullable', 'string', 'max:50'],
            'standard_applied' => ['nullable', 'string', 'max:100'],
            'product_story' => ['nullable', 'string', 'max:5000'],
            'ocop_status' => ['nullable', 'string', 'in:CANDIDATE,IN_EVALUATION,CERTIFIED,EXPIRED_RENEWAL'],
            'decision_number' => ['nullable', 'string', 'max:100'],
            'decision_date' => ['nullable', 'date'],
            'expiry_date' => ['nullable', 'date'],
            'dossier_id' => ['nullable', 'uuid'],
            'quality_information' => ['nullable', 'array'],
            'status' => ['nullable', 'string', 'in:ACTIVE,INACTIVE'],
        ];
    }
}
