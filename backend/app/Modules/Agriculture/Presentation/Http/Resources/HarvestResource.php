<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class HarvestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'crop_season_id' => $this->crop_season_id,
            'season_name' => $this->cropSeason?->name,
            'plot_id' => $this->plot_id,
            'plot_code' => $this->plot?->plot_code,
            'stage_number' => $this->stage_number ?? 1,
            'harvest_date' => $this->harvest_date?->format('Y-m-d'),
            'last_spray_date' => $this->last_spray_date?->format('Y-m-d'),
            'last_active_ingredient' => $this->last_active_ingredient,
            'days_since_last_spray' => $this->days_since_last_spray,
            'weighing_slip_code' => $this->weighing_slip_code,
            'quantity' => (float) $this->quantity,
            'quantity_kg' => (float) $this->quantity,
            'rejection_weight_kg' => (float) ($this->rejection_weight_kg ?? 0),
            'unit' => $this->unit,
            'quality_information' => $this->quality_information,
            'kcs_status' => $this->kcs_status ?? 'PENDING_KCS',
            'kcs_gate_check' => $this->kcs_gate_check,
            'kcs_quick_lab' => $this->kcs_quick_lab,
            'grade' => $this->grade ?? 'GRADE_B',
            'quality_grade' => $this->grade ?? 'GRADE_B',
            'grade_a_kg' => (float) $this->grade_a_kg,
            'grade_b_kg' => (float) $this->grade_b_kg,
            'reject_kg' => (float) $this->reject_kg,
            'brix_level' => $this->brix_level ? (float) $this->brix_level : null,
            'uniformity_rate' => $this->uniformity_rate ? (float) $this->uniformity_rate : null,
            'plot_name' => $this->plot?->name ?? 'Thửa '.($this->plot?->plot_code ?? ''),
            'member_name' => $this->plot?->assignments?->first()?->member?->identity_information['full_name'] ?? null,
            'member_code' => $this->plot?->assignments?->first()?->member?->member_code ?? null,
            'harvest_code' => 'TH-'.strtoupper(substr(str_replace('-', '', $this->id), 0, 8)),
            'product_name' => $this->cropSeason?->crop ?? $this->cropSeason?->productionUnit?->crop,
            'production_unit_id' => $this->cropSeason?->production_unit_id,
            'unit_code' => $this->cropSeason?->productionUnit?->unit_code,
            'puc_code' => $this->cropSeason?->productionUnit?->registration_information['puc_status_code']
                ?? $this->cropSeason?->productionUnit?->registration_information['puc_code']
                ?? $this->cropSeason?->productionUnit?->unit_code,
            'production_unit_name' => $this->cropSeason?->productionUnit?->name,
            'production_unit_status' => $this->cropSeason?->productionUnit?->registration_information['puc_status']
                ?? $this->cropSeason?->productionUnit?->status
                ?? 'ACTIVE',
            'is_export_eligible' => ($this->cropSeason?->productionUnit?->registration_information['puc_status']
                ?? $this->cropSeason?->productionUnit?->status
                ?? 'ACTIVE') === 'ACTIVE',
            'is_phi_cleared' => (bool) ($this->kcs_gate_check['passed'] ?? true),
            'lot_id' => $this->lot_id,
            'lot_code' => $this->lot?->lot_code,
            'lot_status' => $this->lot?->status,
            'gtin' => $this->lot?->gtin,
            'expiry_date' => $this->lot?->expiry_date?->format('Y-m-d'),
            'is_settled' => (bool) ($this->quality_information['is_settled'] ?? false),
            'is_over_quota' => (bool) ($this->is_over_quota ?? false),
            'quota_excess_kg' => (float) ($this->quota_excess_kg ?? 0),
            'quota_audit_status' => $this->quota_audit_status ?? 'APPROVED',
            'quota_audit_note' => $this->quota_audit_note,
            'scale_slip_photo_url' => $this->scale_slip_photo_url,
            'harvest_window_status' => $this->harvest_window_status ?? 'OPTIMAL',
            'harvest_ripeness_percent' => $this->harvest_ripeness_percent !== null ? (float) $this->harvest_ripeness_percent : null,
            'cutting_tool_sterilized' => $this->cutting_tool_sterilized !== null ? (bool) $this->cutting_tool_sterilized : null,
            'stem_length_cm' => $this->stem_length_cm !== null ? (float) $this->stem_length_cm : null,
            'crate_layer_count' => $this->crate_layer_count !== null ? (int) $this->crate_layer_count : null,
            'transport_duration_hours' => $this->transport_duration_hours !== null ? (float) $this->transport_duration_hours : null,
            'cold_storage_temp_c' => $this->cold_storage_temp_c !== null ? (float) $this->cold_storage_temp_c : null,
            'cold_storage_humidity_percent' => $this->cold_storage_humidity_percent !== null ? (float) $this->cold_storage_humidity_percent : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
