<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class UserSeeder extends Seeder
{
    /**
     * Canonical default username => role_code mapping used by DatabaseDoctorCommand
     * to safely restore missing role assignments without touching passwords or profiles.
     *
     * @return array<string, string>
     */
    public static function canonicalDefaultUserRoles(): array
    {
        return [
            'sys_admin' => 'SYSTEM_ADMIN',
            'admin_htx' => 'HTX_OWNER',
            'admin' => 'HTX_OWNER',
            'giamdoc01' => 'HTX_DIRECTOR',
            'kiemsoat01' => 'HTX_SUPERVISOR',
            'ketoan01' => 'ACCOUNTANT',
            'thukho01' => 'STOREKEEPER',
            'canbo_nongnghiep01' => 'AGRICULTURE_OFFICER',
            'chuyenvien_ocop01' => 'OCOP_PREPARER',
            'danhgia01' => 'EVALUATOR',
            'danhgia02' => 'EVALUATOR',
            'danhgia03' => 'EVALUATOR',
            'chutich_hoidong01' => 'COUNCIL_CHAIR',
            'xavien01' => 'HTX_MEMBER',
            'thanhvien01' => 'HTX_MEMBER',
            'nvhtx01' => 'HTX_STAFF',
            'admin_melinh' => 'HTX_OWNER',
            'ketoan_melinh' => 'ACCOUNTANT',
        ];
    }

    public function run(): void
    {
        // 1. Tenant 1 (Golden Dataset): HTX Nông nghiệp Tân Tiến - Đà Lạt
        $canonicalCoopId = 'a60ccf85-7301-43f7-b6d3-b25f72c75b78';
        $cooperative = CooperativeModel::where('id', $canonicalCoopId)
            ->orWhere('cooperative_code', 'HTX-TANTIEN-01')
            ->orWhere('cooperative_code', 'HTX-PHUTHINH-01')
            ->first();

        if (!$cooperative) {
            $cooperative = CooperativeModel::create([
                'id' => $canonicalCoopId,
                'cooperative_code' => 'HTX-TANTIEN-01',
                'legal_name' => 'Hợp tác xã Nông nghiệp Tân Tiến',
                'display_name' => 'HTX Nông nghiệp Tân Tiến',
                'status' => 'ACTIVE',
                'legal_information' => [
                    'registration_number' => '4201089234',
                    'tax_code' => '5801458921',
                    'representative_name' => 'Mai Văn Tân',
                    'representative_title' => 'Chủ tịch HĐQT kiêm Giám đốc',
                    'charter_capital' => 2500000000,
                    'established_date' => '2018-04-15',
                ],
                'contact_information' => [
                    'phone_number' => '02633829988',
                    'email' => 'info@htxtantien.vn',
                    'address' => 'Số 12 Hòn Bồ, Phường 12, Thành phố Đà Lạt, Tỉnh Lâm Đồng',
                ],
            ]);
        } else {
            $cooperative->update([
                'cooperative_code' => 'HTX-TANTIEN-01',
                'legal_name' => 'Hợp tác xã Nông nghiệp Tân Tiến',
                'display_name' => 'HTX Nông nghiệp Tân Tiến',
                'status' => 'ACTIVE',
            ]);
        }

        // 2. Tenant 2 (Multi-Tenant Isolation Verification): HTX Nông nghiệp Xanh Mê Linh
        $secondCoopId = 'b71ddf96-8412-4408-c7e4-c36083d86c89';
        $secondCoop = CooperativeModel::where('id', $secondCoopId)
            ->orWhere('cooperative_code', 'HTX-MELINH-02')
            ->first();

        if (!$secondCoop) {
            $secondCoop = CooperativeModel::create([
                'id' => $secondCoopId,
                'cooperative_code' => 'HTX-MELINH-02',
                'legal_name' => 'Hợp tác xã Nông nghiệp Xanh Mê Linh',
                'display_name' => 'HTX Xanh Mê Linh',
                'status' => 'ACTIVE',
                'legal_information' => [
                    'registration_number' => '4201190055',
                    'tax_code' => '5801992233',
                    'representative_name' => 'Nguyễn Minh Khang',
                    'representative_title' => 'Chủ tịch HĐQT',
                    'charter_capital' => 1200000000,
                    'established_date' => '2021-06-01',
                ],
                'contact_information' => [
                    'phone_number' => '02633778899',
                    'email' => 'info@htxmelinh.vn',
                    'address' => 'Thôn 4, Xã Mê Linh, Huyện Lâm Hà, Tỉnh Lâm Đồng',
                ],
            ]);
        }

        $defaultPassword = Hash::make('password123');

        // Tenant 1 Persona Users (100% @htxtantien.vn)
        $usersData = [
            [
                'username' => 'sys_admin',
                'email' => 'sysadmin@ocopvietnam.gov.vn',
                'full_name' => 'Hệ Thống - Quản Trị Viên Cấp Cao',
                'phone_number' => '0901000001',
                'role_code' => 'SYSTEM_ADMIN',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'admin_htx',
                'email' => 'admin_htx@htxtantien.vn',
                'full_name' => 'Mai Văn Tân (Chủ tịch HTX Tân Tiến)',
                'phone_number' => '0987654321',
                'role_code' => 'HTX_OWNER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'admin',
                'email' => 'admin@htxtantien.vn',
                'full_name' => 'Quản Trị Viên HTX Tân Tiến',
                'phone_number' => '0987654322',
                'role_code' => 'HTX_OWNER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'giamdoc01',
                'email' => 'giamdoc@htxtantien.vn',
                'full_name' => 'Trần Văn Giám Đốc',
                'phone_number' => '0987654328',
                'role_code' => 'HTX_DIRECTOR',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'kiemsoat01',
                'email' => 'kiemsoat@htxtantien.vn',
                'full_name' => 'Vũ Thị Thanh Tra (Ban Kiểm Soát)',
                'phone_number' => '0987654329',
                'role_code' => 'HTX_SUPERVISOR',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'ketoan01',
                'email' => 'ketoan@htxtantien.vn',
                'full_name' => 'Trần Thị Thu Cúc (Kế Toán Trưởng)',
                'phone_number' => '0987654323',
                'role_code' => 'ACCOUNTANT',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'thukho01',
                'email' => 'thukho@htxtantien.vn',
                'full_name' => 'Đặng Văn Kho (Thủ Kho Vật Tư)',
                'phone_number' => '0987654330',
                'role_code' => 'STOREKEEPER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'canbo_nongnghiep01',
                'email' => 'kythuat@htxtantien.vn',
                'full_name' => 'Lê Kỹ Thuật (Kỹ Sư Canh Tác)',
                'phone_number' => '0987654331',
                'role_code' => 'AGRICULTURE_OFFICER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'chuyenvien_ocop01',
                'email' => 'ocop_hoso@htxtantien.vn',
                'full_name' => 'Hoàng Lan Anh (Chuyên Viên Hồ Sơ OCOP)',
                'phone_number' => '0987654332',
                'role_code' => 'OCOP_PREPARER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'danhgia01',
                'email' => 'danhgia@htxtantien.vn',
                'full_name' => 'Nguyễn Văn Giám Khảo (Hội Đồng Đánh Giá)',
                'phone_number' => '0987654327',
                'role_code' => 'EVALUATOR',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'chutich_hoidong01',
                'email' => 'hoidong_ocop@nongnghiep.gov.vn',
                'full_name' => 'Phạm Văn Chủ Tịch Hội Đồng OCOP Tỉnh',
                'phone_number' => '0987654333',
                'role_code' => 'COUNCIL_CHAIR',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'xavien01',
                'email' => 'xavien@htxtantien.vn',
                'full_name' => 'Nguyễn Văn A (Xã Viên Sản Xuất)',
                'phone_number' => '0987654334',
                'role_code' => 'HTX_MEMBER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'thanhvien01',
                'email' => 'thanhvien@htxtantien.vn',
                'full_name' => 'Hoàng Văn E (Xã Viên Sản Xuất)',
                'phone_number' => '0987654326',
                'role_code' => 'HTX_MEMBER',
                'coop_id' => $cooperative->id,
            ],
            [
                'username' => 'nvhtx01',
                'email' => 'nvhtx@htxtantien.vn',
                'full_name' => 'Lê Văn Chung (Nhân Viên Nghiệp Vụ)',
                'phone_number' => '0987654324',
                'role_code' => 'HTX_STAFF',
                'coop_id' => $cooperative->id,
            ],
            // Tenant 2 Users (HTX Xanh Mê Linh - multi-tenant isolation checks)
            [
                'username' => 'admin_melinh',
                'email' => 'admin@htxmelinh.vn',
                'full_name' => 'Nguyễn Minh Khang (Chủ tịch HTX Xanh Mê Linh)',
                'phone_number' => '0911223344',
                'role_code' => 'HTX_OWNER',
                'coop_id' => $secondCoop->id,
            ],
            [
                'username' => 'ketoan_melinh',
                'email' => 'ketoan@htxmelinh.vn',
                'full_name' => 'Phan Thị Thu Hương (Kế Toán HTX Mê Linh)',
                'phone_number' => '0911223345',
                'role_code' => 'ACCOUNTANT',
                'coop_id' => $secondCoop->id,
            ],
        ];

        foreach ($usersData as $uData) {
            $user = UserModel::updateOrCreate(
                ['username' => $uData['username']],
                [
                    'email' => $uData['email'],
                    'password' => $defaultPassword,
                    'full_name' => $uData['full_name'],
                    'phone_number' => $uData['phone_number'],
                    'cooperative_id' => $uData['coop_id'],
                    'status' => 'ACTIVE',
                ]
            );

            $role = RoleModel::where('code', $uData['role_code'])->first();
            if ($role) {
                $user->roles()->sync([$role->id]);
            }
        }

        // Seed minimal operational fixture on Tenant 2 (HTX Xanh Mê Linh) for isolation verification
        if (!DB::table('members')->where('cooperative_id', $secondCoop->id)->exists()) {
            $mlMemberId = (string) Str::uuid();
            DB::table('members')->insert([
                'id' => $mlMemberId,
                'cooperative_id' => $secondCoop->id,
                'member_code' => 'ML-TV001',
                'identity_information' => json_encode([
                    'full_name' => 'Trần Văn Mê Linh',
                    'citizen_id' => '068085009901',
                    'phone_number' => '0911223399',
                    'email' => 'tranvanml@htxmelinh.vn',
                    'address' => 'Thôn 4, Xã Mê Linh, Huyện Lâm Hà, Lâm Đồng',
                ]),
                'member_type' => 'OFFICIAL',
                'committed_capital' => 60000000,
                'credit_limit' => 20000000,
                'admission_date' => '2024-07-01',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('capital_contributions')->insert([
                'id' => (string) Str::uuid(),
                'member_id' => $mlMemberId,
                'contribution_type' => 'INITIAL',
                'amount' => 60000000,
                'committed_amount' => 60000000,
                'actual_amount' => 60000000,
                'ownership_ratio' => 5.00,
                'value_description' => 'Góp vốn điều lệ ban đầu HTX Xanh Mê Linh',
                'transaction_date' => '2024-07-05',
                'status' => 'PAID',
                'certificate_code' => 'GCN-ML-2024-001',
                'certificate_issue_date' => '2024-07-05',
                'issue_count' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }
}
