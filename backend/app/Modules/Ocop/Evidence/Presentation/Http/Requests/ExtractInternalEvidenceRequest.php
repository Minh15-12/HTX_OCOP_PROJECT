<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ExtractInternalEvidenceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'extraction_type' => ['nullable', 'string', 'max:50'],
            'extraction_types' => ['nullable', 'array'],
            'extraction_types.*' => ['string', 'max:50'],
            'production_unit_id' => ['nullable', 'uuid', 'exists:production_units,id'],
            'crop_season_id' => ['nullable', 'uuid', 'exists:crop_seasons,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'target_indicator_code' => ['nullable', 'string', 'max:50', 'exists:indicators,code'],
            'plot_ids' => ['nullable', 'array'],
            'plot_ids.*' => ['uuid', 'exists:farm_plots,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'date_to.after_or_equal' => 'Ngày kết thúc trích xuất phải lớn hơn hoặc bằng ngày bắt đầu',
            'target_indicator_code.exists' => 'Mã chỉ tiêu OCOP đích không tồn tại trong hệ thống',
            'crop_season_id.exists' => 'Mùa vụ được chọn không tồn tại',
            'production_unit_id.exists' => 'Vùng sản xuất được chọn không tồn tại',
        ];
    }
}
