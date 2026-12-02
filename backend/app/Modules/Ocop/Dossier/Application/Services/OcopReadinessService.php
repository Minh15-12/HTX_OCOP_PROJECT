<?php

namespace Modules\Ocop\Dossier\Application\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class OcopReadinessService
{
    public const CHECKLIST_DEFINITIONS = [
        ['code' => 'DOC_01_REGISTRATION', 'label' => 'Phiếu đăng ký sản phẩm OCOP (Biểu 01)', 'group' => 'A'],
        ['code' => 'DOC_02_BUSINESS_PLAN', 'label' => 'Phương án SXKD / Báo cáo đánh giá sản phẩm (Biểu 02)', 'group' => 'A'],
        ['code' => 'DOC_03_COMMUNE_CONFIRM', 'label' => 'Xác nhận của UBND cấp Xã về điều kiện tham gia (Biểu 03)', 'group' => 'A'],
        ['code' => 'DOC_04_LEGAL_COOP', 'label' => 'Giấy đăng ký kinh doanh / Điều lệ HTX còn hiệu lực', 'group' => 'A'],
        ['code' => 'DOC_05_ENV_COMMITMENT', 'label' => 'Hồ sơ / Cam kết Bảo vệ môi trường', 'group' => 'A'],
        ['code' => 'DOC_06_FOOD_SAFETY', 'label' => 'Giấy chứng nhận ATTP / Tự công bố chất lượng', 'group' => 'A'],
        ['code' => 'DOC_07_LAB_TEST', 'label' => 'Phiếu kết quả thử nghiệm chỉ tiêu lý - hóa - vi sinh', 'group' => 'A'],
        ['code' => 'DOC_08_PACKAGING_LABEL', 'label' => 'Mẫu bao bì, nhãn hàng hóa & quy cách đóng gói', 'group' => 'A'],
        ['code' => 'DOC_09_TRACEABILITY_QR', 'label' => 'Mã số mã vạch GS1 / Tem QR truy xuất nguồn gốc', 'group' => 'A'],
        ['code' => 'DOC_10_PRODUCT_STORY', 'label' => 'Câu chuyện sản phẩm & Tài liệu truyền thông', 'group' => 'A'],
        ['code' => 'DOC_11_RAW_MATERIAL', 'label' => 'Xác nhận vùng nguyên liệu & hợp đồng liên kết xã viên', 'group' => 'A'],
        ['code' => 'DOC_12_QUALITY_STD', 'label' => 'Chứng nhận VietGAP / GlobalGAP / HACCP / ISO (theo hạng sao)', 'group' => 'B'],
        ['code' => 'DOC_13_IP_PROTECTION', 'label' => 'Văn bằng bảo hộ Sở hữu trí tuệ / Nhãn hiệu tập thể', 'group' => 'B'],
        ['code' => 'DOC_14_MARKET_CONTRACT', 'label' => 'Hợp đồng tiêu thụ, phân phối siêu thị / sàn TMĐT', 'group' => 'B'],
    ];

    public static function defaultChecklistState(): array
    {
        $state = [];
        foreach (self::CHECKLIST_DEFINITIONS as $item) {
            $state[$item['code']] = [
                'status' => 'PENDING',
                'linked_evidence_id' => null,
                'updated_at' => null,
            ];
        }
        return $state;
    }

    public function evaluate(OcopApplicationModel $app): array
    {
        $app->loadMissing([
            'cooperative',
            'product',
            'criteriaVersion.groups.criteria.indicators',
            'criteriaVersion.mandatoryConditions',
            'selfAssessments',
            'evidences.currentVersion',
            'evidences.indicators',
        ]);

        $today = now()->toDateString();
        $soonDate = now()->addDays(30)->toDateString();

        // 1. Criteria & Self-Assessment
        $indicators = collect();
        $groupScores = ['A' => 0.0, 'B' => 0.0, 'C' => 0.0];
        $assessmentsByIndId = $app->selfAssessments->keyBy('indicator_id');

        if ($app->criteriaVersion) {
            foreach ($app->criteriaVersion->groups as $group) {
                $gKey = str_contains(strtoupper($group->code), 'A') ? 'A'
                    : (str_contains(strtoupper($group->code), 'B') ? 'B' : 'C');
                foreach ($group->criteria as $criterion) {
                    foreach ($criterion->indicators as $ind) {
                        $indicators->push($ind);
                        $sa = $assessmentsByIndId->get($ind->id);
                        if ($sa) {
                            $groupScores[$gKey] += (float) $sa->score;
                        }
                    }
                }
            }
        }

        $totalIndicators = $indicators->count();
        $assessedIndicators = $indicators->filter(fn ($ind) => $assessmentsByIndId->has($ind->id))->count();
        $totalScore = round(array_sum($groupScores), 2);
        $criteriaPercent = $totalIndicators > 0 ? round(($assessedIndicators / $totalIndicators) * 100, 1) : 0.0;

        $estimatedStar = 0;
        if ($totalScore >= 90) {
            $estimatedStar = 5;
        } elseif ($totalScore >= 70) {
            $estimatedStar = 4;
        } elseif ($totalScore >= 50) {
            $estimatedStar = 3;
        }

        $targetStar = (int) ($app->target_star ?? ($estimatedStar >= 3 ? $estimatedStar : 4));

        // 2. Evidences Analysis
        $validEvidencedIndicatorIds = [];
        $expiredCount = 0;
        $expiringSoonCount = 0;
        $rejectedCount = 0;
        $missingFileCount = 0;

        foreach ($app->evidences as $ev) {
            if ($ev->status === 'REJECTED') {
                $rejectedCount++;
                continue;
            }
            if ($ev->status === 'SUPERSEDED') {
                continue;
            }

            $validTo = $ev->valid_to?->format('Y-m-d');
            $isExpired = $validTo && $validTo < $today;
            if ($isExpired) {
                $expiredCount++;
                continue;
            }
            if ($validTo && $validTo <= $soonDate) {
                $expiringSoonCount++;
            }

            $ver = $ev->currentVersion;
            if (!$ver || empty($ver->file_reference) || !Storage::disk('local')->exists($ver->file_reference)) {
                $missingFileCount++;
            }

            foreach ($ev->indicators as $linkedInd) {
                $validEvidencedIndicatorIds[$linkedInd->id] = true;
            }
        }

        $validEvidencedCount = $indicators->filter(fn ($ind) => isset($validEvidencedIndicatorIds[$ind->id]))->count();
        $evidencePercent = $totalIndicators > 0 ? round(($validEvidencedCount / $totalIndicators) * 100, 1) : 0.0;

        // Mandatory indicators check
        $mandatoryFailures = [];
        foreach ($indicators as $ind) {
            if ($ind->mandatory) {
                $sa = $assessmentsByIndId->get($ind->id);
                if (!$sa || (float) $sa->score <= 0) {
                    $mandatoryFailures[] = "Chỉ tiêu bắt buộc [{$ind->code}] chưa đạt điểm (> 0)";
                }
                if (!isset($validEvidencedIndicatorIds[$ind->id])) {
                    $mandatoryFailures[] = "Chỉ tiêu bắt buộc [{$ind->code}] chưa có minh chứng hợp lệ";
                }
            }
        }

        // 3. Checklist 14 items (Biểu 02 & Biểu 03)
        $rawChecklist = is_array($app->checklist_state) ? $app->checklist_state : self::defaultChecklistState();
        $checklistItems = [];
        $completedChecklist = 0;
        $groupAMissing = [];

        foreach (self::CHECKLIST_DEFINITIONS as $def) {
            $code = $def['code'];
            $entry = $rawChecklist[$code] ?? ['status' => 'PENDING', 'linked_evidence_id' => null, 'updated_at' => null];
            $status = $entry['status'] ?? 'PENDING';

            // Auto-mark commune confirmation if column says CONFIRMED
            if ($code === 'DOC_03_COMMUNE_CONFIRM' && $app->commune_confirmation_status === 'CONFIRMED') {
                $status = 'COMPLETED';
            }

            if ($status === 'COMPLETED' || ($def['group'] === 'B' && $status === 'NOT_APPLICABLE' && $targetStar <= 3)) {
                $completedChecklist++;
            } elseif ($def['group'] === 'A') {
                $groupAMissing[] = $def['label'];
            }

            $checklistItems[] = [
                'code' => $code,
                'label' => $def['label'],
                'group' => $def['group'],
                'status' => $status,
                'linked_evidence_id' => $entry['linked_evidence_id'] ?? null,
                'updated_at' => $entry['updated_at'] ?? null,
            ];
        }

        $totalChecklist = count(self::CHECKLIST_DEFINITIONS);
        $checklistPercent = round(($completedChecklist / $totalChecklist) * 100, 1);

        // 4. Overall Readiness %
        $overallPercentage = round(($criteriaPercent * 0.4) + ($evidencePercent * 0.4) + ($checklistPercent * 0.2), 1);

        // 5. Snapshot drift check (for editable dossiers)
        $driftFields = [];
        if (in_array($app->status, ['DRAFT', 'SELF_EVALUATING', 'NEED_REVISION'], true)) {
            if ($app->subject_snapshot && $app->cooperative) {
                if (($app->subject_snapshot['legal_name'] ?? null) !== $app->cooperative->legal_name) {
                    $driftFields[] = 'cooperative.legal_name';
                }
                $legal = is_array($app->cooperative->legal_information) ? $app->cooperative->legal_information : [];
                if (($app->subject_snapshot['tax_code'] ?? null) !== ($legal['tax_code'] ?? null)) {
                    $driftFields[] = 'cooperative.tax_code';
                }
            }
            if ($app->product_snapshot && $app->product) {
                if (($app->product_snapshot['product_name'] ?? null) !== $app->product->product_name) {
                    $driftFields[] = 'product.product_name';
                }
                if (($app->product_snapshot['puc_code'] ?? null) !== $app->product->puc_code) {
                    $driftFields[] = 'product.puc_code';
                }
                if (($app->product_snapshot['gtin_barcode'] ?? null) !== $app->product->gtin_barcode) {
                    $driftFields[] = 'product.gtin_barcode';
                }
            }
        }
        $isSnapshotStale = !empty($driftFields);

        // 6. 7 Preparation Alerts
        $alerts = [];

        // Alert 1: Coop legal completeness
        if ($app->cooperative) {
            $legal = is_array($app->cooperative->legal_information) ? $app->cooperative->legal_information : [];
            $contact = is_array($app->cooperative->contact_information) ? $app->cooperative->contact_information : [];
            if (empty($legal['tax_code']) || empty($legal['representative_name']) || empty($contact['address'])) {
                $alerts[] = [
                    'code' => 'COOP_PROFILE_INCOMPLETE',
                    'severity' => 'WARNING',
                    'message' => 'Hồ sơ pháp lý Chủ thể HTX chưa đầy đủ (thiếu MST, Người đại diện hoặc Địa chỉ).',
                    'action_url' => '/members/coop-profile',
                ];
            }
        }

        // Alert 2: Product traceability
        if ($app->product) {
            if (empty($app->product->puc_code) || empty($app->product->gtin_barcode) || empty($app->product->product_story)) {
                $alerts[] = [
                    'code' => 'PRODUCT_TRACEABILITY_INCOMPLETE',
                    'severity' => 'WARNING',
                    'message' => 'Sản phẩm chưa đủ Mã vùng trồng (PUC), Mã vạch (GTIN) hoặc Câu chuyện sản phẩm.',
                    'action_url' => '/inventory/products',
                ];
            }
        }

        // Alert 3: Expired / Expiring evidences
        if ($expiredCount > 0 || $expiringSoonCount > 0) {
            $alerts[] = [
                'code' => 'EVIDENCE_EXPIRY_ALERT',
                'severity' => $expiredCount > 0 ? 'CRITICAL' : 'WARNING',
                'message' => $expiredCount > 0
                    ? "Có {$expiredCount} minh chứng đã hết hạn hiệu lực (chặn nộp hồ sơ)."
                    : "Có {$expiringSoonCount} minh chứng sắp hết hạn trong vòng 30 ngày.",
                'action_url' => "/ocop/dossiers/{$app->id}?tab=evidences",
            ];
        }

        // Alert 4: Rejected / missing physical file evidences
        if ($rejectedCount > 0 || $missingFileCount > 0) {
            $alerts[] = [
                'code' => 'EVIDENCE_REJECTED_OR_MISSING_FILE',
                'severity' => 'CRITICAL',
                'message' => "Có {$rejectedCount} minh chứng bị từ chối và {$missingFileCount} minh chứng thiếu tệp vật lý.",
                'action_url' => "/ocop/dossiers/{$app->id}?tab=evidences",
            ];
        }

        // Alert 5: Score below target star or mandatory failure
        $requiredScoreForTarget = $targetStar >= 5 ? 90.0 : ($targetStar === 4 ? 70.0 : 50.0);
        if ($totalScore < $requiredScoreForTarget || !empty($mandatoryFailures)) {
            $alerts[] = [
                'code' => 'SCORE_BELOW_TARGET_OR_MANDATORY_FAIL',
                'severity' => !empty($mandatoryFailures) ? 'CRITICAL' : 'WARNING',
                'message' => !empty($mandatoryFailures)
                    ? $mandatoryFailures[0]
                    : "Điểm tự đánh giá ({$totalScore}đ) chưa đạt ngưỡng mục tiêu {$targetStar}★ (cần >= {$requiredScoreForTarget}đ).",
                'action_url' => "/ocop/dossiers/{$app->id}?tab=self-eval",
            ];
        }

        // Alert 6: Snapshot stale
        if ($isSnapshotStale) {
            $alerts[] = [
                'code' => 'SNAPSHOT_STALE',
                'severity' => 'INFO',
                'message' => 'Thông tin HTX hoặc Sản phẩm vừa cập nhật sau khi lập hồ sơ. Nên đồng bộ lại Snapshot.',
                'action_url' => "/ocop/dossiers/{$app->id}",
            ];
        }

        // Alert 7: Deadlines SLA
        $deadline = $app->revision_deadline ?? $app->submission_deadline;
        if ($deadline && in_array($app->status, ['DRAFT', 'SELF_EVALUATING', 'NEED_REVISION'], true)) {
            $deadlineStr = $deadline->format('Y-m-d');
            if ($deadlineStr < $today || $deadlineStr <= now()->addDays(7)->toDateString()) {
                $alerts[] = [
                    'code' => 'DEADLINE_SLA_ALERT',
                    'severity' => $deadlineStr < $today ? 'CRITICAL' : 'WARNING',
                    'message' => $deadlineStr < $today
                        ? "Đã quá hạn nộp/giải trình ({$deadlineStr})."
                        : "Sắp đến hạn nộp/giải trình ({$deadlineStr}).",
                    'action_url' => "/ocop/dossiers/{$app->id}",
                ];
            }
        }

        // 7. Submission Blockers (Tiered Gate: Group A Hard-Block)
        $blockers = [];
        if ($totalIndicators <= 0 || $assessedIndicators < $totalIndicators) {
            $blockers[] = "Chưa tự đánh giá đủ 100% chỉ tiêu ({$assessedIndicators}/{$totalIndicators}).";
        }
        if ($totalScore < 50.0) {
            $blockers[] = "Tổng điểm tự đánh giá ({$totalScore}đ) phải đạt tối thiểu 50.0đ.";
        }
        foreach ($mandatoryFailures as $mf) {
            $blockers[] = $mf;
        }
        if ($expiredCount > 0) {
            $blockers[] = "Còn {$expiredCount} minh chứng đã hết hạn hiệu lực.";
        }
        if ($rejectedCount > 0) {
            $blockers[] = "Còn {$rejectedCount} minh chứng bị từ chối chưa được thay thế.";
        }

        return [
            'overall_percentage' => $overallPercentage,
            'self_assessment' => [
                'assessed_indicators' => $assessedIndicators,
                'total_indicators' => $totalIndicators,
                'criteria_percent' => $criteriaPercent,
                'total_score' => $totalScore,
                'group_scores' => $groupScores,
                'estimated_star' => $estimatedStar,
                'target_star' => $targetStar,
                'mandatory_failures' => $mandatoryFailures,
            ],
            'evidences' => [
                'valid_evidenced_indicators' => $validEvidencedCount,
                'evidence_percent' => $evidencePercent,
                'total_evidences' => $app->evidences->count(),
                'expired_count' => $expiredCount,
                'expiring_soon_count' => $expiringSoonCount,
                'rejected_count' => $rejectedCount,
                'missing_file_count' => $missingFileCount,
            ],
            'checklist' => [
                'items' => $checklistItems,
                'completed_count' => $completedChecklist,
                'total_count' => $totalChecklist,
                'checklist_percent' => $checklistPercent,
                'group_a_missing' => $groupAMissing,
            ],
            'is_snapshot_stale' => $isSnapshotStale,
            'drift_fields' => $driftFields,
            'alerts' => $alerts,
            'submission_blockers' => $blockers,
            'is_ready_for_submission' => empty($blockers),
        ];
    }
}
