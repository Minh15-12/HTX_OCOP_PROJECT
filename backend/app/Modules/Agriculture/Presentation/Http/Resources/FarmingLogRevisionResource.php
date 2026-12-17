<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FarmingLogRevisionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'farming_log_id' => $this->farming_log_id,
            'version_no' => (int) $this->version_no,
            'snapshot_before' => $this->snapshot_before,
            'snapshot_after' => $this->snapshot_after,
            'diff_summary' => $this->diff_summary,
            'rejection_reason' => $this->rejection_reason,
            'correction_reason' => $this->correction_reason,
            'corrected_by' => $this->corrected_by,
            'corrector_name' => $this->corrector?->full_name,
            'prev_hash' => $this->prev_hash,
            'hash_sha256' => $this->hash_sha256,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
