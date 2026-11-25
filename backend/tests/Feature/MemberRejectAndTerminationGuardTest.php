<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class MemberRejectAndTerminationGuardTest extends TestCase
{
    private function createCooperative(): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_REJ_'.Str::random(5),
            'legal_name' => 'HTX Kiểm Thử Xã Viên',
            'status' => 'ACTIVE',
        ]);
    }

    private function createAuthorizedUser(CooperativeModel $coop): UserModel
    {
        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_HTX_TEST_'.Str::random(4),
            'name' => 'Test Role',
        ]);

        foreach (['MEMBER.READ', 'MEMBER.VIEW', 'MEMBER.UPDATE', 'MEMBER.APPROVE'] as $pCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => $pCode, 'module' => 'Member']
            );
            $role->permissions()->attach($perm->id);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'user_'.Str::random(6),
            'email' => 'user_'.Str::random(6).'@example.com',
            'password' => Hash::make('secret123'),
            'full_name' => 'Test User',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_prospective_member_can_be_rejected_and_reopened_and_tenant_isolated(): void
    {
        $coopA = $this->createCooperative();
        $coopB = $this->createCooperative();
        $userA = $this->createAuthorizedUser($coopA);

        $memberA = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'member_code' => 'MEM-'.Str::random(5),
            'member_type' => 'OFFICIAL',
            'status' => 'PROSPECTIVE',
            'identity_information' => ['full_name' => 'Nguyễn Văn A'],
        ]);

        $memberB = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'member_code' => 'MEM-'.Str::random(5),
            'member_type' => 'OFFICIAL',
            'status' => 'PROSPECTIVE',
            'identity_information' => ['full_name' => 'Trần Thị B'],
        ]);

        // 1. Reject prospective member in own cooperative
        $this->actingAs($userA)
            ->postJson("/api/v1/members/{$memberA->id}/status-transitions", [
                'target_status' => 'REJECTED',
                'reason' => 'Chưa đủ hồ sơ địa phương',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'REJECTED');

        // 2. Reopen rejected member back to PROSPECTIVE
        $this->actingAs($userA)
            ->postJson("/api/v1/members/{$memberA->id}/status-transitions", [
                'target_status' => 'PROSPECTIVE',
                'reason' => 'Đã bổ sung hồ sơ',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'PROSPECTIVE');

        // 3. Detail resource includes real debt/harvest/tool guard fields
        $this->actingAs($userA)
            ->getJson("/api/v1/members/{$memberA->id}")
            ->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'current_debt',
                    'pending_harvests_count',
                    'unreturned_tools_count',
                ],
            ]);

        // 4. Cross-tenant isolation: userA cannot transition memberB
        $resp = $this->actingAs($userA)
            ->postJson("/api/v1/members/{$memberB->id}/status-transitions", [
                'target_status' => 'REJECTED',
                'reason' => 'Cross tenant test',
            ]);
        $this->assertTrue(in_array($resp->status(), [403, 404], true));
    }
}
