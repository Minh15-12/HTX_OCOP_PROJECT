<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MandatoryConditionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'criteria_version_id' => $this->criteria_version_id,
            'condition_code' => $this->condition_code,
            'name' => $this->name,
            'description' => $this->description,
            'condition_type' => $this->condition_type,
            'configuration' => $this->configuration ?? [],
            'blocking' => (bool) $this->blocking,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
