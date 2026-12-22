<?php

namespace Modules\Ocop\Criteria\Domain\Support;

/**
 * Chuẩn hóa mã Bộ sản phẩm OCOP giữa Frontend (`sp-01`..`sp-26`) và Backend (`SP01`..`SP26`).
 */
final class ProductGroupCode
{
    public static function normalize(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }

        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }

        if (preg_match('/^(?:SP[\-_]?)?0*(\d{1,2})$/i', $trimmed, $matches)) {
            $num = (int) $matches[1];
            if ($num >= 1 && $num <= 99) {
                return 'SP'.str_pad((string) $num, 2, '0', STR_PAD_LEFT);
            }
        }

        return mb_substr(strtoupper($trimmed), 0, 50);
    }

    /**
     * Trả về tất cả biến thể tương đương (`SP01`, `sp-01`, `SP-01`, `sp01`) để truy vấn tương thích ngược dữ liệu cũ.
     *
     * @return array<int, string>
     */
    public static function variants(?string $raw): array
    {
        $normalized = self::normalize($raw);
        if ($normalized === null) {
            return [];
        }

        $variants = [$normalized];
        if (preg_match('/^SP(\d{2})$/', $normalized, $m)) {
            $num = $m[1];
            $variants[] = "sp-{$num}";
            $variants[] = "SP-{$num}";
            $variants[] = "sp{$num}";
        }
        $trimmed = trim((string) $raw);
        if ($trimmed !== '' && !in_array($trimmed, $variants, true)) {
            $variants[] = $trimmed;
        }

        return array_values(array_unique($variants));
    }
}
