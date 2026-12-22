<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class IndicatorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'criterion_id' => $this->criterion_id,
            'code' => $this->code,
            'metric_key' => $this->metric_key,
            'name' => $this->name,
            'description' => $this->description,
            'max_score' => (float) $this->max_score,
            'mandatory' => (bool) $this->mandatory,
            'evidence_requirement' => $this->evidence_requirement,
            'scoring_options' => $this->scoring_options,
            'required_evidence_tags' => $this->required_evidence_tags ?? [],
            'display_order' => (int) $this->display_order,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
