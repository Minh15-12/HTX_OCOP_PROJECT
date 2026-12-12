<?php

return [
    'legal' => [
        // Luật Hợp tác xã số 17/2023/QH15 Điều 85: Tối thiểu phân phối theo mức độ sử dụng dịch vụ
        'min_surplus_service_usage_weight' => (float) env('HTX_MIN_SURPLUS_SERVICE_USAGE_WEIGHT', 51.0),

        // Luật Hợp tác xã số 17/2023/QH15 Điều 84: Trích Quỹ chung không chia tối thiểu 5%
        'min_surplus_reserve_rate' => (float) env('HTX_MIN_SURPLUS_RESERVE_RATE', 5.0),

        // Luật Hợp tác xã số 17/2023/QH15 Điều 74: Trần góp vốn tối đa của thành viên / nhóm liên kết góp vốn
        'member_capital_max_percent' => (float) env('HTX_MEMBER_CAPITAL_MAX_PERCENT', 30.0),
    ],
];
