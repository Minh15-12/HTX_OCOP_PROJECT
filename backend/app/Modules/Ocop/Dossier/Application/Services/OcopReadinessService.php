<?php

namespace Modules\Ocop\Dossier\Application\Services;

use Modules\Ocop\Constants\StarThresholds;
use Illuminate\Support\Facades\Storage;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class OcopReadinessService
{
    /**
     * 3 Biểu mẫu kê khai tách biệt khỏi 14 đầu mục tài liệu minh chứng (R-STD-006 / docs/42).
     */
    public const FORM_DEFINITIONS = [
        ['code' => 'FORM_01', 'label' => 'Biểu số 01: Phiếu đăng ký sản phẩm OCOP'],
        ['code' => 'FORM_02', 'label' => 'Biểu số 02: Báo cáo tự đánh giá về sản phẩm'],
        ['code' => 'FORM_03', 'label' => 'Biểu số 03: Báo cáo đánh giá của UBND cấp xã (gửi UBND cấp Tỉnh theo QĐ 1489)'],
    ];

    /**
     * 14 đầu mục minh chứng chuẩn Biểu 02 QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg (docs/42).
     */
    public const CHECKLIST_DEFINITIONS = [
        ['code' => 'MC_01_BUSINESS_REG', 'stt' => 1, 'label' => 'Giấy đăng ký kinh doanh (Giấy CN ĐK HTX)', 'group' => 'A', 'keywords' => ['đăng ký kinh doanh', 'đk htx', 'giấy phép', 'mc_01', 'member_list', 'capital_equity']],
        ['code' => 'MC_02_PRODUCTION_ELIGIBILITY', 'stt' => 2, 'label' => 'Giấy đủ điều kiện sản xuất / ATTP (NĐ 15/2018)', 'group' => 'A', 'keywords' => ['đủ điều kiện', 'attp', 'cơ sở sơ chế', 'mc_02']],
        ['code' => 'MC_03_RAW_MATERIAL', 'stt' => 3, 'label' => 'Nguồn gốc nguyên liệu, vùng trồng & liên kết chuỗi', 'group' => 'A', 'keywords' => ['nguyên liệu', 'vùng trồng', 'liên kết', 'farm_plot', 'member_chain', 'mc_03']],
        ['code' => 'MC_04_QUALITY_DECLARATION', 'stt' => 4, 'label' => 'Công bố chất lượng sản phẩm (Tự công bố + TCCS)', 'group' => 'A', 'keywords' => ['công bố', 'tccs', 'tiêu chuẩn cơ sở', 'mc_04']],
        ['code' => 'MC_05_LAB_TEST', 'stt' => 5, 'label' => 'Phiếu kết quả kiểm nghiệm ATTP chuẩn ISO/IEC 17025 (<=12 tháng)', 'group' => 'A', 'keywords' => ['kiểm nghiệm', 'iso 17025', 'quatest', 'brix', 'mc_05']],
        ['code' => 'MC_06_BARCODE_QR', 'stt' => 6, 'label' => 'Mã số mã vạch GS1 & Tem QR truy xuất nguồn gốc (TCVN 12850:2019)', 'group' => 'A', 'keywords' => ['mã vạch', 'qr', 'gs1', 'truy xuất', 'bao bì', 'mc_06']],
        ['code' => 'MC_07_IP_PROTECTION', 'stt' => 7, 'label' => 'Sở hữu trí tuệ (Nhãn hiệu / Chỉ dẫn địa lý)', 'group' => 'B', 'keywords' => ['sở hữu trí tuệ', 'nhãn hiệu', 'shtt', 'mc_07']],
        ['code' => 'MC_08_ENVIRONMENT', 'stt' => 8, 'label' => 'Hồ sơ / Cam kết Bảo vệ môi trường & thu gom bao bì BVTV', 'group' => 'A', 'keywords' => ['môi trường', 'bvmt', 'bao bì bvtv', 'mc_08']],
        ['code' => 'MC_09_QUALITY_SYSTEM', 'stt' => 9, 'label' => 'Hệ thống quản lý chất lượng tiên tiến (VietGAP / GlobalGAP / HACCP)', 'group' => 'B', 'keywords' => ['vietgap', 'globalgap', 'haccp', 'iso 22000', 'mc_09']],
        ['code' => 'MC_10_ACCOUNTING', 'stt' => 10, 'label' => 'Hồ sơ Kế toán & Báo cáo tài chính theo Thông tư 71/2024/TT-BTC', 'group' => 'A', 'keywords' => ['kế toán', '71/2024', 'báo cáo tài chính', 'sổ quỹ', 'mc_10']],
        ['code' => 'MC_11_MARKET_PROMOTION', 'stt' => 11, 'label' => 'Phát triển thị trường, hợp đồng bao tiêu & XTTM', 'group' => 'B', 'keywords' => ['thị trường', 'bao tiêu', 'siêu thị', 'xúc tiến', 'mc_11']],
        ['code' => 'MC_12_PRODUCT_STORY', 'stt' => 12, 'label' => 'Câu chuyện về sản phẩm & Giá trị bản địa', 'group' => 'A', 'keywords' => ['câu chuyện', 'thuyết minh', 'story', 'mc_12']],
        ['code' => 'MC_13_INTERNAL_CONTROL', 'stt' => 13, 'label' => 'Kế hoạch kiểm soát nội bộ (ICS), KCS & Nhật ký PHI', 'group' => 'A', 'keywords' => ['kiểm soát nội bộ', 'ics', 'kcs', 'phi', 'nhật ký canh tác', 'phi_journal', 'mc_13']],
        ['code' => 'MC_14_AWARDS', 'stt' => 14, 'label' => 'Giải thưởng, bình chọn uy tín (nếu có)', 'group' => 'B', 'keywords' => ['giải thưởng', 'bằng khen', 'mc_14']],
    ];

    private function evidenceFileExists(string $evidenceDisk, ?string $ref): bool
    {
        if (empty($ref)) {
            return false;
        }

        try {
            if (Storage::disk($evidenceDisk)->exists($ref)) {
                return true;
            }
        } catch (\Throwable) {
            // Remote object storage (MinIO/S3) unreachable — fall back to local storage check
        }

        if ($evidenceDisk !== 'local') {
            try {
                return Storage::disk('local')->exists($ref);
            } catch (\Throwable) {
                return false;
            }
        }

        return false;
    }

    public static function defaultChecklistState(): array
    {
        $state = [];
        foreach (self::CHECKLIST_DEFINITIONS as $item) {
            $state[$item['code']] = [
                'status' => $item['code'] === 'MC_14_AWARDS' ? 'NOT_APPLICABLE' : 'PENDING',
                'linked_evidence_id' => null,
                'updated_at' => null,
            ];
        }

        return $state;
    }

    public function evaluateSummary(OcopApplicationModel $app): array
    {
        return $this->evaluate($app, verifyStorage: false);
    }

    public function evaluate(OcopApplicationModel $app, bool $verifyStorage = true): array
    {
        $app->loadMissing([
            'cooperative',
            'product',
            'criteriaVersion.groups.criteria.indicators',
            'criteriaVersion.mandatoryConditions',
            'criteriaVersion.scoringRules',
            'selfAssessments.indicator',
            'evidences.currentVersion',
            'evidences.indicators',
        ]);

        // 1. Self-assessment completeness and score summary
        $allIndicators = collect();
        if ($app->criteriaVersion && $app->criteriaVersion->groups) {
            foreach ($app->criteriaVersion->groups as $group) {
                foreach ($group->criteria as $criterion) {
                    foreach ($criterion->indicators as $indicator) {
                        $allIndicators->push($indicator);
                    }
                }
            }
        }

        $totalIndicators = $allIndicators->count();
        $assessmentsByInd = $app->selfAssessments->keyBy('indicator_id');
        $assessedIndicators = $app->selfAssessments->where('status', 'COMPLETED')->count();
        $totalScore = round((float) $app->selfAssessments->sum('score'), 1);
        $criteriaPercent = $totalIndicators > 0 ? round(($assessedIndicators / $totalIndicators) * 100, 1) : 0.0;

        $groupScores = [];
        if ($app->criteriaVersion && $app->criteriaVersion->groups) {
            foreach ($app->criteriaVersion->groups as $group) {
                $gCode = strtoupper((string) $group->code);
                $gScore = 0.0;
                foreach ($group->criteria as $criterion) {
                    foreach ($criterion->indicators as $ind) {
                        $gScore += (float) ($assessmentsByInd->get($ind->id)?->score ?? 0);
                    }
                }
                $groupScores[$gCode] = round($gScore, 1);
            }
        }
        // Chỉ fallback GA/GB/GC khi phiên bản chưa có nhóm nào (tránh chèn nhóm ảo vào bộ tiêu chí động)
        if (empty($groupScores)) {
            foreach (['GA', 'GB', 'GC'] as $legacyCode) {
                $groupScores[$legacyCode] = 0.0;
            }
        }

        // Ngưỡng phân sao đọc động từ phiên bản tiêu chí; fallback QĐ 148/QĐ 1489
        $thresholds = $this->resolveStarThresholds($app->criteriaVersion?->star_thresholds);
        $estimatedStar = 0;
        if ($totalScore >= $thresholds['5']) {
            $estimatedStar = 5;
        } elseif ($totalScore >= $thresholds['4']) {
            $estimatedStar = 4;
        } elseif ($totalScore >= $thresholds['3']) {
            $estimatedStar = 3;
        }
        $targetStar = (int) ($app->target_star ?? ($estimatedStar >= 3 ? $estimatedStar : 4));

        // 2. Evidence health & physical file existence on configured disk (MinIO/S3) or local fallback
        $evidenceDisk = config('filesystems.evidence_disk', 'local');
        $validEvidences = $app->evidences->whereIn('status', ['ACTIVE', 'VERIFIED']);
        $linkedIndicatorIds = collect();
        foreach ($validEvidences as $ev) {
            foreach ($ev->indicators as $ind) {
                $linkedIndicatorIds->push($ind->id);
            }
        }
        $validEvidencedCount = $allIndicators->whereIn('id', $linkedIndicatorIds->unique()->all())->count();
        $evidencePercent = $totalIndicators > 0 ? round(($validEvidencedCount / $totalIndicators) * 100, 1) : 0.0;

        $expiredCount = 0;
        $expiringSoonCount = 0;
        $rejectedCount = $app->evidences->where('status', 'REJECTED')->count();
        $missingFileCount = 0;
        $now = now()->startOfDay();
        $soonThreshold = now()->addDays(30)->endOfDay();

        // Memoize storage existence checks so each evidence file_reference is probed at most once per evaluate()
        $fileExistsCache = [];
        $checkFileExists = function (?string $ref) use ($verifyStorage, $evidenceDisk, &$fileExistsCache): bool {
            if (empty($ref)) {
                return false;
            }
            if (!$verifyStorage) {
                return true;
            }
            if (!array_key_exists($ref, $fileExistsCache)) {
                $fileExistsCache[$ref] = $this->evidenceFileExists($evidenceDisk, $ref);
            }

            return $fileExistsCache[$ref];
        };

        foreach ($app->evidences as $ev) {
            if ($ev->status === 'REJECTED' || $ev->status === 'SUPERSEDED') {
                continue;
            }
            if ($ev->valid_to) {
                if ($ev->valid_to->lt($now)) {
                    $expiredCount++;
                } elseif ($ev->valid_to->lte($soonThreshold)) {
                    $expiringSoonCount++;
                }
            }
            $ref = $ev->currentVersion?->file_reference;
            if (!$checkFileExists($ref)) {
                $missingFileCount++;
            }
        }

        // Mandatory indicators check: ngưỡng điểm tối thiểu đọc từ mandatory_conditions.configuration (indicator_code hoặc required_indicator)
        $conditionMap = $app->criteriaVersion?->mandatoryConditions
            ?->filter(fn ($c) => is_array($c->configuration) && !empty($c->configuration['indicator_code'] ?? $c->configuration['required_indicator'] ?? null))
            ->keyBy(fn ($c) => $c->configuration['indicator_code'] ?? $c->configuration['required_indicator']);

        $mandatoryFailures = [];
        foreach ($allIndicators as $ind) {
            if (!$ind->mandatory) {
                continue;
            }
            $sa = $assessmentsByInd->get($ind->id);
            $actualScore = (float) ($sa?->score ?? 0.0);
            $condition = $conditionMap?->get($ind->code);
            $minScore = $condition
                ? (float) ($condition->configuration['min_score'] ?? 0.0)
                : 0.0;

            $failed = !$sa || ($minScore > 0.0 ? $actualScore < $minScore : $actualScore <= 0.0);
            if ($failed) {
                $mandatoryFailures[] = $minScore > 0.0
                    ? "Chỉ tiêu bắt buộc [{$ind->code}] cần đạt tối thiểu {$minScore}đ (hiện {$actualScore}đ)."
                    : "Chỉ tiêu bắt buộc [{$ind->code}] chưa đạt điểm (> 0)";
            }
        }

        // 3. Evaluate 14 Checklist Items (MC_01..MC_14) từ trạng thái tường minh + tự khớp minh chứng hợp lệ
        $rawChecklist = is_array($app->checklist_state) ? $app->checklist_state : self::defaultChecklistState();

        // Cho phép bộ tiêu chí phiên bản mới tùy biến danh mục minh chứng (evidence_checklist_schema hoặc source_reference.checklist_definitions)
        $checklistDefinitions = self::CHECKLIST_DEFINITIONS;
        $customSchema = $app->criteriaVersion?->evidence_checklist_schema;
        $sourceReference = is_array($app->criteriaVersion?->source_reference) ? $app->criteriaVersion->source_reference : [];
        if (is_array($customSchema) && count($customSchema) > 0) {
            $checklistDefinitions = array_values(array_map(fn ($item, $idx) => [
                'code' => (string) ($item['code'] ?? 'MC_CUSTOM_'.($idx + 1)),
                'stt' => (int) ($item['stt'] ?? ($idx + 1)),
                'label' => (string) ($item['label'] ?? 'Đầu mục minh chứng '.($idx + 1)),
                'group' => strtoupper((string) ($item['mandatory_level'] ?? 'REQUIRED')) === 'REQUIRED' ? 'A' : 'B',
                'keywords' => array_merge(
                    (array) ($item['keywords'] ?? []),
                    (array) ($item['required_semantic_tags'] ?? [])
                ),
            ], $customSchema, array_keys($customSchema)));
        } elseif (!empty($sourceReference['checklist_definitions']) && is_array($sourceReference['checklist_definitions'])) {
            $checklistDefinitions = array_values($sourceReference['checklist_definitions']);
        }

        $checklistItems = [];
        $completedChecklist = 0;
        $groupAMissing = [];

        $validEvidenceIds = $validEvidences->pluck('id')->all();
        $expiredOrMissingIds = $app->evidences
            ->filter(function ($ev) use ($now, $checkFileExists) {
                if (in_array($ev->status, ['REJECTED', 'SUPERSEDED'], true)) {
                    return true;
                }
                if ($ev->valid_to && $ev->valid_to->lt($now)) {
                    return true;
                }
                $ref = $ev->currentVersion?->file_reference;

                return !$checkFileExists($ref);
            })
            ->pluck('id')
            ->all();

        foreach ($checklistDefinitions as $def) {
            $code = $def['code'];
            $entry = $rawChecklist[$code] ?? ['status' => $code === 'MC_14_AWARDS' ? 'NOT_APPLICABLE' : 'PENDING', 'linked_evidence_id' => null];
            $status = (string) ($entry['status'] ?? 'PENDING');
            $linkedId = $entry['linked_evidence_id'] ?? null;

            if ($def['group'] === 'A' && $status === 'NOT_APPLICABLE') {
                $status = 'PENDING';
            }

            if ($linkedId && in_array($linkedId, $expiredOrMissingIds, true)) {
                $status = 'PENDING';
            }

            // Auto-detect valid uploaded/extracted evidence matching this MC item if still PENDING
            if ($status === 'PENDING' && $validEvidences->isNotEmpty()) {
                $matched = $validEvidences->first(function ($ev) use ($def, $code) {
                    $evType = strtoupper((string) ($ev->evidence_type ?? ''));
                    $titleLower = mb_strtolower((string) ($ev->title ?? ''));
                    $fileLower = mb_strtolower((string) ($ev->currentVersion?->file_name ?? ''));
                    if ($evType === $code) {
                        return true;
                    }
                    foreach ($def['keywords'] as $kw) {
                        if (str_contains($titleLower, $kw) || str_contains($fileLower, $kw)) {
                            return true;
                        }
                    }

                    return false;
                });
                if ($matched && !in_array($matched->id, $expiredOrMissingIds, true)) {
                    $status = 'COMPLETED';
                    $linkedId = $linkedId ?: $matched->id;
                }
            }

            if ($status === 'COMPLETED' || ($status === 'NOT_APPLICABLE' && $def['group'] !== 'A')) {
                $completedChecklist++;
            } elseif ($def['group'] === 'A') {
                $groupAMissing[] = "{$def['stt']}. {$def['label']}";
            }

            $checklistItems[] = [
                'code' => $code,
                'stt' => $def['stt'],
                'label' => $def['label'],
                'group' => $def['group'],
                'status' => $status,
                'linked_evidence_id' => $linkedId,
                'updated_at' => $entry['updated_at'] ?? null,
            ];
        }

        $totalChecklist = count($checklistDefinitions);
        $checklistPercent = $totalChecklist > 0 ? round(($completedChecklist / $totalChecklist) * 100, 1) : 0.0;
        $overallPercentage = round(($criteriaPercent * 0.4) + ($evidencePercent * 0.4) + ($checklistPercent * 0.2), 1);

        // 4. Separate 3 Statutory Forms tracking (Biểu 01, Biểu 02, Biểu 03)
        $formsStatus = [
            [
                'code' => 'FORM_01',
                'label' => 'Biểu số 01: Phiếu đăng ký sản phẩm OCOP',
                'status' => !empty($app->cooperative_id) && !empty($app->product_id) ? 'READY' : 'PENDING',
            ],
            [
                'code' => 'FORM_02',
                'label' => 'Biểu số 02: Báo cáo tự đánh giá về sản phẩm',
                'status' => $assessedIndicators > 0 ? 'READY' : 'PENDING',
            ],
            [
                'code' => 'FORM_03',
                'label' => 'Biểu số 03: Báo cáo đánh giá của UBND cấp xã (gửi UBND cấp Tỉnh theo QĐ 1489)',
                'status' => ($app->commune_confirmation_status ?? 'NOT_REQUESTED') === 'CONFIRMED' ? 'CONFIRMED' : ($app->commune_confirmation_status ?? 'NOT_REQUESTED'),
            ],
        ];

        // 5. Snapshot staleness check (compare against Cooperative & Product live records)
        $driftFields = [];
        $coop = $app->cooperative;
        $product = $app->product;
        $legal = is_array($coop?->legal_information) ? $coop->legal_information : [];
        $contact = is_array($coop?->contact_information) ? $coop->contact_information : [];

        if ($app->subject_snapshot && $coop) {
            if (($app->subject_snapshot['legal_name'] ?? null) !== $coop->legal_name) {
                $driftFields[] = 'cooperative.legal_name';
            }
            if (($app->subject_snapshot['tax_code'] ?? null) !== ($legal['tax_code'] ?? null)) {
                $driftFields[] = 'cooperative.tax_code';
            }
            if (($app->subject_snapshot['representative_name'] ?? null) !== ($legal['representative_name'] ?? null)) {
                $driftFields[] = 'cooperative.representative_name';
            }
        }
        if ($app->product_snapshot && $product) {
            if (($app->product_snapshot['product_name'] ?? null) !== $product->product_name) {
                $driftFields[] = 'product.product_name';
            }
            if (($app->product_snapshot['gtin_barcode'] ?? null) !== $product->gtin_barcode) {
                $driftFields[] = 'product.gtin_barcode';
            }
        }
        $isSnapshotStale = !empty($driftFields);

        // 6. Actionable Alerts
        $alerts = [];
        if ($coop) {
            if (empty($legal['tax_code']) || empty($legal['representative_name']) || empty($contact['address'])) {
                $alerts[] = [
                    'code' => 'COOP_PROFILE_INCOMPLETE',
                    'severity' => 'WARNING',
                    'message' => 'Hồ sơ pháp lý HTX thiếu MST, Người đại diện hoặc Địa chỉ (cần cho Biểu 01 & Biểu 02).',
                ];
            }
        }
        if ($isSnapshotStale) {
            $alerts[] = [
                'code' => 'SNAPSHOT_STALE',
                'severity' => 'WARNING',
                'message' => 'Thông tin HTX/Sản phẩm đã thay đổi so với lúc tạo hồ sơ. Hãy bấm "Đồng bộ dữ liệu HTX" trước khi xuất biểu mẫu.',
            ];
        }
        if ($expiredCount > 0) {
            $alerts[] = [
                'code' => 'EVIDENCE_EXPIRED',
                'severity' => 'CRITICAL',
                'message' => "Có {$expiredCount} minh chứng đã quá hạn hiệu lực. Cần gia hạn hoặc thay thế phiên bản.",
            ];
        }
        if ($rejectedCount > 0 || $missingFileCount > 0) {
            $alerts[] = [
                'code' => 'EVIDENCE_NEEDS_FIX',
                'severity' => 'CRITICAL',
                'message' => "Có {$rejectedCount} minh chứng bị từ chối và {$missingFileCount} minh chứng thiếu tệp vật lý.",
            ];
        }
        $requiredScoreForTarget = match (true) {
            $targetStar >= 5 => (float) ($thresholds['5'] ?? 90.0),
            $targetStar >= 4 => (float) ($thresholds['4'] ?? 70.0),
            default => (float) ($thresholds['3'] ?? 50.0),
        };
        if ($totalScore < $requiredScoreForTarget || !empty($mandatoryFailures)) {
            $alerts[] = [
                'code' => 'STAR_TARGET_NOT_MET',
                'severity' => !empty($mandatoryFailures) ? 'CRITICAL' : 'WARNING',
                'message' => !empty($mandatoryFailures)
                    ? $mandatoryFailures[0]
                    : "Tổng điểm hiện tại ({$totalScore}đ) chưa đạt ngưỡng mục tiêu {$targetStar} sao ({$requiredScoreForTarget}đ).",
            ];
        }
        if (!empty($groupAMissing)) {
            $alerts[] = [
                'code' => 'CHECKLIST_GROUP_A_INCOMPLETE',
                'severity' => 'CRITICAL',
                'message' => 'Còn '.count($groupAMissing).' minh chứng Nhóm A bắt buộc chưa hoàn tất (bao gồm Kế toán TT 71/2024, QR GS1, BVMT, ICS/PHI).',
            ];
        }

        // 7. Submission Blockers (Hard-Block before SUBMIT)
        $blockers = [];
        if ($totalIndicators <= 0 || $assessedIndicators < $totalIndicators) {
            $blockers[] = "Chưa tự đánh giá đủ 100% chỉ tiêu ({$assessedIndicators}/{$totalIndicators}).";
        }
        $threeStarFloor = (float) ($thresholds['3'] ?? 50.0);
        if ($totalScore < $threeStarFloor) {
            $blockers[] = "Tổng điểm tự đánh giá ({$totalScore}đ) phải đạt tối thiểu {$threeStarFloor}đ (ngưỡng 3 sao).";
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
        if ($missingFileCount > 0) {
            $blockers[] = "Còn {$missingFileCount} minh chứng thiếu tệp vật lý trên hệ thống lưu trữ.";
        }
        if (!empty($groupAMissing)) {
            $blockers[] = 'Thiếu '.count($groupAMissing).' tài liệu minh chứng Nhóm A bắt buộc: '.implode('; ', array_slice($groupAMissing, 0, 3)).(count($groupAMissing) > 3 ? '...' : '');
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
            'forms' => $formsStatus,
            'is_snapshot_stale' => $isSnapshotStale,
            'drift_fields' => $driftFields,
            'alerts' => $alerts,
            'submission_blockers' => $blockers,
            'is_ready_for_submission' => empty($blockers),
        ];
    }

    /**
     * Ngưỡng phân sao cấu hình theo phiên bản tiêu chí; fallback mặc định QĐ 148/QĐ 1489.
     */
    private function resolveStarThresholds(mixed $configured): array
    {
        $thresholds = ['1' => 1.0, '2' => 30.0, '3' => 50.0, '4' => 70.0, '5' => 90.0];
        if (is_array($configured)) {
            foreach (['2', '3', '4', '5'] as $level) {
                if (isset($configured[$level]) && is_numeric($configured[$level])) {
                    $thresholds[$level] = (float) $configured[$level];
                }
            }
        }

        return $thresholds;
    }
}
