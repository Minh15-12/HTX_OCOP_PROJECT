<?php

namespace Modules\Inventory\Application\Services;

use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

/**
 * Chuẩn hóa quy đổi đơn vị tính giữa Phiếu xuất kho (ĐVT chuẩn) và Nhật ký canh tác (ĐVT sử dụng).
 *
 * Quy ước: 1 base_unit = conversion_factor * usage_unit
 * Ví dụ: Material unit = "kg", usage_unit = "g", conversion_factor = 1000
 *   => 500 g trong nhật ký được quy đổi thành 500 / 1000 = 0.5 kg theo đơn vị kho.
 */
class UnitConversionService
{
    private const UNIT_ALIASES = [
        'kg' => 'kg',
        'kgs' => 'kg',
        'kilogram' => 'kg',
        'kilogam' => 'kg',
        'ký' => 'kg',
        'g' => 'g',
        'gr' => 'g',
        'gam' => 'g',
        'gram' => 'g',
        'tan' => 'ton',
        'tấn' => 'ton',
        'ton' => 'ton',
        'l' => 'l',
        'lit' => 'l',
        'lít' => 'l',
        'liter' => 'l',
        'litre' => 'l',
        'ml' => 'ml',
        'cc' => 'ml',
        'chai' => 'chai',
        'bottle' => 'chai',
        'lo' => 'lo',
        'lọ' => 'lo',
        'goi' => 'goi',
        'gói' => 'goi',
        'pack' => 'goi',
        'bao' => 'bao',
        'bag' => 'bao',
        'thung' => 'thung',
        'thùng' => 'thung',
        'can' => 'can',
        'vien' => 'vien',
        'viên' => 'vien',
    ];

    /**
     * Hệ số so với đơn vị chuẩn nội bộ trong cùng nhóm đại lượng (g / ml).
     */
    private const METRIC_WEIGHT_IN_GRAMS = [
        'g' => 1.0,
        'kg' => 1000.0,
        'ton' => 1000000.0,
    ];

    private const METRIC_VOLUME_IN_ML = [
        'ml' => 1.0,
        'l' => 1000.0,
    ];

    public function normalizeUnit(?string $unit): string
    {
        if (!$unit) {
            return '';
        }

        $clean = mb_strtolower(trim($unit), 'UTF-8');

        return self::UNIT_ALIASES[$clean] ?? $clean;
    }

    /**
     * Quy đổi số lượng từ đơn vị sử dụng (nhật ký) về đơn vị chuẩn (kho).
     *
     * @return array{
     *   quantity: float,
     *   converted: bool,
     *   unit_mismatch: bool,
     *   from_unit: string,
     *   to_unit: string,
     *   factor_applied: float
     * }
     */
    public function toBaseUnit(float $quantity, ?string $fromUnit, ?MaterialModel $material): array
    {
        $baseUnitRaw = $material?->unit ?? ($fromUnit ?? '');
        $fromNorm = $this->normalizeUnit($fromUnit);
        $baseNorm = $this->normalizeUnit($baseUnitRaw);

        // 1. Cùng đơn vị chuẩn hoặc không khai báo đơn vị khác biệt
        if ($fromNorm === '' || $baseNorm === '' || $fromNorm === $baseNorm) {
            return [
                'quantity' => $quantity,
                'converted' => false,
                'unit_mismatch' => false,
                'from_unit' => $fromUnit ?: $baseUnitRaw,
                'to_unit' => $baseUnitRaw,
                'factor_applied' => 1.0,
            ];
        }

        // 2. Đối chiếu cấu hình riêng của từng vật tư: 1 base_unit = conversion_factor * usage_unit
        $configuredUsageNorm = $this->normalizeUnit($material?->usage_unit);
        $configuredFactor = (float) ($material?->conversion_factor ?? 1.0);
        if ($configuredUsageNorm !== '' && $configuredUsageNorm === $fromNorm && $configuredFactor > 0) {
            return [
                'quantity' => round($quantity / $configuredFactor, 6),
                'converted' => true,
                'unit_mismatch' => false,
                'from_unit' => $fromUnit ?: $baseUnitRaw,
                'to_unit' => $baseUnitRaw,
                'factor_applied' => round(1 / $configuredFactor, 8),
            ];
        }

        // 3. Quy đổi hệ mét khối lượng (g <-> kg <-> tấn)
        if (isset(self::METRIC_WEIGHT_IN_GRAMS[$fromNorm], self::METRIC_WEIGHT_IN_GRAMS[$baseNorm])) {
            $factor = self::METRIC_WEIGHT_IN_GRAMS[$fromNorm] / self::METRIC_WEIGHT_IN_GRAMS[$baseNorm];

            return [
                'quantity' => round($quantity * $factor, 6),
                'converted' => true,
                'unit_mismatch' => false,
                'from_unit' => $fromUnit ?: $baseUnitRaw,
                'to_unit' => $baseUnitRaw,
                'factor_applied' => $factor,
            ];
        }

        // 4. Quy đổi hệ mét thể tích (ml <-> lít)
        if (isset(self::METRIC_VOLUME_IN_ML[$fromNorm], self::METRIC_VOLUME_IN_ML[$baseNorm])) {
            $factor = self::METRIC_VOLUME_IN_ML[$fromNorm] / self::METRIC_VOLUME_IN_ML[$baseNorm];

            return [
                'quantity' => round($quantity * $factor, 6),
                'converted' => true,
                'unit_mismatch' => false,
                'from_unit' => $fromUnit ?: $baseUnitRaw,
                'to_unit' => $baseUnitRaw,
                'factor_applied' => $factor,
            ];
        }

        // 5. Lệch đơn vị chưa khai báo hệ số (VD: Chai vs Lít nhưng chưa set conversion_factor)
        return [
            'quantity' => $quantity,
            'converted' => false,
            'unit_mismatch' => true,
            'from_unit' => $fromUnit ?: $baseUnitRaw,
            'to_unit' => $baseUnitRaw,
            'factor_applied' => 1.0,
        ];
    }
}
