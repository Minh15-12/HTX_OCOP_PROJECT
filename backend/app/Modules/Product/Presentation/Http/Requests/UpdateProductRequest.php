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
            'product_group_code' => ['nullable', 'string', 'max:50'],
            'specification' => ['nullable'],
            'brand' => ['nullable', 'string', 'max:255'],
            'puc_code' => ['nullable', 'string', 'max:500'],
            'production_unit_id' => ['nullable', 'uuid'],
            'production_unit_ids' => ['nullable', 'array'],
            'production_unit_ids.*' => ['uuid'],
            'farm_plot_id' => ['nullable', 'uuid'],
            'farm_plot_ids' => ['nullable', 'array'],
            'farm_plot_ids.*' => ['uuid'],
            'gtin_barcode' => [
                'nullable',
                'string',
                'max:50',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value === null || trim((string) $value) === '') {
                        return;
                    }
                    $digits = trim((string) $value);
                    if (!preg_match('/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/', $digits)) {
                        $fail('Mã vạch GS1 GTIN phải gồm 8, 12, 13 hoặc 14 chữ số.');

                        return;
                    }
                    $len = strlen($digits);
                    $sum = 0;
                    for ($i = 0; $i < $len - 1; $i++) {
                        $num = (int) $digits[$len - 2 - $i];
                        $sum += ($i % 2 === 0) ? ($num * 3) : $num;
                    }
                    $expectedCheck = (10 - ($sum % 10)) % 10;
                    if ((int) $digits[$len - 1] !== $expectedCheck) {
                        $fail("Mã vạch GS1 GTIN [{$digits}] sai chữ số kiểm tra Modulo 10 (ký tự cuối phải là {$expectedCheck}).");
                    }
                },
            ],
            'standard_applied' => ['nullable', 'string', 'max:100'],
            'product_story' => ['nullable', 'string', 'max:5000'],
            'ocop_status' => ['nullable', 'string', 'in:CANDIDATE,IN_EVALUATION,CERTIFIED,EXPIRED_RENEWAL'],
            'decision_number' => ['nullable', 'string', 'max:100'],
            'decision_date' => ['nullable', 'date'],
            'expiry_date' => ['nullable', 'date'],
            'dossier_id' => ['nullable', 'uuid'],
            'quality_information' => ['nullable', 'array'],
            'quality_information.price' => ['nullable', 'numeric', 'min:0'],
            'quality_information.star_rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'status' => ['nullable', 'string', 'in:ACTIVE,INACTIVE'],
        ];
    }
}
