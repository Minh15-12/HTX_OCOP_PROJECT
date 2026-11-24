<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LotResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $coop = $this->harvest?->cropSeason?->productionUnit?->cooperative;
        $defaultGtin = $coop?->gs1_prefix ? substr($coop->gs1_prefix . '1001', 0, 13) : '8938500000018';

        return [
            'id' => $this->id,
            'lot_code' => $this->lot_code,
            'harvest_id' => $this->harvest_id,
            'harvest_date' => $this->harvest?->harvest_date?->format('Y-m-d'),
            'quantity' => (float) $this->quantity,
            'remaining_quantity' => (float) $this->quantity,
            'unit' => $this->unit,
            'status' => $this->status,
            'gtin' => $this->gtin ?? $defaultGtin,
            'expiry_date' => $this->expiry_date?->format('Y-m-d'),
            'is_recalled' => $this->status === 'RECALLED',
            'recalled_at' => $this->recalled_at?->toIso8601String(),
            'recall_reason' => $this->recall_reason,
            'parent_lot_id' => $this->parent_lot_id,
            'transformation_type' => $this->transformation_type ?? 'DIRECT',
            'tare_loss_kg' => (float) ($this->tare_loss_kg ?? 0),
            'source_information' => $this->source_information,
            'season_name' => $this->harvest?->cropSeason?->name,
            'plot_code' => $this->harvest?->plot?->plot_code,
            'unit_code' => $this->harvest?->cropSeason?->productionUnit?->unit_code,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
