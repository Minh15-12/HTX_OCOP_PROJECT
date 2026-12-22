<?php

namespace Modules\Ocop\Constants;

/**
 * Ngưỡng xếp hạng sao và điều kiện bắt buộc dùng chung (QĐ 148 & QĐ 1489).
 * Giá trị giữ nguyên như code gốc của OcopScoreSuggestionService.
 */
final class StarThresholds
{
    public const FIVE_STAR_MIN = 90.0;

    public const FOUR_STAR_MIN = 70.0;

    public const THREE_STAR_MIN = 50.0;

    public const TWO_STAR_MIN = 30.0;

    // Điểm tối thiểu của chỉ tiêu để coi là đạt điều kiện bắt buộc
    public const VIETGAP_MIN_SCORE = 10.0;

    public const ENVIRONMENT_MIN_SCORE = 6.0;

    public const LOCAL_RAW_MATERIAL_MIN_SCORE = 5.0;

    public const PACKAGING_QR_MIN_SCORE = 5.0;

    public const PHI_SAFETY_MIN_SCORE = 5.0;
}
