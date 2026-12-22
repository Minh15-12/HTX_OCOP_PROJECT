<?php

namespace Modules\Finance\Domain\Services;

class CashFlowClassifier
{
    public const GROUP_OPERATING = 'OPERATING';

    public const GROUP_DEBT_SETTLEMENT = 'DEBT_SETTLEMENT';

    public const GROUP_CAPITAL_EQUITY = 'CAPITAL_EQUITY';

    public const GROUP_SURPLUS_PAYOUT = 'SURPLUS_PAYOUT';

    public static function normalizeTransactionType(string $type): string
    {
        return match (strtoupper(trim($type))) {
            'INCOME', 'RECEIPT' => 'INCOME',
            'EXPENSE', 'PAYMENT' => 'EXPENSE',
            default => strtoupper(trim($type)),
        };
    }

    public static function classify(string $transactionType, string $category, ?string $description = null): string
    {
        $catUpper = mb_strtoupper(trim($category), 'UTF-8');
        $catLower = mb_strtolower(trim($category), 'UTF-8');
        $descLower = mb_strtolower(trim((string) $description), 'UTF-8');
        $combined = $catLower.' '.$descLower;

        if (
            in_array($catUpper, ['GOP_VON', 'GOP_VON_DIEU_LE', 'CAPITAL_CONTRIBUTION', 'THU_GOP_VON'], true)
            || str_contains($combined, 'góp vốn')
            || str_contains($combined, 'vốn điều lệ')
        ) {
            return self::GROUP_CAPITAL_EQUITY;
        }

        if (
            in_array($catUpper, ['PROFIT_DISTRIBUTION', 'CHIA_THANG_DU', 'PHAN_PHOI_THANG_DU'], true)
            || str_contains($combined, 'thặng dư')
            || str_contains($combined, 'chia lợi nhuận')
        ) {
            return self::GROUP_SURPLUS_PAYOUT;
        }

        if (
            in_array($catUpper, ['THANH_TOAN_CONG_NO', 'THU_NO', 'TRA_NO'], true)
            || str_contains($combined, 'thu nợ')
            || str_contains($combined, 'trả nợ')
            || str_contains($combined, 'thanh toán cho công nợ')
        ) {
            return self::GROUP_DEBT_SETTLEMENT;
        }

        return self::GROUP_OPERATING;
    }

    public static function categoryLabel(string $category): string
    {
        return match (strtoupper(trim($category))) {
            'BAN_NONG_SAN', 'BAN_HANG_NONG_SAN', 'SALES_REVENUE' => 'Bán nông sản & sản phẩm OCOP',
            'NONG_SAN' => 'Thu bán nông sản / cửa hàng OCOP',
            'PHI_DICH_VU_HTX', 'FEE_SERVICE' => 'Phí dịch vụ hỗ trợ tiêu thụ HTX',
            'CHI_PHI_VAN_HANH', 'CHI_PHI_QUAN_LY' => 'Chi phí quản lý, vận hành & kiểm nghiệm',
            'QUYET_TOAN_MUA_VU' => 'Quyết toán thu mua nông sản xã viên',
            'MUA_VAT_TU', 'CHI_MUA_VAT_TU', 'NHAP_VAT_TU' => 'Chi mua vật tư nông nghiệp',
            'VAT_TU' => 'Chi vật tư, bao bì & công thu hoạch',
            'THANH_TOAN_CONG_NO' => 'Thu / Chi thanh toán công nợ',
            'GOP_VON', 'GOP_VON_DIEU_LE', 'CAPITAL_CONTRIBUTION' => 'Thu góp vốn điều lệ (Loại trừ)',
            'PROFIT_DISTRIBUTION', 'PHAN_PHOI_THANG_DU', 'CHIA_THANG_DU' => 'Chi trả phân phối thặng dư (Loại trừ)',
            default => $category !== '' ? $category : 'Thu / Chi nghiệp vụ khác',
        };
    }
}
