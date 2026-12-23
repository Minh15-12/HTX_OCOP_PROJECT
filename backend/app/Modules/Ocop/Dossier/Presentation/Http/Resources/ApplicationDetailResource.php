<?php

namespace Modules\Ocop\Dossier\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Cooperative\Presentation\Http\Resources\CooperativeResource;
use Modules\Ocop\Criteria\Presentation\Http\Resources\CriteriaVersionResource;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Product\Presentation\Http\Resources\ProductResource;

class ApplicationDetailResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $totalScore = $this->relationLoaded('selfAssessments')
            ? (float) $this->selfAssessments->sum('score')
            : 0.0;

        $assessedCount = $this->relationLoaded('selfAssessments')
            ? $this->selfAssessments->where('status', 'COMPLETED')->count()
            : 0;

        // Calculate progress percentage
        $totalIndicators = 0;
        if ($this->relationLoaded('criteriaVersion') && $this->criteriaVersion) {
            foreach ($this->criteriaVersion->groups as $g) {
                foreach ($g->criteria as $c) {
                    $totalIndicators += $c->indicators->count();
                }
            }
        }

        $progressPercentage = $totalIndicators > 0
            ? round(($assessedCount / $totalIndicators) * 100, 2)
            : 0.0;

        $readiness = app(OcopReadinessService::class)->evaluate($this->resource);

        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'product_id' => $this->product_id,
            'criteria_version_id' => $this->criteria_version_id,
            'application_number' => $this->application_number,
            'application_type' => $this->application_type,
            'status' => $this->status,
            'target_star' => (int) ($this->target_star ?? $readiness['self_assessment']['target_star'] ?? 4),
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
            'checklist_state' => $this->checklist_state,
            'total_self_assessment_score' => $totalScore > 0 ? $totalScore : $readiness['self_assessment']['total_score'],
            'progress' => [
                'overall_percentage' => $readiness['overall_percentage'],
                'assessed_indicators' => $assessedCount,
                'total_indicators' => $totalIndicators,
                'percentage' => $progressPercentage,
                'criteria_percent' => $readiness['self_assessment']['criteria_percent'],
                'valid_evidenced_indicators' => $readiness['evidences']['valid_evidenced_indicators'],
                'evidence_percent' => $readiness['evidences']['evidence_percent'],
                'is_ready_for_submission' => $readiness['is_ready_for_submission'],
            ],
            'readiness' => $readiness,
            'alerts' => $readiness['alerts'],
            'is_snapshot_stale' => $readiness['is_snapshot_stale'],
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'product' => new ProductResource($this->whenLoaded('product')),
            'cooperative' => new CooperativeResource($this->whenLoaded('cooperative')),
            'criteria_version' => new CriteriaVersionResource($this->whenLoaded('criteriaVersion')),
            'self_assessments' => SelfAssessmentResource::collection($this->whenLoaded('selfAssessments')),
            'reviews' => $this->whenLoaded('reviews'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
