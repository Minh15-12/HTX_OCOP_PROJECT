<?php

namespace Modules\Ocop\Criteria\Application\Services;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CouncilLevelModel;

class CouncilLevelService
{
    public function listCouncilLevels(): Collection
    {
        $levels = CouncilLevelModel::where('is_active', true)
            ->orderBy('sort_order', 'asc')
            ->get();

        if ($levels->isEmpty()) {
            $this->seedDefaultCouncilLevels();
            $levels = CouncilLevelModel::where('is_active', true)
                ->orderBy('sort_order', 'asc')
                ->get();
        }

        return $levels;
    }

    private function seedDefaultCouncilLevels(): void
    {
        $defaults = [
            [
                'id' => (string) Str::uuid(),
                'code' => 'PROVINCE',
                'name' => 'Hội đồng OCOP cấp Tỉnh / Thành phố',
                'description' => 'Đánh giá, phân hạng sản phẩm OCOP cấp Tỉnh (đến 4 sao) theo Quyết định 1489/QĐ-TTg',
                'sort_order' => 1,
                'is_active' => true,
                'valid_from' => '2025-07-06',
            ],
            [
                'id' => (string) Str::uuid(),
                'code' => 'CENTRAL',
                'name' => 'Hội đồng OCOP cấp Trung ương',
                'description' => 'Đánh giá, phân hạng sản phẩm OCOP 5 sao cấp Trung ương theo Quyết định 1489/QĐ-TTg',
                'sort_order' => 2,
                'is_active' => true,
                'valid_from' => '2025-07-06',
            ],
        ];

        foreach ($defaults as $data) {
            CouncilLevelModel::firstOrCreate(
                ['code' => $data['code']],
                $data
            );
        }
    }
}
