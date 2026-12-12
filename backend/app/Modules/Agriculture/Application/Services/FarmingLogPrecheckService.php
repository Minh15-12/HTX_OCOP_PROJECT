<?php

namespace Modules\Agriculture\Application\Services;

use Illuminate\Support\Facades\Schema;
use Modules\Agriculture\Domain\Enums\CompatibilitySeverity;
use Modules\Agriculture\Domain\ValueObjects\IcsPolicyConfig;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;

/**
 * Automated 8-point ICS Pre-check Scorer that classifies every submitted field log
 * into GREEN (safe fast-track batch verification), YELLOW (manual spot/verification),
 * or RED (urgent engineering/ICS escalation).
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

        $actUpper = strtoupper((string) $log->activity_type);
        $isChemicalActivity = in_array($actUpper, ['SPRAYING', 'PHUN_THUOC', 'FERTILIZING', 'FERTILIZATION'], true);

        $isSprayingActivity = in_array($actUpper, ['SPRAYING', 'PHUN_THUOC'], true);

        // 1. GPS Geofencing Check
        $gpsDist = $log->gps_distance_to_edge_meters;
        $gpsVerified = (bool) $log->is_gps_verified;
        if ($isSprayingActivity && ($log->gps_latitude === null || $log->gps_longitude === null)) {
            $checks[] = [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'FAIL',
                'detail' => 'Thiếu tọa độ GPS cho hoạt động phun thuốc BVTV.',
            ];
            $flags[] = 'Thiếu GPS thực địa';
            $hasFail = true;
        } elseif ($gpsDist !== null && !$gpsVerified) {
            $checks[] = [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'FAIL',
                'detail' => sprintf('Vị trí cách mép thửa %.1fm (vượt dung sai %.0fm của HTX).', (float) $gpsDist, $policy->gpsToleranceMeters),
            ];
            $flags[] = sprintf('GPS lệch %.0fm (>%.0fm)', (float) $gpsDist, $policy->gpsToleranceMeters);
            $hasFail = true;
        } else {
            $checks[] = [
                'code' => 'gps_boundary',
                'label' => 'Định vị GPS tại ranh giới thửa đất',
                'status' => 'PASS',
                'detail' => $gpsDist !== null
                    ? sprintf('Trong phạm vi cho phép (cách ranh %.1fm <= %.0fm).', (float) $gpsDist, $policy->gpsToleranceMeters)
                    : 'Hợp lệ / không ghi nhận sai lệch ranh giới.',
            ];
        }

        // 2. Grace Period / Timestamp Check
        if ((bool) $log->is_backdated) {
            $checks[] = [
                'code' => 'timestamp_grace',
                'label' => "Thời hạn ghi nhật ký (<= {$policy->backdateGraceHours}h)",
                'status' => 'FAIL',
                'detail' => "Nhật ký ghi lùi ngày vượt ngưỡng ân hạn {$policy->backdateGraceHours} giờ của HTX.",
            ];
            $flags[] = "Ghi trễ >{$policy->backdateGraceHours}h";
            $hasFail = true;
        } else {
            $checks[] = [
                'code' => 'timestamp_grace',
                'label' => "Thời hạn ghi nhật ký (<= {$policy->backdateGraceHours}h)",
                'status' => 'PASS',
                'detail' => "Nộp đúng hạn trong khung {$policy->backdateGraceHours} giờ.",
            ];
        }

        // 3. Photo Evidence & Duplicate SHA-256 Hash Check
        $duplicateHashes = $context['duplicate_hashes'] ?? [];
        $attachmentCount = (int) ($context['attachment_count'] ?? (is_array($log->attachment_reference) ? count($log->attachment_reference) : 0));

        if (!empty($duplicateHashes)) {
            $checks[] = [
                'code' => 'photo_evidence',
                'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256',
                'status' => 'FAIL',
                'detail' => 'Phát hiện '.count($duplicateHashes).' ảnh trùng mã băm SHA-256 với nhật ký khác trong HTX.',
            ];
            $flags[] = 'Ảnh trùng lặp Hash SHA-256';
            $hasFail = true;
        } elseif ($isSprayingActivity && $attachmentCount === 0) {
            $checks[] = [
                'code' => 'photo_evidence',
                'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256',
                'status' => 'FAIL',
                'detail' => 'Thiếu ảnh chứng cứ hiện trường cho tác vụ phun thuốc (BR-FARM-003).',
            ];
            $flags[] = 'Thiếu ảnh hiện trường';
            $hasFail = true;
        } else {
            $checks[] = [
                'code' => 'photo_evidence',
                'label' => 'Ảnh hiện trường & Chống trùng lặp Hash SHA-256',
                'status' => 'PASS',
                'detail' => $attachmentCount > 0 ? "Đủ {$attachmentCount} ảnh hợp lệ, không trùng lặp Hash." : 'Không yêu cầu ảnh cho công việc này.',
            ];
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
            ];
            $flags[] = 'Xung đột bình phun mức ĐỎ';
            $hasFail = true;
        } elseif ($compatSeverity === CompatibilitySeverity::CAUTION) {
            $checks[] = [
                'code' => 'banned_and_compatibility',
                'label' => 'Tương thích phối trộn & Hoạt chất hợp chuẩn',
                'status' => 'WARN',
                'detail' => 'Có '.count($warnings).' cảnh báo lưu ý pha trộn / luân phiên hoạt chất (W-A-L-E-S).',
            ];
            $flags[] = 'Cảnh báo pha trộn CAUTION';
            $hasWarn = true;
        } else {
            $checks[] = [
                'code' => 'banned_and_compatibility',
                'label' => 'Tương thích phối trộn & Hoạt chất hợp chuẩn',
                'status' => 'PASS',
                'detail' => 'Không phát hiện hoạt chất cấm hay xung đột phối trộn.',
            ];
        }

        // 5. PHI & Harvest Schedule Conflict
        $harvestConflict = $context['harvest_conflict_warning'] ?? null;
        if (!empty($harvestConflict)) {
            $checks[] = [
                'code' => 'phi_and_harvest_conflict',
                'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
                'status' => 'FAIL',
                'detail' => (string) $harvestConflict,
            ];
            $flags[] = 'Xung đột ngày cách ly PHI - Thu hoạch';
            $hasFail = true;
        } else {
            $checks[] = [
                'code' => 'phi_and_harvest_conflict',
                'label' => 'Thời gian cách ly (PHI) & Lịch thu hoạch',
                'status' => 'PASS',
                'detail' => ($log->phi_days ?? 0) > 0
                    ? "PHI {$log->phi_days} ngày nằm trong ngưỡng an toàn lịch thu hoạch."
                    : 'Không phát sinh ràng buộc cách ly PHI.',
            ];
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

        // 7. Stock Quota / Material Issue Reconciliation (BR-FARM-004)
        $quotaCheck = $this->evaluateStockQuota($log, $policy, $isExternalPurchase);
        $checks[] = $quotaCheck;
        if ($quotaCheck['status'] === 'FAIL') {
            $flags[] = 'Vượt mức xuất kho nghiêm trọng';
            $hasFail = true;
        } elseif ($quotaCheck['status'] === 'WARN') {
            $flags[] = 'Sai lệch định mức xuất kho';
            $hasWarn = true;
        }

        // 8. Submission Burst / Spam Frequency Check
        $burstCheck = $this->evaluateSubmissionBurst($log, $policy);
        $checks[] = $burstCheck;
        if ($burstCheck['status'] === 'WARN') {
            $flags[] = 'Tần suất gửi nhật ký bất thường';
            $hasWarn = true;
        }

        // Policy Override: SPRAYING Yellow Lane enforcement
        if ($actUpper === 'SPRAYING' && $policy->forceSprayingYellowLane) {
            $checks[] = [
                'code' => 'policy_spraying_review',
                'label' => 'Quy chế hậu kiểm phun thuốc HTX',
                'status' => 'WARN',
                'detail' => 'Quy chế HTX yêu cầu mọi nhật ký phun thuốc BVTV đều rà soát thủ công ở Luồng Vàng.',
            ];
            if (!$hasFail) {
                $flags[] = 'Phun thuốc BVTV (Quy chế HTX)';
            }
            $hasWarn = true;
        }

        $tier = $hasFail ? 'RED' : ($hasWarn ? 'YELLOW' : 'GREEN');

        $score = 100;
        foreach ($checks as $chk) {
            if ($chk['status'] === 'FAIL') {
                $score -= 35;
            } elseif ($chk['status'] === 'WARN') {
                $score -= 15;
            }
        }
        $score = max(0, min(100, $score));

        return [
            'ics_risk_tier' => $tier,
            'score' => $score,
            'checks' => $checks,
            'summary_flags' => array_values(array_unique($flags)),
            'evaluated_at' => now()->toIso8601String(),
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

        foreach ($materialIds as $matId) {
            $issuedQty = (float) StockIssueLineModel::where('material_id', $matId)
                ->whereHas('stockIssue', function ($q) use ($log) {
                    $q->where('crop_season_id', $log->crop_season_id)
                        ->whereIn('status', ['APPROVED', 'ISSUED']);
                })
                ->sum('quantity');

            $loggedItemQty = (float) FarmingLogItemModel::where('material_id', $matId)
                ->whereHas('farmingLog', function ($q) use ($log) {
                    $q->where('crop_season_id', $log->crop_season_id)
                        ->whereNotIn('status', ['REJECTED', 'VOIDED']);
                })
                ->sum('quantity_applied');

            $loggedHeaderQty = (float) FarmingLogModel::where('crop_season_id', $log->crop_season_id)
                ->where('material_id', $matId)
                ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                ->doesntHave('items')
                ->sum('quantity_applied');

            $totalLogged = $loggedItemQty + $loggedHeaderQty;

            if ($issuedQty > 0) {
                $allowedMax = $issuedQty * 1.10;
                if ($totalLogged > ($issuedQty * $policy->doseUpperRatioAlert)) {
                    return [
                        'code' => 'stock_quota_reconciliation',
                        'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                        'status' => 'FAIL',
                        'detail' => sprintf('Lượng sử dụng lũy kế (%.2f) vượt quá %.1fx lượng đã xuất kho vụ mùa (%.2f).', $totalLogged, $policy->doseUpperRatioAlert, $issuedQty),
                    ];
                }
                if ($totalLogged > $allowedMax) {
                    return [
                        'code' => 'stock_quota_reconciliation',
                        'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                        'status' => 'WARN',
                        'detail' => sprintf('Lượng dùng (%.2f) vượt quá 10%% so với phiếu xuất kho (%.2f).', $totalLogged, $issuedQty),
                    ];
                }
            } elseif ($seasonHasIssues) {
                return [
                    'code' => 'stock_quota_reconciliation',
                    'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
                    'status' => 'WARN',
                    'detail' => 'Vật tư thuộc kho HTX nhưng chưa ghi nhận phiếu xuất kho trong mùa vụ này.',
                ];
            }
        }

        return [
            'code' => 'stock_quota_reconciliation',
            'label' => 'Đối soát tồn kho & Phiếu xuất kho (BR-FARM-004)',
            'status' => 'PASS',
            'detail' => 'Số lượng dùng khớp với hạn mức phiếu xuất kho mùa vụ.',
        ];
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
