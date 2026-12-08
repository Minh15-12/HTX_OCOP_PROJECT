<?php

namespace Modules\Agriculture\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateHarvestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'crop_season_id' => ['required', 'uuid', 'exists:crop_seasons,id'],
            'plot_id' => ['required', 'uuid', 'exists:farm_plots,id'],
            'harvest_date' => ['required', 'date'],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'unit' => ['required', 'string', 'max:30'],
            'quality_information' => ['nullable', 'array'],
            'kcs_status' => ['nullable', 'string', 'max:50'],
            'kcs_gate_check' => ['nullable', 'array'],
            'kcs_quick_lab' => ['nullable', 'array'],
            'grade' => ['nullable', 'string', 'in:GRADE_A,GRADE_B,REJECT'],
            'brix_level' => ['nullable', 'numeric', 'min:0'],
            'uniformity_rate' => ['nullable', 'numeric', 'between:0,100'],
            'grade_a_kg' => ['nullable', 'numeric', 'min:0'],
            'grade_b_kg' => ['nullable', 'numeric', 'min:0'],
            'reject_kg' => ['nullable', 'numeric', 'min:0'],
            'stage_number' => ['nullable', 'integer', 'min:1'],
            'weighing_slip_code' => ['nullable', 'string', 'max:100'],
            'scale_slip_photo_url' => ['nullable', 'string'],
            'rejection_weight_kg' => ['nullable', 'numeric', 'min:0'],
            'harvest_ripeness_percent' => ['nullable', 'numeric', 'between:0,100'],
            'cutting_tool_sterilized' => ['nullable', 'boolean'],
            'stem_length_cm' => ['nullable', 'numeric', 'min:0'],
            'crate_layer_count' => ['nullable', 'integer', 'min:1'],
            'transport_duration_hours' => ['nullable', 'numeric', 'min:0'],
            'cold_storage_temp_c' => ['nullable', 'numeric'],
            'cold_storage_humidity_percent' => ['nullable', 'numeric', 'between:0,100'],
        ];
    }

    public function messages(): array
    {
        return [
            'crop_season_id.required' => 'Mùa vụ thu hoạch là bắt buộc',
            'plot_id.required' => 'Thửa đất thu hoạch là bắt buộc',
            'harvest_date.required' => 'Ngày thu hoạch là bắt buộc',
            'quantity.required' => 'Sản lượng thu hoạch là bắt buộc',
            'quantity.gt' => 'Sản lượng thu hoạch phải lớn hơn 0',
            'unit.required' => 'Đơn vị tính sản lượng là bắt buộc',
        ];
    }
}
