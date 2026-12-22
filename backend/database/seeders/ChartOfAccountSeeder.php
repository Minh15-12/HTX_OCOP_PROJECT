<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Modules\Finance\Infrastructure\Persistence\Models\ChartOfAccountModel;

class ChartOfAccountSeeder extends Seeder
{
    public static function defaultAccounts(): array
    {
        return [
            ['account_code' => '111', 'account_name' => 'Tiền mặt', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '112', 'account_name' => 'Tiền gửi ngân hàng', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '131', 'account_name' => 'Phải thu của khách hàng', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => true],
            ['account_code' => '136', 'account_name' => 'Phải thu nội bộ & xã viên ứng vật tư', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => true, 'track_internal_external' => true],
            ['account_code' => '138', 'account_name' => 'Phải thu khác & tài sản thiếu chờ xử lý kiểm kê', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '152', 'account_name' => 'Nguyên liệu, vật liệu nông nghiệp', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '156', 'account_name' => 'Hàng hóa & nông sản thu mua', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '213', 'account_name' => 'Quyền sử dụng đất góp vốn (TSCĐ vô hình)', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => true, 'track_internal_external' => false],
            ['account_code' => '331', 'account_name' => 'Phải trả cho người bán', 'account_type' => 'LIABILITY', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => true],
            ['account_code' => '336', 'account_name' => 'Phải trả nội bộ & quyết toán xã viên', 'account_type' => 'LIABILITY', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => true, 'track_internal_external' => true],
            ['account_code' => '338', 'account_name' => 'Phải trả, phải nộp khác', 'account_type' => 'LIABILITY', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => true, 'track_internal_external' => false],
            ['account_code' => '411', 'account_name' => 'Vốn góp điều lệ thành viên HTX', 'account_type' => 'EQUITY', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => true, 'track_internal_external' => false],
            ['account_code' => '414', 'account_name' => 'Quỹ đầu tư phát triển / Quỹ chung không chia', 'account_type' => 'EQUITY', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '421', 'account_name' => 'Thặng dư chưa phân phối', 'account_type' => 'EQUITY', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => false],
            ['account_code' => '511', 'account_name' => 'Doanh thu bán hàng và cung cấp dịch vụ', 'account_type' => 'REVENUE', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => true],
            ['account_code' => '632', 'account_name' => 'Giá vốn hàng bán & vật tư xuất dùng', 'account_type' => 'EXPENSE', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => true],
            ['account_code' => '642', 'account_name' => 'Chi phí quản lý & vận hành HTX', 'account_type' => 'EXPENSE', 'normal_balance' => 'DEBIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => true],
            ['account_code' => '911', 'account_name' => 'Xác định kết quả hoạt động', 'account_type' => 'CLOSING', 'normal_balance' => 'CREDIT', 'is_off_balance' => false, 'track_member' => false, 'track_internal_external' => true],
        ];
    }

    public static function ensureDefaultsExist(): void
    {
        $existingCodes = ChartOfAccountModel::whereNull('cooperative_id')
            ->pluck('account_code')
            ->all();

        foreach (self::defaultAccounts() as $acc) {
            if (!in_array($acc['account_code'], $existingCodes, true)) {
                ChartOfAccountModel::create(array_merge($acc, [
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => null,
                    'is_active' => true,
                ]));
            }
        }
    }

    public function run(): void
    {
        self::ensureDefaultsExist();
    }
}
