<?php

namespace Modules\Product\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Agriculture\Presentation\Http\Resources\LotResource;

class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'cooperative_name' => $this->cooperative?->legal_name,
            'product_code' => $this->product_code,
            'product_name' => $this->product_name,
            'category' => $this->category,
            'specification' => $this->specification,
            'brand' => $this->brand,
            'puc_code' => $this->puc_code,
            'farm_plot_id' => $this->farm_plot_id,
            'farm_plot_name' => $this->plot?->plot_code ? 'Nhà màng '.$this->plot->plot_code : null,
            'gtin_barcode' => $this->gtin_barcode,
            'standard_applied' => $this->standard_applied,
            'product_story' => $this->product_story,
            'ocop_status' => $this->ocop_status ?: 'CANDIDATE',
            'decision_number' => $this->decision_number,
            'decision_date' => $this->decision_date?->format('Y-m-d') ?? ($this->decision_date ? (string) $this->decision_date : null),
            'expiry_date' => $this->expiry_date?->format('Y-m-d') ?? ($this->expiry_date ? (string) $this->expiry_date : null),
            'dossier_id' => $this->dossier_id,
            'star_rating' => $this->quality_information['star_rating'] ?? $this->quality_information['ocop_stars'] ?? null,
            'image_url' => $this->quality_information['image_url'] ?? null,
            'price' => $this->quality_information['price'] ?? 0,
            'unit' => $this->quality_information['unit'] ?? 'Kg',
            'quality_information' => $this->quality_information,
            'status' => $this->status,
            'lots_count' => $this->lots ? $this->lots->count() : 0,
            'lots' => LotResource::collection($this->whenLoaded('lots')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
