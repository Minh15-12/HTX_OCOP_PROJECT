<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FarmingLogAmendmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'farming_log_id' => $this->farming_log_id,
            'amendment_type' => $this->amendment_type,
            'reason' => $this->reason,
            'corrected_fields' => $this->corrected_fields,
            'phi_impact_detected' => (bool) $this->phi_impact_detected,
            'triggered_recall_lot_ids' => $this->triggered_recall_lot_ids ?? [],
            'created_by' => $this->created_by,
            'creator_name' => $this->creator?->full_name,
            'approved_by' => $this->approved_by,
            'approver_name' => $this->approver?->full_name,
            'approved_at' => $this->approved_at?->toIso8601String(),
            'hash_sha256' => $this->hash_sha256,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
