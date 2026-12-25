<?php

namespace Modules\Ocop\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Ocop\Constants\StarThresholds;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

/**
 * Gợi ý điểm tự chấm OCOP theo cơ chế động:
 * - Duyệt toàn bộ chỉ tiêu thuộc đúng phiên bản tiêu chí của hồ sơ (criteria_version_id).
 * - Mỗi chỉ tiêu được điều phối theo metric_key (registry chỉ số dữ liệu); fallback về
 *   evidence_requirement.type và cuối cùng là bản đồ mã TC-* mặc định để tương thích dữ liệu cũ.
 * - Ngưỡng sao, điểm tối thiểu điều kiện bắt buộc và bậc thang điểm (tiers) đọc từ scoring_rules /
 *   mandatory_conditions / criteria_versions.star_thresholds; chỉ dùng giá trị mặc định khi cấu hình trống.
 */
class OcopScoreSuggestionService
{
    /** Ngưỡng sao mặc định QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg (dùng khi phiên bản chưa cấu hình star_thresholds). */
    public const DEFAULT_STAR_THRESHOLDS = [
        '1' => 1.0,
        '2' => 30.0,
        '3' => 50.0,
        '4' => 70.0,
        '5' => 90.0,
    ];

    /** Bản đồ mã TC-* mặc định → metric key (chỉ là fallback khi DB chưa khai báo metric_key). */
    private const LEGACY_METRIC_MAP = [
        'TC-A.1.1' => 'FARM_PLOT_OR_LAND_USE',
        'TC-A.2.1' => 'MEMBER_LIST_OR_LABOR_CONTRACT',
        'TC-A.3.1' => 'SUPPLY_CONTRACT',
        'TC-A.4.1' => 'ENVIRONMENTAL_COMMITMENT',
        'TC-B.1.1' => 'DISTRIBUTION_CHANNEL',
        'TC-B.1.2' => 'PACKAGING_AND_QR_LABEL',
        'TC-B.2.1' => 'PRODUCT_STORY',
        'TC-C.1.1' => 'TEST_RESULT_CERTIFICATE',
        'TC-C.2.1' => 'VIETGAP_CERTIFICATE',
        'TC-C.2.2' => 'PHI_LOG',
        'TC-C.3.1' => 'IP_TRADEMARK_CERTIFICATE',
    ];

    public function getScoreSuggestions(string $applicationId): array
    {
        $application = OcopApplicationModel::withoutTenantScope()->with([
            'cooperative',
            'product',
            'criteriaVersion.groups.criteria.indicators',
            'criteriaVersion.scoringRules',
            'criteriaVersion.mandatoryConditions',
            'selfAssessments',
            'evidences.versions',
        ])->find($applicationId);

        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        $tenantContext = app(TenantContext::class);
        if ($tenantContext->hasTenant() && $application->cooperative_id !== $tenantContext->getCooperativeId()) {
            throw new DomainException(
                'Bạn không có quyền truy cập gợi ý điểm cho hồ sơ OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $coop = $application->cooperative;
        $product = $application->product;
        $version = $application->criteriaVersion;

        $scoringRules = ScoringRuleModel::where('criteria_version_id', $application->criteria_version_id)->get();
        $mandatoryConditions = $version?->mandatoryConditions ?? collect();

        $htxContext = $this->gatherHtxContext($coop?->id, $product?->id, $application);

        // Duyệt mọi chỉ tiêu của đúng phiên bản tiêu chí gắn hồ sơ
        $suggestions = [];
        $totalScore = 0.0;
        $maxPossibleScore = 0.0;
        $indicators = collect();

        if ($version && $version->groups) {
            foreach ($version->groups as $group) {
                foreach ($group->criteria as $criterion) {
                    foreach ($criterion->indicators as $indicator) {
                        $indicators->push($indicator);
                    }
                }
            }
        }

        foreach ($indicators as $indicator) {
            $maxPossibleScore += (float) $indicator->max_score;
            $entry = $this->buildSuggestionEntry($indicator, $htxContext, $scoringRules, $mandatoryConditions);
            $suggestions[$indicator->code] = $entry;
            if ($entry['suggested_score'] !== null) {
                $totalScore += (float) $entry['suggested_score'];
            }
        }

        $totalScore = round($totalScore, 1);
        $maxPossibleScore = $maxPossibleScore > 0 ? round($maxPossibleScore, 1) : 100.0;

        $thresholds = $this->resolveStarThresholds($version?->star_thresholds);

        // Điều kiện bắt buộc đọc động từ mandatory_conditions, fallback công thức mặc định cũ
        $mandatoryEval = $this->evaluateMandatoryConditions(
            $mandatoryConditions,
            $suggestions,
            $htxContext,
            $thresholds,
            (int) ($application->target_star ?? 4)
        );

        $hasVietgap = $mandatoryEval['vietgap_valid_for_4_star']['satisfied'];
        $hasEnvironment = $mandatoryEval['environmental_commitment_for_submit']['satisfied'];
        $hasLocalRawMaterial = $mandatoryEval['local_raw_material_ratio']['satisfied'];
        $hasPackagingQr = $mandatoryEval['packaging_qr_label']['satisfied'];
        $hasPhiSafety = $mandatoryEval['phi_safety_compliance']['satisfied'];
        $customBlockingPassed = collect($mandatoryEval['details'] ?? [])
            ->where('blocking', true)
            ->every(fn ($d) => ($d['satisfied'] ?? true) === true);

        $isCentralTier = ((int) ($application->target_star ?? 4) >= 5)
            || in_array(strtoupper((string) $application->eval_level), ['CENTRAL', 'NATIONAL'], true);

        $maxStarLevel = StarThresholds::maxStar($thresholds);
        $qualifyingFloor = StarThresholds::qualifyingFloor($thresholds);

        // Duyệt động từ bậc sao cao nhất xuống thấp nhất trong cấu hình star_thresholds (hỗ trợ 1–3, 1–5, 1–6..10 sao)
        $sortedThresholds = [];
        foreach ($thresholds as $starKey => $minVal) {
            $sortedThresholds[(int) $starKey] = (float) $minVal;
        }
        krsort($sortedThresholds, SORT_NUMERIC);

        $predictedStar = 'UNRATED';
        $predictedStarLabel = 'Chưa đủ dữ liệu / Chưa xếp hạng';

        foreach ($sortedThresholds as $starLevel => $minThreshold) {
            if ($totalScore < $minThreshold) {
                continue;
            }

            // Kiểm tra điều kiện chặn bắt buộc cho bậc sao hiện tại
            $satisfiesConditions = true;
            if ($starLevel >= 4) {
                $satisfiesConditions = $hasVietgap && $hasEnvironment && $hasPhiSafety && $hasPackagingQr && $customBlockingPassed;
            } elseif ($starLevel >= 3) {
                $satisfiesConditions = $hasEnvironment && $hasPhiSafety && $hasPackagingQr && $hasLocalRawMaterial && $customBlockingPassed;
            } elseif ($maxStarLevel <= 3 && $starLevel === $maxStarLevel) {
                $satisfiesConditions = $customBlockingPassed;
            }

            if (!$satisfiesConditions) {
                continue;
            }

            // Giữ đúng quy tắc phân cấp QĐ 1489 khi bậc cao nhất >= 5 sao: chỉ cấp Trung ương mới công nhận bậc cao nhất
            if ($starLevel === $maxStarLevel && $maxStarLevel >= 5) {
                if ($isCentralTier) {
                    $predictedStar = "{$starLevel}_STAR";
                    $predictedStarLabel = "{$starLevel} Sao OCOP Quốc gia";
                } else {
                    $provincialCap = $starLevel - 1;
                    $predictedStar = "{$provincialCap}_STAR";
                    $predictedStarLabel = "{$provincialCap} Sao OCOP (Tiềm năng {$starLevel} Sao Quốc gia)";
                }
                break;
            }

            $predictedStar = "{$starLevel}_STAR";
            if ($starLevel < $qualifyingFloor['star']) {
                $predictedStarLabel = "{$starLevel} Sao OCOP (Chưa đạt {$qualifyingFloor['star']} Sao cấp tỉnh)";
            } else {
                $predictedStarLabel = "{$starLevel} Sao OCOP";
            }
            break;
        }

        // Trường hợp phiên bản không khai báo tường minh khóa '1' nhưng hồ sơ có điểm > 0
        if ($predictedStar === 'UNRATED' && $totalScore > 0.0 && !array_key_exists('1', $thresholds)) {
            $predictedStar = '1_STAR';
            $predictedStarLabel = '1 Sao OCOP';
        }

        return [
            'application_id' => $application->id,
            'application_number' => $application->application_number,
            'criteria_version_code' => $version?->version_code ?? 'UNVERSIONED',
            'product_name' => $product?->product_name ?? 'Chưa cập nhật sản phẩm',
            'cooperative_name' => $coop?->legal_name ?? 'Chưa cập nhật Hợp tác xã',
            'total_suggested_score' => $totalScore,
            'max_possible_score' => $maxPossibleScore,
            'max_star_level' => $maxStarLevel,
            'star_thresholds' => $thresholds,
            'predicted_star' => $predictedStar,
            'predicted_star_label' => $predictedStarLabel,
            'mandatory_conditions_evaluation' => $mandatoryEval,
            'suggestions' => $suggestions,
        ];
    }

    /**
     * Điều phối 1 chỉ tiêu theo metric_key → evidence_requirement.type → mã TC-* mặc định.
     */
    private function buildSuggestionEntry(
        IndicatorModel $indicator,
        array $ctx,
        $scoringRules,
        $mandatoryConditions
    ): array {
        $metric = $this->resolveMetricKey($indicator);

        $entry = match ($metric) {
            'FARM_PLOT_OR_LAND_USE' => $this->evaluateLocalRawMaterials($indicator, $ctx, $scoringRules),
            'MEMBER_LIST_OR_LABOR_CONTRACT' => $this->evaluateLocalLabor($indicator, $ctx, $scoringRules),
            'SUPPLY_CONTRACT' => $this->evaluateSupplyChainLinkage($indicator, $ctx, $scoringRules),
            'ENVIRONMENTAL_COMMITMENT' => $this->evaluateEnvironmentProtection($indicator, $ctx, $scoringRules),
            'DISTRIBUTION_CHANNEL' => $this->evaluateDistributionChannels($indicator, $ctx, $scoringRules),
            'PACKAGING_AND_QR_LABEL' => $this->evaluatePackagingAndQr($indicator, $ctx, $scoringRules),
            'PRODUCT_STORY' => $this->evaluateProductStory($indicator, $ctx, $scoringRules),
            'TEST_RESULT_CERTIFICATE' => $this->evaluateSensoryAndBrix($indicator, $ctx, $scoringRules),
            'VIETGAP_CERTIFICATE' => $this->evaluateVietGapCertification($indicator, $ctx, $scoringRules),
            'PHI_LOG', 'PHI_LOG_OR_RESIDUE_TEST' => $this->evaluatePhiQuarantine($indicator, $ctx, $scoringRules),
            'IP_TRADEMARK_CERTIFICATE' => $this->evaluateTrademarkAndIp($indicator, $ctx, $scoringRules),
            default => null,
        };

        if ($entry === null) {
            return [
                'indicator_id' => $indicator->id,
                'indicator_code' => $indicator->code,
                'indicator_name' => $indicator->name,
                'max_score' => (float) $indicator->max_score,
                'metric_key' => $metric,
                'suggested_score' => null,
                'has_auto_suggestion' => false,
                'reason' => 'Chưa có gợi ý tự động từ CSDL',
                'auto_evidence_type' => null,
                'source_data' => ['metric_key' => $metric],
                'scoring_steps' => $this->getScoringSteps($scoringRules, $indicator->code),
                'mandatory_floor' => $this->indicatorMandatoryFloor($mandatoryConditions, $indicator->code),
            ];
        }

        // Điểm tối đa lấy từ DB; điểm gợi ý không vượt quá max_score của chỉ tiêu.
        $entry['max_score'] = (float) $indicator->max_score;
        $entry['metric_key'] = $metric;
        $entry['has_auto_suggestion'] = true;
        $entry['suggested_score'] = min((float) $entry['suggested_score'], (float) $indicator->max_score);

        // Snap điểm gợi ý theo bậc thang điểm (tiers) cấu hình trong scoring_rules khi có.
        $entry['suggested_score'] = $this->snapToTier($entry['suggested_score'], $entry['scoring_steps'] ?? []);

        // Điều kiện bắt buộc gắn với chỉ tiêu (nếu cấu hình min_score trong mandatory_conditions).
        $entry['mandatory_floor'] = $this->indicatorMandatoryFloor($mandatoryConditions, $indicator->code);

        return $entry;
    }

    private function resolveMetricKey(IndicatorModel $indicator): ?string
    {
        if (!empty($indicator->metric_key)) {
            return (string) $indicator->metric_key;
        }

        $req = is_array($indicator->evidence_requirement) ? $indicator->evidence_requirement : [];
        if (!empty($req['type'])) {
            return (string) $req['type'];
        }

        return self::LEGACY_METRIC_MAP[$indicator->code] ?? null;
    }

    private function snapToTier(float $score, array $steps): float
    {
        if (empty($steps)) {
            return $score;
        }

        $available = collect($steps)
            ->map(fn ($s) => (float) ($s['score'] ?? 0))
            ->filter(fn ($v) => $v <= $score + 0.0001)
            ->sortDesc()
            ->values();

        if ($available->isEmpty()) {
            return 0.0;
        }

        return round((float) $available->first(), 2);
    }

    private function resolveStarThresholds(mixed $configured): array
    {
        return StarThresholds::normalize($configured);
    }

    /**
     * Đọc động mandatory_conditions: mỗi điều kiện có configuration.min_score / indicator_code / metric_key.
     * Vẫn trả về năm key legacy để giao diện và test hiện tại tương thích.
     */
    private function evaluateMandatoryConditions(
        $conditions,
        array $suggestions,
        array $ctx,
        array $thresholds,
        int $targetStar
    ): array {
        $dynamicDetails = [];
        $map = [
            'COND-VIETGAP-MANDATORY' => 'vietgap_valid_for_4_star',
            'COND-ENVIRONMENT-MANDATORY' => 'environmental_commitment_for_submit',
            'COND-RAW-MATERIAL-MINIMUM' => 'local_raw_material_ratio',
            'COND-PACKAGING-QR-MANDATORY' => 'packaging_qr_label',
            'COND-FOOD-SAFETY-PHI' => 'phi_safety_compliance',
        ];
        $legacy = [];

        foreach ($conditions as $condition) {
            $config = is_array($condition->configuration) ? $condition->configuration : [];
            $indicatorCode = $config['indicator_code'] ?? $config['required_indicator'] ?? null;
            $metricKey = $config['metric_key'] ?? null;

            // Bỏ qua điều kiện kiểm tra tỷ lệ hoàn thành chung (không gắn 1 chỉ tiêu đơn lẻ) khỏi đối chiếu điểm chỉ tiêu
            if (!$indicatorCode && !$metricKey && isset($config['min_completion_rate'])) {
                $dynamicDetails[] = [
                    'condition_code' => $condition->condition_code,
                    'name' => $condition->name,
                    'indicator_code' => null,
                    'metric_key' => null,
                    'min_score' => null,
                    'actual_score' => null,
                    'satisfied' => !empty($suggestions),
                    'blocking' => (bool) $condition->blocking,
                    'note' => $condition->description ?: ($condition->name ?? ''),
                ];
                continue;
            }

            $entry = null;
            if ($indicatorCode && isset($suggestions[$indicatorCode])) {
                $entry = $suggestions[$indicatorCode];
            } elseif ($metricKey) {
                $entry = collect($suggestions)->first(fn ($s) => ($s['metric_key'] ?? null) === $metricKey);
            }

            $minScore = (float) ($config['min_score'] ?? 0.0);
            if ($targetStar >= 4 && isset($config['min_score_4_star'])) {
                $minScore = (float) $config['min_score_4_star'];
            } elseif ($targetStar === 3 && isset($config['min_score_3_star'])) {
                $minScore = (float) $config['min_score_3_star'];
            }

            $actualScore = $entry ? (float) $entry['suggested_score'] : null;
            $satisfied = $actualScore !== null
                && ($minScore > 0.0 ? $actualScore >= $minScore : $actualScore > 0.0);
            $note = $condition->description ?: ($condition->name ?? '');

            $dynamicDetails[] = [
                'condition_code' => $condition->condition_code,
                'name' => $condition->name,
                'indicator_code' => $indicatorCode,
                'metric_key' => $metricKey,
                'min_score' => $minScore,
                'actual_score' => $actualScore,
                'satisfied' => $satisfied,
                'blocking' => (bool) $condition->blocking,
                'note' => $note,
            ];

            if (isset($map[$condition->condition_code])) {
                $legacy[$map[$condition->condition_code]] = [
                    'satisfied' => $satisfied,
                    'note' => trim(($note ?: '').' (ngưỡng tối thiểu: '.$minScore.'đ)'),
                    'min_score' => $minScore,
                    'actual_score' => $actualScore,
                ];
            }
        }

        // Fallback công thức mặc định khi điều kiện chưa được khai báo trong DB
        $hasVietgap = $ctx['has_valid_vietgap'];
        $hasEnvironment = $ctx['has_env_evidence'];
        $hasLocalRawMaterial = ($ctx['plot_count'] > 0 && $ctx['total_area_ha'] > 0);
        $hasPackagingQr = ($ctx['has_gtin_or_lot'] || $ctx['has_packaging_evidence']);
        $hasPhiSafety = ($ctx['phi_count'] > 0 || $ctx['farming_log_count'] > 0) && $ctx['phi_compliant_rate'] >= 80.0;

        $legacy += [
            'vietgap_valid_for_4_star' => [
                'satisfied' => $hasVietgap,
                'note' => $hasVietgap
                    ? "Đã xác nhận chứng nhận chất lượng ({$ctx['vietgap_cert_number']}, hạn {$ctx['vietgap_valid_until']})."
                    : 'Chưa có chứng nhận VietGAP/GlobalGAP/HACCP còn hiệu lực (điều kiện bắt buộc 4 sao).',
            ],
            'environmental_commitment_for_submit' => [
                'satisfied' => $hasEnvironment,
                'note' => $hasEnvironment
                    ? 'Đã có hồ sơ/cam kết bảo vệ môi trường trong kho minh chứng hoặc vùng trồng.'
                    : 'Thiếu minh chứng Bảo vệ môi trường (MC_08_ENVIRONMENT).',
            ],
            'local_raw_material_ratio' => [
                'satisfied' => $hasLocalRawMaterial,
                'note' => $ctx['plot_count'] > 0
                    ? "Ghi nhận {$ctx['plot_count']} thửa đất ({$ctx['total_area_ha']} ha) tại vùng nguyên liệu địa phương."
                    : 'Chưa ghi nhận thửa đất vùng nguyên liệu thuộc HTX.',
            ],
            'packaging_qr_label' => [
                'satisfied' => $hasPackagingQr,
                'note' => $hasPackagingQr
                    ? 'Đã đáp ứng mã số mã vạch GTIN / tem QR truy xuất lô hàng (TCVN 12850:2019).'
                    : 'Chưa có thông tin bao bì đạt chuẩn / mã QR GS1 hoặc lô truy xuất.',
            ],
            'phi_safety_compliance' => [
                'satisfied' => $hasPhiSafety,
                'note' => $ctx['phi_count'] > 0 || $ctx['farming_log_count'] > 0
                    ? "Tỷ lệ tuân thủ thời gian cách ly PHI đạt {$ctx['phi_compliant_rate']}% ({$ctx['farming_log_count']} nhật ký)."
                    : 'Chưa phát sinh dữ liệu nhật ký canh tác & kiểm soát PHI.',
            ],
        ];

        $allSatisfied = collect($legacy)->every(fn ($item) => $item['satisfied'] === true)
            && collect($dynamicDetails)->where('blocking', true)->every(fn ($d) => $d['satisfied']);

        return array_merge($legacy, [
            'all_conditions_satisfied' => $allSatisfied,
            'details' => $dynamicDetails,
            'thresholds' => $thresholds,
        ]);
    }

    private function indicatorMandatoryFloor($conditions, string $indicatorCode): ?float
    {
        foreach ($conditions as $condition) {
            $config = is_array($condition->configuration) ? $condition->configuration : [];
            $condCode = $config['indicator_code'] ?? $config['required_indicator'] ?? null;
            if ($condCode === $indicatorCode) {
                if (isset($config['min_score'])) {
                    return (float) $config['min_score'];
                }
                if (isset($config['min_score_3_star'])) {
                    return (float) $config['min_score_3_star'];
                }
            }
        }

        return null;
    }

    private function gatherHtxContext(?string $coopId, ?string $productId, ?OcopApplicationModel $application = null): array
    {
        $coop = $coopId ? CooperativeModel::find($coopId) : null;
        $product = $productId ? ProductModel::find($productId) : null;
        $contact = is_array($coop?->contact_information) ? $coop->contact_information : [];

        // 1. Farm Plots & Production Units (Tenant scoped)
        $plotCount = 0;
        $totalArea = 0.0;
        $unitLocations = [];
        $localPlotRatio = 0.0;

        if ($coopId) {
            $units = ProductionUnitModel::where('cooperative_id', $coopId)->get();
            if ($units->isNotEmpty()) {
                $unitIds = $units->pluck('id');
                $unitLocations = $units->pluck('location')
                    ->map(function ($loc) {
                        if (!is_array($loc)) {
                            return trim((string) $loc);
                        }
                        $preferred = array_filter([
                            $loc['address'] ?? null,
                            $loc['commune'] ?? $loc['ward'] ?? null,
                            $loc['district'] ?? null,
                            $loc['province'] ?? null,
                        ], fn ($v) => is_scalar($v) && trim((string) $v) !== '');
                        if (!empty($preferred)) {
                            return implode(', ', array_map(fn ($v) => trim((string) $v), $preferred));
                        }
                        $scalars = array_filter($loc, fn ($v) => is_scalar($v) && trim((string) $v) !== '');

                        return implode(', ', array_map(fn ($v) => trim((string) $v), $scalars));
                    })
                    ->filter()
                    ->unique()
                    ->values()
                    ->all();
                $plots = FarmPlotModel::whereIn('production_unit_id', $unitIds)->get();
                $plotCount = $plots->count();
                $areaSum = (float) $plots->sum('area');
                $totalArea = $areaSum > 0 ? round($areaSum, 2) : round((float) $units->sum('area'), 2);
                $localPlotRatio = $plotCount > 0 ? 100.0 : 0.0;
            }
        }

        // 2. ACTIVE Members & Local Address Ratio (Tenant scoped)
        $memberCount = 0;
        $localMemberRatio = 0.0;
        if ($coopId) {
            $activeMembers = MemberModel::where('cooperative_id', $coopId)
                ->where('status', 'ACTIVE')
                ->get(['id', 'identity_information']);
            $memberCount = $activeMembers->count();
            if ($memberCount > 0) {
                $withAddress = $activeMembers->filter(function ($m) {
                    $info = is_array($m->identity_information) ? $m->identity_information : [];

                    return !empty(trim((string) ($info['address'] ?? $info['permanent_address'] ?? '')));
                })->count();
                $localMemberRatio = round(($withAddress / $memberCount) * 100, 1);
            }
        }

        // 3. Harvest volume & Traceability Lots (Tenant scoped)
        $harvestTons = 0.0;
        $lotCount = 0;
        if ($coopId) {
            $harvestKg = HarvestModel::whereHas(
                'plot.productionUnit',
                fn ($q) => $q->where('cooperative_id', $coopId)
            )->sum('quantity');
            $harvestTons = round(((float) $harvestKg) / 1000, 2);

            $lotCount = LotModel::where(function ($lotQ) use ($coopId, $productId) {
                $lotQ->whereHas('harvest.plot.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId));
                if ($productId) {
                    $lotQ->orWhereHas('products', fn ($pq) => $pq->where('products.id', $productId)->where('products.cooperative_id', $coopId));
                }
            })->count();
        }

        // 4. Farming logs & PHI compliance (Tenant scoped, excluding REJECTED/VOIDED logs & CANCELLED PHI)
        $phiCount = 0;
        $farmingLogCount = 0;
        $phiCompliantRate = 0.0;
        if ($coopId) {
            $farmingLogCount = FarmingLogModel::whereNotIn('status', ['REJECTED', 'VOIDED'])
                ->whereHas('plot.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId))
                ->count();
            $phiBase = PhiCalculationModel::whereNotIn('status', ['CANCELLED', 'VOIDED'])
                ->whereHas('farmingLog', function ($fq) use ($coopId) {
                    $fq->whereNotIn('status', ['REJECTED', 'VOIDED'])
                        ->whereHas('plot.productionUnit', fn ($q) => $q->where('cooperative_id', $coopId));
                });
            $phiCount = (clone $phiBase)->count();
            if ($phiCount > 0) {
                $safeCount = (clone $phiBase)
                    ->where(function ($q) {
                        $q->where('status', 'SAFE')
                            ->orWhere('safety_date', '<=', now()->format('Y-m-d'))
                            ->orWhereNull('status');
                    })
                    ->count();
                $phiCompliantRate = round(($safeCount / $phiCount) * 100, 1);
            } elseif ($farmingLogCount > 0) {
                $phiCompliantRate = 100.0;
            }
        }

        // 5. Real Evidences attached to application or cooperative vault (excluding REJECTED/SUPERSEDED/expired)
        $todayStr = now()->format('Y-m-d');
        $evidences = collect();
        if ($application) {
            $evidences = $application->evidences
                ->whereNotIn('status', ['REJECTED', 'SUPERSEDED'])
                ->filter(fn ($ev) => !$ev->valid_to || $ev->valid_to->format('Y-m-d') >= $todayStr);
        }
        if ($evidences->isEmpty() && $coopId) {
            $evidences = EvidenceModel::withoutTenantScope()
                ->where('cooperative_id', $coopId)
                ->whereNotIn('status', ['REJECTED', 'SUPERSEDED'])
                ->where(function ($q) use ($todayStr) {
                    $q->whereNull('valid_to')->orWhereDate('valid_to', '>=', $todayStr);
                })
                ->get();
        }

        $hasEvidenceMatching = function (array $types, array $keywords) use ($evidences): bool {
            return $evidences->contains(function ($ev) use ($types, $keywords) {
                if (in_array(strtoupper((string) $ev->evidence_type), $types, true)) {
                    return true;
                }
                if (!empty($ev->semantic_tag) && in_array(strtoupper((string) $ev->semantic_tag), $types, true)) {
                    return true;
                }
                $title = mb_strtolower((string) ($ev->title ?? ''));
                foreach ($keywords as $kw) {
                    if (str_contains($title, $kw)) {
                        return true;
                    }
                }

                return false;
            });
        };

        $vietgapInfo = is_array($product?->quality_information) ? ($product->quality_information['vietgap'] ?? []) : [];
        $specInfo = is_array($product?->specification) ? $product->specification : [];
        $qualInfo = is_array($product?->quality_information) ? $product->quality_information : [];

        $hasEnvEvidence = $hasEvidenceMatching(['ENVIRONMENTAL', 'MC_08_ENVIRONMENT', 'ENVIRONMENTAL_COMMITMENT'], ['môi trường', 'bvmt']);
        $hasMarketEvidence = $hasEvidenceMatching(['MARKET_CONTRACT', 'SUPPLY_CONTRACT', 'MC_11_MARKET_PROMOTION'], ['bao tiêu', 'siêu thị', 'phân phối', 'xúc tiến']);
        $hasPackagingEvidence = $hasEvidenceMatching(['PACKAGING_LABEL', 'MC_06_BARCODE_QR', 'PACKAGING_AND_QR_LABEL'], ['bao bì', 'nhãn', 'qr', 'gs1', 'mã vạch']);
        $hasStoryEvidence = $hasEvidenceMatching(['PRODUCT_STORY', 'MC_12_PRODUCT_STORY'], ['câu chuyện', 'story', 'thuyết minh']);
        $hasLabEvidence = $hasEvidenceMatching(['LAB_TEST', 'TEST_RESULT', 'MC_05_LAB_TEST', 'TEST_RESULT_CERTIFICATE'], ['kiểm nghiệm', 'attp', 'brix', 'quatest', 'iso 17025']);
        $hasVietgapEvidence = $hasEvidenceMatching(['CERTIFICATE', 'MC_09_QUALITY_SYSTEM', 'VIETGAP_CERTIFICATE'], ['vietgap', 'globalgap', 'haccp', 'iso 22000']);
        $hasIpEvidence = $hasEvidenceMatching(['IP_CERTIFICATE', 'MC_07_IP_PROTECTION', 'IP_TRADEMARK_CERTIFICATE'], ['sở hữu trí tuệ', 'nhãn hiệu', 'chỉ dẫn địa lý', 'shtt']);

        $vietgapValidUntil = $vietgapInfo['valid_until'] ?? null;
        $vietgapNotExpired = empty($vietgapValidUntil) || $vietgapValidUntil >= now()->format('Y-m-d');
        $hasValidVietgap = ((!empty($vietgapInfo['cert_number']) && $vietgapNotExpired) || $hasVietgapEvidence);

        return [
            'coop_address' => $contact['address'] ?? (!empty($unitLocations) ? implode(', ', $unitLocations) : 'Chưa cập nhật địa chỉ'),
            'total_area_ha' => $totalArea,
            'plot_count' => $plotCount,
            'local_plot_ratio' => $localPlotRatio,
            'member_count' => $memberCount,
            'local_member_ratio' => $localMemberRatio,
            'contract_volume_tons' => $harvestTons,
            'lot_count' => $lotCount,
            'has_market_evidence' => $hasMarketEvidence,
            'has_env_evidence' => $hasEnvEvidence,
            'has_packaging_evidence' => $hasPackagingEvidence,
            'has_story_evidence' => $hasStoryEvidence,
            'has_lab_evidence' => $hasLabEvidence,
            'has_valid_vietgap' => $hasValidVietgap,
            'has_ip_evidence' => $hasIpEvidence,
            'has_gtin_or_lot' => !empty($product?->gtin_barcode) || $lotCount > 0,
            'has_product_description' => !empty(trim((string) ($product?->description ?? ''))),
            'has_product_packaging' => !empty($specInfo['packaging'] ?? null),
            'standard_applied' => $product?->standard_applied,
            'vietgap_cert_number' => $vietgapInfo['cert_number'] ?? ($hasVietgapEvidence ? 'Đính kèm kho minh chứng' : 'Chưa cập nhật'),
            'vietgap_valid_until' => $vietgapValidUntil ?? 'Chưa cập nhật',
            'brix_average' => $specInfo['brix'] ?? null,
            'phi_count' => $phiCount,
            'farming_log_count' => $farmingLogCount,
            'phi_compliant_rate' => $phiCompliantRate,
            'trademark_registered' => $qualInfo['trademark'] ?? null,
        ];
    }

    /**
     * Tính điểm gợi ý theo tỷ lệ đạt chuẩn (0..1) nhân với max_score động của chỉ tiêu.
     * Bảo đảm tương thích ngược 100% với QĐ 148/1489 đồng thời co giãn đúng khi phiên bản mới tăng/giảm trọng số.
     */
    private function scaledScore(float $ratio, ?IndicatorModel $indicator, float $defaultMax): float
    {
        $max = (float) ($indicator?->max_score ?? $defaultMax);

        return round(max(0.0, min(1.0, $ratio)) * $max, 1);
    }

    private function evaluateLocalRawMaterials(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = 0.0;
        if ($ctx['plot_count'] > 0 && $ctx['total_area_ha'] > 0) {
            $ratio = $ctx['local_plot_ratio'] >= 100.0 ? 1.0 : ($ctx['local_plot_ratio'] >= 70.0 ? 0.7 : 0.5);
        }
        $score = $this->scaledScore($ratio, $indicator, 10.0);

        $reason = $score > 0
            ? "{$ctx['local_plot_ratio']}% diện tích vùng trồng ({$ctx['total_area_ha']} ha, {$ctx['plot_count']} thửa) nằm tại vùng sản xuất địa phương ({$ctx['coop_address']})."
            : 'Chưa có dữ liệu thửa đất vùng nguyên liệu thuộc Hợp tác xã trong hệ thống.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-A.1.1',
            'indicator_name' => $indicator?->name ?? 'Tỷ lệ sử dụng nguyên liệu địa phương trong tỉnh',
            'max_score' => (float) ($indicator?->max_score ?? 10.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'FARM_PLOT',
            'source_data' => [
                'plot_count' => $ctx['plot_count'],
                'area_ha' => $ctx['total_area_ha'],
                'local_ratio' => $ctx['local_plot_ratio'].'%',
                'locations' => $ctx['coop_address'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-A.1.1'),
        ];
    }

    private function evaluateLocalLabor(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = 0.0;
        if ($ctx['member_count'] > 0) {
            $ratio = $ctx['local_member_ratio'] >= 80.0 ? 1.0 : ($ctx['local_member_ratio'] >= 50.0 ? 0.6 : 0.2);
        }
        $score = $this->scaledScore($ratio, $indicator, 5.0);

        $reason = $ctx['member_count'] > 0
            ? "Hệ thống ghi nhận {$ctx['member_count']} thành viên HTX đang hoạt động (tỷ lệ có hồ sơ thường trú địa phương: {$ctx['local_member_ratio']}%)."
            : 'Chưa ghi nhận thành viên HTX ở trạng thái ACTIVE tham gia sản xuất.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-A.2.1',
            'indicator_name' => $indicator?->name ?? 'Tỷ lệ lao động địa phương có hợp đồng hoặc thành viên HTX',
            'max_score' => (float) ($indicator?->max_score ?? 5.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'MEMBER_LIST',
            'source_data' => [
                'total_members' => $ctx['member_count'],
                'local_ratio' => $ctx['local_member_ratio'].'%',
                'contract_type' => 'Hợp đồng liên kết sản xuất & thành viên HTX',
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-A.2.1'),
        ];
    }

    private function evaluateSupplyChainLinkage(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $formattedVolume = number_format((float) $ctx['contract_volume_tons'], 2, ',', '.');
        $ratio = 0.0;
        if ($ctx['has_market_evidence'] && $ctx['contract_volume_tons'] > 0) {
            $ratio = 1.0;
        } elseif ($ctx['contract_volume_tons'] > 0 || $ctx['has_market_evidence']) {
            $ratio = 0.7;
        }
        $score = $this->scaledScore($ratio, $indicator, 10.0);

        $reason = $score > 0
            ? "Sản lượng thu hoạch ghi nhận đạt {$formattedVolume} tấn/năm"
                .($ctx['has_market_evidence'] ? ', đã đính kèm hợp đồng liên kết bao tiêu tiêu thụ sản phẩm.' : ' (cần bổ sung bản scan hợp đồng bao tiêu để đạt điểm tối đa).')
            : 'Chưa ghi nhận sản lượng thu hoạch hoặc hợp đồng bao tiêu chuỗi giá trị.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-A.3.1',
            'indicator_name' => $indicator?->name ?? 'Năng lực liên kết chuỗi giá trị tiêu thụ sản phẩm',
            'max_score' => (float) ($indicator?->max_score ?? 10.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'SUPPLY_CONTRACT',
            'source_data' => [
                'volume_tons_per_year' => $ctx['contract_volume_tons'],
                'has_supply_contract' => $ctx['has_market_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-A.3.1'),
        ];
    }

    private function evaluateEnvironmentProtection(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = $ctx['has_env_evidence'] ? 1.0 : ($ctx['plot_count'] > 0 ? 0.4 : 0.0);
        $score = $this->scaledScore($ratio, $indicator, 15.0);
        $reason = $ctx['has_env_evidence']
            ? 'HTX đã tải lên hồ sơ cam kết Bảo vệ môi trường & thu gom bao bì thuốc BVTV hợp lệ.'
            : ($score > 0
                ? 'Đã có vùng canh tác sản xuất sạch nhưng chưa đính kèm minh chứng cam kết BVMT (MC_08_ENVIRONMENT).'
                : 'Chưa có hồ sơ bảo vệ môi trường (cần bổ sung để đủ điều kiện nộp hồ sơ).');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-A.4.1',
            'indicator_name' => $indicator?->name ?? 'Cam kết BVMT, thu gom bao gói BVTV và xử lý phụ phẩm hữu cơ',
            'max_score' => (float) ($indicator?->max_score ?? 15.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'ENVIRONMENTAL_COMMITMENT',
            'source_data' => [
                'has_environment_evidence' => $ctx['has_env_evidence'],
                'plot_count' => $ctx['plot_count'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-A.4.1'),
        ];
    }

    private function evaluateDistributionChannels(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = $ctx['has_market_evidence'] ? 1.0 : ($ctx['lot_count'] > 0 || $ctx['contract_volume_tons'] > 0 ? 0.625 : 0.0);
        $score = $this->scaledScore($ratio, $indicator, 8.0);
        $reason = $ctx['has_market_evidence']
            ? 'Đã có minh chứng hợp đồng phân phối bán lẻ / kênh xúc tiến thương mại.'
            : ($score > 0 ? 'Đã ghi nhận lô hàng/sản lượng lưu thông, đề nghị bổ sung hợp đồng kênh phân phối.' : 'Chưa ghi nhận dữ liệu kênh phân phối hoặc lô hàng xuất bán.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-B.1.1',
            'indicator_name' => $indicator?->name ?? 'Thị trường và hệ thống kênh phân phối bán lẻ / sàn TMĐT',
            'max_score' => (float) ($indicator?->max_score ?? 8.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'DISTRIBUTION_CHANNEL',
            'source_data' => [
                'has_market_evidence' => $ctx['has_market_evidence'],
                'lot_count' => $ctx['lot_count'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-B.1.1'),
        ];
    }

    private function evaluatePackagingAndQr(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = ($ctx['has_gtin_or_lot'] || $ctx['has_packaging_evidence'])
            ? (($ctx['has_gtin_or_lot'] && $ctx['has_product_packaging']) || $ctx['has_packaging_evidence'] ? 1.0 : (5.0 / 7.0))
            : 0.0;
        $score = $this->scaledScore($ratio, $indicator, 7.0);

        $reason = $score > 0
            ? 'Sản phẩm đáp ứng ghi nhãn hàng hóa (NĐ 43/2017/NĐ-CP & NĐ 111/2021/NĐ-CP) và có mã truy xuất GS1 / QR gắn mã lô (TCVN 12850:2019 & TT 17/2021/TT-BNNPTNT).'
            : 'Chưa ghi nhận mã GTIN GS1, lô truy xuất nguồn gốc hoặc minh chứng bao bì nhãn mác.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-B.1.2',
            'indicator_name' => $indicator?->name ?? 'Bao bì đạt chuẩn ghi nhãn và có mã QR truy xuất nguồn gốc lô hàng',
            'max_score' => (float) ($indicator?->max_score ?? 7.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'PACKAGING_AND_QR_LABEL',
            'source_data' => [
                'standard' => 'NĐ 43/2017/NĐ-CP, NĐ 111/2021/NĐ-CP & TCVN 12850:2019',
                'lot_count' => $ctx['lot_count'],
                'has_packaging_evidence' => $ctx['has_packaging_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-B.1.2'),
        ];
    }

    private function evaluateProductStory(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = $ctx['has_story_evidence'] ? 1.0 : ($ctx['has_product_description'] ? 0.6 : 0.0);
        $score = $this->scaledScore($ratio, $indicator, 10.0);
        $reason = $ctx['has_story_evidence']
            ? 'Đã đính kèm tài liệu thuyết minh câu chuyện sản phẩm gắn với vùng trồng và giá trị địa phương.'
            : ($score > 0 ? 'Đã có mô tả nguồn gốc sản phẩm trên hồ sơ, cần đính kèm bản thuyết minh chi tiết (MC_12_PRODUCT_STORY).' : 'Chưa có thuyết minh câu chuyện sản phẩm.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-B.2.1',
            'indicator_name' => $indicator?->name ?? 'Nội dung & Hình thức thể hiện câu chuyện sản phẩm văn hóa nông sản',
            'max_score' => (float) ($indicator?->max_score ?? 10.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'PRODUCT_STORY',
            'source_data' => [
                'has_story_evidence' => $ctx['has_story_evidence'],
                'has_product_description' => $ctx['has_product_description'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-B.2.1'),
        ];
    }

    private function evaluateSensoryAndBrix(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $brix = $ctx['brix_average'];
        $ratio = ($ctx['has_lab_evidence'] || ($brix !== null && (float) $brix >= 7.0))
            ? 1.0
            : ($brix !== null || !empty($ctx['standard_applied']) ? 0.6 : 0.0);
        $score = $this->scaledScore($ratio, $indicator, 10.0);

        $brixDisplay = $brix !== null ? (string) $brix : 'Chưa đo';
        $reason = $ratio >= 1.0
            ? "Hồ sơ kỹ thuật & kiểm nghiệm ISO 17025 xác nhận chỉ tiêu cảm quan/dinh dưỡng đạt chuẩn (Brix: {$brixDisplay})."
            : ($score > 0 ? 'Đã có thông số cơ bản nhưng thiếu phiếu kết quả kiểm nghiệm ATTP chuẩn ISO/IEC 17025.' : 'Chưa cập nhật phiếu kiểm nghiệm chất lượng ATTP & chỉ tiêu cảm quan.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-C.1.1',
            'indicator_name' => $indicator?->name ?? 'Chỉ tiêu cảm quan, độ ngọt Brix & kiểm nghiệm dinh dưỡng ISO 17025',
            'max_score' => (float) ($indicator?->max_score ?? 10.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'TEST_RESULT_CERTIFICATE',
            'source_data' => [
                'brix_degree' => $brixDisplay,
                'has_lab_evidence' => $ctx['has_lab_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-C.1.1'),
        ];
    }

    private function evaluateVietGapCertification(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = $ctx['has_valid_vietgap'] ? 1.0 : (!empty($ctx['standard_applied']) ? 0.5 : 0.0);
        $score = $this->scaledScore($ratio, $indicator, 10.0);
        $reason = $ctx['has_valid_vietgap']
            ? "HTX sở hữu Giấy chứng nhận VietGAP/GlobalGAP số hiệu {$ctx['vietgap_cert_number']} (hạn {$ctx['vietgap_valid_until']})."
            : ($score > 0 ? 'Sản phẩm có áp dụng TCCS nhưng chưa ghi nhận số chứng nhận VietGAP còn hiệu lực.' : 'Chưa có chứng nhận VietGAP / hệ thống quản lý chất lượng tiên tiến.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-C.2.1',
            'indicator_name' => $indicator?->name ?? 'Giấy chứng nhận VietGAP hoặc tương đương còn hiệu lực',
            'max_score' => (float) ($indicator?->max_score ?? 10.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'VIETGAP_CERTIFICATE',
            'source_data' => [
                'certificate_number' => $ctx['vietgap_cert_number'],
                'valid_until' => $ctx['vietgap_valid_until'],
                'valid' => $ctx['has_valid_vietgap'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-C.2.1'),
        ];
    }

    private function evaluatePhiQuarantine(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $hasLogs = $ctx['phi_count'] > 0 || $ctx['farming_log_count'] > 0;
        $ratio = $hasLogs && $ctx['phi_compliant_rate'] >= 100.0 ? 1.0 : ($hasLogs && $ctx['phi_compliant_rate'] >= 80.0 ? 0.6 : 0.0);
        $score = $this->scaledScore($ratio, $indicator, 5.0);

        $reason = $hasLogs
            ? "Nhật ký canh tác ghi nhận {$ctx['farming_log_count']} hoạt động với tỷ lệ tuân thủ thời gian cách ly thuốc BVTV (PHI) đạt {$ctx['phi_compliant_rate']}% (TT 17/2021/TT-BNNPTNT & TCVN 12850:2019)."
            : 'Chưa phát sinh nhật ký canh tác điện tử & dữ liệu kiểm soát PHI trên hệ thống.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-C.2.2',
            'indicator_name' => $indicator?->name ?? 'Tuân thủ thời gian cách ly PHI và kiểm soát an toàn tồn dư BVTV',
            'max_score' => (float) ($indicator?->max_score ?? 5.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'PHI_LOG',
            'source_data' => [
                'quarantine_compliance' => "{$ctx['phi_compliant_rate']}%",
                'phi_records' => $ctx['phi_count'],
                'farming_logs' => $ctx['farming_log_count'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-C.2.2'),
        ];
    }

    private function evaluateTrademarkAndIp(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $ratio = (!empty($ctx['trademark_registered']) || $ctx['has_ip_evidence']) ? 1.0 : 0.0;
        $score = $this->scaledScore($ratio, $indicator, 10.0);
        $trademarkName = $ctx['trademark_registered'] ?: 'Nhãn hiệu theo minh chứng SHTT';
        $reason = $score > 0
            ? "HTX có hồ sơ bảo hộ sở hữu trí tuệ / quyền sử dụng nhãn hiệu '{$trademarkName}'."
            : 'Chưa cập nhật văn bằng bảo hộ nhãn hiệu hoặc chứng nhận Sở hữu trí tuệ.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => $indicator?->code ?? 'TC-C.3.1',
            'indicator_name' => $indicator?->name ?? 'Văn bằng bảo hộ sở hữu trí tuệ / Quyền sử dụng nhãn hiệu chứng nhận',
            'max_score' => (float) ($indicator?->max_score ?? 10.0),
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'IP_TRADEMARK_CERTIFICATE',
            'source_data' => [
                'certified_trademark' => $ctx['trademark_registered'] ?? 'Chưa cập nhật',
                'has_ip_evidence' => $ctx['has_ip_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, $indicator?->code ?? 'TC-C.3.1'),
        ];
    }

    private function getScoringSteps($rules, string $indicatorCode): array
    {
        foreach ($rules as $rule) {
            $cfg = is_array($rule->configuration) ? $rule->configuration : [];
            $linkedCode = $cfg['indicator_code'] ?? null;
            if (
                $rule->rule_code === "RULE-{$indicatorCode}"
                || $linkedCode === $indicatorCode
                || $rule->rule_code === $indicatorCode
            ) {
                if (!empty($cfg['steps']) && is_array($cfg['steps'])) {
                    return $cfg['steps'];
                }
            }
        }

        return [];
    }
}
