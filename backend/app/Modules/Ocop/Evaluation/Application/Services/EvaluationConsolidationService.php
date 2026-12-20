<?php

namespace Modules\Ocop\Evaluation\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\MandatoryConditionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;
use Modules\Ocop\Evaluation\Domain\Entities\ConsolidatedResult;
use Modules\Ocop\Evaluation\Domain\Entities\ProposedClassification;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\ConsolidatedResultModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorScoreModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\ProposedClassificationModel;

class EvaluationConsolidationService
{
    public function __construct(
        private readonly AuditService $auditService,
        private readonly TenantContext $tenantContext
    ) {}

    public function consolidate(string $sessionId): ConsolidatedResultModel
    {
        $session = EvaluationSessionModel::with([
            'application' => fn ($q) => $q->withoutTenantScope(),
            'application.criteriaVersion',
            'councilLevel',
            'assignments',
        ])->find($sessionId);
        if (!$session) {
            throw new DomainException(
                "Không tìm thấy phiên họp đánh giá với ID: {$sessionId}",
                'EVALUATION_SESSION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertApplicationTenantAccess($session->application?->cooperative_id);

        $assignments = $session->assignments;
        if ($assignments->isEmpty()) {
            throw new DomainException(
                'Phiên họp chưa có giám khảo nào được phân công',
                'NO_EVALUATORS_ASSIGNED',
                null,
                400
            );
        }

        // Check council quorum requirement (minimum 3 evaluators per OCOP regulations)
        if ($assignments->count() < 3) {
            throw new DomainException(
                "Hội đồng đánh giá OCOP cần tối thiểu 3 thành viên tham gia để đạt túc số (Quorum requirement) trước khi tổng hợp kết quả (hiện chỉ có {$assignments->count()} giám khảo)",
                'ERR_COUNCIL_QUORUM_NOT_MET',
                null,
                400
            );
        }

        // Check if 100% of evaluators have locked their scores
        $unlockedCount = $assignments->filter(fn ($a) => $a->status !== 'LOCKED')->count();
        if ($unlockedCount > 0) {
            throw new DomainException(
                "Tất cả {$assignments->count()} giám khảo phải khóa phiếu chấm điểm trước khi tổng hợp kết quả (hiện còn {$unlockedCount} giám khảo chưa khóa)",
                'UNLOCKED_EVALUATORS_EXIST',
                null,
                400
            );
        }

        return DB::transaction(function () use ($session, $assignments) {
            $evaluatorCount = $assignments->count();
            $assignmentIds = $assignments->pluck('id')->toArray();

            // Fetch all scores for these assignments
            $scores = EvaluatorScoreModel::whereIn('assignment_id', $assignmentIds)->get();

            // Ngưỡng lệch điểm giám khảo đọc động từ scoring_rules (mặc định 10.00)
            $versionId = $session->application?->criteria_version_id;
            $discrepancyTolerance = 10.0;
            if ($versionId) {
                $toleranceRule = ScoringRuleModel::where('criteria_version_id', $versionId)
                    ->where('rule_type', 'DISCREPANCY_TOLERANCE')
                    ->first();
                $cfgTolerance = $toleranceRule?->configuration['tolerance'] ?? null;
                if (is_numeric($cfgTolerance)) {
                    $discrepancyTolerance = (float) $cfgTolerance;
                }
            }

            // Group scores by indicator_id
            $indicatorScores = $scores->groupBy('indicator_id');

            $indicatorAverages = [];
            $discrepancyDetected = false;
            $discrepancyIndicators = [];

            foreach ($indicatorScores as $indicatorId => $scoreGroup) {
                $scoreValues = $scoreGroup->pluck('score')->map(fn ($v) => (float) $v);
                $sum = $scoreValues->sum();
                $avg = $evaluatorCount > 0 ? round($sum / $evaluatorCount, 2) : 0.0;
                $indicatorAverages[$indicatorId] = $avg;

                $maxScore = $scoreValues->max();
                $minScore = $scoreValues->min();
                if (($maxScore - $minScore) > $discrepancyTolerance) {
                    $discrepancyDetected = true;
                    $discrepancyIndicators[] = $indicatorId;
                }
            }

            // Calculate total average score
            $totalScore = round(array_sum($indicatorAverages), 2);

            $existingResult = ConsolidatedResultModel::where('evaluation_session_id', $session->id)->first();

            // Create domain entity to run score range validation invariant
            $domainResult = new ConsolidatedResult(
                id: $existingResult ? $existingResult->id : (string) Str::uuid(),
                applicationId: $session->application_id,
                evaluationSessionId: $session->id,
                totalScore: $totalScore,
                consolidationStatus: 'CALCULATED'
            );

            // Save ConsolidatedResultModel without regenerating primary key
            if ($existingResult) {
                $existingResult->update([
                    'application_id' => $domainResult->applicationId,
                    'total_score' => $domainResult->totalScore,
                    'consolidation_status' => $domainResult->consolidationStatus,
                    'calculated_at' => now(),
                ]);
                $resultModel = $existingResult;
            } else {
                $resultModel = ConsolidatedResultModel::create([
                    'id' => $domainResult->id,
                    'application_id' => $domainResult->applicationId,
                    'evaluation_session_id' => $session->id,
                    'total_score' => $domainResult->totalScore,
                    'consolidation_status' => $domainResult->consolidationStatus,
                    'calculated_at' => now(),
                ]);
            }

            // Determine Raw Star Classification theo ngưỡng cấu hình của phiên bản tiêu chí
            $thresholds = self::resolveStarThresholds($session->application?->criteriaVersion?->star_thresholds);
            $rawClassification = ProposedClassification::calculateRawClassificationWithThresholds($totalScore, $thresholds);

            // Check mandatory star-limit indicators algorithm (scoped to application criteria version)
            $versionId = $session->application?->criteria_version_id;
            $conditionMap = MandatoryConditionModel::query()
                ->where('criteria_version_id', $versionId)
                ->get()
                ->filter(fn ($c) => is_array($c->configuration) && !empty($c->configuration['indicator_code'] ?? $c->configuration['required_indicator'] ?? null))
                ->keyBy(fn ($c) => $c->configuration['indicator_code'] ?? $c->configuration['required_indicator']);

            $mandatoryIndicators = IndicatorModel::query()
                ->where('mandatory', true)
                ->when($versionId, function ($q) use ($versionId) {
                    $q->whereHas('criterion.group', fn ($gq) => $gq->where('criteria_version_id', $versionId));
                })
                ->get();
            $failedMandatory = [];

            foreach ($mandatoryIndicators as $mInd) {
                $avg = $indicatorAverages[$mInd->id] ?? 0.0;
                $condition = $conditionMap->get($mInd->code);
                $minScore = $condition
                    ? (float) ($condition->configuration['min_score'] ?? 0.0)
                    : 0.0;
                $failed = $minScore > 0.0 ? $avg < $minScore : $avg <= 0.0;
                if ($failed) {
                    $failedMandatory[] = trim(($mInd->name ?? $mInd->code)
                        .($minScore > 0.0 ? " (điểm TB {$avg}/ngưỡng tối thiểu {$minScore})" : ''));
                }
            }

            $proposedLevel = $rawClassification;
            $reasons = [];

            if ($discrepancyDetected) {
                $reasons[] = "CẢNH BÁO: Phát hiện độ lệch điểm giữa các giám khảo vượt quá {$discrepancyTolerance} điểm (SCORE_DISCREPANCY_DETECTED).";
            }

            // Apply Star-limit Downgrade Algorithm if mandatory indicator not passed and score >= ngưỡng 3 sao
            $threeStarFloor = (float) ($thresholds['3'] ?? 50.0);
            if (!empty($failedMandatory) && $totalScore >= $threeStarFloor) {
                if (in_array($rawClassification, ['4_STAR', '5_STAR'], true)) {
                    $proposedLevel = '3_STAR';
                    $reasons[] = 'Tự động khống chế hạ mức xếp hạng xuống 3_STAR do không đạt chỉ tiêu bắt buộc dấu sao (*): '.implode(', ', $failedMandatory);
                } elseif ($rawClassification === '3_STAR') {
                    $proposedLevel = 'UNRATED';
                    $reasons[] = 'Tự động khống chế không xếp hạng (UNRATED) do thiếu tiêu chuẩn bắt buộc dấu sao (*): '.implode(', ', $failedMandatory);
                }
            }

            // Enforce QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg: Provincial council approves up to 4_STAR and recommends 5_STAR to Central Council
            $councilType = strtoupper((string) ($session->councilLevel?->level_type ?? $session->application?->eval_level ?? ''));
            if ($proposedLevel === '5_STAR' && !str_contains($councilType, 'CENTRAL')) {
                $proposedLevel = '4_STAR';
                $reasons[] = 'Theo QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg, Hội đồng cấp Tỉnh công nhận tối đa 4_STAR và lập hồ sơ đề nghị Hội đồng Trung ương đánh giá 5_STAR.';
            }

            $reasonText = implode(' | ', $reasons);

            // Save ProposedClassificationModel without regenerating primary key
            $existingProposed = ProposedClassificationModel::where('result_id', $resultModel->id)->first();
            if ($existingProposed) {
                $existingProposed->update([
                    'application_id' => $session->application_id,
                    'proposed_level' => $proposedLevel,
                    'reason' => $reasonText ?: null,
                    'status' => 'PROPOSED',
                ]);
            } else {
                ProposedClassificationModel::create([
                    'id' => (string) Str::uuid(),
                    'application_id' => $session->application_id,
                    'result_id' => $resultModel->id,
                    'proposed_level' => $proposedLevel,
                    'reason' => $reasonText ?: null,
                    'status' => 'PROPOSED',
                ]);
            }

            // Update session status
            $session->update([
                'status' => 'CONSOLIDATED',
                'completed_at' => now(),
            ]);

            $this->auditService->log(
                action: 'COUNCIL_SCORES_CONSOLIDATED',
                entityType: 'ConsolidatedResult',
                entityId: $resultModel->id,
                after: [
                    'total_score' => $totalScore,
                    'proposed_level' => $proposedLevel,
                    'discrepancy_detected' => $discrepancyDetected,
                    'reason' => $reasonText,
                ],
                cooperativeId: $session->application->cooperative_id ?? null
            );

            return $resultModel->load(['application', 'proposedClassification', 'session']);
        });
    }

    public function getConsolidatedResult(string $sessionId): ConsolidatedResultModel
    {
        $result = ConsolidatedResultModel::with([
            'application' => fn ($q) => $q->withoutTenantScope(),
            'proposedClassification',
            'session',
        ])
            ->where('evaluation_session_id', $sessionId)
            ->first();

        if (!$result) {
            throw new DomainException(
                "Chưa có kết quả tổng hợp cho phiên họp đánh giá ID: {$sessionId}",
                'CONSOLIDATED_RESULT_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertApplicationTenantAccess($result->application?->cooperative_id);

        return $result;
    }

    /**
     * Ngưỡng phân sao từ criteria_versions.star_thresholds; fallback QĐ 148/QĐ 1489.
     */
    private static function resolveStarThresholds(mixed $configured): array
    {
        $thresholds = ProposedClassification::DEFAULT_THRESHOLDS;
        if (is_array($configured)) {
            foreach (['2', '3', '4', '5'] as $level) {
                if (isset($configured[$level]) && is_numeric($configured[$level])) {
                    $thresholds[$level] = (float) $configured[$level];
                }
            }
        }

        return $thresholds;
    }

    private function assertApplicationTenantAccess(?string $applicationCoopId): void
    {
        if ($this->tenantContext->hasTenant() && (!$applicationCoopId || $applicationCoopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException(
                'Bạn không có quyền truy cập kết quả tổng hợp OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }
    }
}
