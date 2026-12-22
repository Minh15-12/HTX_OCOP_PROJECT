<?php

namespace Modules\Agriculture\Application\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\Schema;
use Modules\Agriculture\Domain\Enums\CompatibilitySeverity;
use Modules\Agriculture\Domain\ValueObjects\IcsPolicyConfig;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;

/**
 * Automated ICS Pre-check Scorer (v2) that evaluates field logs across 4 honest states
 * (PASS / WARN / FAIL / UNVERIFIABLE), classifies into GREEN / YELLOW / RED advisory lanes
 * using cooperative-configurable thresholds, computes recommendation confidence, and emits
 * structured metrics for visual diagnostic diffing.
 */
class FarmingLogPrecheckService
{
    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    public function evaluate(
        FarmingLogModel $log,
        IcsPolicyConfig $policy,
        array $context = []
    ): array {
        $checks = [];
        $flags = [];
        $hasFail = false;
        $hasWarn = false;
        $unverifiableCount = 0;

        $actUpper = strtoupper((string) $log->activity_type);
        $isChemicalActivity = in_array($actUpper, ['SPRAYING', 'PHUN_THUOC', 'PEST_CONTROL', 'FERTILIZING', 'FERTILIZATION'], true);
        $isSprayingActivity = in_array($actUpper, ['SPRAYING', 'PHUN_THUOC', 'PEST_CONTROL'], true);

        // 1. GPS Geofencing Check (4-state with configurable Yellow vs Red escalation)
        $gpsCheck = $this->evaluateGpsBoundary($log, $policy, $isSprayingActivity);
        $checks[] = $gpsCheck;
        if ($gpsCheck['status'] === 'FAIL') {
            $flags[] = $gpsCheck['flag'] ?? 'Vi phạm GPS thực địa';
            $hasFail = true;
        } elseif ($gpsCheck['status'] === 'WARN') {
            $flags[] = $gpsCheck['flag'] ?? 'GPS lệch vùng rìa';
            $hasWarn = true;
        } elseif ($gpsCheck['status'] === 'UNVERIFIABLE') {
            $unverifiableCount++;
        }

        // 2. Grace Period / 3-Point Timestamp & Offline Sync Check
        $timeCheck = $this->evaluateTimestampGrace($log, $policy);
        $checks[] = $timeCheck;
        if ($timeCheck['status'] === 'FAIL') {
            $flags[] = $timeCheck['flag'] ?? "Ghi trễ >{$policy->backdateRedEscalationHours}h";
            $hasFail = true;
        } elseif ($timeCheck['status'] === 'WARN') {
            $flags[] = $timeCheck['flag'] ?? 'Nộp trễ / Đồng bộ Offline';
            $hasWarn = true;
        }

        // 3. Photo Evidence, SHA-256 Exact Duplicate, dHash Near-Duplicate & EXIF Capture Date
        $photoCheck = $this->evaluatePhotoEvidence($log, $policy, $isSprayingActivity, $context);
        $checks[] = $photoCheck;
        if ($photoCheck['status'] === 'FAIL') {
            $flags[] = $photoCheck['flag'] ?? 'Lỗi ảnh chứng cứ';
            $hasFail = true;
        } elseif ($photoCheck['status'] === 'WARN') {
            $flags[] = $photoCheck['flag'] ?? 'Ảnh nghi vấn tương đồng / lệch EXIF';
            $hasWarn = true;
        } elseif ($photoCheck['status'] === 'UNVERIFIABLE') {
            $unverifiableCount++;
        }

        // 4. Agrochemical & Tank-Mix Compatibility Check
        $compatSeverity = CompatibilitySeverity::fromString($log->compatibility_status ?? 'SAFE');
        $warnings = is_array($log->compatibility_warnings) ? $log->compatibility_warnings : [];

        if ($compatSeverity === CompatibilitySeverity::PROHIBITED || $compatSeverity === CompatibilitySeverity::CRITICAL_CONFLICT) {
            $checks[] = [
                'code' => 'banned_and_compatibility',
                'label' => 'Tương thích phối trộn & Hoạt chất hợp chuẩn',
                'status' => 'FAIL',
                'detail' => 'Ghi nhận xung đột nghiêm trọng / hoạt chất hạn chế ('.count($warnings).' cảnh báo).',
                'metrics' => [
                    'type' => 'compatibility',
                    'severity' => $compatSeverity->value,
                    'warning_count' => count($warnings),
                ],
            ];
            $flags[] = 'Xung đột bình phun mức ĐỎ';
            $hasFail = true;
        } elseif ($compatSeverity === CompatibilitySeverity::CAUTION) {
            $checks[] = [
                'code' => 'banned_and_compatibility',
                'label' => 'Tương thích phối trộn & Hoạt chất hợp chuẩn',
                'status' => 'WARN',
                'detail' => 'Có '.count($warnings).' cảnh báo lưu ý pha trộn / luân phiên hoạt chất (W-A-L-E-S).',
                'metrics' => [
                    'type' => 'compatibility',
                    'severity' => $compatSeverity->value,
                    'warning_count' => count($warnings),
                ],
            ];
            $flags[] = 'Cảnh báo pha trộn CAUTION';
            $hasWarn = true;
        } else {
            $checks[] = [
                'code' => 'banned_and_compatibility',
                'label' => 'Tương thích phối trộn & Hoạt chất hợp chuẩn',
                'status' => 'PASS',
                'detail' => 'Không phát hiện hoạt chất cấm hay xung đột phối trộn.',
                'metrics' => [
                    'type' => 'compatibility',
                    'severity' => $compatSeverity->value,
                    'warning_count' => 0,
                ],
            ];
        }

        // 5. PHI & Harvest Schedule Conflict
        $phiCheck = $this->evaluatePhiAndHarvestConflict($log, $context);
        $checks[] = $phiCheck;
        if ($phiCheck['status'] === 'FAIL') {
            $flags[] = 'Xung đột ngày cách ly PHI - Thu hoạch';
            $hasFail = true;
        } elseif ($phiCheck['status'] === 'WARN') {
            $flags[] = 'Ngày an toàn PHI sát lịch thu hoạch';
            $hasWarn = true;
        } elseif ($phiCheck['status'] === 'UNVERIFIABLE') {
            $unverifiableCount++;
        }

        // 6. Material Identity & External Purchase Check
        $hasUnknownMaterial = (bool) ($context['has_unknown_material'] ?? false);
        $isExternalPurchase = (bool) $log->is_external_purchase;
        if ($log->relationLoaded('items')) {
            foreach ($log->items as $item) {
                if ($item->is_external_purchase) {
                    $isExternalPurchase = true;
                }
                if ($item->is_unknown_material) {
                    $hasUnknownMaterial = true;
                }
            }
        }

        if ($hasUnknownMaterial || $isExternalPurchase) {
            $reason = [];
            if ($isExternalPurchase) {
                $reason[] = 'Vật tư nông dân tự mua ngoài HTX';
            }
            if ($hasUnknownMaterial) {
                $reason[] = 'Thuốc/vật tư mới chưa chuẩn hóa danh mục HTX';
            }
            $checks[] = [
                'code' => 'material_identity',
                'label' => 'Nguồn gốc vật tư & Danh mục chuẩn',
                'status' => 'WARN',
                'detail' => implode('; ', $reason).'. Cần Kỹ sư ICS đối chiếu bao bì & chuẩn hóa.',
            ];
            $flags[] = $hasUnknownMaterial ? 'Thuốc ngoài danh mục (cần chuẩn hóa)' : 'Vật tư mua ngoài HTX';
            $hasWarn = true;
        } else {
            $checks[] = [
                'code' => 'material_identity',
                'label' => 'Nguồn gốc vật tư & Danh mục chuẩn',
                'status' => 'PASS',
                'detail' => $isChemicalActivity ? 'Vật tư khớp hoàn toàn danh mục chuẩn của HTX.' : 'Không sử dụng vật tư hóa học.',
            ];
        }

        // 7. Dosage Sanity Check (Overdose & Underdose using configurable HTX ratios)
        $dosageCheck = $this->evaluateDosageSanity($log, $policy, $isChemicalActivity, $context['dose_metrics'] ?? []);
        $checks[] = $dosageCheck;
        if ($dosageCheck['status'] === 'FAIL') {
            $flags[] = $dosageCheck['flag'] ?? 'Vượt liều phun nghiêm trọng';
            $hasFail = true;
        } elseif ($dosageCheck['status'] === 'WARN') {
            $flags[] = $dosageCheck['flag'] ?? 'Liều lượng lệch định mức nhãn';
            $hasWarn = true;
        } elseif ($dosageCheck['status'] === 'UNVERIFIABLE') {
            $unverifiableCount++;
        }

        // 8. Stock Quota / Material Issue Reconciliation (BR-FARM-004, with unit normalization)
        $quotaCheck = $this->evaluateStockQuota($log, $policy, $isExternalPurchase);
        $checks[] = $quotaCheck;
        if ($quotaCheck['status'] === 'FAIL') {
            $flags[] = 'Vượt mức xuất kho nghiêm trọng';
            $hasFail = true;
        } elseif ($quotaCheck['status'] === 'WARN') {
            $flags[] = 'Sai lệch định mức xuất kho';
            $hasWarn = true;
        } elseif ($quotaCheck['status'] === 'UNVERIFIABLE') {
            $unverifiableCount++;
        }

        // 9. Submission Burst / Spam Frequency Check
        $burstCheck = $this->evaluateSubmissionBurst($log, $policy);
        $checks[] = $burstCheck;
        if ($burstCheck['status'] === 'WARN') {
            $flags[] = 'Tần suất gửi nhật ký bất thường';
            $hasWarn = true;
        }

        // Policy Override: SPRAYING Yellow Lane enforcement (does not deduct farmer technical score)
        if ($isSprayingActivity && $policy->forceSprayingYellowLane) {
            $checks[] = [
                'code' => 'policy_spraying_review',
                'label' => 'Quy chế hậu kiểm phun thuốc HTX',
                'status' => 'WARN',
                'is_policy_gate' => true,
                'detail' => 'Quy chế HTX yêu cầu mọi nhật ký phun thuốc BVTV đều rà soát kỹ ở Luồng Vàng (không trừ điểm kỹ thuật).',
            ];
            if (!$hasFail) {
                $flags[] = 'Phun thuốc BVTV (Quy chế HTX)';
            }
            $hasWarn = true;
        }

        $tier = $hasFail ? 'RED' : ($hasWarn ? 'YELLOW' : 'GREEN');

        $score = 100;
        foreach ($checks as $chk) {
            if (!empty($chk['is_policy_gate'])) {
                continue;
            }
            if ($chk['status'] === 'FAIL') {
                $score -= 35;
            } elseif ($chk['status'] === 'WARN') {
                $score -= 15;
            }
        }
        $score = max(0, min(100, $score));

        $confidenceLevel = 'HIGH';
        if ($unverifiableCount >= 4) {
            $confidenceLevel = 'LOW';
        } elseif ($unverifiableCount >= 2 || ($isSprayingActivity && $unverifiableCount >= 1)) {
            $confidenceLevel = 'MEDIUM';
        }

        return [
            'ics_risk_tier' => $tier,
            'score' => $score,
            'confidence_level' => $confidenceLevel,
            'unverifiable_count' => $unverifiableCount,
            'checks' => array_map(static function (array $chk): array {
                unset($chk['flag']);

                return $chk;
            }, $checks),
            'summary_flags' => array_values(array_unique($flags)),
            'evaluated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function evaluateGpsBoundary(FarmingLogModel $log, IcsPolicyConfig $policy, bool $isSprayingActivity): array
    {
        $gpsDist = $log->gps_distance_to_edge_meters !== null ? (float) $log->gps_distance_to_edge_meters : null;
        $hasCoords = $log->gps_latitude !== null && $log->gps_longitude !== null;

        if ($isSprayingActivity && !$hasCoords) {
            return [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'FAIL',
                'flag' => 'Thiếu GPS thực địa',
                'detail' => 'Thiếu tọa độ GPS cho hoạt động phun thuốc BVTV.',
                'metrics' => [
                    'type' => 'gps',
                    'actual_m' => null,
                    'tolerance_m' => $policy->gpsToleranceMeters,
                    'red_m' => $policy->gpsRedEscalationMeters,
                    'missing_coords' => true,
                ],
            ];
        }

        if ($gpsDist === null) {
            return [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'UNVERIFIABLE',
                'detail' => $hasCoords
                    ? 'Thửa đất chưa có ranh giới đa giác GIS để máy tự đối chiếu khoảng cách.'
                    : 'Tác vụ không gửi tọa độ GPS thực địa (chỉ kiểm chứng được bằng ảnh hiện trường).',
                'metrics' => [
                    'type' => 'gps',
                    'actual_m' => null,
                    'tolerance_m' => $policy->gpsToleranceMeters,
                    'red_m' => $policy->gpsRedEscalationMeters,
                    'missing_coords' => !$hasCoords,
                ],
            ];
        }

        if ($gpsDist > $policy->gpsRedEscalationMeters) {
            return [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'FAIL',
                'flag' => sprintf('GPS lệch %.0fm (>%.0fm)', $gpsDist, $policy->gpsRedEscalationMeters),
                'detail' => sprintf(
                    'Vị trí đứng cách mép thửa %.1fm — vượt ngưỡng nghiêm trọng %.0fm (Luồng Đỏ).',
                    $gpsDist,
                    $policy->gpsRedEscalationMeters
                ),
                'metrics' => [
                    'type' => 'gps',
                    'actual_m' => round($gpsDist, 1),
                    'tolerance_m' => $policy->gpsToleranceMeters,
                    'red_m' => $policy->gpsRedEscalationMeters,
                ],
            ];
        }

        if ($gpsDist > $policy->gpsToleranceMeters) {
            return [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'WARN',
                'flag' => sprintf('GPS lệch vùng rìa %.0fm', $gpsDist),
                'detail' => sprintf(
                    'Vị trí cách mép thửa %.1fm (vượt chuẩn %.0fm, trong vùng cảnh báo <= %.0fm).',
                    $gpsDist,
                    $policy->gpsToleranceMeters,
                    $policy->gpsRedEscalationMeters
                ),
                'metrics' => [
                    'type' => 'gps',
                    'actual_m' => round($gpsDist, 1),
                    'tolerance_m' => $policy->gpsToleranceMeters,
                    'red_m' => $policy->gpsRedEscalationMeters,
                ],
            ];
        }

        return [
            'code' => 'gps_boundary',
            'label' => 'Định vị GPS tại ranh giới thửa đất',
            'status' => 'PASS',
            'detail' => sprintf('Trong phạm vi cho phép (cách ranh %.1fm <= %.0fm).', $gpsDist, $policy->gpsToleranceMeters),
            'metrics' => [
                'type' => 'gps',
                'actual_m' => round($gpsDist, 1),
                'tolerance_m' => $policy->gpsToleranceMeters,
                'red_m' => $policy->gpsRedEscalationMeters,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function evaluateTimestampGrace(FarmingLogModel $log, IcsPolicyConfig $policy): array
    {
        $actDateStr = $log->activity_date ? Carbon::parse($log->activity_date)->toDateString() : now()->toDateString();
        $actEnd = Carbon::parse($actDateStr)->endOfDay();
        $submittedAt = $log->created_at ? Carbon::parse($log->created_at) : now();
        $capturedAt = $log->client_captured_at ? Carbon::parse($log->client_captured_at) : null;

        $serverDelayHours = max(0.0, round($actEnd->diffInMinutes($submittedAt, false) / 60.0, 1));
        $captureDelayHours = $capturedAt ? max(0.0, round($actEnd->diffInMinutes($capturedAt, false) / 60.0, 1)) : null;

        $isOfflineDelayedSync = $capturedAt !== null
            && $captureDelayHours <= $policy->backdateGraceHours
            && $serverDelayHours > $policy->backdateGraceHours;

        $metrics = [
            'type' => 'timeline',
            'activity_date' => $actDateStr,
            'client_captured_at' => $capturedAt?->toIso8601String(),
            'submitted_at' => $submittedAt->toIso8601String(),
            'delay_hours' => $serverDelayHours,
            'capture_delay_hours' => $captureDelayHours,
            'grace_hours' => $policy->backdateGraceHours,
            'red_hours' => $policy->backdateRedEscalationHours,
            'is_offline_delayed_sync' => $isOfflineDelayedSync,
        ];

        if ($isOfflineDelayedSync) {
            return [
                'code' => 'timestamp_grace',
                'label' => "Thời hạn ghi nhật ký (<= {$policy->backdateGraceHours}h)",
                'status' => 'WARN',
                'flag' => 'Đồng bộ Offline trễ mạng',
                'detail' => sprintf(
                    'Đã lưu tại ruộng đúng hạn (trễ %.0fh), đồng bộ lên máy chủ sau %.0fh do mất sóng.',
                    $captureDelayHours ?? 0,
                    $serverDelayHours
                ),
                'metrics' => $metrics,
            ];
        }

        if ($serverDelayHours > $policy->backdateRedEscalationHours) {
            return [
                'code' => 'timestamp_grace',
                'label' => "Thời hạn ghi nhật ký (<= {$policy->backdateGraceHours}h)",
                'status' => 'FAIL',
                'flag' => "Ghi lùi >{$policy->backdateRedEscalationHours}h",
                'detail' => sprintf(
                    'Nhật ký ghi lùi %.0f giờ — vượt ngưỡng nghiêm trọng %d giờ của HTX.',
                    $serverDelayHours,
                    $policy->backdateRedEscalationHours
                ),
                'metrics' => $metrics,
            ];
        }

        if ($serverDelayHours > $policy->backdateGraceHours || (bool) $log->is_backdated) {
            $reportedHours = $serverDelayHours > 0 ? $serverDelayHours : $policy->backdateGraceHours;

            return [
                'code' => 'timestamp_grace',
                'label' => "Thời hạn ghi nhật ký (<= {$policy->backdateGraceHours}h)",
                'status' => 'WARN',
                'flag' => "Ghi trễ >{$policy->backdateGraceHours}h",
                'detail' => sprintf(
                    'Nhật ký nộp sau cuối ngày làm %.0f giờ (vượt ân hạn %dh, dưới ngưỡng Đỏ %dh).',
                    $reportedHours,
                    $policy->backdateGraceHours,
                    $policy->backdateRedEscalationHours
                ),
                'metrics' => $metrics,
            ];
        }

        return [
            'code' => 'timestamp_grace',
            'label' => "Thời hạn ghi nhật ký (<= {$policy->backdateGraceHours}h)",
            'status' => 'PASS',
            'detail' => "Nộp đúng hạn trong khung {$policy->backdateGraceHours} giờ.",
            'metrics' => $metrics,
        ];
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    private function evaluatePhotoEvidence(
        FarmingLogModel $log,
        IcsPolicyConfig $policy,
        bool $isSprayingActivity,
        array $context
    ): array {
        $duplicateHashes = $context['duplicate_hashes'] ?? [];
        $nearDuplicates = $context['near_duplicate_hashes'] ?? [];

        if (empty($duplicateHashes) && $log->relationLoaded('attachments')) {
            foreach ($log->attachments as $att) {
                if ($att->is_duplicate_hash) {
                    $duplicateHashes[] = [
                        'sha256_hash' => $att->sha256_hash,
                        'duplicate_of_log_id' => $att->duplicate_of_log_id,
                    ];
                } elseif (!empty($att->is_near_duplicate_phash)) {
                    $nearDuplicates[] = [
                        'dhash_64' => $att->dhash_64,
                        'hamming_distance' => $att->phash_hamming_distance,
                        'similarity_percent' => $att->phash_hamming_distance !== null
                            ? round((1 - ($att->phash_hamming_distance / 64)) * 100, 1)
                            : null,
                        'duplicate_of_log_id' => $att->duplicate_of_log_id,
                    ];
                }
            }
        }

        $attachmentCount = (int) ($context['attachment_count']
            ?? ($log->relationLoaded('attachments') && $log->attachments->isNotEmpty()
                ? $log->attachments->count()
                : (is_array($log->attachment_reference) ? count($log->attachment_reference) : 0)));

        if (!empty($duplicateHashes)) {
            return [
                'code' => 'photo_evidence',
                'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256 / dHash',
                'status' => 'FAIL',
                'flag' => 'Ảnh trùng lặp Hash SHA-256',
                'detail' => 'Phát hiện '.count($duplicateHashes).' ảnh trùng khít mã băm SHA-256 với nhật ký khác trong HTX.',
                'metrics' => [
                    'type' => 'photo_duplicate',
                    'match_type' => 'SHA256',
                    'attachment_count' => $attachmentCount,
                    'duplicate_of_log_id' => $duplicateHashes[0]['duplicate_of_log_id'] ?? null,
                    'original_activity_date' => $duplicateHashes[0]['original_activity_date'] ?? null,
                ],
            ];
        }

        if (($isSprayingActivity || (bool) $log->is_external_purchase) && $attachmentCount === 0) {
            return [
                'code' => 'photo_evidence',
                'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256 / dHash',
                'status' => 'FAIL',
                'flag' => 'Thiếu ảnh hiện trường',
                'detail' => 'Thiếu ảnh chứng cứ hiện trường / nhãn bao bì cho tác vụ bắt buộc (BR-FARM-003).',
                'metrics' => [
                    'type' => 'photo_missing',
                    'attachment_count' => 0,
                ],
            ];
        }

        if (!empty($nearDuplicates)) {
            $firstNear = $nearDuplicates[0];

            return [
                'code' => 'photo_evidence',
                'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256 / dHash',
                'status' => 'WARN',
                'flag' => 'Ảnh tương đồng cao (dHash)',
                'detail' => sprintf(
                    'Phát hiện ảnh có độ tương đồng %.1f%% (khoảng cách %d/%d bit) với nhật ký khác.',
                    (float) ($firstNear['similarity_percent'] ?? 95),
                    (int) ($firstNear['hamming_distance'] ?? 0),
                    $policy->phashHammingWarnThreshold
                ),
                'metrics' => [
                    'type' => 'photo_duplicate',
                    'match_type' => 'DHASH',
                    'attachment_count' => $attachmentCount,
                    'duplicate_of_log_id' => $firstNear['duplicate_of_log_id'] ?? null,
                    'similarity_percent' => $firstNear['similarity_percent'] ?? null,
                    'hamming_distance' => $firstNear['hamming_distance'] ?? null,
                    'original_activity_date' => $firstNear['original_activity_date'] ?? null,
                ],
            ];
        }

        if ($log->relationLoaded('attachments') && $log->activity_date) {
            $actDate = Carbon::parse($log->activity_date)->startOfDay();
            foreach ($log->attachments as $att) {
                if (!empty($att->exif_captured_at)) {
                    $exifDate = Carbon::parse($att->exif_captured_at);
                    $daysDiff = abs($actDate->diffInDays($exifDate->copy()->startOfDay()));
                    if ($daysDiff > 3) {
                        return [
                            'code' => 'photo_evidence',
                            'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256 / dHash',
                            'status' => 'WARN',
                            'flag' => 'Ngày chụp EXIF lệch ngày làm',
                            'detail' => sprintf(
                                'Metadata EXIF ảnh ghi chụp ngày %s (lệch %d ngày so với ngày thực hiện %s).',
                                $exifDate->format('d/m/Y'),
                                $daysDiff,
                                $actDate->format('d/m/Y')
                            ),
                            'metrics' => [
                                'type' => 'photo_exif',
                                'attachment_count' => $attachmentCount,
                                'exif_captured_at' => $exifDate->toIso8601String(),
                                'activity_date' => $actDate->toDateString(),
                                'days_diff' => $daysDiff,
                            ],
                        ];
                    }
                }
            }
        }

        return [
            'code' => 'photo_evidence',
            'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256 / dHash',
            'status' => 'PASS',
            'detail' => $attachmentCount > 0 ? "Đủ {$attachmentCount} ảnh hợp lệ, không trùng lặp." : 'Không yêu cầu ảnh cho công việc này.',
            'metrics' => [
                'type' => 'photo_ok',
                'attachment_count' => $attachmentCount,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    private function evaluatePhiAndHarvestConflict(FarmingLogModel $log, array $context): array
    {
        $harvestConflict = $context['harvest_conflict_warning'] ?? null;
        if (!empty($harvestConflict)) {
            return [
                'code' => 'phi_and_harvest_conflict',
                'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
                'status' => 'FAIL',
                'detail' => (string) $harvestConflict,
                'metrics' => ['type' => 'phi', 'phi_days' => (int) ($log->phi_days ?? 0)],
            ];
        }

        $phiDays = (int) ($log->phi_days ?? 0);
        if ($phiDays > 0 && $log->activity_date && Schema::hasTable('crop_season_plots')) {
            $seasonPlot = CropSeasonPlotModel::where('plot_id', $log->plot_id)
                ->where('crop_season_id', $log->crop_season_id)
                ->first();

            if (!$seasonPlot || !$seasonPlot->expected_harvest_start) {
                return [
                    'code' => 'phi_and_harvest_conflict',
                    'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
                    'status' => 'UNVERIFIABLE',
                    'detail' => "PHI {$phiDays} ngày đã ghi nhận, nhưng thửa đất chưa khai báo lịch dự kiến thu hoạch để đối chiếu chéo.",
                    'metrics' => ['type' => 'phi', 'phi_days' => $phiDays, 'has_schedule' => false],
                ];
            }

            $safeDate = Carbon::parse($log->activity_date)->addDays($phiDays);
            $harvestStart = Carbon::parse($seasonPlot->expected_harvest_start);
            $bufferDays = $safeDate->diffInDays($harvestStart, false);

            if ($bufferDays < 0) {
                return [
                    'code' => 'phi_and_harvest_conflict',
                    'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
                    'status' => 'FAIL',
                    'detail' => "Ngày an toàn PHI ({$safeDate->format('d/m/Y')}) trễ hơn ngày dự kiến thu hoạch ({$harvestStart->format('d/m/Y')}).",
                    'metrics' => ['type' => 'phi', 'phi_days' => $phiDays, 'buffer_days' => $bufferDays],
                ];
            }

            if ($bufferDays <= 2) {
                return [
                    'code' => 'phi_and_harvest_conflict',
                    'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
                    'status' => 'WARN',
                    'detail' => "Ngày an toàn PHI ({$safeDate->format('d/m/Y')}) sát ngày dự kiến thu hoạch ({$harvestStart->format('d/m/Y')}, dư {$bufferDays} ngày).",
                    'metrics' => ['type' => 'phi', 'phi_days' => $phiDays, 'buffer_days' => $bufferDays],
                ];
            }
        }

        return [
            'code' => 'phi_and_harvest_conflict',
            'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
            'status' => 'PASS',
            'detail' => $phiDays > 0
                ? "PHI {$phiDays} ngày nằm trong ngưỡng an toàn lịch thu hoạch."
                : 'Không phát sinh ràng buộc cách ly PHI.',
            'metrics' => ['type' => 'phi', 'phi_days' => $phiDays],
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $doseMetrics
     * @return array<string, mixed>
     */
    private function evaluateDosageSanity(
        FarmingLogModel $log,
        IcsPolicyConfig $policy,
        bool $isChemicalActivity,
        array $doseMetrics
    ): array {
        if (!$isChemicalActivity) {
            return [
                'code' => 'dosage_sanity',
                'label' => 'Định mức liều lượng theo diện tích thửa',
                'status' => 'PASS',
                'detail' => 'Công việc không sử dụng phân/thuốc định mức theo diện tích.',
            ];
        }

        if (empty($doseMetrics)) {
            $hasMaterials = ($log->relationLoaded('items') && $log->items->isNotEmpty()) || $log->material_id || $log->material_name;
            if (!$hasMaterials) {
                return [
                    'code' => 'dosage_sanity',
                    'label' => 'Định mức liều lượng theo diện tích thửa',
                    'status' => 'PASS',
                    'detail' => 'Không phát sinh vật tư định mức.',
                ];
            }

            return [
                'code' => 'dosage_sanity',
                'label' => 'Định mức liều lượng theo diện tích thửa',
                'status' => 'UNVERIFIABLE',
                'detail' => 'Vật tư hoặc thửa đất chưa đủ thông số liều khuyến cáo chuẩn/ha để tự kiểm định.',
            ];
        }

        $worstFail = null;
        $worstWarn = null;

        foreach ($doseMetrics as $dm) {
            $maxRatio = (float) ($dm['max_ratio'] ?? 1.0);
            $minRatio = $dm['min_ratio'] !== null ? (float) $dm['min_ratio'] : null;

            if ($maxRatio > $policy->doseUpperRatioAlert) {
                $worstFail = $dm;
                break;
            }
            if ($maxRatio > $policy->doseWarnRatioAlert) {
                $worstWarn = $worstWarn ?: array_merge($dm, ['reason_kind' => 'OVER']);
            } elseif ($minRatio !== null && $minRatio < $policy->doseLowerRatioAlert) {
                $worstWarn = $worstWarn ?: array_merge($dm, ['reason_kind' => 'UNDER']);
            }
        }

        $metricsPayload = [
            'type' => 'dosage',
            'items' => $doseMetrics,
            'lower_ratio' => $policy->doseLowerRatioAlert,
            'warn_ratio' => $policy->doseWarnRatioAlert,
            'upper_ratio' => $policy->doseUpperRatioAlert,
        ];

        if ($worstFail !== null) {
            return [
                'code' => 'dosage_sanity',
                'label' => 'Định mức liều lượng theo diện tích thửa',
                'status' => 'FAIL',
                'flag' => sprintf('Vượt liều %.1fx (%s)', $worstFail['max_ratio'], $worstFail['material_name']),
                'detail' => sprintf(
                    "'%s' đạt %.1f %s (gấp %.2fx mức tối đa %.1f %s, vượt ngưỡng Đỏ %.1fx).",
                    $worstFail['material_name'],
                    $worstFail['implied_rate_per_ha'],
                    $worstFail['dose_unit'],
                    $worstFail['max_ratio'],
                    $worstFail['recommended_max'],
                    $worstFail['dose_unit'],
                    $policy->doseUpperRatioAlert
                ),
                'metrics' => $metricsPayload,
            ];
        }

        if ($worstWarn !== null) {
            $isUnder = ($worstWarn['reason_kind'] ?? 'OVER') === 'UNDER';

            return [
                'code' => 'dosage_sanity',
                'label' => 'Định mức liều lượng theo diện tích thửa',
                'status' => 'WARN',
                'flag' => $isUnder ? 'Phun dưới liều tối thiểu' : 'Liều lượng vượt nhẹ khuyến cáo',
                'detail' => $isUnder
                    ? sprintf(
                        "'%s' chỉ đạt %.1f %s (< %.1fx mức tối thiểu %.1f %s — kiểm tra lại số bình/đơn vị).",
                        $worstWarn['material_name'],
                        $worstWarn['implied_rate_per_ha'],
                        $worstWarn['dose_unit'],
                        $policy->doseLowerRatioAlert,
                        $worstWarn['recommended_min'],
                        $worstWarn['dose_unit']
                    )
                    : sprintf(
                        "'%s' đạt %.1f %s (gấp %.2fx mức tối đa %.1f %s — lưu ý kiểm tra đơn vị).",
                        $worstWarn['material_name'],
                        $worstWarn['implied_rate_per_ha'],
                        $worstWarn['dose_unit'],
                        $worstWarn['max_ratio'],
                        $worstWarn['recommended_max'],
                        $worstWarn['dose_unit']
                    ),
                'metrics' => $metricsPayload,
            ];
        }

        return [
            'code' => 'dosage_sanity',
            'label' => 'Định mức liều lượng theo diện tích thửa',
            'status' => 'PASS',
            'detail' => 'Liều lượng ước tính theo diện tích thửa nằm trong dải khuyến cáo chuẩn.',
            'metrics' => $metricsPayload,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function evaluateStockQuota(FarmingLogModel $log, IcsPolicyConfig $policy, bool $isExternalPurchase): array
    {
        if (!Schema::hasTable('stock_issues') || !Schema::hasTable('stock_issue_lines')) {
            return [
                'code' => 'stock_quota_reconciliation',
                'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                'status' => 'PASS',
                'detail' => 'Hợp lệ.',
            ];
        }

        $materialIds = collect();
        if ($log->material_id && !$isExternalPurchase) {
            $materialIds->push($log->material_id);
        }
        if ($log->relationLoaded('items')) {
            foreach ($log->items as $item) {
                $itemExternal = (bool) ($item->is_external_purchase ?? $isExternalPurchase);
                if ($item->material_id && !$itemExternal) {
                    $materialIds->push($item->material_id);
                }
            }
        }
        $materialIds = $materialIds->unique()->values();

        if ($materialIds->isEmpty()) {
            return [
                'code' => 'stock_quota_reconciliation',
                'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                'status' => 'PASS',
                'detail' => $isExternalPurchase ? 'Vật tư tự túc bên ngoài (không đối trừ kho HTX).' : 'Không tiêu hao vật tư từ kho HTX.',
            ];
        }

        $seasonHasIssues = StockIssueModel::where('crop_season_id', $log->crop_season_id)
            ->whereIn('status', ['APPROVED', 'ISSUED'])
            ->exists();

        $lastCleanMetric = null;

        foreach ($materialIds as $matId) {
            $issueLines = StockIssueLineModel::with('material')
                ->where('material_id', $matId)
                ->whereHas('stockIssue', function ($q) use ($log) {
                    $q->where('crop_season_id', $log->crop_season_id)
                        ->whereIn('status', ['APPROVED', 'ISSUED']);
                })
                ->get();

            if ($issueLines->isEmpty()) {
                if ($seasonHasIssues) {
                    return [
                        'code' => 'stock_quota_reconciliation',
                        'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                        'status' => 'WARN',
                        'detail' => 'Vật tư thuộc kho HTX nhưng chưa ghi nhận phiếu xuất kho trong mùa vụ này.',
                    ];
                }

                continue;
            }

            $issuedNorm = 0.0;
            $baseFamily = null;
            $displayUnit = null;
            foreach ($issueLines as $line) {
                $unit = (string) ($line->unit ?? $line->material?->unit ?? $line->material?->usage_unit ?? '');
                [$normQty, $family, $dispUnit] = $this->normalizeQuantityUnit((float) $line->quantity, $unit);
                if ($baseFamily === null) {
                    $baseFamily = $family;
                    $displayUnit = $dispUnit;
                }
                if ($family === $baseFamily) {
                    $issuedNorm += $normQty;
                }
            }

            if ($issuedNorm <= 0) {
                continue;
            }

            $loggedItems = FarmingLogItemModel::where('material_id', $matId)
                ->whereHas('farmingLog', function ($q) use ($log) {
                    $q->where('crop_season_id', $log->crop_season_id)
                        ->whereNotIn('status', ['REJECTED', 'VOIDED']);
                })
                ->get();

            $loggedHeaders = FarmingLogModel::where('crop_season_id', $log->crop_season_id)
                ->where('material_id', $matId)
                ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                ->doesntHave('items')
                ->get();

            $totalLoggedNorm = 0.0;
            $incompatibleUnit = false;

            foreach ($loggedItems as $li) {
                [$normQty, $family] = $this->normalizeQuantityUnit((float) $li->quantity_applied, (string) $li->unit);
                if ($baseFamily !== 'RAW' && $family !== 'RAW' && $family !== $baseFamily) {
                    $incompatibleUnit = true;
                    break;
                }
                $totalLoggedNorm += $normQty;
            }

            if (!$incompatibleUnit) {
                foreach ($loggedHeaders as $lh) {
                    [$normQty, $family] = $this->normalizeQuantityUnit((float) $lh->quantity_applied, (string) $lh->unit);
                    if ($baseFamily !== 'RAW' && $family !== 'RAW' && $family !== $baseFamily) {
                        $incompatibleUnit = true;
                        break;
                    }
                    $totalLoggedNorm += $normQty;
                }
            }

            if ($incompatibleUnit) {
                return [
                    'code' => 'stock_quota_reconciliation',
                    'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                    'status' => 'UNVERIFIABLE',
                    'detail' => 'Đơn vị xuất kho và đơn vị phun thực địa khác hệ quy đổi (ví dụ Chai/Gói vs ml/g), cần Kỹ sư đối chiếu tay.',
                ];
            }

            $ratio = round($totalLoggedNorm / $issuedNorm, 2);
            $metric = [
                'type' => 'stock_quota',
                'issued_qty' => round($issuedNorm, 2),
                'logged_qty' => round($totalLoggedNorm, 2),
                'unit' => $displayUnit,
                'ratio' => $ratio,
                'warn_ratio' => $policy->doseWarnRatioAlert,
                'upper_ratio' => $policy->doseUpperRatioAlert,
            ];
            $lastCleanMetric = $metric;

            if ($totalLoggedNorm > ($issuedNorm * $policy->doseUpperRatioAlert)) {
                return [
                    'code' => 'stock_quota_reconciliation',
                    'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                    'status' => 'FAIL',
                    'detail' => sprintf(
                        'Lượng dùng lũy kế (%.1f %s) vượt %.1fx lượng đã xuất kho vụ mùa (%.1f %s).',
                        $totalLoggedNorm,
                        $displayUnit,
                        $policy->doseUpperRatioAlert,
                        $issuedNorm,
                        $displayUnit
                    ),
                    'metrics' => $metric,
                ];
            }

            if ($totalLoggedNorm > ($issuedNorm * $policy->doseWarnRatioAlert)) {
                return [
                    'code' => 'stock_quota_reconciliation',
                    'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                    'status' => 'WARN',
                    'detail' => sprintf(
                        'Lượng dùng lũy kế (%.1f %s) vượt %.0f%% so với phiếu xuất kho (%.1f %s).',
                        $totalLoggedNorm,
                        $displayUnit,
                        ($policy->doseWarnRatioAlert - 1) * 100,
                        $issuedNorm,
                        $displayUnit
                    ),
                    'metrics' => $metric,
                ];
            }
        }

        return [
            'code' => 'stock_quota_reconciliation',
            'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
            'status' => 'PASS',
            'detail' => 'Số lượng dùng (đã quy đổi chuẩn đơn vị) khớp với hạn mức phiếu xuất kho mùa vụ.',
            'metrics' => $lastCleanMetric,
        ];
    }

    /**
     * Normalize volume/mass units to base ml / g so 250 ml vs 2 Lít compares accurately.
     *
     * @return array{0: float, 1: string, 2: string}
     */
    public function normalizeQuantityUnit(float $qty, string $unit): array
    {
        $u = mb_strtolower(trim($unit));
        if (in_array($u, ['ml', 'cc'], true)) {
            return [$qty, 'VOL', 'ml'];
        }
        if (in_array($u, ['l', 'lít', 'lit', 'liter', 'liters'], true)) {
            return [$qty * 1000.0, 'VOL', 'ml'];
        }
        if (in_array($u, ['g', 'gr', 'gram', 'grams'], true)) {
            return [$qty, 'MASS', 'g'];
        }
        if (in_array($u, ['kg', 'kilogram', 'kilograms', 'kilo'], true)) {
            return [$qty * 1000.0, 'MASS', 'g'];
        }
        // Support cooperative warehouse pack units such as chai_1L, can_5L, goi_1kg, bao_25kg, hop_500ml
        if (preg_match('/^[a-z0-9]+_(\d+(?:\.\d+)?)(ml|l|g|kg)$/i', $u, $m)) {
            $packFactor = (float) $m[1];
            $packUnit = strtolower($m[2]);

            return match ($packUnit) {
                'ml' => [$qty * $packFactor, 'VOL', 'ml'],
                'l' => [$qty * $packFactor * 1000.0, 'VOL', 'ml'],
                'g' => [$qty * $packFactor, 'MASS', 'g'],
                'kg' => [$qty * $packFactor * 1000.0, 'MASS', 'g'],
            };
        }

        return [$qty, 'RAW', $unit ?: 'đv'];
    }

    /**
     * @return array<string, mixed>
     */
    private function evaluateSubmissionBurst(FarmingLogModel $log, IcsPolicyConfig $policy): array
    {
        $cutoff = now()->subMinutes($policy->burstLogWindowMinutes);
        $query = FarmingLogModel::where('plot_id', $log->plot_id)
            ->where('created_at', '>=', $cutoff);

        if ($log->performed_by) {
            $query->where('performed_by', $log->performed_by);
        }

        $recentCount = $query->count();
        if ($recentCount > $policy->burstLogCountThreshold) {
            return [
                'code' => 'submission_frequency',
                'label' => 'Kiểm soát tần suất gửi bất thường',
                'status' => 'WARN',
                'detail' => "Có {$recentCount} nhật ký được nộp trong {$policy->burstLogWindowMinutes} phút qua trên cùng thửa (ngưỡng {$policy->burstLogCountThreshold}).",
                'metrics' => [
                    'type' => 'burst',
                    'recent_count' => $recentCount,
                    'window_minutes' => $policy->burstLogWindowMinutes,
                    'threshold' => $policy->burstLogCountThreshold,
                ],
            ];
        }

        return [
            'code' => 'submission_frequency',
            'label' => 'Kiểm soát tần suất gửi bất thường',
            'status' => 'PASS',
            'detail' => 'Tần suất ghi nhật ký bình thường.',
        ];
    }
}
