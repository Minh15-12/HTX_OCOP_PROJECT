<?php

namespace Modules\Finance\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SurplusDistributionAllocationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $info = is_array($this->member?->identity_information) ? $this->member->identity_information : [];

        return [
            'id' => $this->id,
            'plan_id' => $this->plan_id,
            'member_id' => $this->member_id,
            'member_name' => $info['full_name'] ?? $info['name'] ?? null,
            'capital_contribution_snapshot' => (float) $this->capital_contribution_snapshot,
            'service_usage_snapshot' => (float) $this->service_usage_snapshot,
            'service_usage_produce_kg' => (float) ($this->service_usage_produce_kg ?? 0),
            'internal_service_usage_value' => (float) ($this->internal_service_usage_value ?? $this->service_usage_snapshot),
            'capital_share_amount' => (float) $this->capital_share_amount,
            'service_share_amount' => (float) $this->service_share_amount,
            'total_allocated_amount' => (float) $this->total_allocated_amount,
            'net_payout_amount' => $this->net_payout_amount !== null ? (float) $this->net_payout_amount : (float) $this->total_allocated_amount,
            'debt_deduction' => (float) ($this->debt_deduction ?? 0),
            'reinvest_as_capital' => (bool) $this->reinvest_as_capital,
            'payout_channel' => $this->payout_channel,
            'payout_voucher_number' => $this->payout_voucher_number,
            'reinvest_certificate_code' => $this->reinvest_certificate_code,
            'bank_name' => $info['bank_name'] ?? null,
            'bank_account' => $info['bank_account'] ?? $info['bank_account_number'] ?? null,
            'account_holder' => $info['account_holder'] ?? $info['bank_account_holder'] ?? $info['full_name'] ?? null,
            'member' => $this->member ? [
                'id' => $this->member->id,
                'member_code' => $this->member->member_code,
                'member_type' => $this->member->member_type,
                'status' => $this->member->status,
                'identity_information' => $this->member->identity_information,
            ] : null,
        ];
    }
}
