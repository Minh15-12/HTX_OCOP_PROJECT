<?php

namespace Modules\Finance\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SurplusDistributionPlanResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'cooperative_name' => $this->cooperative?->legal_name,
            'plan_code' => $this->plan_code,
            'resolution_number' => $this->resolution_number,
            'resolution_date' => $this->resolution_date?->format('Y-m-d'),
            'resolution_document_name' => $this->resolution_document_name,
            'has_resolution_document' => !empty($this->resolution_document_path),
            'financial_year' => (int) $this->financial_year,
            'accounting_basis' => $this->accounting_basis ?? 'CASH_FLOW',
            'total_surplus' => (float) $this->total_surplus,
            'system_computed_surplus' => $this->system_computed_surplus !== null ? (float) $this->system_computed_surplus : null,
            'is_manual_override' => (bool) ($this->is_manual_override ?? false),
            'adjustment_reason' => $this->adjustment_reason,
            'internal_service_surplus' => (float) ($this->internal_service_surplus ?? 0),
            'external_service_surplus' => (float) ($this->external_service_surplus ?? 0),
            'corporate_tax_amount' => (float) ($this->corporate_tax_amount ?? 0),
            'unallocated_common_fund_amount' => (float) ($this->unallocated_common_fund_amount ?? max(0, (float) $this->total_surplus - (float) $this->distributable_surplus)),
            'reserve_fund_rate' => (float) ($this->reserve_fund_rate ?? 5.0),
            'development_fund_rate' => (float) ($this->development_fund_rate ?? 0.0),
            'development_fund_amount' => (float) ($this->development_fund_amount ?? 0.0),
            'welfare_fund_rate' => (float) ($this->welfare_fund_rate ?? 0.0),
            'welfare_fund_amount' => (float) ($this->welfare_fund_amount ?? 0.0),
            'distributable_surplus' => (float) $this->distributable_surplus,
            'capital_weight' => (float) $this->capital_weight,
            'service_usage_weight' => (float) $this->service_usage_weight,
            'auto_deduct_overdue_debt' => (bool) ($this->auto_deduct_overdue_debt ?? false),
            'source_result_reference' => $this->source_result_reference,
            'status' => $this->status,
            'created_by' => $this->created_by,
            'creator_name' => $this->creator?->full_name,
            'approved_by' => $this->approved_by,
            'approver_name' => $this->approver?->full_name,
            'rejected_by' => $this->rejected_by,
            'rejector_name' => $this->rejector?->full_name,
            'rejected_at' => $this->rejected_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'cancelled_by' => $this->cancelled_by,
            'canceller_name' => $this->canceller?->full_name,
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'cancellation_reason' => $this->cancellation_reason,
            'executed_by' => $this->executed_by,
            'executor_name' => $this->executor?->full_name,
            'executed_at' => $this->executed_at?->toIso8601String(),
            'executed_fund_channel' => $this->executed_fund_channel,
            'allocations' => SurplusDistributionAllocationResource::collection($this->whenLoaded('allocations')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
