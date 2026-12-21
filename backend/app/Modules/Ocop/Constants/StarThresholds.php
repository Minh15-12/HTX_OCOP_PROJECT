<?php

namespace Modules\Ocop\Constants;

/**
 * Star classification thresholds and mandatory condition thresholds
 * Used by OcopScoreSuggestionService and reusable by BE-08, FE-05
 *
 * @see \Modules\Ocop\Services\OcopScoreSuggestionService
 * @see \Modules\Ocop\Evaluation\Services\OcopConsolidationService
 */
class StarThresholds
{
    /** Minimum total score for 5-Star classification */
    public const float FIVE_STAR_MIN = 90.0;

    /** Minimum total score for 4-Star classification */
    public const float FOUR_STAR_MIN = 70.0;

    /** Minimum total score for 3-Star classification */
    public const float THREE_STAR_MIN = 50.0;

    /** Minimum total score for 2-Star classification */
    public const float TWO_STAR_MIN = 30.0;

    /** Minimum total score for 1-Star classification (positive only) */
    public const float ONE_STAR_MIN = 0.1;

    /** Mandatory: VietGAP certification must be satisfied for 4-Star or higher */
    public const float VIETGAP_MIN_SCORE = 10.0;

    /** Mandatory: Environmental commitment must be satisfied */
    public const float ENVIRONMENT_MIN_SCORE = 6.0;

    /** Mandatory: Local raw material ratio must be satisfied for 3-Star */
    public const float LOCAL_RAW_MATERIAL_MIN_SCORE = 5.0;

    /** Mandatory: Packaging/QR label must be satisfied */
    public const float PACKAGING_QR_MIN_SCORE = 5.0;

    /** Mandatory: PHI safety compliance must be satisfied */
    public const float PHI_SAFETY_MIN_SCORE = 5.0;

    /** Whether a given indicator score satisfies the minimum threshold */
    public static function meetsMinimumScore(float $score, float $minimum): bool
    {
        return $score >= $minimum;
    }
}