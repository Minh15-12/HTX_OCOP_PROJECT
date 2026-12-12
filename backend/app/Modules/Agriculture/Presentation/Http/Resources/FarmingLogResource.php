<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FarmingLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'client_uuid' => $this->client_uuid,
            'status' => $this->status ?? 'VERIFIED',
            'is_backdated' => (bool) $this->is_backdated,
            'catalog_version_id' => $this->catalog_version_id,
            'compatibility_status' => $this->compatibility_status ?? 'SAFE',
            'compatibility_warnings' => $this->compatibility_warnings ?? [],
            'conflict_acknowledged_at' => $this->conflict_acknowledged_at?->toIso8601String(),
            'conflict_acknowledgement_note' => $this->conflict_acknowledgement_note,
            'ics_risk_tier' => $this->ics_risk_tier ?? 'YELLOW',
            'precheck_results' => $this->precheck_results,
            'ics_policy_snapshot' => $this->ics_policy_snapshot,
            'requires_kcs_lab' => (bool) $this->requires_kcs_lab,
            'revision_count' => (int) ($this->revision_count ?? 0),
            'void_reason' => $this->void_reason,
            'voided_by' => $this->voided_by,
            'voided_by_name' => $this->voidedBy?->full_name,
            'voided_at' => $this->voided_at?->toIso8601String(),
            'batch_verify_id' => $this->batch_verify_id,
            'crop_season_id' => $this->crop_season_id,
            'crop_season_name' => $this->cropSeason?->name,
            'plot_id' => $this->plot_id,
            'plot_code' => $this->plot?->plot_code,
            'plot_name' => $this->plot?->name ?? $this->plot?->plot_code,
            'growth_stage' => $this->growth_stage,
            'activity_type' => $this->activity_type,
            'fertigation_method' => $this->fertigation_method,
            'ec_solution' => $this->ec_solution ? (float) $this->ec_solution : null,
            'ec_drain' => $this->ec_drain ? (float) $this->ec_drain : null,
            'ph_solution' => $this->ph_solution ? (float) $this->ph_solution : null,
            'tank_composition' => $this->tank_composition,
            'pest_target' => $this->pest_target,
            'pest_density' => $this->pest_density,
            'active_ingredient' => $this->active_ingredient,
            'resistance_group' => $this->resistance_group,
            'material_lot_number' => $this->material_lot_number,
            'material_export_slip_code' => $this->material_export_slip_code,
            'biocontrol_agent_name' => $this->biocontrol_agent_name,
            'biocontrol_release_rate' => $this->biocontrol_release_rate,
            'water_volume_liters' => $this->water_volume_liters ? (float) $this->water_volume_liters : null,
            'application_equipment' => $this->application_equipment,
            'is_phi_cleared' => (bool) $this->is_phi_cleared,
            'activity_date' => $this->activity_date?->format('Y-m-d'),
            'description' => $this->description,
            'voice_raw_text' => $this->voice_raw_text,
            'performed_by' => $this->performed_by,
            'performer_name' => $this->performer?->full_name,
            'verified_by' => $this->verified_by,
            'verifier_name' => $this->verifier?->full_name,
            'verified_at' => $this->verified_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'hash_sha256' => $this->hash_sha256,
            'prev_hash' => $this->prev_hash,
            'attachment_reference' => $this->attachment_reference,
            'attachments' => $this->whenLoaded('attachments', function () {
                return $this->attachments->map(fn ($att) => [
                    'id' => $att->id,
                    'role' => $att->attachment_role ?? $att->role,
                    'file_name' => $att->file_name ?? ($att->storage_path ? basename((string) $att->storage_path) : null),
                    'mime_type' => $att->mime_type,
                    'sha256_hash' => $att->sha256_hash,
                    'is_duplicate_hash' => (bool) $att->is_duplicate_hash,
                    'duplicate_of_log_id' => $att->duplicate_of_log_id,
                    'captured_at' => ($att->captured_at ?? $att->created_at)?->toIso8601String(),
                ])->values();
            }),
            'material_id' => $this->material_id,
            'material_name' => $this->material?->name ?? ($this->relationLoaded('items') ? $this->items->first()?->material_name : null),
            'material_batch_number' => $this->material_batch_number,
            'quantity_applied' => $this->quantity_applied ? (float) $this->quantity_applied : null,
            'unit' => $this->unit,
            'phi_days' => $this->phi_days,
            'safe_harvest_date' => $this->resolveSafeHarvestDate(),
            'is_external_purchase' => (bool) $this->is_external_purchase,
            'gps_latitude' => $this->gps_latitude ? (float) $this->gps_latitude : null,
            'gps_longitude' => $this->gps_longitude ? (float) $this->gps_longitude : null,
            'gps_distance_to_edge_meters' => $this->gps_distance_to_edge_meters ? (float) $this->gps_distance_to_edge_meters : null,
            'is_gps_verified' => (bool) $this->is_gps_verified,
            'items' => FarmingLogItemResource::collection($this->whenLoaded('items')),
            'revisions' => FarmingLogRevisionResource::collection($this->whenLoaded('revisions')),
            'amendments' => FarmingLogAmendmentResource::collection($this->whenLoaded('amendments')),
            'material_usages_count' => $this->materialUsages ? $this->materialUsages->count() : 0,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    private function resolveSafeHarvestDate(): ?string
    {
        if ($this->relationLoaded('phiCalculations')) {
            $activePhi = $this->phiCalculations->firstWhere('status', 'ACTIVE')
                ?: $this->phiCalculations->sortByDesc('safety_date')->first();
            if ($activePhi && $activePhi->safety_date) {
                return $activePhi->safety_date instanceof \DateTimeInterface
                    ? $activePhi->safety_date->format('Y-m-d')
                    : (string) $activePhi->safety_date;
            }
        }

        if (($this->phi_days ?? 0) > 0 && $this->activity_date) {
            return $this->activity_date->copy()->addDays((int) $this->phi_days)->format('Y-m-d');
        }

        return null;
    }
}
