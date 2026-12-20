<?php

namespace Modules\Ocop\Evaluation\Domain\Entities;

class ProposedClassification
{
    public const VALID_LEVELS = ['UNRATED', '1_STAR', '2_STAR', '3_STAR', '4_STAR', '5_STAR'];

    public function __construct(
        public readonly string $id,
        public readonly string $applicationId,
        public readonly string $resultId,
        public readonly string $proposedLevel,
        public readonly ?string $ruleVersionReference = null,
        public readonly ?string $reason = null,
        public readonly string $status = 'PROPOSED'
    ) {}

    /**
     * Ngưỡng phân sao mặc định QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg.
     */
    public const DEFAULT_THRESHOLDS = [
        '1' => 1.0,
        '2' => 30.0,
        '3' => 50.0,
        '4' => 70.0,
        '5' => 90.0,
    ];

    /**
     * Determines raw star classification based on score according to QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg:
     * - 0: UNRATED
     * - < 30: 1_STAR
     * - 30 - 49.9: 2_STAR
     * - 50 - 69.9: 3_STAR
     * - 70 - 89.9: 4_STAR
     * - 90 - 100: 5_STAR
     */
    public static function calculateRawClassification(float $score): string
    {
        return self::calculateRawClassificationWithThresholds($score, self::DEFAULT_THRESHOLDS);
    }

    /**
     * Phân loại sao theo ngưỡng cấu hình động (criteria_versions.star_thresholds).
     */
    public static function calculateRawClassificationWithThresholds(float $score, array $thresholds): string
    {
        $t2 = (float) ($thresholds['2'] ?? self::DEFAULT_THRESHOLDS['2']);
        $t3 = (float) ($thresholds['3'] ?? self::DEFAULT_THRESHOLDS['3']);
        $t4 = (float) ($thresholds['4'] ?? self::DEFAULT_THRESHOLDS['4']);
        $t5 = (float) ($thresholds['5'] ?? self::DEFAULT_THRESHOLDS['5']);

        if ($score >= $t5) {
            return '5_STAR';
        }
        if ($score >= $t4) {
            return '4_STAR';
        }
        if ($score >= $t3) {
            return '3_STAR';
        }
        if ($score >= $t2) {
            return '2_STAR';
        }
        if ($score > 0.0) {
            return '1_STAR';
        }

        return 'UNRATED';
    }
}
