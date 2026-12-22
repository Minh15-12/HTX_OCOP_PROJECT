<?php

namespace Modules\Ocop\Criteria\Domain\Support;

/**
 * Chuẩn hóa mã Bộ sản phẩm OCOP linh hoạt (không giới hạn số lượng bộ sản phẩm).
 * Hỗ trợ cả mã số thứ tự (`sp-01`, `SP1`, `27`, `SP100` -> `SP01`, `SP27`, `SP100`)
 * lẫn mã tùy biến do người dùng hoặc văn bản mới ban hành (VD: `DU-LICH-SO`, `SP-MOI-01`).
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

        if (preg_match('/^(?:SP[\-_]?)?0*(\d+)$/i', $trimmed, $matches)) {
            $num = (int) $matches[1];
            if ($num >= 1) {
                $padded = $num < 10 ? str_pad((string) $num, 2, '0', STR_PAD_LEFT) : (string) $num;

                return mb_substr('SP'.$padded, 0, 50);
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
        if (preg_match('/^SP(\d+)$/', $normalized, $m)) {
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
