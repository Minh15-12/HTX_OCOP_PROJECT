<?php

namespace Modules\Agriculture\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductionUnitResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'cooperative_name' => $this->cooperative?->legal_name,
            'unit_code' => $this->unit_code,
            'name' => $this->name,
            'crop' => $this->crop,
            'area' => (float) $this->area,
            'location' => $this->location,
            'status' => $this->status,
            'puc_code' => $this->registration_information['puc_code'] ?? null,
            'puc_status' => $this->registration_information['puc_status'] ?? 'ACTIVE',
            'registration_information' => $this->registration_information,
            'plots_count' => $this->plots ? $this->plots->count() : 0,
            'total_plots_area' => $this->plots ? round((float) $this->plots->sum('area'), 2) : (float) $this->area,
            'puc_area_warning' => (float) $this->area < 10.0
                ? 'Diện tích vùng trồng dưới 10 ha; khuyến nghị liên kết bổ sung thửa đất để đáp ứng tiêu chuẩn cấp Mã số vùng trồng (PUC) xuất khẩu theo hướng dẫn Bộ NN&PTNT.'
                : null,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
