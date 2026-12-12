<?php

namespace Modules\Finance\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateSurplusDistributionPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $minReserveRate = (float) config('htx.legal.min_surplus_reserve_rate', 5.0);
        $minServiceWeight = (float) config('htx.legal.min_surplus_service_usage_weight', 51.0);

        return [
            'financial_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'total_surplus' => ['required', 'numeric', 'gt:0'],
            'distributable_surplus' => ['required', 'numeric', 'gt:0', 'lte:total_surplus'],
            'capital_weight' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'service_usage_weight' => ['nullable', 'numeric', "min:{$minServiceWeight}", 'max:100'],
            'custom_plan_code' => ['nullable', 'string', 'max:100'],
            'is_manual_override' => ['nullable', 'boolean'],
            'adjustment_reason' => ['required_if:is_manual_override,true', 'nullable', 'string', 'min:5', 'max:500'],
            'reserve_fund_rate' => ['nullable', 'numeric', "min:{$minReserveRate}", 'max:99'],
        ];
    }

    public function messages(): array
    {
        $minReserveRate = (float) config('htx.legal.min_surplus_reserve_rate', 5.0);
        $minServiceWeight = (float) config('htx.legal.min_surplus_service_usage_weight', 51.0);

        return [
            'financial_year.required' => 'Năm tài chính là bắt buộc',
            'total_surplus.gt' => 'Tổng thặng dư phải lớn hơn 0',
            'distributable_surplus.lte' => 'Thặng dư phân phối không được vượt quá tổng thặng dư',
            'adjustment_reason.required_if' => 'Vui lòng nhập lý do / căn cứ điều chỉnh khi thay đổi số Tổng thặng dư ngoài sổ',
            'adjustment_reason.min' => 'Lý do điều chỉnh phải có ít nhất 5 ký tự',
            'reserve_fund_rate.min' => "Tỷ lệ trích Quỹ chung không chia phải tối thiểu {$minReserveRate}% theo Luật HTX 2023",
            'service_usage_weight.min' => "Tỷ trọng phân phối theo mức độ sử dụng dịch vụ phải tối thiểu {$minServiceWeight}% theo Luật HTX 2023 Điều 85",
        ];
    }
}
