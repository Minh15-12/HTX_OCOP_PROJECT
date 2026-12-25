<?php

namespace Modules\Ocop\Constants;

/**
 * Ngưỡng xếp hạng sao và điều kiện bắt buộc dùng chung (QĐ 148 & QĐ 1489).
 * Hỗ trợ thang sao hoàn toàn động (1..N sao, ví dụ 1–3 sao, 1–5 sao, 1–6 sao, 1–10 sao)
 * đọc trực tiếp từ `criteria_versions.star_thresholds`; chỉ fallback về DEFAULT_MAP khi chưa cấu hình.
 */
final class StarThresholds
{
    public const FIVE_STAR_MIN = 90.0;

    public const FOUR_STAR_MIN = 70.0;

    public const THREE_STAR_MIN = 50.0;

    public const TWO_STAR_MIN = 30.0;

    public const MIN_SUPPORTED_STAR = 1;

    public const MAX_SUPPORTED_STAR = 10;

    /** Ngưỡng mặc định QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg khi phiên bản chưa cấu hình star_thresholds. */
    public const DEFAULT_MAP = [
        '1' => 1.0,
        '2' => 30.0,
        '3' => 50.0,
        '4' => 70.0,
        '5' => 90.0,
    ];

    // Điểm tối thiểu của chỉ tiêu để coi là đạt điều kiện bắt buộc
    public const VIETGAP_MIN_SCORE = 10.0;

    public const ENVIRONMENT_MIN_SCORE = 6.0;

    public const LOCAL_RAW_MATERIAL_MIN_SCORE = 5.0;

    public const PACKAGING_QR_MIN_SCORE = 5.0;

    public const PHI_SAFETY_MIN_SCORE = 5.0;

    /**
     * Chuẩn hóa cấu hình `star_thresholds` động (hỗ trợ bất kỳ tập bậc sao 1..10).
     *
     * - Khi `$configured` rỗng/không hợp lệ: trả về DEFAULT_MAP (thang 1–5 sao QĐ 148/1489).
     * - Khi `$configured` có cấu hình tường minh (vd. 1–3 sao hoặc 1–6 sao): giữ CHÍNH XÁC tập bậc sao đã cấu hình,
     *   không tự chèn các bậc sao cao hơn từ mặc định.
     *
     * @return array<string, float> Khóa là chuỗi bậc sao sắp tăng dần ('1', '2', ...)
     */
    public static function normalize(mixed $configured): array
    {
        if (!is_array($configured) || empty($configured)) {
            return self::DEFAULT_MAP;
        }

        $parsed = [];
        foreach ($configured as $key => $value) {
            $keyStr = trim((string) $key);
            if ($keyStr === '' || !ctype_digit($keyStr)) {
                continue;
            }
            $star = (int) $keyStr;
            if ($star < self::MIN_SUPPORTED_STAR || $star > self::MAX_SUPPORTED_STAR) {
                continue;
            }
            if (!is_numeric($value)) {
                continue;
            }
            $score = (float) $value;
            if ($score < 0.0) {
                continue;
            }
            $parsed[$star] = $score;
        }

        if (empty($parsed)) {
            return self::DEFAULT_MAP;
        }

        ksort($parsed, SORT_NUMERIC);

        $normalized = [];
        foreach ($parsed as $star => $score) {
            $normalized[(string) $star] = $score;
        }

        return $normalized;
    }

    /**
     * Trả về bậc sao cao nhất có trong thang cấu hình (mặc định 5).
     *
     * @param  array<string, float>  $thresholds
     */
    public static function maxStar(array $thresholds): int
    {
        if (empty($thresholds)) {
            return 5;
        }

        $keys = array_map('intval', array_keys($thresholds));

        return max($keys);
    }

    /**
     * Tìm bậc sao cao nhất đạt được theo tổng điểm (duyệt giảm dần từ bậc sao cao nhất).
     *
     * @param  array<string, float>  $thresholds
     */
    public static function resolveHighestStar(
        float $totalScore,
        array $thresholds,
        int $minStarLevel = 1
    ): int {
        $sorted = [];
        foreach ($thresholds as $k => $v) {
            $sorted[(int) $k] = (float) $v;
        }
        krsort($sorted, SORT_NUMERIC);

        foreach ($sorted as $star => $minScore) {
            if ($star < $minStarLevel) {
                continue;
            }
            if ($totalScore >= $minScore) {
                return $star;
            }
        }

        return 0;
    }

    /**
     * Ngưỡng điểm sàn tối thiểu để công nhận / nộp hồ sơ theo thang sao đang cấu hình.
     * - Thang có bậc 3 sao (vd. 1–5 sao, 1–6 sao, 1–3 sao): lấy ngưỡng của bậc 3 (hoặc bậc cao nhất nếu max < 3).
     *
     * @param  array<string, float>  $thresholds
     * @return array{star: int, threshold: float}
     */
    public static function qualifyingFloor(array $thresholds): array
    {
        if (empty($thresholds)) {
            return ['star' => 3, 'threshold' => self::THREE_STAR_MIN];
        }

        $max = self::maxStar($thresholds);
        if ($max >= 3 && isset($thresholds['3'])) {
            return ['star' => 3, 'threshold' => (float) $thresholds['3']];
        }

        // Thang nhỏ (vd. 1–2 sao hoặc 1–3 sao không có khóa '3'): chọn bậc thấp nhất > 1 hoặc bậc đầu tiên
        $sorted = [];
        foreach ($thresholds as $k => $v) {
            $sorted[(int) $k] = (float) $v;
        }
        ksort($sorted, SORT_NUMERIC);
        $firstStar = (int) array_key_first($sorted);

        return ['star' => $firstStar, 'threshold' => (float) $sorted[$firstStar]];
    }

    /**
     * Ngưỡng điểm ứng với bậc sao mục tiêu (nếu bậc mục tiêu vượt phạm vi, lấy bậc gần nhất).
     *
     * @param  array<string, float>  $thresholds
     */
    public static function thresholdForStar(int $targetStar, array $thresholds): float
    {
        if (isset($thresholds[(string) $targetStar])) {
            return (float) $thresholds[(string) $targetStar];
        }

        $sorted = [];
        foreach ($thresholds as $k => $v) {
            $sorted[(int) $k] = (float) $v;
        }
        if (empty($sorted)) {
            return self::THREE_STAR_MIN;
        }

        ksort($sorted, SORT_NUMERIC);
        foreach ($sorted as $star => $score) {
            if ($star >= $targetStar) {
                return $score;
            }
        }

        return (float) end($sorted);
    }

    /**
     * Chuyển mã phân hạng (vd. '6_STAR', '5_STAR', 'THREE_STAR') sang số sao nguyên.
     */
    public static function parseClassification(?string $classification): int
    {
        if (!$classification) {
            return 0;
        }

        $upper = strtoupper(trim($classification));
        if (preg_match('/^(\d+)_STAR$/', $upper, $matches) === 1) {
            return (int) $matches[1];
        }

        return match ($upper) {
            'TEN_STAR' => 10,
            'NINE_STAR' => 9,
            'EIGHT_STAR' => 8,
            'SEVEN_STAR' => 7,
            'SIX_STAR' => 6,
            'FIVE_STAR' => 5,
            'FOUR_STAR' => 4,
            'THREE_STAR' => 3,
            'TWO_STAR' => 2,
            'ONE_STAR' => 1,
            default => 0,
        };
    }
}
