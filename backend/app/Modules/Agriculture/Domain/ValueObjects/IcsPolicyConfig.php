<?php

namespace Modules\Agriculture\Domain\ValueObjects;

use App\Shared\Domain\Exceptions\DomainException;

/**
 * Immutable cooperative-level ICS (Internal Control System) policy thresholds.
 * Strictly separates configurable COOP_POLICY parameters (bounded within safe limits)
 * from immutable LEGAL_STATUTE / SYSTEM_ARCH guardrails.
 */
final class IcsPolicyConfig
{
    public const DEFAULTS = [
        'gps_tolerance_meters' => 50,
        'backdate_grace_hours' => 48,
        'biocontrol_protection_days' => 21,
        'dose_upper_ratio_alert' => 2.0,
        'dose_lower_ratio_alert' => 0.2,
        'burst_log_count_threshold' => 5,
        'burst_log_window_minutes' => 10,
        'force_spraying_yellow_lane' => true,
        'batch_verify_max_size' => 30,
        'batch_spot_check_percent' => 15,
    ];

    public const BOUNDS = [
        'gps_tolerance_meters' => ['min' => 10, 'max' => 200],
        'backdate_grace_hours' => ['min' => 12, 'max' => 72],
        'biocontrol_protection_days' => ['min' => 7, 'max' => 30],
        'dose_upper_ratio_alert' => ['min' => 1.3, 'max' => 3.0],
        'dose_lower_ratio_alert' => ['min' => 0.1, 'max' => 0.5],
        'burst_log_count_threshold' => ['min' => 3, 'max' => 20],
        'burst_log_window_minutes' => ['min' => 5, 'max' => 60],
        'batch_verify_max_size' => ['min' => 5, 'max' => 50],
        'batch_spot_check_percent' => ['min' => 10, 'max' => 30],
    ];

    /**
     * Invariants enforced by law or system design that cannot be disabled by any cooperative.
     */
    public const LOCKED_INVARIANTS = [
        'banned_pesticide_check' => true,
        'phi_guard_enforced' => true,
        'require_human_verification' => true,
        'block_batch_verify_non_green' => true,
    ];

    public function __construct(
        public readonly int $gpsToleranceMeters = 50,
        public readonly int $backdateGraceHours = 48,
        public readonly int $biocontrolProtectionDays = 21,
        public readonly float $doseUpperRatioAlert = 2.0,
        public readonly float $doseLowerRatioAlert = 0.2,
        public readonly int $burstLogCountThreshold = 5,
        public readonly int $burstLogWindowMinutes = 10,
        public readonly bool $forceSprayingYellowLane = true,
        public readonly int $batchVerifyMaxSize = 30,
        public readonly int $batchSpotCheckPercent = 15
    ) {}

    public static function fromArray(?array $raw): self
    {
        $raw = $raw ?? [];

        return new self(
            gpsToleranceMeters: self::clampInt($raw['gps_tolerance_meters'] ?? self::DEFAULTS['gps_tolerance_meters'], 'gps_tolerance_meters'),
            backdateGraceHours: self::clampInt($raw['backdate_grace_hours'] ?? self::DEFAULTS['backdate_grace_hours'], 'backdate_grace_hours'),
            biocontrolProtectionDays: self::clampInt($raw['biocontrol_protection_days'] ?? self::DEFAULTS['biocontrol_protection_days'], 'biocontrol_protection_days'),
            doseUpperRatioAlert: self::clampFloat($raw['dose_upper_ratio_alert'] ?? self::DEFAULTS['dose_upper_ratio_alert'], 'dose_upper_ratio_alert'),
            doseLowerRatioAlert: self::clampFloat($raw['dose_lower_ratio_alert'] ?? self::DEFAULTS['dose_lower_ratio_alert'], 'dose_lower_ratio_alert'),
            burstLogCountThreshold: self::clampInt($raw['burst_log_count_threshold'] ?? self::DEFAULTS['burst_log_count_threshold'], 'burst_log_count_threshold'),
            burstLogWindowMinutes: self::clampInt($raw['burst_log_window_minutes'] ?? self::DEFAULTS['burst_log_window_minutes'], 'burst_log_window_minutes'),
            forceSprayingYellowLane: array_key_exists('force_spraying_yellow_lane', $raw)
                ? filter_var($raw['force_spraying_yellow_lane'], FILTER_VALIDATE_BOOLEAN)
                : (bool) self::DEFAULTS['force_spraying_yellow_lane'],
            batchVerifyMaxSize: self::clampInt($raw['batch_verify_max_size'] ?? self::DEFAULTS['batch_verify_max_size'], 'batch_verify_max_size'),
            batchSpotCheckPercent: self::clampInt($raw['batch_spot_check_percent'] ?? self::DEFAULTS['batch_spot_check_percent'], 'batch_spot_check_percent'),
        );
    }

    /**
     * Strictly validate incoming user input against safety bounds (throws 422 on out-of-range).
     */
    public static function validateAndMerge(array $current, array $incoming): array
    {
        foreach (self::BOUNDS as $key => $range) {
            if (!array_key_exists($key, $incoming) || $incoming[$key] === null) {
                continue;
            }
            if (!is_numeric($incoming[$key])) {
                throw new DomainException("Tham số [{$key}] phải là giá trị số hợp lệ.", 'ERR_INVALID_ICS_POLICY', null, 422);
            }
            $val = (float) $incoming[$key];
            if ($val < $range['min'] || $val > $range['max']) {
                throw new DomainException(
                    "Tham số quy chế [{$key}] ({$val}) nằm ngoài biên an toàn cho phép [{$range['min']} – {$range['max']}].",
                    'ERR_ICS_POLICY_OUT_OF_BOUNDS',
                    null,
                    422
                );
            }
        }

        // Prevent clients from attempting to disable locked legal/system invariants
        foreach (array_keys(self::LOCKED_INVARIANTS) as $lockedKey) {
            if (array_key_exists($lockedKey, $incoming) && filter_var($incoming[$lockedKey], FILTER_VALIDATE_BOOLEAN) === false) {
                throw new DomainException(
                    "Không được phép tắt chốt chặn bắt buộc [{$lockedKey}] theo quy định pháp luật và chuẩn ICS.",
                    'ERR_CANNOT_DISABLE_LOCKED_INVARIANT',
                    null,
                    422
                );
            }
        }

        return self::fromArray(array_merge($current, $incoming))->toArray();
    }

    public function toArray(): array
    {
        return [
            'gps_tolerance_meters' => $this->gpsToleranceMeters,
            'backdate_grace_hours' => $this->backdateGraceHours,
            'biocontrol_protection_days' => $this->biocontrolProtectionDays,
            'dose_upper_ratio_alert' => $this->doseUpperRatioAlert,
            'dose_lower_ratio_alert' => $this->doseLowerRatioAlert,
            'burst_log_count_threshold' => $this->burstLogCountThreshold,
            'burst_log_window_minutes' => $this->burstLogWindowMinutes,
            'force_spraying_yellow_lane' => $this->forceSprayingYellowLane,
            'batch_verify_max_size' => $this->batchVerifyMaxSize,
            'batch_spot_check_percent' => $this->batchSpotCheckPercent,
            'bounds' => self::BOUNDS,
            'locked_invariants' => self::LOCKED_INVARIANTS,
        ];
    }

    private static function clampInt(mixed $value, string $key): int
    {
        $val = (int) round((float) $value);
        $min = (int) self::BOUNDS[$key]['min'];
        $max = (int) self::BOUNDS[$key]['max'];

        return max($min, min($max, $val));
    }

    private static function clampFloat(mixed $value, string $key): float
    {
        $val = (float) $value;
        $min = (float) self::BOUNDS[$key]['min'];
        $max = (float) self::BOUNDS[$key]['max'];

        return round(max($min, min($max, $val)), 2);
    }
}
