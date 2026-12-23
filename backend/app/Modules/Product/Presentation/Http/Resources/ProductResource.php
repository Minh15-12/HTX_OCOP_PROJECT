<?php

namespace Modules\Product\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Agriculture\Presentation\Http\Resources\LotResource;

class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $rawPlotIds = is_array($this->farm_plot_ids) ? $this->farm_plot_ids : [];
        $resolvedPlotIds = array_values(array_unique(array_filter(array_merge(
            $rawPlotIds,
            $this->farm_plot_id ? [$this->farm_plot_id] : []
        ))));

        $plotsSummary = [];
        $plotNames = [];
        if (!empty($resolvedPlotIds)) {
            $plots = FarmPlotModel::withoutGlobalScope('tenant')
                ->with('productionUnit')
                ->whereIn('id', $resolvedPlotIds)
                ->get();
            foreach ($plots as $p) {
                $plotNames[] = $p->plot_code;
                $plotsSummary[] = [
                    'id' => $p->id,
                    'plot_code' => $p->plot_code,
                    'area' => (float) ($p->area ?? 0),
                    'unit_id' => $p->production_unit_id,
                    'unit_code' => $p->productionUnit?->unit_code,
                    'unit_name' => $p->productionUnit?->name,
                ];
            }
        }

        $plotSummaryLabel = null;
        if (count($plotNames) > 1) {
            $head = implode(', ', array_slice($plotNames, 0, 2));
            $extra = count($plotNames) > 2 ? ' (+'.(count($plotNames) - 2).' thửa)' : '';
            $plotSummaryLabel = $head.$extra;
        } elseif ($this->plot?->plot_code) {
            $plotSummaryLabel = 'Nhà màng '.$this->plot->plot_code;
        } elseif (!empty($plotNames)) {
            $plotSummaryLabel = 'Nhà màng '.$plotNames[0];
        }

        $rawUnitIds = is_array($this->production_unit_ids) ? $this->production_unit_ids : [];
        $resolvedUnitIds = array_values(array_unique(array_filter(array_merge(
            $rawUnitIds,
            $this->production_unit_id ? [$this->production_unit_id] : []
        ))));

        $unitsSummary = [];
        $unitNames = [];
        if (!empty($resolvedUnitIds)) {
            $units = ProductionUnitModel::withoutGlobalScope('tenant')
                ->whereIn('id', $resolvedUnitIds)
                ->get();
            foreach ($units as $u) {
                $reg = is_array($u->registration_information) ? $u->registration_information : [];
                $unitNames[] = $u->name;
                $unitsSummary[] = [
                    'id' => $u->id,
                    'unit_code' => $u->unit_code,
                    'puc_code' => $reg['puc_code'] ?? $u->unit_code,
                    'name' => $u->name,
                    'area' => (float) ($u->area ?? 0),
                ];
            }
        }

        $unitSummaryName = !empty($unitNames) ? implode(' & ', $unitNames) : $this->productionUnit?->name;

        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'cooperative_name' => $this->cooperative?->legal_name,
            'product_code' => $this->product_code,
            'product_name' => $this->product_name,
            'category' => $this->category,
            'product_group_code' => $this->product_group_code,
            'specification' => $this->specification,
            'brand' => $this->brand,
            'puc_code' => $this->puc_code,
            'production_unit_id' => $this->production_unit_id ?? ($resolvedUnitIds[0] ?? null),
            'production_unit_ids' => $resolvedUnitIds,
            'production_unit_name' => $unitSummaryName,
            'production_unit_code' => $this->productionUnit?->unit_code,
            'production_units_summary' => $unitsSummary,
            'farm_plot_id' => $this->farm_plot_id,
            'farm_plot_ids' => $resolvedPlotIds,
            'farm_plot_name' => $plotSummaryLabel,
            'farm_plot_names' => $plotNames,
            'farm_plots_summary' => $plotsSummary,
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
