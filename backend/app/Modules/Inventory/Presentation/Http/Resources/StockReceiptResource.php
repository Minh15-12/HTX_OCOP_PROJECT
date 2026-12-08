<?php

namespace Modules\Inventory\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockReceiptResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'cooperative_name' => $this->cooperative?->legal_name,
            'warehouse_id' => $this->warehouse_id,
            'warehouse_name' => $this->warehouse?->name,
            'receipt_number' => $this->receipt_number,
            'receipt_date' => $this->receipt_date?->format('Y-m-d'),
            'supplier_information' => $this->supplier_information,
            'status' => $this->status,
            'payment_mode' => $this->payment_mode ?? 'CREDIT_PAYABLE',
            'total_amount' => (float) $this->total_amount,
            'evidence_reference' => $this->evidence_reference,
            'created_by' => $this->created_by,
            'creator_name' => $this->creator?->full_name,
            'approved_by' => $this->approved_by,
            'approver_name' => $this->approver?->full_name,
            'lines' => StockReceiptLineResource::collection($this->whenLoaded('lines')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
