<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TankMixRecipeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'recipe_code' => $this->recipe_code,
            'name' => $this->name,
            'target_pest' => $this->target_pest,
            'crop_name' => $this->crop_name,
            'tank_capacity_liters' => (float) $this->tank_capacity_liters,
            'items' => is_array($this->items) ? array_values($this->items) : [],
            'overall_severity' => $this->overall_severity,
            'max_phi_days' => (int) $this->max_phi_days,
            'catalog_version_code' => $this->catalog_version_code,
            'notes' => $this->notes,
            'status' => $this->status,
            'live_compliance_status' => $this->getAttribute('live_compliance_status') ?? 'VALID',
            'live_severity' => $this->getAttribute('live_severity') ?? $this->overall_severity,
            'live_max_phi_days' => (int) ($this->getAttribute('live_max_phi_days') ?? $this->max_phi_days),
            'live_warnings_count' => (int) ($this->getAttribute('live_warnings_count') ?? 0),
            'live_catalog_version_code' => $this->getAttribute('live_catalog_version_code') ?? $this->catalog_version_code,
            'live_block_reason' => $this->getAttribute('live_block_reason'),
            'created_by_name' => $this->relationLoaded('creator') ? ($this->creator?->full_name ?? $this->creator?->username) : null,
            'updated_by_name' => $this->relationLoaded('updater') ? ($this->updater?->full_name ?? $this->updater?->username) : null,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
