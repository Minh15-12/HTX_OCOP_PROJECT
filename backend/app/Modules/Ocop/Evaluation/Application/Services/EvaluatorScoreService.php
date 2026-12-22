<?php

namespace Modules\Ocop\Evaluation\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Evaluation\Application\DTOs\SaveEvaluatorScoreDTO;
use Modules\Ocop\Evaluation\Domain\Entities\EvaluatorScore;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorAssignmentModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorScoreModel;

class EvaluatorScoreService
{
    public function __construct(
        private readonly AuditService $auditService,
        private readonly TenantContext $tenantContext
    ) {}

    public function saveScores(string $sessionId, string $evaluatorId, SaveEvaluatorScoreDTO $dto): Collection
    {
        $session = EvaluationSessionModel::with(['application' => fn ($q) => $q->withoutTenantScope()])->find($sessionId);
        if (!$session) {
            throw new DomainException(
                "Không tìm thấy phiên họp đánh giá với ID: {$sessionId}",
                'EVALUATION_SESSION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertSessionTenantAccess($session);

        $assignment = EvaluatorAssignmentModel::where('evaluation_session_id', $sessionId)
            ->where('evaluator_id', $evaluatorId)
            ->first();

        if (!$assignment) {
            throw new DomainException(
                'Giám khảo chưa được phân công vào phiên họp đánh giá này',
                'EVALUATOR_NOT_ASSIGNED',
                null,
                403
            );
        }

        if ($assignment->status === 'LOCKED') {
            throw new DomainException(
                'Phiếu chấm điểm của giám khảo đã khóa và không thể chỉnh sửa',
                'EVALUATION_SCORE_LOCKED',
                null,
                400
            );
        }

        $savedScores = collect();

        foreach ($dto->scores as $item) {
            // Chỉ chấp nhận chỉ tiêu thuộc đúng bộ tiêu chí của hồ sơ (tránh lookup toàn bảng IndicatorModel)
            $versionId = $session->application?->criteria_version_id;
            $indicatorQuery = IndicatorModel::query();
            if ($versionId) {
                $indicatorQuery->whereHas('criterion.group', fn ($gq) => $gq->where('criteria_version_id', $versionId));
            }
            $indicator = $indicatorQuery->find($item['indicator_id']);

            if (!$indicator) {
                throw new DomainException(
                    "Không tìm thấy chỉ tiêu đánh giá với ID: {$item['indicator_id']} trong bộ tiêu chí của hồ sơ",
                    'INDICATOR_NOT_FOUND',
                    null,
                    404
                );
            }

            $scoreValue = (float) $item['score'];
            $maxScore = (float) $indicator->max_score;

            // Trigger domain entity constructor validation (rejects out-of-range with INVALID_EVALUATOR_SCORE)
            $domainScore = new EvaluatorScore(
                id: (string) Str::uuid(),
                assignmentId: $assignment->id,
                indicatorId: $indicator->id,
                score: $scoreValue,
                maxScore: $maxScore,
                comment: $item['comment'] ?? null
            );

            $existingScore = EvaluatorScoreModel::where('assignment_id', $assignment->id)
                ->where('indicator_id', $indicator->id)
                ->first();

            if ($existingScore) {
                if ($existingScore->locked_at !== null) {
                    throw new DomainException(
                        'Điểm của chỉ tiêu này đã bị khóa',
                        'EVALUATION_SCORE_LOCKED',
                        null,
                        400
                    );
                }

                $existingScore->update([
                    'score' => $domainScore->score,
                    'comment' => $domainScore->comment,
                    'submitted_at' => now(),
                ]);
                $savedScores->push($existingScore->fresh('indicator'));
            } else {
                $scoreModel = EvaluatorScoreModel::create([
                    'id' => $domainScore->id,
                    'assignment_id' => $assignment->id,
                    'indicator_id' => $indicator->id,
                    'score' => $domainScore->score,
                    'comment' => $domainScore->comment,
                    'submitted_at' => now(),
                ]);
                $savedScores->push($scoreModel->load('indicator'));
            }
        }

        // Update assignment status to SCORING if still ASSIGNED
        if ($assignment->status === 'ASSIGNED') {
            $assignment->update(['status' => 'SCORING']);
        }

        // Update session status to IN_PROGRESS if ASSIGNED
        if ($session->status === 'ASSIGNED') {
            $session->update([
                'status' => 'IN_PROGRESS',
                'started_at' => $session->started_at ?? now(),
            ]);
        }

        return $savedScores;
    }

    public function lockScores(string $identifier, string $currentUserId): EvaluatorAssignmentModel
    {
        // $identifier can be assignment_id or evaluator_score_id
        $assignment = EvaluatorAssignmentModel::with([
            'scores',
            'session.application' => fn ($q) => $q->withoutTenantScope(),
        ])->find($identifier);

        if (!$assignment) {
            $scoreModel = EvaluatorScoreModel::with([
                'assignment.scores',
                'assignment.session.application' => fn ($q) => $q->withoutTenantScope(),
            ])->find($identifier);
            if ($scoreModel) {
                $assignment = $scoreModel->assignment;
            }
        }

        if (!$assignment) {
            throw new DomainException(
                "Không tìm thấy thông tin phân công giám khảo hoặc phiếu chấm với ID: {$identifier}",
                'ASSIGNMENT_NOT_FOUND',
                null,
                404
            );
        }

        if ($assignment->session) {
            $this->assertSessionTenantAccess($assignment->session);
        }

        // Check ownership or admin
        if ($assignment->evaluator_id !== $currentUserId) {
            throw new DomainException(
                'Bạn không có quyền khóa phiếu chấm điểm này',
                'UNAUTHORIZED_SCORE_LOCK',
                null,
                403
            );
        }

        if ($assignment->status === 'LOCKED') {
            throw new DomainException(
                'Phiếu chấm điểm của giám khảo đã khóa trước đó',
                'EVALUATION_SCORE_LOCKED',
                null,
                400
            );
        }

        if ($assignment->session && in_array($assignment->session->status, ['CONSOLIDATED', 'COMPLETED', 'CANCELLED'], true)) {
            throw new DomainException(
                'Phiên họp đánh giá đã chốt kết quả hoặc đóng, không thể khóa thêm phiếu chấm.',
                'SESSION_ALREADY_CLOSED',
                null,
                422
            );
        }

        $versionId = $assignment->session?->application?->criteria_version_id;
        $submittedScoreCount = EvaluatorScoreModel::where('assignment_id', $assignment->id)
            ->when($versionId, function ($q) use ($versionId) {
                $q->whereHas('indicator.criterion.group', fn ($gq) => $gq->where('criteria_version_id', $versionId));
            })
            ->count();

        if ($submittedScoreCount <= 0) {
            throw new DomainException(
                'Giám khảo chưa chấm điểm chỉ tiêu nào thuộc bộ tiêu chí của hồ sơ, không thể khóa phiếu trắng (0 điểm).',
                'ERR_EMPTY_SCORES_CANNOT_LOCK',
                null,
                422
            );
        }

        // Khống chế bắt buộc: mọi chỉ tiêu mandatory của phiên bản tiêu chí phải có điểm trước khi khóa phiếu.
        if ($versionId) {
            $mandatoryIds = IndicatorModel::whereHas('criterion.group', fn ($gq) => $gq->where('criteria_version_id', $versionId))
                ->where('mandatory', true)
                ->pluck('id');

            $scoredMandatory = EvaluatorScoreModel::where('assignment_id', $assignment->id)
                ->whereIn('indicator_id', $mandatoryIds)
                ->pluck('indicator_id')
                ->unique();

            $missingMandatory = $mandatoryIds->diff($scoredMandatory);
            if ($missingMandatory->isNotEmpty()) {
                throw new DomainException(
                    "Chưa chấm điểm cho {$missingMandatory->count()} chỉ tiêu bắt buộc (*) của bộ tiêu chí. Vui lòng chấm đủ trước khi khóa phiếu.",
                    'ERR_MISSING_MANDATORY_SCORES',
                    ['missing_indicator_ids' => $missingMandatory->values()],
                    422
                );
            }
        }

        $assignment->update([
            'status' => 'LOCKED',
            'completed_at' => now(),
        ]);

        EvaluatorScoreModel::where('assignment_id', $assignment->id)->update([
            'locked_at' => now(),
        ]);

        $this->auditService->log(
            action: 'EVALUATION_SCORE_LOCKED',
            entityType: 'EvaluatorAssignment',
            entityId: $assignment->id,
            after: $assignment->toArray(),
            cooperativeId: $assignment->session?->application?->cooperative_id
        );

        return $assignment->fresh(['scores.indicator', 'evaluator']);
    }

    public function getScoresBySession(string $sessionId, string $currentUserId, bool $isChairmanOrAdmin = false): Collection
    {
        $session = EvaluationSessionModel::with([
            'application' => fn ($q) => $q->withoutTenantScope(),
            'assignments.scores.indicator',
        ])->find($sessionId);
        if (!$session) {
            throw new DomainException(
                "Không tìm thấy phiên họp đánh giá với ID: {$sessionId}",
                'EVALUATION_SESSION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertSessionTenantAccess($session);

        // If consolidated or chairman/admin, return all assignments' scores
        if ($session->status === 'CONSOLIDATED' || $isChairmanOrAdmin) {
            return $session->assignments;
        }

        // Otherwise filter only current user's assignment
        return $session->assignments->filter(function ($assignment) use ($currentUserId) {
            return $assignment->evaluator_id === $currentUserId;
        })->values();
    }

    private function assertSessionTenantAccess(EvaluationSessionModel $session): void
    {
        $coopId = $session->application?->cooperative_id;
        if ($this->tenantContext->hasTenant() && (!$coopId || $coopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException(
                'Bạn không có quyền truy cập phiếu chấm điểm của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }
    }
}
