<?php

namespace Modules\Ocop\Dossier\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Cooperative\Presentation\Http\Resources\CooperativeResource;
use Modules\Ocop\Constants\StarThresholds;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriteriaVersionResource;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Product\Presentation\Http\Resources\ProductResource;

class OcopApplicationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $totalScore = $this->relationLoaded('selfAssessments')
            ? (float) $this->selfAssessments->sum('score')
            : null;

        $decision = $this->relationLoaded('finalDecision') ? $this->finalDecision : null;
        $starRating = $decision
            ? StarThresholds::parseClassification($decision->final_classification)
            : 0;

        $versionThresholds = StarThresholds::normalize(
            $this->relationLoaded('criteriaVersion') ? $this->criteriaVersion?->star_thresholds : null
        );
        $qualifyingFloor = StarThresholds::qualifyingFloor($versionThresholds);
        $maxStarLevel = StarThresholds::maxStar($versionThresholds);

        $targetStar = (int) ($this->target_star ?? min(4, $maxStarLevel));
        if (!$this->target_star && $totalScore !== null) {
            $computedStar = StarThresholds::resolveHighestStar($totalScore, $versionThresholds, $qualifyingFloor['star']);
            if ($computedStar > 0) {
                $targetStar = $computedStar;
            }
        }

        $readinessService = app(OcopReadinessService::class);
        $readiness = $request->routeIs('api.ocop.applications.index')
            ? $readinessService->evaluateSummary($this->resource)
            : $readinessService->evaluate($this->resource);

        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'product_id' => $this->product_id,
            'criteria_version_id' => $this->criteria_version_id,
            'star_thresholds' => $this->whenLoaded('criteriaVersion', fn () => is_array($this->criteriaVersion?->star_thresholds) ? (object) $this->criteriaVersion->star_thresholds : null, null),
            'application_number' => $this->application_number,
            'application_type' => $this->application_type,
            'status' => $this->status,
            'target_star' => $targetStar,
            'eval_year' => $this->eval_year,
            'eval_batch' => $this->eval_batch,
            'eval_level' => $this->eval_level ?? 'PROVINCE',
            'submission_deadline' => $this->submission_deadline?->format('Y-m-d'),
            'revision_deadline' => $this->revision_deadline?->format('Y-m-d'),
            'commune_confirmation_status' => $this->commune_confirmation_status ?? 'NOT_REQUESTED',
            'commune_confirmed_at' => $this->commune_confirmed_at?->toIso8601String(),
            'commune_evidence_id' => $this->commune_evidence_id,
            'raw_material_info' => $this->raw_material_info,
            'extra_fields' => is_array($this->extra_fields) ? (object) $this->extra_fields : null,
            'product_snapshot' => $this->product_snapshot,
            'star_rating' => $starRating,
            'total_self_assessment_score' => $totalScore ?? $readiness['self_assessment']['total_score'],
            'decision_number' => $decision?->decision_number,
            'decision_date' => $decision?->decision_date?->format('Y-m-d'),
            'effective_date' => $decision?->effective_date?->format('Y-m-d'),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'progress' => [
                'overall_percentage' => $readiness['overall_percentage'],
                'assessed_indicators' => $readiness['self_assessment']['assessed_indicators'],
                'total_indicators' => $readiness['self_assessment']['total_indicators'],
                'criteria_percent' => $readiness['self_assessment']['criteria_percent'],
                'valid_evidenced_indicators' => $readiness['evidences']['valid_evidenced_indicators'],
                'evidence_percent' => $readiness['evidences']['evidence_percent'],
                'expired_evidences_count' => $readiness['evidences']['expired_count'],
                'expiring_soon_evidences_count' => $readiness['evidences']['expiring_soon_count'],
                'rejected_evidences_count' => $readiness['evidences']['rejected_count'],
                'checklist_completed' => $readiness['checklist']['completed_count'],
                'checklist_total' => $readiness['checklist']['total_count'],
                'checklist_percent' => $readiness['checklist']['checklist_percent'],
                'is_ready_for_submission' => $readiness['is_ready_for_submission'],
            ],
            'readiness' => $readiness,
            'alerts' => $readiness['alerts'],
            'is_snapshot_stale' => $readiness['is_snapshot_stale'],
            'product' => new ProductResource($this->whenLoaded('product')),
            'cooperative' => new CooperativeResource($this->whenLoaded('cooperative')),
            'criteria_version' => new CriteriaVersionResource($this->whenLoaded('criteriaVersion')),
            'self_assessments' => SelfAssessmentResource::collection($this->whenLoaded('selfAssessments')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
