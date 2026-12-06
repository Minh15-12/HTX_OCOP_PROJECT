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
        if ($score >= 90.0) {
            return '5_STAR';
        }
        if ($score >= 70.0) {
            return '4_STAR';
        }
        if ($score >= 50.0) {
            return '3_STAR';
        }
        if ($score >= 30.0) {
            return '2_STAR';
        }
        if ($score > 0.0) {
            return '1_STAR';
        }

        return 'UNRATED';
    }
}
