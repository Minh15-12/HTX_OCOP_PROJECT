<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScoringRuleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'criteria_version_id' => $this->criteria_version_id,
            'rule_code' => $this->rule_code,
            'rule_type' => $this->rule_type,
            'configuration' => $this->configuration ?? [],
            'priority' => (int) ($this->priority ?? 0),
            'status' => $this->status,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
