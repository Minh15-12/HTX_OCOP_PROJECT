<?php

return [
    'legal' => [
        // Luật Hợp tác xã số 17/2023/QH15 Điều 85: Tối thiểu phân phối theo mức độ sử dụng dịch vụ
        'min_surplus_service_usage_weight' => (float) env('HTX_MIN_SURPLUS_SERVICE_USAGE_WEIGHT', 51.0),

        // Luật Hợp tác xã số 17/2023/QH15 Điều 84: Trích Quỹ chung không chia tối thiểu 5%
        'min_surplus_reserve_rate' => (float) env('HTX_MIN_SURPLUS_RESERVE_RATE', 5.0),

        // Luật Hợp tác xã số 17/2023/QH15 Điều 74: Trần góp vốn tối đa của thành viên / nhóm liên kết góp vốn
        'member_capital_max_percent' => (float) env('HTX_MEMBER_CAPITAL_MAX_PERCENT', 30.0),

        // Thuế suất TNDN áp dụng cho phần thu nhập từ giao dịch bên ngoài HTX (nếu thuộc diện chịu thuế)
        'external_corporate_tax_rate' => (float) env('HTX_EXTERNAL_CORPORATE_TAX_RATE', 20.0),
    ],

    'coop_policy' => [
        // Quy chế nội bộ HTX: đơn giá tham chiếu ước tính khi thu hoạch chưa chốt quyết toán mùa vụ
        'default_grade_a_unit_price' => (float) env('HTX_DEFAULT_GRADE_A_UNIT_PRICE', 35000.0),
        'default_grade_b_unit_price' => (float) env('HTX_DEFAULT_GRADE_B_UNIT_PRICE', 25000.0),

        // Quy chế nội bộ HTX: tỷ lệ thưởng cộng thêm hạn mức tín dụng khi xã viên tái đầu tư thặng dư vào vốn điều lệ
        'reinvest_credit_limit_bonus_rate' => (float) env('HTX_REINVEST_CREDIT_LIMIT_BONUS_RATE', 0.5),
    ],
];
