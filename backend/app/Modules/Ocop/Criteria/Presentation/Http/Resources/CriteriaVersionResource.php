<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CriteriaVersionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $totalScore = null;
        if ($this->relationLoaded('groups')) {
            $sum = 0.0;
            foreach ($this->groups as $group) {
                if ($group->relationLoaded('criteria')) {
                    foreach ($group->criteria as $criterion) {
                        if ($criterion->relationLoaded('indicators')) {
                            foreach ($criterion->indicators as $indicator) {
                                $sum += (float) $indicator->max_score;
                            }
                        }
                    }
                }
            }
            $totalScore = round($sum, 2);
        }

        return [
            'id' => $this->id,
            'framework_id' => $this->framework_id,
            'framework' => $this->whenLoaded('framework', fn () => $this->framework ? [
                'id' => $this->framework->id,
                'code' => $this->framework->code,
                'name' => $this->framework->name,
                'legal_document_number' => $this->framework->legal_document_number,
                'status' => $this->framework->status,
            ] : null),
            'version_code' => $this->version_code,
            'name' => $this->name,
            'effective_from' => $this->effective_from?->format('Y-m-d'),
            'effective_to' => $this->effective_to?->format('Y-m-d'),
            'source_reference' => $this->source_reference,
            'product_group_code' => $this->product_group_code,
            'star_thresholds' => is_array($this->star_thresholds) ? (object) $this->star_thresholds : null,
            'evidence_checklist_schema' => $this->evidence_checklist_schema,
            'custom_fields_schema' => $this->custom_fields_schema,
            'status' => $this->status,
            'total_score' => $totalScore,
            'groups' => CriteriaGroupResource::collection($this->whenLoaded('groups')),
            'scoring_rules' => ScoringRuleResource::collection($this->whenLoaded('scoringRules')),
            'mandatory_conditions' => MandatoryConditionResource::collection($this->whenLoaded('mandatoryConditions')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
