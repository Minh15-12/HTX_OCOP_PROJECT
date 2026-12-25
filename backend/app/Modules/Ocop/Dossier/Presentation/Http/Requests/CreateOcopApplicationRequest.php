<?php

namespace Modules\Ocop\Dossier\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateOcopApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'product_id' => ['required', 'uuid'],
            'criteria_version_id' => ['required', 'uuid'],
            'application_type' => ['nullable', 'string', 'in:NEW,RE_EVALUATION,UPGRADE'],
            'application_number' => ['nullable', 'string', 'max:100'],
            'target_star' => ['nullable', 'integer', 'min:1', 'max:10'],
            'eval_year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
            'eval_batch' => ['nullable', 'string', 'max:50'],
            'eval_level' => ['nullable', 'string', 'in:PROVINCE,NATIONAL'],
            'submission_deadline' => ['nullable', 'date'],
            'raw_material_info' => ['nullable', 'array'],
            'raw_material_info.location_text' => ['nullable', 'string', 'max:1000'],
            'raw_material_info.area_ha' => ['nullable', 'string', 'max:100'],
            'raw_material_info.annual_yield' => ['nullable', 'string', 'max:100'],
            'raw_material_info.plot_ids' => ['nullable', 'array'],
            'raw_material_info.plot_ids.*' => ['uuid'],
            'raw_material_info.production_unit_ids' => ['nullable', 'array'],
            'raw_material_info.production_unit_ids.*' => ['uuid'],
            'raw_material_info.sync_to_product' => ['nullable', 'boolean'],
            'extra_fields' => ['nullable', 'array', 'max:60'],
            'extra_fields.*' => ['nullable'],
        ];
    }
}
