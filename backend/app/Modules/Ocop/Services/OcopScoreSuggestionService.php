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
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class OcopScoreSuggestionService
{
    /**
     * Analyze HTX real data and criteria scoring rules to provide
     * intelligent score suggestions with clear rationale for an OCOP application.
     */
    public function getScoreSuggestions(string $applicationId): array
    {
        $application = OcopApplicationModel::withoutTenantScope()->with([
            'cooperative',
            'product',
            'criteriaVersion.groups.criteria.indicators',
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

        // Fetch scoring rules for the criteria version
        $scoringRules = ScoringRuleModel::where('criteria_version_id', $application->criteria_version_id)
            ->get()
            ->keyBy(fn ($r) => $r->configuration['indicator_code'] ?? $r->rule_code);

        $htxContext = $this->gatherHtxContext($coop?->id, $product?->id, $application);

        $indicators = [];
        if ($version && $version->groups) {
            foreach ($version->groups as $group) {
                foreach ($group->criteria as $criterion) {
                    foreach ($criterion->indicators as $indicator) {
                        $indicators[$indicator->code] = $indicator;
                    }
                }
            }
        }

        $suggestions = [];
        $totalScore = 0.0;

        // 1. TC-A.1.1: Local Raw Material (10.0 pts)
        $s1 = $this->evaluateLocalRawMaterials($indicators['TC-A.1.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-A.1.1'] = $s1;
        $totalScore += $s1['suggested_score'];

        // 2. TC-A.2.1: Local Labor (5.0 pts)
        $s2 = $this->evaluateLocalLabor($indicators['TC-A.2.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-A.2.1'] = $s2;
        $totalScore += $s2['suggested_score'];

        // 3. TC-A.3.1: Supply Chain Linkage (10.0 pts)
        $s3 = $this->evaluateSupplyChainLinkage($indicators['TC-A.3.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-A.3.1'] = $s3;
        $totalScore += $s3['suggested_score'];

        // 4. TC-A.4.1: Environmental Protection (15.0 pts)
        $s4 = $this->evaluateEnvironmentProtection($indicators['TC-A.4.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-A.4.1'] = $s4;
        $totalScore += $s4['suggested_score'];

        // 5. TC-B.1.1: Distribution Channels (8.0 pts)
        $s5 = $this->evaluateDistributionChannels($indicators['TC-B.1.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-B.1.1'] = $s5;
        $totalScore += $s5['suggested_score'];

        // 6. TC-B.1.2: Packaging & QR Traceability (7.0 pts)
        $s6 = $this->evaluatePackagingAndQr($indicators['TC-B.1.2'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-B.1.2'] = $s6;
        $totalScore += $s6['suggested_score'];

        // 7. TC-B.2.1: Product Story (10.0 pts)
        $s7 = $this->evaluateProductStory($indicators['TC-B.2.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-B.2.1'] = $s7;
        $totalScore += $s7['suggested_score'];

        // 8. TC-C.1.1: Sensory, Brix & Nutrition (10.0 pts)
        $s8 = $this->evaluateSensoryAndBrix($indicators['TC-C.1.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-C.1.1'] = $s8;
        $totalScore += $s8['suggested_score'];

        // 9. TC-C.2.1: VietGAP Certification (10.0 pts)
        $s9 = $this->evaluateVietGapCertification($indicators['TC-C.2.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-C.2.1'] = $s9;
        $totalScore += $s9['suggested_score'];

        // 10. TC-C.2.2: Pesticide Residue & PHI Quarantine (5.0 pts)
        $s10 = $this->evaluatePhiQuarantine($indicators['TC-C.2.2'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-C.2.2'] = $s10;
        $totalScore += $s10['suggested_score'];

        // 11. TC-C.3.1: Intellectual Property & Trademark (10.0 pts)
        $s11 = $this->evaluateTrademarkAndIp($indicators['TC-C.3.1'] ?? null, $htxContext, $scoringRules);
        $suggestions['TC-C.3.1'] = $s11;
        $totalScore += $s11['suggested_score'];

        $totalScore = round($totalScore, 1);

        // Star classification prediction & mandatory condition checks per QĐ 148 & QĐ 1489
        $hasVietgap = $s9['suggested_score'] >= 10.0;
        $hasEnvironment = $s4['suggested_score'] >= 6.0;
        $hasLocalRawMaterial = $s1['suggested_score'] >= 5.0;
        $hasPackagingQr = $s6['suggested_score'] >= 5.0;
        $hasPhiSafety = $s10['suggested_score'] >= 5.0;

        $isCentralTier = ((int) ($application->target_star ?? 4) >= 5) || ($application->eval_level === 'CENTRAL');

        if ($totalScore >= 90.0 && $hasVietgap && $hasEnvironment && $hasPhiSafety && $hasPackagingQr) {
            $predictedStar = $isCentralTier ? '5_STAR' : '4_STAR';
            $predictedStarLabel = $isCentralTier ? '5 Sao OCOP Quốc gia' : '4 Sao OCOP (Tiềm năng 5 Sao Quốc gia)';
        } elseif ($totalScore >= 70.0 && $hasVietgap && $hasEnvironment && $hasPhiSafety && $hasPackagingQr) {
            $predictedStar = '4_STAR';
            $predictedStarLabel = '4 Sao OCOP';
        } elseif ($totalScore >= 50.0 && $hasEnvironment && $hasPhiSafety && $hasPackagingQr && $hasLocalRawMaterial) {
            $predictedStar = '3_STAR';
            $predictedStarLabel = '3 Sao OCOP';
        } elseif ($totalScore >= 30.0) {
            $predictedStar = '2_STAR';
            $predictedStarLabel = '2 Sao OCOP (Chưa đạt 3 Sao cấp tỉnh)';
        } elseif ($totalScore > 0.0) {
            $predictedStar = '1_STAR';
            $predictedStarLabel = '1 Sao OCOP';
        } else {
            $predictedStar = 'UNRATED';
            $predictedStarLabel = 'Chưa đủ dữ liệu / Chưa xếp hạng';
        }

        return [
            'application_id' => $application->id,
            'application_number' => $application->application_number,
            'criteria_version_code' => $version?->version_code ?? 'OCOP-QD1489-2025-FRESH',
            'product_name' => $product?->product_name ?? 'Chưa cập nhật sản phẩm',
            'cooperative_name' => $coop?->legal_name ?? 'Chưa cập nhật Hợp tác xã',
            'total_suggested_score' => $totalScore,
            'max_possible_score' => 100.0,
            'predicted_star' => $predictedStar,
            'predicted_star_label' => $predictedStarLabel,
            'mandatory_conditions_evaluation' => [
                'all_conditions_satisfied' => $hasVietgap && $hasEnvironment && $hasLocalRawMaterial && $hasPackagingQr && $hasPhiSafety,
                'vietgap_valid_for_4_star' => [
                    'satisfied' => $hasVietgap,
                    'note' => $hasVietgap
                        ? "Đã xác nhận chứng nhận chất lượng ({$htxContext['vietgap_cert_number']}, hạn {$htxContext['vietgap_valid_until']})."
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
                    'note' => $htxContext['plot_count'] > 0
                        ? "Ghi nhận {$htxContext['plot_count']} thửa đất ({$htxContext['total_area_ha']} ha) tại vùng nguyên liệu địa phương."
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
                    'note' => $htxContext['phi_count'] > 0 || $htxContext['farming_log_count'] > 0
                        ? "Tỷ lệ tuân thủ thời gian cách ly PHI đạt {$htxContext['phi_compliant_rate']}% ({$htxContext['farming_log_count']} nhật ký)."
                        : 'Chưa phát sinh dữ liệu nhật ký canh tác & kiểm soát PHI.',
                ],
            ],
            'suggestions' => $suggestions,
        ];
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

        $hasEnvEvidence = $hasEvidenceMatching(['ENVIRONMENTAL', 'MC_08_ENVIRONMENT'], ['môi trường', 'bvmt']);
        $hasMarketEvidence = $hasEvidenceMatching(['MARKET_CONTRACT', 'SUPPLY_CONTRACT', 'MC_11_MARKET_PROMOTION'], ['bao tiêu', 'siêu thị', 'phân phối', 'xúc tiến']);
        $hasPackagingEvidence = $hasEvidenceMatching(['PACKAGING_LABEL', 'MC_06_BARCODE_QR'], ['bao bì', 'nhãn', 'qr', 'gs1', 'mã vạch']);
        $hasStoryEvidence = $hasEvidenceMatching(['PRODUCT_STORY', 'MC_12_PRODUCT_STORY'], ['câu chuyện', 'story', 'thuyết minh']);
        $hasLabEvidence = $hasEvidenceMatching(['LAB_TEST', 'TEST_RESULT', 'MC_05_LAB_TEST'], ['kiểm nghiệm', 'attp', 'brix', 'quatest', 'iso 17025']);
        $hasVietgapEvidence = $hasEvidenceMatching(['CERTIFICATE', 'MC_09_QUALITY_SYSTEM'], ['vietgap', 'globalgap', 'haccp', 'iso 22000']);
        $hasIpEvidence = $hasEvidenceMatching(['IP_CERTIFICATE', 'MC_07_IP_PROTECTION'], ['sở hữu trí tuệ', 'nhãn hiệu', 'chỉ dẫn địa lý', 'shtt']);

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

    private function evaluateLocalRawMaterials(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = 0.0;
        if ($ctx['plot_count'] > 0 && $ctx['total_area_ha'] > 0) {
            $score = $ctx['local_plot_ratio'] >= 100.0 ? 10.0 : ($ctx['local_plot_ratio'] >= 70.0 ? 7.0 : 5.0);
        }

        $reason = $score > 0
            ? "{$ctx['local_plot_ratio']}% diện tích vùng trồng ({$ctx['total_area_ha']} ha, {$ctx['plot_count']} thửa) nằm tại vùng sản xuất địa phương ({$ctx['coop_address']})."
            : 'Chưa có dữ liệu thửa đất vùng nguyên liệu thuộc Hợp tác xã trong hệ thống.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-A.1.1',
            'indicator_name' => $indicator?->name ?? 'Tỷ lệ sử dụng nguyên liệu địa phương trong tỉnh',
            'max_score' => 10.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'FARM_PLOT',
            'source_data' => [
                'plot_count' => $ctx['plot_count'],
                'area_ha' => $ctx['total_area_ha'],
                'local_ratio' => $ctx['local_plot_ratio'].'%',
                'locations' => $ctx['coop_address'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-A.1.1'),
        ];
    }

    private function evaluateLocalLabor(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = 0.0;
        if ($ctx['member_count'] > 0) {
            $score = $ctx['local_member_ratio'] >= 80.0 ? 5.0 : ($ctx['local_member_ratio'] >= 50.0 ? 3.0 : 1.0);
        }

        $reason = $ctx['member_count'] > 0
            ? "Hệ thống ghi nhận {$ctx['member_count']} thành viên HTX đang hoạt động (tỷ lệ có hồ sơ thường trú địa phương: {$ctx['local_member_ratio']}%)."
            : 'Chưa ghi nhận thành viên HTX ở trạng thái ACTIVE tham gia sản xuất.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-A.2.1',
            'indicator_name' => $indicator?->name ?? 'Tỷ lệ lao động địa phương có hợp đồng hoặc thành viên HTX',
            'max_score' => 5.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'MEMBER_LIST',
            'source_data' => [
                'total_members' => $ctx['member_count'],
                'local_ratio' => $ctx['local_member_ratio'].'%',
                'contract_type' => 'Hợp đồng liên kết sản xuất & thành viên HTX',
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-A.2.1'),
        ];
    }

    private function evaluateSupplyChainLinkage(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $formattedVolume = number_format((float) $ctx['contract_volume_tons'], 2, ',', '.');
        $score = 0.0;
        if ($ctx['has_market_evidence'] && $ctx['contract_volume_tons'] > 0) {
            $score = 10.0;
        } elseif ($ctx['contract_volume_tons'] > 0 || $ctx['has_market_evidence']) {
            $score = 7.0;
        }

        $reason = $score > 0
            ? "Sản lượng thu hoạch ghi nhận đạt {$formattedVolume} tấn/năm"
                .($ctx['has_market_evidence'] ? ', đã đính kèm hợp đồng liên kết bao tiêu tiêu thụ sản phẩm.' : ' (cần bổ sung bản scan hợp đồng bao tiêu để đạt điểm tối đa).')
            : 'Chưa ghi nhận sản lượng thu hoạch hoặc hợp đồng bao tiêu chuỗi giá trị.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-A.3.1',
            'indicator_name' => $indicator?->name ?? 'Năng lực liên kết chuỗi giá trị tiêu thụ sản phẩm',
            'max_score' => 10.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'SUPPLY_CONTRACT',
            'source_data' => [
                'volume_tons_per_year' => $ctx['contract_volume_tons'],
                'has_supply_contract' => $ctx['has_market_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-A.3.1'),
        ];
    }

    private function evaluateEnvironmentProtection(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = $ctx['has_env_evidence'] ? 15.0 : ($ctx['plot_count'] > 0 ? 6.0 : 0.0);
        $reason = $ctx['has_env_evidence']
            ? 'HTX đã tải lên hồ sơ cam kết Bảo vệ môi trường & thu gom bao bì thuốc BVTV hợp lệ.'
            : ($score > 0
                ? 'Đã có vùng canh tác sản xuất sạch nhưng chưa đính kèm minh chứng cam kết BVMT (MC_08_ENVIRONMENT).'
                : 'Chưa có hồ sơ bảo vệ môi trường (cần bổ sung để đủ điều kiện nộp hồ sơ).');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-A.4.1',
            'indicator_name' => $indicator?->name ?? 'Cam kết BVMT, thu gom bao gói BVTV và xử lý phụ phẩm hữu cơ',
            'max_score' => 15.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'ENVIRONMENTAL_COMMITMENT',
            'source_data' => [
                'has_environment_evidence' => $ctx['has_env_evidence'],
                'plot_count' => $ctx['plot_count'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-A.4.1'),
        ];
    }

    private function evaluateDistributionChannels(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = $ctx['has_market_evidence'] ? 8.0 : ($ctx['lot_count'] > 0 || $ctx['contract_volume_tons'] > 0 ? 5.0 : 0.0);
        $reason = $ctx['has_market_evidence']
            ? 'Đã có minh chứng hợp đồng phân phối bán lẻ / kênh xúc tiến thương mại.'
            : ($score > 0 ? 'Đã ghi nhận lô hàng/sản lượng lưu thông, đề nghị bổ sung hợp đồng kênh phân phối.' : 'Chưa ghi nhận dữ liệu kênh phân phối hoặc lô hàng xuất bán.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-B.1.1',
            'indicator_name' => $indicator?->name ?? 'Thị trường và hệ thống kênh phân phối bán lẻ / sàn TMĐT',
            'max_score' => 8.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'DISTRIBUTION_CHANNEL',
            'source_data' => [
                'has_market_evidence' => $ctx['has_market_evidence'],
                'lot_count' => $ctx['lot_count'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-B.1.1'),
        ];
    }

    private function evaluatePackagingAndQr(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = ($ctx['has_gtin_or_lot'] || $ctx['has_packaging_evidence'])
            ? (($ctx['has_gtin_or_lot'] && $ctx['has_product_packaging']) || $ctx['has_packaging_evidence'] ? 7.0 : 5.0)
            : 0.0;

        $reason = $score > 0
            ? 'Sản phẩm đáp ứng ghi nhãn hàng hóa (NĐ 43/2017/NĐ-CP & NĐ 111/2021/NĐ-CP) và có mã truy xuất GS1 / QR gắn mã lô (TCVN 12850:2019 & TT 17/2021/TT-BNNPTNT).'
            : 'Chưa ghi nhận mã GTIN GS1, lô truy xuất nguồn gốc hoặc minh chứng bao bì nhãn mác.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-B.1.2',
            'indicator_name' => $indicator?->name ?? 'Bao bì đạt chuẩn ghi nhãn và có mã QR truy xuất nguồn gốc lô hàng',
            'max_score' => 7.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'PACKAGING_AND_QR_LABEL',
            'source_data' => [
                'standard' => 'NĐ 43/2017/NĐ-CP, NĐ 111/2021/NĐ-CP & TCVN 12850:2019',
                'lot_count' => $ctx['lot_count'],
                'has_packaging_evidence' => $ctx['has_packaging_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-B.1.2'),
        ];
    }

    private function evaluateProductStory(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = $ctx['has_story_evidence'] ? 10.0 : ($ctx['has_product_description'] ? 6.0 : 0.0);
        $reason = $ctx['has_story_evidence']
            ? 'Đã đính kèm tài liệu thuyết minh câu chuyện sản phẩm gắn với vùng trồng và giá trị địa phương.'
            : ($score > 0 ? 'Đã có mô tả nguồn gốc sản phẩm trên hồ sơ, cần đính kèm bản thuyết minh chi tiết (MC_12_PRODUCT_STORY).' : 'Chưa có thuyết minh câu chuyện sản phẩm.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-B.2.1',
            'indicator_name' => $indicator?->name ?? 'Nội dung & Hình thức thể hiện câu chuyện sản phẩm văn hóa nông sản',
            'max_score' => 10.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'PRODUCT_STORY',
            'source_data' => [
                'has_story_evidence' => $ctx['has_story_evidence'],
                'has_product_description' => $ctx['has_product_description'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-B.2.1'),
        ];
    }

    private function evaluateSensoryAndBrix(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $brix = $ctx['brix_average'];
        $score = ($ctx['has_lab_evidence'] || ($brix !== null && (float) $brix >= 7.0))
            ? 10.0
            : ($brix !== null || !empty($ctx['standard_applied']) ? 6.0 : 0.0);

        $brixDisplay = $brix !== null ? (string) $brix : 'Chưa đo';
        $reason = $score >= 10.0
            ? "Hồ sơ kỹ thuật & kiểm nghiệm ISO 17025 xác nhận chỉ tiêu cảm quan/dinh dưỡng đạt chuẩn (Brix: {$brixDisplay})."
            : ($score > 0 ? 'Đã có thông số cơ bản nhưng thiếu phiếu kết quả kiểm nghiệm ATTP chuẩn ISO/IEC 17025.' : 'Chưa cập nhật phiếu kiểm nghiệm chất lượng ATTP & chỉ tiêu cảm quan.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-C.1.1',
            'indicator_name' => $indicator?->name ?? 'Chỉ tiêu cảm quan, độ ngọt Brix & kiểm nghiệm dinh dưỡng ISO 17025',
            'max_score' => 10.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'TEST_RESULT_CERTIFICATE',
            'source_data' => [
                'brix_degree' => $brixDisplay,
                'has_lab_evidence' => $ctx['has_lab_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-C.1.1'),
        ];
    }

    private function evaluateVietGapCertification(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = $ctx['has_valid_vietgap'] ? 10.0 : (!empty($ctx['standard_applied']) ? 5.0 : 0.0);
        $reason = $ctx['has_valid_vietgap']
            ? "HTX sở hữu Giấy chứng nhận VietGAP/GlobalGAP số hiệu {$ctx['vietgap_cert_number']} (hạn {$ctx['vietgap_valid_until']})."
            : ($score > 0 ? 'Sản phẩm có áp dụng TCCS nhưng chưa ghi nhận số chứng nhận VietGAP còn hiệu lực.' : 'Chưa có chứng nhận VietGAP / hệ thống quản lý chất lượng tiên tiến.');

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-C.2.1',
            'indicator_name' => $indicator?->name ?? 'Giấy chứng nhận VietGAP hoặc tương đương còn hiệu lực',
            'max_score' => 10.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'VIETGAP_CERTIFICATE',
            'source_data' => [
                'certificate_number' => $ctx['vietgap_cert_number'],
                'valid_until' => $ctx['vietgap_valid_until'],
                'valid' => $ctx['has_valid_vietgap'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-C.2.1'),
        ];
    }

    private function evaluatePhiQuarantine(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $hasLogs = $ctx['phi_count'] > 0 || $ctx['farming_log_count'] > 0;
        $score = $hasLogs && $ctx['phi_compliant_rate'] >= 100.0 ? 5.0 : ($hasLogs && $ctx['phi_compliant_rate'] >= 80.0 ? 3.0 : 0.0);

        $reason = $hasLogs
            ? "Nhật ký canh tác ghi nhận {$ctx['farming_log_count']} hoạt động với tỷ lệ tuân thủ thời gian cách ly thuốc BVTV (PHI) đạt {$ctx['phi_compliant_rate']}% (TT 17/2021/TT-BNNPTNT & TCVN 12850:2019)."
            : 'Chưa phát sinh nhật ký canh tác điện tử & dữ liệu kiểm soát PHI trên hệ thống.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-C.2.2',
            'indicator_name' => $indicator?->name ?? 'Tuân thủ thời gian cách ly PHI và kiểm soát an toàn tồn dư BVTV',
            'max_score' => 5.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'PHI_LOG',
            'source_data' => [
                'quarantine_compliance' => "{$ctx['phi_compliant_rate']}%",
                'phi_records' => $ctx['phi_count'],
                'farming_logs' => $ctx['farming_log_count'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-C.2.2'),
        ];
    }

    private function evaluateTrademarkAndIp(?IndicatorModel $indicator, array $ctx, $rules): array
    {
        $score = (!empty($ctx['trademark_registered']) || $ctx['has_ip_evidence']) ? 10.0 : 0.0;
        $trademarkName = $ctx['trademark_registered'] ?: 'Nhãn hiệu theo minh chứng SHTT';
        $reason = $score > 0
            ? "HTX có hồ sơ bảo hộ sở hữu trí tuệ / quyền sử dụng nhãn hiệu '{$trademarkName}'."
            : 'Chưa cập nhật văn bằng bảo hộ nhãn hiệu hoặc chứng nhận Sở hữu trí tuệ.';

        return [
            'indicator_id' => $indicator?->id,
            'indicator_code' => 'TC-C.3.1',
            'indicator_name' => $indicator?->name ?? 'Văn bằng bảo hộ sở hữu trí tuệ / Quyền sử dụng nhãn hiệu chứng nhận',
            'max_score' => 10.0,
            'suggested_score' => $score,
            'reason' => $reason,
            'auto_evidence_type' => 'IP_TRADEMARK_CERTIFICATE',
            'source_data' => [
                'certified_trademark' => $ctx['trademark_registered'] ?? 'Chưa cập nhật',
                'has_ip_evidence' => $ctx['has_ip_evidence'],
            ],
            'scoring_steps' => $this->getScoringSteps($rules, 'TC-C.3.1'),
        ];
    }

    private function getScoringSteps($rules, string $indicatorCode): array
    {
        $rule = $rules->get($indicatorCode) ?? $rules->get("RULE-{$indicatorCode}");
        if ($rule && !empty($rule->configuration['steps'])) {
            return $rule->configuration['steps'];
        }

        return [];
    }
}
